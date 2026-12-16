// O extrato da conta na pasta da empresa no Drive do escritório (pasta do ano, "2026 › <código> - <RAZÃO
// SOCIAL> › …"): o mesmo mapa que o robô do Entregas mantém (ver creditor/regras/drive.ts). Procura em
// tudo o que está dentro da pasta da empresa um arquivo de extrato (PDF, OFX, planilha) da competência e,
// quando dá, do banco e da conta certos. Um só bom → achou; senão a pessoa escolhe entre os candidatos.
import { nomeNorm } from '../../../formatos';
import type { ArquivoAchado, BuscaNoDrive, ItemDrive } from '../../creditor/regras/drive';
import { falaDaCompetencia, filhosDoMapa } from '../../creditor/regras/drive';
import type { ArquivoLido } from '../tipos';
import { nomeDeOutroDocumento } from './preVerificacao';

const EXTENSOES = /\.(pdf|ofx|xlsx?|csv|txt)$/i;
/** A pasta (dentro da do banco) para onde o robô move o extrato que um novo substituiu, já normalizada (nomeNorm). */
const PASTA_DOS_SUBSTITUIDOS = 'substituidos';
/** As pastas que não são de extrato da conta: o empréstimo, o relatório de cobrança, as notas, a folha. */
const FORA_DOS_EXTRATOS = /^(operacoes de credito|emprestimos?|financiamentos?|recebimento de clientes|fiscal|departamento pessoal|maquininhas|cartoes|cartao de credito|faturas?|investimentos?)$/;

/**
 * Como cada banco aparece nos nomes das pastas e dos arquivos (a pasta do banco em BANCÁRIOS: "BNB", "SICOOB"…).
 * Com o banco da conta conhecido, o arquivo de OUTRO banco nem entra na conta (Vitor, 05/10/2026: a empresa 58, com BNB e
 * Sicoob, mostrava os extratos dos dois bancos e de todos os meses).
 */
const APELIDOS: Record<string, string[]> = {
  bnb: ['bnb', 'banco do nordeste', 'nordeste'], 'banco-do-brasil': ['banco do brasil', 'bb'], caixa: ['caixa', 'cef'],
  itau: ['itau'], bradesco: ['bradesco'], santander: ['santander'], sicoob: ['sicoob'], sicredi: ['sicredi'], inter: ['inter'],
  nubank: ['nubank'], btg: ['btg'], c6: ['c6'], cora: ['cora'], 'mercado-pago': ['mercado pago'], pagbank: ['pagbank', 'pagseguro'],
  safra: ['safra'], stone: ['stone'], banrisul: ['banrisul'], cresol: ['cresol'],
  // (Vitor, 12/11/2026, na 429: sem ela, o relatório da InfinitePay na pasta dela entrava como o extrato do Santander)
  infinitepay: ['infinitepay', 'infinite pay', 'infinity pay', 'infinitypay', 'cloudwalk'], efi: ['efi', 'gerencianet'],
};
/**
 * As operadoras de cartão e de vale que também ganham pasta em BANCÁRIOS e não são banco (Vitor, 08/12/2026, na 49: o julho do
 * Bradesco "achava" o BANCÁRIOS › BIGCARD › 07-2026.pdf). Com o banco da conta conhecido, o arquivo delas fica de fora.
 */
const OPERADORAS = ['bigcard', 'big card', 'alelo', 'cielo', 'getnet', 'valecard', 'sodexo', 'pluxee'];
const temPalavra = (texto: string, p: string) => (' ' + texto + ' ').includes(' ' + p + ' ');

/**
 * O nome sem o número da cópia que o navegador põe ao baixar de novo ("06-2026 (1).pdf" → "06-2026.pdf"). Com ele, o
 * "(1)" virava o mês 1 e todo arquivo copiado parecia de janeiro (Vitor, 09/10/2026: a 380 não puxava o Sicoob de 01 a 05).
 */
export function semNumeroDaCopia(nome: string): string {
  return nome.replace(/\s*\(\d+\)(?=\.[^.]+$)/, '');
}

/**
 * O mês pela pasta do arquivamento (… › 2026 › 08 › …): a pasta do ano seguida da do mês manda; sem ela, null (decide o
 * nome). Assim o arquivo de outro mês que cita outro número no nome não entra.
 */
function mesDaPasta(pastas: readonly string[], ano: string): string | null {
  for (let i = pastas.length - 2; i >= 0; i--) if (pastas[i] === ano && /^\d{2}$/.test(pastas[i + 1])) return pastas[i + 1];
  return null;
}

/**
 * O nome diz um período ("09-2026 A 10-2026.pdf")? Então o arquivo é de todos os meses dele, seja qual for a pasta (Vitor,
 * 08/12/2026, na 49: o setembro estava só nesse PDF, arquivado na pasta 10, e o Drive não achava). null = o nome não diz período.
 */
export function noPeriodoDoNome(nome: string, competencia: string): boolean | null {
  const p = /(?:^|\D)(0[1-9]|1[0-2])[-._ ](\d{4})\s+(?:a|ate|até)\s+(0[1-9]|1[0-2])[-._ ](\d{4})(?!\d)/i.exec(nome);
  if (!p) return null;
  const de = p[2] + '-' + p[1], ate = p[4] + '-' + p[3];
  return de <= ate ? de <= competencia && competencia <= ate : null;
}

/** A conta que se procura: o nome e a marca do banco, e o número da conta (se tiver). */
export interface ContaProcurada { nome: string; marca?: string; conta?: string }

/** O que vale para o arquivo em qualquer busca (o nome sem o "(1)", o texto normalizado, as pastas e se fica de fora). */
const INFO_DO_ARQUIVO = new WeakMap<ItemDrive, { raiz: string; nome: string; texto: string; pastas: string[]; caminhoENome: string; fora: boolean }>();

/** O mapa tem a pasta EXTRATOS do arquivamento? (uma vez por mapa: cada busca passava o nome de todos os arquivos; 16/11/2026) */
const PASTA_DE_EXTRATOS = new WeakMap<readonly ItemDrive[], boolean>();
function temPastaDeExtratosNoMapa(itens: readonly ItemDrive[]): boolean {
  let tem = PASTA_DE_EXTRATOS.get(itens);
  if (tem === undefined) { tem = itens.some(it => it.t === 'd' && nomeNorm(it.n) === 'extratos'); PASTA_DE_EXTRATOS.set(itens, tem); }
  return tem;
}

/**
 * O arquivo achado é do banco da conta? Pelo caminho dele (a pasta do banco em BANCÁRIOS ou o nome). O "01-2026.pdf" solto, sem o
 * banco no caminho, não dá para dizer de quem é: aparece para todos os bancos da empresa (Vitor, 15/12/2026, na 429: o Santander de
 * 01 a 03 não ia para o Drive porque o "MM-2026.pdf" sem banco, de outro banco, contava como "o mês já está lá"). Sem o banco da
 * conta conhecido, não tem como distinguir: vale como do banco (o jeito de antes).
 */
export function arquivoDoBanco(a: { caminho: string }, conta: ContaProcurada): boolean {
  const banco = [conta.nome, conta.marca].filter((v): v is string => !!v && v !== 'banco').map(v => nomeNorm(v.replace(/-/g, ' '))).filter(v => v && v !== 'banco');
  const meu = Object.keys(APELIDOS).find(id => id === conta.marca || APELIDOS[id].some(ap => banco.some(b => temPalavra(b, ap))));
  const nomes = meu ? APELIDOS[meu] : banco;
  if (!nomes.length) return true;
  const texto = nomeNorm(a.caminho);
  return nomes.some(n => temPalavra(texto, n));
}

export function acharExtratoNoDrive(itens: readonly ItemDrive[], raizDoCliente: string | null, competencia: string, conta: ContaProcurada): BuscaNoDrive {
  if (!raizDoCliente) return { situacao: 'sem-cliente', arquivo: null, candidatos: [] };
  const filhos = filhosDoMapa(itens);
  const banco = [conta.nome, conta.marca].filter((v): v is string => !!v && v !== 'banco').map(v => nomeNorm(v.replace(/-/g, ' ')))
    .filter(v => v && v !== 'banco');
  // o banco da conta pelos apelidos (a marca, ou o nome que bate com um banco conhecido)
  const meu = Object.keys(APELIDOS).find(id => id === conta.marca || APELIDOS[id].some(a => banco.some(b => temPalavra(b, a))));
  const meus = meu ? APELIDOS[meu] : [];
  const outros = Object.entries(APELIDOS).filter(([id]) => id !== meu).flatMap(([, a]) => a).concat(OPERADORAS);
  const digitos = (conta.conta || '').replace(/\D/g, '');

  const temPastaDeExtratos = temPastaDeExtratosNoMapa(itens);
  type Nota = ArquivoAchado & { nota: number; grupo: string; copia: boolean; pdf: boolean };
  const achados: Nota[] = [];
  const andar = (pasta: string, caminho: string[]) => {
    for (const it of filhos.get(pasta) || []) {
      if (it.t === 'd') { andar(it.i, [...caminho, it.n]); continue; }
      if (it.t !== 'f' || !EXTENSOES.test(it.n)) continue;
      // o que não depende do mês nem do banco, uma vez por arquivo do mapa (16/11/2026: cada busca normalizava o nome e o caminho
      // de todos os arquivos de novo, e o Pedir documentos fazia dezenas de buscas)
      let inf = INFO_DO_ARQUIVO.get(it);
      if (!inf || inf.raiz !== raizDoCliente) {
        const nome = semNumeroDaCopia(it.n);
        const texto = nomeNorm([...caminho, nome].join(' '));
        const pastas = caminho.map(nomeNorm);
        const fora =
          /cred ?liquid|razao|balancete/.test(texto) // não é extrato
          // a rotina de arquivamento guarda extrato, comprovante e aplicação em pastas separadas
          // (CONTÁBIL/EXTRATOS/AAAA/MM/{BANCÁRIOS|COMPROVANTES|APLICAÇÕES}): comprovante não é extrato
          || pastas.some(p => p === 'comprovantes' || p === 'aplicacoes') || /^comprovante/.test(nomeNorm(it.n))
          // a fatura, a aplicação e os outros que têm o tipo no nome do arquivo (Vitor, 10/11/2026): nem baixa
          || nomeDeOutroDocumento(nome)
          // o extrato trocado pelo que veio do e-mail ou do computador (Vitor, 06/11/2026) fica em SUBSTITUÍDOS: não conta mais
          || pastas.includes(PASTA_DOS_SUBSTITUIDOS)
          // só o lugar dos extratos (Vitor, 19/10/2026, na 450: o agosto "achou" o extrato do EMPRÉSTIMO, em OPERAÇÕES DE
          // CRÉDITO, pelo "08-2028" do nome; o olhinho abria ele e o PDF importado nem subia, porque o mês "já estava lá"): com a
          // pasta EXTRATOS do arquivamento, só dentro dela; e as pastas de outra coisa ficam sempre de fora
          || (temPastaDeExtratos && !pastas.includes('extratos'))
          || pastas.some(p => FORA_DOS_EXTRATOS.test(p));
        inf = { raiz: raizDoCliente, nome, texto, pastas, caminhoENome: [...caminho, nome].join(' '), fora };
        INFO_DO_ARQUIVO.set(it, inf);
      }
      if (inf.fora) continue;
      const { nome, texto, pastas } = inf;
      // de outro banco (com o banco da conta conhecido): não é este extrato
      if (meu && !meus.some(a => temPalavra(texto, a)) && outros.some(a => temPalavra(texto, a))) continue;
      const pelaPasta = mesDaPasta(pastas, competencia.slice(0, 4));
      const daCompetencia = noPeriodoDoNome(nome, competencia)
        || (pelaPasta ? pelaPasta === competencia.slice(5, 7) : falaDaCompetencia(inf.caminhoENome, competencia));
      // o arquivo só deste mês vale mais que o de um período que passa por ele (Vitor, 10/11/2026, na 581: o "03-2026.pdf" e o
      // "10-2025 A 03-2026.pdf" empatavam e o março não vinha)
      const umMesSo = daCompetencia && (nome.match(/\d{2}[-._ ]\d{4}/g) || []).length === 1;
      const nota = (daCompetencia ? 4 : 0) + (umMesSo ? 1 : 0) + (/extrato/.test(texto) ? 2 : 0) + (pastas.includes('bancarios') ? 3 : 0)
        + (banco.some(b => b && texto.includes(b)) || meus.some(a => temPalavra(texto, a)) ? 2 : 0) + (digitos.length >= 4 && texto.replace(/\D/g, '').includes(digitos) ? 3 : 0);
      // a cópia baixada de novo ("X (1).pdf" ao lado de "X.pdf") é o mesmo extrato: um grupo só; e o PDF e o OFX do mesmo
      // nome na mesma pasta também (Vitor, 26/10/2026, na 237: "08-2026.pdf" e "08-2026.ofx" empatavam e o Drive não trazia
      // nenhum — "Banco do Brasil: nada veio do Drive", com os dois lá)
      const semExtensao = nome.replace(/\.[^.]+$/, '');
      achados.push({ id: it.i, nome: it.n, caminho: [...caminho, it.n].join(' › '), modificado: it.m, credliquidacao: false, daCompetencia, nota,
        grupo: it.p + '|' + nomeNorm(semExtensao), copia: nome !== it.n, pdf: /\.pdf$/i.test(nome) });
    }
  };
  andar(raizDoCliente, []);

  const ordem = (a: Nota, b: Nota) => b.nota - a.nota || Number(a.copia) - Number(b.copia) || (b.modificado || '').localeCompare(a.modificado || '');
  // das cópias do mesmo extrato, fica o original ("X.pdf"); depois, o mais novo. (Vitor, 19/10/2026, na 450: o "X (1).pdf"
  // eram os comprovantes dos boletos com o nome do extrato, e o nads trazia ele, sem nenhum lançamento)
  // do PDF e do OFX do mesmo extrato, fica o PDF (o que o olhinho abre e o que se pede ao cliente)
  const maisNova = (a: Nota, b: Nota) => Number(a.copia) - Number(b.copia) || Number(b.pdf) - Number(a.pdf) || (b.modificado || '').localeCompare(a.modificado || '');
  const bons = achados.filter(a => a.daCompetencia && a.nota >= 6).sort((a, b) => b.nota - a.nota || maisNova(a, b))
    .filter((a, i, todos) => todos.findIndex(x => x.grupo === a.grupo) === i).sort(ordem);
  const semNota = (a: Nota): ArquivoAchado => ({ id: a.id, nome: a.nome, caminho: a.caminho, modificado: a.modificado, credliquidacao: false, daCompetencia: a.daCompetencia });
  // para escolher: só os do mês, quando tem algum do mês (os outros meses não servem)
  const doMes = achados.filter(a => a.daCompetencia);
  const candidatos = (doMes.length ? doMes : achados).sort(ordem).map(semNota);
  if (bons.length === 1 || (bons.length > 1 && bons[0].nota > bons[1].nota)) return { situacao: 'achou', arquivo: semNota(bons[0]), candidatos };
  if (bons.length > 1) return { situacao: 'varios', arquivo: null, candidatos };
  return { situacao: 'nada', arquivo: null, candidatos };
}

/** Os meses que o arquivo lido tem dentro ('aaaa-mm', em ordem): os dos lançamentos ou, no sem movimento, os do período. */
export function mesesDaLeitura(lido: ArquivoLido): string[] {
  return [...new Set(lido.semMovimento?.length ? lido.semMovimento : lido.lancamentos.map(l => l.data.slice(0, 7)))].sort();
}

/**
 * O arquivo lido não tem nada do mês procurado? (Vitor, 07/12/2026, na 175: "mês 05 tá puxando o extrato do mês de abril": na Caixa, o
 * "04-2026.pdf" do Drive é o de maio e o "05-2026.pdf" é o de abril.) Quem diz o mês é o que está dentro, não o nome nem a pasta.
 */
export function leituraDeOutroMes(lido: ArquivoLido, mes: string): boolean {
  const meses = mesesDaLeitura(lido);
  return !lido.erro && meses.length > 0 && !meses.includes(mes);
}

/** Onde procurar o extrato do mês quando o arquivo com o nome dele é de outro: os dos meses vizinhos, os mais perto primeiro. */
export function extratosVizinhosNoDrive(itens: readonly ItemDrive[], raizDoCliente: string | null, mes: string, conta: ContaProcurada, primeiro?: readonly string[]): ArquivoAchado[] {
  const n = +mes.slice(0, 4) * 12 + +mes.slice(5) - 1;
  const mesEm = (d: number) => Math.floor((n + d) / 12) + '-' + String(((n + d) % 12) + 1).padStart(2, '0');
  // (trocados um pelo outro: o mês que está dentro do arquivo errado é o primeiro lugar a olhar)
  const meses = [...new Set([...(primeiro || []), ...[-1, 1, -2, 2].map(mesEm)])].filter(m => m !== mes);
  const out = new Map<string, ArquivoAchado>();
  for (const m of meses) {
    const r = acharExtratoNoDrive(itens, raizDoCliente, m, conta);
    if (r.situacao === 'achou' && r.arquivo && !out.has(r.arquivo.id)) out.set(r.arquivo.id, r.arquivo);
  }
  return [...out.values()].slice(0, 5);
}

/** A frase da tela para cada situação da busca do extrato. */
export function mensagemDaBuscaDoExtrato(b: BuscaNoDrive, mes: string): string {
  switch (b.situacao) {
    case 'sem-cliente': return 'A empresa não tem pasta no Drive de 2026 (a pasta precisa de "<código> - <nome>").';
    case 'sem-pasta': return 'Não achei a pasta da empresa no Drive.';
    case 'nada': return 'Não achei o extrato de ' + mes + ' na pasta da empresa' + (b.candidatos.length ? ': escolha um dos arquivos.' : '. Importe à mão.');
    case 'varios': return 'Achei mais de um extrato de ' + mes + ': escolha qual usar.';
    case 'achou': return 'Achei ' + (b.arquivo?.caminho || '') + '.';
  }
}

/**
 * Os arquivos do mês na pasta da empresa no Drive, para a pessoa escolher o extrato (Vitor, 17/11/2026: "lança a opção selecionar
 * no Drive, onde abre uma popup no mês do contábil da empresa e o usuário seleciona o arquivo"). Sem os filtros da busca sozinha
 * (é a pessoa quem escolhe): todo arquivo cuja pasta é do mês ("2026 › 09") ou que fala do mês no nome. Os da pasta EXTRATOS
 * vêm primeiro; depois pelo caminho.
 */
export function arquivosDoMesNoDrive(itens: readonly ItemDrive[], raizDoCliente: string | null, competencia: string): ArquivoAchado[] {
  if (!raizDoCliente) return [];
  const filhos = filhosDoMapa(itens);
  const ano = competencia.slice(0, 4), mm = competencia.slice(5, 7);
  const out: (ArquivoAchado & { extratos: boolean })[] = [];
  const andar = (pasta: string, caminho: string[]) => {
    for (const it of filhos.get(pasta) || []) {
      if (it.t === 'd') { andar(it.i, [...caminho, it.n]); continue; }
      if (it.t !== 'f' || !EXTENSOES.test(it.n)) continue;
      const pastas = caminho.map(nomeNorm);
      const pelaPasta = mesDaPasta(pastas, ano);
      const doMes = pelaPasta ? pelaPasta === mm : falaDaCompetencia([...caminho, it.n].join(' '), competencia);
      if (!doMes) continue;
      out.push({ id: it.i, nome: it.n, caminho: [...caminho, it.n].join(' › '), modificado: it.m, credliquidacao: /cred ?liquid/.test(nomeNorm(it.n)), daCompetencia: true,
        extratos: pastas.includes('extratos') });
    }
  };
  andar(raizDoCliente, []);
  return out.sort((a, b) => Number(b.extratos) - Number(a.extratos) || a.caminho.localeCompare(b.caminho, 'pt-BR'))
    .map(({ extratos: _e, ...a }) => a);
}

/**
 * O navegador de pastas do "Selecionar no Drive" (Vitor, 17/11/2026: "quero sistemas de pastas e diretórios, tudo bonitinho"):
 * a pasta onde ele abre — a do mês dentro de EXTRATOS (EXTRATOS › 2026 › 09), ou a mais funda que existir nesse caminho, ou a
 * pasta da empresa.
 */
export function pastaInicialDoMes(itens: readonly ItemDrive[], raizDoCliente: string | null, competencia: string): string | null {
  if (!raizDoCliente) return null;
  const filhos = filhosDoMapa(itens);
  const pastasDe = (id: string) => (filhos.get(id) || []).filter(it => it.t === 'd');
  // a EXTRATOS mais perto da raiz (CONTÁBIL › EXTRATOS)
  let extratos: string | null = null;
  const fila: string[] = [raizDoCliente];
  for (let n = 0; fila.length && n < 400 && !extratos; n++) {
    const id = fila.shift() as string;
    for (const p of pastasDe(id)) { if (nomeNorm(p.n) === 'extratos') { extratos = p.i; break; } fila.push(p.i); }
  }
  if (!extratos) return raizDoCliente;
  const ano = pastasDe(extratos).find(p => nomeNorm(p.n) === competencia.slice(0, 4));
  if (!ano) return extratos;
  const mes = pastasDe(ano.i).find(p => mesDaPasta([nomeNorm(p.n)], competencia.slice(0, 4)) === competencia.slice(5, 7) || nomeNorm(p.n) === competencia.slice(5, 7));
  return mes ? mes.i : ano.i;
}

/** O que está numa pasta do mapa, as pastas primeiro e depois os arquivos, cada grupo em ordem alfabética. */
export function conteudoDaPasta(itens: readonly ItemDrive[], pasta: string): ItemDrive[] {
  return [...(filhosDoMapa(itens).get(pasta) || [])].sort((a, b) => Number(b.t === 'd') - Number(a.t === 'd') || a.n.localeCompare(b.n, 'pt-BR', { numeric: true }));
}

/** O caminho da raiz da empresa até a pasta (para as migalhas do navegador). */
export function caminhoAtePasta(itens: readonly ItemDrive[], raizDoCliente: string, pasta: string): ItemDrive[] {
  const porId = new Map(itens.map(it => [it.i, it]));
  const out: ItemDrive[] = [];
  let atual = porId.get(pasta);
  for (let n = 0; atual && atual.i !== raizDoCliente && n < 50; n++) { out.unshift(atual); atual = porId.get(atual.p); }
  return out;
}
