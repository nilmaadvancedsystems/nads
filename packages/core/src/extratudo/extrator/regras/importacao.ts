// Ações sobre a empresa do Extrator (funções puras: empresa → empresa nova), como na Conferência.
// Importar (primeira vez, apenas novas ou sobrepor), excluir um arquivo e o que as telas leem.
import { normalizarTexto } from '../../../formatos';
import type { ArquivoImportado, ArquivoLido, EmpresaExtrator, Lado, LancamentoDoArquivo, Lancamento, ModoImportacao, RegistroAuditoria } from '../tipos';
import { falaDaCompetencia } from '../../creditor/regras/drive';
import { ehDiaUtil } from '../../../tarefas/regras/diasUteis';
import { semNumeroDaCopia } from './drive';
import { dataBR } from './texto';

/**
 * A versão do leitor de extrato (Vitor, 14/10/2026: "corrija essas pendências em todas as empresas de todos os meses"): sobe
 * quando a leitura dos PDFs muda; o extrato que veio do Drive e foi lido por uma versão mais velha é relido sozinho
 * (useDriveDaLinha), com relerExtrato. 2 = o Detalhamento do Saldo do BNB fora e o histórico no lançamento mais perto;
 * 3 = o OCR melhor (216 dpi, preto e branco, a página como tabela) e o sinal conferido pelo saldo corrido; 4 = os "Últimos
 * Lançamentos" do Bradesco fora (19/10/2026); 5 = a data do Nubank com o ano em pedaço separado e o dia que o OCR leu com
 * letra ("O8FEV2026"; 20/10/2026); 6 = o Sicoob do SISBR com o valor e o C/D em linhas soltas, o "- R$" do Stone e o extrato
 * do mais novo para o mais velho (26/10/2026); 7 = o nome do Pix do Stone no lançamento dele (não no de cima) e o saldo de
 * abertura pela coluna Saldo, quando o extrato não imprime o saldo anterior (26/10/2026); 8 = o quadro do limite do BB (Custo
 * Efetivo Total, Valor total devido…) fora e o depósito bloqueado com o "*" solto fora (26/10/2026); 9 = a Dt. balancete
 * guardada no lançamento do BB "Consultas" que vai pela Dt. movimento (27/10/2026); 10 = o sinal escrito do Itaú "Lançamentos
 * do período" (09/11/2026); 11 = o "extrato mensal" do Itaú (o sinal escrito, a legenda e os quadros do fim fora) e a fatura
 * do cartão que entrou como extrato sai (09/11/2026); 12 = o "Extrato por período" da Caixa escaneado: o valor com letra do
 * OCR e o saldo que entrava no lugar dele (chamado 03CP5C, 09/11/2026); 13 = o "(+)" do BB, o saldo inicial do Mercado Pago e o
 * Inter e o InfinitePay, que não eram lidos (10/11/2026); 14 = a fatura do cartão que tem "saldo anterior", a do Sicoob, sai
 * (10/11/2026); 15 = a pré-verificação: o que não é extrato da conta sai (10/11/2026); 16 = o valor de mil para cima sem o
 * ponto, a data sem ano no extrato que vira o ano e o histórico que abre com "Total", "Limite", "Resumo" ou "Transporte" e é o
 * nome de alguém (10/11/2026); 17 = o resumo do Bradesco Unificado fora, o saldo do Itaú sem a aplicação
 * automática, o valor do Sicoob na virada da página e o pedaço com ano impossível fora (10/11/2026); 18 = a conferência pelo
 * saldo impresso, em todo banco: cada extrato guarda quantos saldos fecharam e quais não (10/11/2026); 19 = o quadro "Saldos por
 * Período" do fim do Santander fora (cada dia virava uma saída do tamanho do saldo; 16/11/2026, na 429); 20 = a data centrada na
 * linha de duas alturas volta para a linha do valor (o lançamento ficava com o dia anterior; 16/11/2026); 21 = o ano cortado na
 * virada da página do BB ("16/01/202" e o "6" na página seguinte): o lançamento ficava com o dia anterior (16/11/2026); 22 = o
 * relatório de títulos do Sicoob (liquidação e baixa) com o título em desenho, reconhecido pelas colunas, não é extrato (entrou
 * como o extrato de 09/2026 da 292; 17/11/2026); 23 = esse relatório sai do Extrator na releitura (o 22 só dava o erro, e a releitura
 * mantinha os "lançamentos" dele: na 292, o "SICOOB 09" do Drive seguia como o extrato de 10/2026, todo entrada e sem histórico;
 * 18/11/2026: "tá puxando o cred liquidação ao invés do extrato"); 24 = no BB "Consultas", a linha com a Dt. movimento no
 * mês seguinte fica na Dt. balancete (a devolução de juros de balancete 30/04 e movimento 04/05 fica em 30/04; 02/12/2026);
 * 25 = só no extrato do mês do balancete: no do mês seguinte ela segue pela Dt. movimento (o 24 a tirava dele, e na 237 a
 * devolução de 30/01 → 02/02, que o PDF de janeiro não traz, sumia; 02/12/2026); 26 = na Caixa por período escaneada, o valor que o
 * OCR estragou volta pela diferença dos saldos, e o extrato do aplicativo da Caixa é lido (extratoCaixa.ts; 07/12/2026, na 175); 27 = no da
 * Caixa com a Data Efetiva, o tipo do lançamento fica no lançamento dele, e não no anterior (07/12/2026, na 287); 28 = no
 * InfinitePay, o "Saldo final do período" grande do quadro do topo não vira lançamento sem histórico no dia 1º (09/12/2026, na 49); 29 e 30 = o
 * extrato do Bradesco com o Invest Fácil guarda se traz as aplicações e os resgates (o consolidado) ou não, para o mês sem elas ficar
 * laranja; o 29 olhava o cabeçalho, que é o mesmo nos dois, e o 30 olha o movimento (09/12/2026, na 49); 31 = no BB "Consultas", o saldo
 * do dia impresso acima da última linha do dia não vira lançamento "(sem histórico)" (18/12/2026, na 408); 32 = no BB "Consultas", a linha que fica na Dt. balancete guarda também a
 * Dt. movimento, para a conferência usar a data do razão (chamado YKMHGN, 28/12/2026, na 174); 33 = no BB "Consultas", o detalhe
 * embaixo do lançamento fica nele quando a linha de baixo está quase à mesma distância ("Pix Recebido Qtd 6"; 28/12/2026, na 174);
 * 34 = o extrato mensal do BB sem as linhas do Rende Fácil fica marcado, e o mês laranja; a última
 * linha do dia no BB não troca de sinal nem de valor; o quadro do saldo do Santander não vira lançamento (28/12/2026, na 174 e na 429);
 * 35 = o "R$ 100,00" do motivo do cheque devolvido não é lançamento; na Caixa escaneada, o valor errado atrás de linhas sem saldo e a
 * linha sem a data voltam pelo saldo (28/12/2026, na 40);
 * 36 = o último lançamento do BNB, antes do aviso do fim, não some; os lançamentos futuros do Sicoob não entram; o ano
 * é o do período do cabeçalho (28/12/2026, na 54 e na 289).
 */
export const VERSAO_DO_LEITOR = 36;

export function empresaNova(nome: string): EmpresaExtrator {
  return { nome, arquivos: [], auditoria: [] };
}

/** Garante os campos (dado antigo ou incompleto). */
export function normalizarEmpresa(e: Partial<EmpresaExtrator> & { nome: string }): EmpresaExtrator {
  return {
    nome: e.nome, arquivos: Array.isArray(e.arquivos) ? e.arquivos : [], auditoria: Array.isArray(e.auditoria) ? e.auditoria : [],
    ...(Array.isArray(e.bancos) && e.bancos.length ? { bancos: e.bancos } : {}),
    ...(Array.isArray(e.pedidos) && e.pedidos.length ? { pedidos: e.pedidos } : {}),
  };
}

/** Todos os lançamentos de um lado, com o endereço de cada um. */
export function lancamentosDe(e: EmpresaExtrator, lado: Lado): LancamentoDoArquivo[] {
  const r: LancamentoDoArquivo[] = [];
  for (const a of e.arquivos) {
    if (a.lado !== lado) continue;
    a.lancamentos.forEach((l, i) => r.push({ ...l, id: a.id + ':' + i, idArquivo: a.id, lado }));
  }
  return r;
}

/** Primeira e última data de uma lista ('aaaa-mm-dd'). */
export function periodo(l: { data: string }[]): { de: string; ate: string } | null {
  if (!l.length) return null;
  let de = l[0].data, ate = l[0].data;
  for (const x of l) { if (x.data < de) de = x.data; if (x.data > ate) ate = x.data; }
  return { de, ate };
}

export function rotuloPeriodo(p: { de: string; ate: string } | null): string {
  if (!p) return '—';
  return p.de === p.ate ? dataBR(p.de) : dataBR(p.de) + ' a ' + dataBR(p.ate);
}

/** Competências ('aaaa-mm') com lançamento, em ordem. */
export function competencias(e: EmpresaExtrator): string[] {
  const s = new Set<string>();
  for (const a of e.arquivos) for (const l of a.lancamentos) s.add(l.data.slice(0, 7));
  return [...s].sort();
}

/** Os arquivos lidos batem com o que já existe (mesmas datas ou mesmo nome)? Aí pergunta o modo. */
export function jaTemNoPeriodo(e: EmpresaExtrator, lado: Lado, lidos: ArquivoLido[]): number {
  const existentes = lancamentosDe(e, lado);
  let qtd = 0;
  for (const l of lidos) {
    const p = periodo(l.lancamentos);
    if (!p) continue;
    qtd += existentes.filter(x => x.data >= p.de && x.data <= p.ate).length;
    if (!qtd && e.arquivos.some(a => a.lado === lado && a.nome === l.nome)) qtd = 1;
  }
  return qtd;
}

const chaveComHistorico = (x: Lancamento) => x.data + '|' + x.valor + '|' + normalizarTexto(x.historico);
const chaveSemHistorico = (x: Lancamento) => x.data + '|' + x.valor;

/**
 * O que de `novos` ainda não existe em `velhos` (mesma data, valor e histórico). Conta repetições:
 * dois lançamentos iguais no arquivo e um guardado → entra um.
 * `semHistorico`: no extrato, a mesma data e o mesmo valor bastam — os PDFs de meses vizinhos levam a página da virada
 * nos dois, e o histórico do mesmo lançamento sai diferente em cada um (o nome do Pix vai para outro lançamento perto da
 * quebra de página). Vitor, 26/10/2026: o Stone da 183 tinha os lançamentos de 31/01 "duas vezes no extrato".
 * Sem histórico, os iguais de verdade (mesmo histórico) casam primeiro e só depois os de mesma data e valor: o que sobra
 * para entrar é o que não está guardado, e não os primeiros da lista (Vitor, 09/12/2026, na 49: o mesmo PDF do InfinitePay
 * com "Importar apenas novas" duas vezes gravou de novo dez Pix iguaizinhos, com o nome e a hora, "duas vezes no extrato").
 */
export function soNovos(velhos: Lancamento[], novos: Lancamento[], semHistorico = false): Lancamento[] {
  const contar = (chave: (x: Lancamento) => string, ls: Lancamento[]) => {
    const conta = new Map<string, number>();
    for (const x of ls) conta.set(chave(x), (conta.get(chave(x)) || 0) + 1);
    return conta;
  };
  const tirar = (conta: Map<string, number>, k: string) => {
    const n = conta.get(k) || 0;
    if (n) conta.set(k, n - 1);
    return n > 0;
  };
  const exatos = contar(chaveComHistorico, velhos);
  if (!semHistorico) return novos.filter(x => !tirar(exatos, chaveComHistorico(x)));
  // 1) o igual de verdade; 2) dos velhos que sobraram, o de mesma data e valor
  const casouExato = novos.map(x => tirar(exatos, chaveComHistorico(x)));
  const sobraram = contar(chaveSemHistorico, velhos);
  novos.forEach((x, i) => { if (casouExato[i]) tirar(sobraram, chaveSemHistorico(x)); });
  return novos.filter((x, i) => !casouExato[i] && !tirar(sobraram, chaveSemHistorico(x)));
}

export interface ResultadoImportacao {
  empresa: EmpresaExtrator;
  gravados: number;
  jaExistiam: number;
  substituidos: number;
  arquivos: number;
}

/**
 * Importa os arquivos lidos (os que têm erro ou nenhum lançamento ficam de fora).
 * - primeira: grava tudo;
 * - novas: grava só o que ainda não existe no lado (soNovos), arquivo sem nada novo não entra;
 * - sobrepor: apaga o que existe nas datas dos arquivos novos e grava tudo.
 * `ids` dá o id de cada arquivo novo (quem chama decide: relógio, contador…).
 */
export function importar(e: EmpresaExtrator, lado: Lado, lidos: ArquivoLido[], modo: ModoImportacao | 'primeira', agora: Date, ids: () => string): ResultadoImportacao {
  const bons = lidos.filter(l => !l.erro && l.lancamentos.length);
  let arquivos = e.arquivos.slice();
  let substituidos = 0;
  if (modo === 'sobrepor') {
    const faixas = bons.map(l => periodo(l.lancamentos)!);
    const dentro = (d: string) => faixas.some(f => d >= f.de && d <= f.ate);
    arquivos = arquivos
      .map(a => {
        if (a.lado !== lado) return a;
        const fica = a.lancamentos.filter(x => !dentro(x.data));
        substituidos += a.lancamentos.length - fica.length;
        return fica.length === a.lancamentos.length ? a : { ...a, lancamentos: fica };
      })
      .filter(a => a.lancamentos.length);
  }
  let base: Lancamento[] = modo === 'novas' ? arquivos.filter(a => a.lado === lado).flatMap(a => a.lancamentos) : [];
  let gravados = 0, jaExistiam = 0, novosArquivos = 0;
  for (const l of bons) {
    let lanc = l.lancamentos;
    if (modo === 'novas') {
      const nv = soNovos(base, lanc, lado === 'banco');
      jaExistiam += lanc.length - nv.length;
      base = base.concat(nv);
      lanc = nv;
    }
    if (!lanc.length) continue;
    const a: ArquivoImportado = { id: ids(), lado, nome: l.nome, importadoEm: agora.toISOString(), modo, lancamentos: lanc, leitor: VERSAO_DO_LEITOR, ...(l.saldoAnterior != null ? { saldoAnterior: l.saldoAnterior } : {}), ...(l.saldosDoDia?.length ? { saldosDoDia: l.saldosDoDia } : {}), ...(l.conferenciaPeloSaldo ? { conferenciaPeloSaldo: l.conferenciaPeloSaldo } : {}), ...(l.modeloDoBradesco ? { modeloDoBradesco: l.modeloDoBradesco } : {}), ...(l.semRendeFacil ? { semRendeFacil: true } : {}) };
    arquivos.push(...caberNoBanco(a));
    gravados += lanc.length;
    novosArquivos++;
  }
  const detalhe = bons.map(l => l.nome).join(', ') + ' · ' + gravados + ' gravado(s)' +
    (jaExistiam ? ' · ' + jaExistiam + ' já existiam' : '') + (substituidos ? ' · ' + substituidos + ' substituído(s)' : '') +
    (modo === 'novas' ? ' · apenas novas' : modo === 'sobrepor' ? ' · sobreposto' : '');
  const reg: RegistroAuditoria = { ts: agora.toISOString(), acao: lado === 'banco' ? 'Importou extrato' : 'Importou lançamentos do sistema', detalhe, tom: 'ok' };
  return { empresa: { ...e, arquivos, auditoria: [reg, ...e.auditoria] }, gravados, jaExistiam, substituidos, arquivos: novosArquivos };
}

/** o dia útil para onde o banco passa o lançamento deste dia; null = ele já é útil */
function diaUtilDepois(iso: string): string | null {
  if (ehDiaUtil(iso, 'federal')) return null;
  const [a, m, d] = iso.split('-').map(Number);
  let dia = iso;
  for (let n = 1; !ehDiaUtil(dia, 'federal'); n++) dia = new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
  return dia;
}
/** o dia no Nr. Doc da Caixa ("010917 DEPOSITO": o dia 01, às 09:17), quando o histórico traz */
const diaDoDocumento = (h: string): string | null => h.match(/^([0-3]\d)(?:[01]\d|2[0-3])[0-5]\d\b/)?.[1] ?? null;

/**
 * Os lançamentos do começo do mês seguinte que o extrato do mês seguinte traz com a data do próximo dia útil (28/12/2026, na 40: o
 * depósito na lotérica do domingo 01/03 vem em 01/03 no PDF de fevereiro da Caixa e em 02/03 no de março, e contava duas vezes).
 * Só com a prova: o dia não é útil; o saldo do fim do mês deste extrato é a abertura do outro; e o outro tem tudo o que este traz do mês
 * dele. Faltando alguma linha, o outro já perdeu o dia repetido para este, e a parecida é outro lançamento (medido em 28/12/2026, na 237:
 * dois Pix de R$ 750,00, um no dia 1º, segunda-feira, e outro no dia 2). Cada linha do outro vale por uma só.
 */
function repetidosNaViradaDoMes(a: ArquivoImportado, atuais: readonly Lancamento[], arqs: readonly ArquivoImportado[]): Set<Lancamento> {
  const saem = new Set<Lancamento>();
  const mes = a.lancamentos.reduce((m, l) => (l.data < m ? l.data : m), '9999').slice(0, 7);
  const fora = a.lancamentos.filter(l => l.data.slice(0, 7) > mes);
  if (a.modo === 'novas' || a.saldoAnterior == null || !fora.length) return saem;
  const fim = a.saldoAnterior + a.lancamentos.reduce((s, l) => s + (l.data.slice(0, 7) === mes ? l.valor : 0), 0);
  const seguinte = proximoMes(mes);
  const b = arqs.find(x => x !== a && x.modo !== 'novas' && x.saldoAnterior === fim && x.lancamentos.length > 0 && x.lancamentos.every(l => l.data.slice(0, 7) >= seguinte) && x.lancamentos.some(l => l.data.startsWith(seguinte)));
  if (!b) return saem;
  const livres = b.lancamentos.slice();
  const usar = (serve: (x: Lancamento) => boolean) => { const i = livres.findIndex(serve); if (i >= 0) livres.splice(i, 1); return i >= 0; };
  const soNeste = fora.filter(l => !usar(x => x.data === l.data && x.valor === l.valor));
  for (const l of soNeste) {
    const util = diaUtilDepois(l.data);
    const mesmoDia = (x: Lancamento) => { const d = diaDoDocumento(x.historico); return d == null || d === l.data.slice(8); };
    if (!util || b.lancamentos.some(x => x.data === l.data) || !usar(x => x.valor === l.valor && x.data === util && mesmoDia(x))) return new Set();
    if (atuais.includes(l)) saem.add(l);
  }
  return saem;
}

const proximoMes = (mes: string): string => {
  const [a, m] = mes.split('-').map(Number);
  return m === 12 ? (a + 1) + '-01' : a + '-' + String(m + 1).padStart(2, '0');
};

/** Os extratos do Drive lidos por um leitor mais velho (o PDF ou a imagem; o OFX e a planilha não mudam): para reler. */
export function extratosParaReler(e: EmpresaExtrator): ArquivoImportado[] {
  return e.arquivos.filter(a => a.lado === 'banco' && !!a.drive && (a.leitor ?? 1) < VERSAO_DO_LEITOR && /\.(pdf|jpe?g|png)$/i.test(a.drive.nome || a.nome));
}

/**
 * O mesmo lançamento guardado em dois extratos do mesmo banco (Vitor, 26/10/2026: o Stone da 183 tinha os de 31/01 no PDF
 * de janeiro e no de fevereiro — o de cada mês leva a página da virada — e "Aparece duas vezes no extrato"; no PDF, uma
 * vez só). Dia a dia: o dia fica com o arquivo que tem mais lançamentos nele (no empate, o importado primeiro); dos outros
 * saem os lançamentos daquele dia que ele também tem (mesma data e valor, contando as repetições: o rendimento de R$ 0,01
 * que o dia tem quatro vezes continua quatro). Rodar de novo não tira mais nada.
 * `bancoDe`: o banco de cada arquivo (bancoDoArquivo). Devolve quantos saíram (0 = nada a fazer).
 */
export function tirarSobreposicaoDosExtratos(e: EmpresaExtrator, bancoDe: (a: ArquivoImportado) => string, agora: Date): { empresa: EmpresaExtrator; tirados: number } {
  const porBanco = new Map<string, ArquivoImportado[]>();
  // o importado com "Importar apenas novas" já saiu sem o que os outros tinham (mesma data e valor, contando as repetições): o
  // que ficou nele é a mais de verdade, e não a página repetida (Vitor, 09/12/2026, na 49: os dois Pix de R$ 30,00 do mesmo
  // dia, um no PDF de abril e o outro só no de maio, perdiam um)
  for (const a of e.arquivos) if (a.lado === 'banco' && a.modo !== 'novas') porBanco.set(bancoDe(a), [...(porBanco.get(bancoDe(a)) || []), a]);
  const novos = new Map<string, Lancamento[]>();
  let tirados = 0;
  for (const arqs of porBanco.values()) {
    if (arqs.length < 2) continue;
    // os arquivos de cada dia
    const dias = new Map<string, ArquivoImportado[]>();
    for (const a of arqs) for (const d of new Set(a.lancamentos.map(l => l.data))) dias.set(d, [...(dias.get(d) || []), a]);
    // o que sai de cada arquivo: 'arquivo' → os índices
    const sai = new Map<string, Set<number>>();
    for (const [d, doDia] of dias) {
      if (doDia.length < 2) continue;
      const qtd = (a: ArquivoImportado) => a.lancamentos.filter(l => l.data === d).length;
      const fica = doDia.reduce((m, a) => (qtd(a) > qtd(m) ? a : m));
      const tem = new Map<number, number>();
      for (const l of fica.lancamentos) if (l.data === d) tem.set(l.valor, (tem.get(l.valor) || 0) + 1);
      for (const a of doDia) {
        if (a === fica) continue;
        const resta = new Map(tem);
        a.lancamentos.forEach((l, i) => {
          if (l.data !== d || !(resta.get(l.valor) || 0)) return;
          resta.set(l.valor, (resta.get(l.valor) || 0) - 1);
          sai.set(a.id, (sai.get(a.id) || new Set()).add(i));
        });
      }
    }
    for (const a of arqs) {
      const s = sai.get(a.id);
      if (!s?.size) continue;
      novos.set(a.id, a.lancamentos.filter((_, i) => !s.has(i)));
      tirados += s.size;
    }
  }
  // o importado com "Importar apenas novas" que repete, igualzinho, um lançamento de outro extrato do mesmo banco (a mesma
  // data, o mesmo valor e o mesmo histórico com a hora, como o Pix do InfinitePay): é o mesmo, e sai dele (Vitor, 09/12/2026,
  // na 49: o mesmo PDF com "apenas novas" duas vezes deixou dez Pix de 31/03 e 01/05 "duas vezes no extrato"). Só com a hora
  // no histórico: sem ela, dois iguais no mesmo dia podem ser dois de verdade
  const comHora = (l: Lancamento) => /\b\d{1,2}:\d{2}\b/.test(l.historico);
  const doBanco = new Map<string, ArquivoImportado[]>();
  for (const a of e.arquivos) if (a.lado === 'banco') doBanco.set(bancoDe(a), [...(doBanco.get(bancoDe(a)) || []), a]);
  for (const arqs of doBanco.values()) {
    const vistos = new Map<string, number>();
    const ordem = arqs.slice().sort((a, b) => (a.modo === 'novas' ? 1 : 0) - (b.modo === 'novas' ? 1 : 0) || (a.importadoEm || '').localeCompare(b.importadoEm || ''));
    for (const a of ordem) {
      const atuais = novos.get(a.id) || a.lancamentos;
      if (a.modo !== 'novas') { for (const l of atuais) if (comHora(l)) vistos.set(chaveComHistorico(l), (vistos.get(chaveComHistorico(l)) || 0) + 1); continue; }
      // cada um que já está nos outros cancela um deste (e continua lá: o próximo "apenas novas" também não repete)
      const resta = new Map(vistos);
      const fica = atuais.filter(l => {
        if (!comHora(l)) return true;
        const k = chaveComHistorico(l), n = resta.get(k) || 0;
        if (n) { resta.set(k, n - 1); return false; }
        return true;
      });
      for (const l of fica) if (comHora(l)) vistos.set(chaveComHistorico(l), (vistos.get(chaveComHistorico(l)) || 0) + 1);
      if (fica.length !== atuais.length) { novos.set(a.id, fica); tirados += atuais.length - fica.length; }
    }
  }
  // o lançamento do BB "Consultas" que foi pela Dt. movimento e que outro extrato do mesmo banco já traz na Dt. balancete
  // dele, com o mesmo valor: é o mesmo, do mês do balancete (Vitor, 27/10/2026: a devolução de juros de 30/04 que o PDF de
  // abril traz em 30/04 e o de maio, pela Dt. movimento, em 04/05 — "é do mês 04, também não entra")
  // (também no importado com "apenas novas", que os de cima pulam; e cada linha do outro extrato vale por uma só: 28/12/2026)
  for (const arqs of doBanco.values()) {
    const usados = new Set<Lancamento>();
    for (const a of arqs) {
      const atuais = novos.get(a.id) || a.lancamentos;
      const fica = atuais.filter(l => {
        if (!l.balancete || l.balancete.slice(0, 7) === l.data.slice(0, 7)) return true;
        for (const b of arqs) {
          if (b === a) continue;
          const m = (novos.get(b.id) || b.lancamentos).find(x => !usados.has(x) && x.data === l.balancete && x.valor === l.valor && !x.balancete && (!x.movimento || x.movimento === l.data));
          if (m) { usados.add(m); return false; }
        }
        return true;
      });
      if (fica.length !== atuais.length) { novos.set(a.id, fica); tirados += atuais.length - fica.length; }
    }
  }
  for (const arqs of doBanco.values()) for (const a of arqs) {
    const atuais = novos.get(a.id) || a.lancamentos;
    const saem = repetidosNaViradaDoMes(a, atuais, arqs);
    if (saem.size) { novos.set(a.id, atuais.filter(l => !saem.has(l))); tirados += saem.size; }
  }
  if (!tirados) return { empresa: e, tirados: 0 };
  const arquivos = e.arquivos.map(a => (novos.has(a.id) ? { ...a, lancamentos: novos.get(a.id) as Lancamento[] } : a)).filter(a => a.lancamentos.length);
  const reg: RegistroAuditoria = { ts: agora.toISOString(), acao: 'Tirou lançamentos repetidos entre extratos', detalhe: tirados + ' lançamento(s) que estavam em dois extratos do mesmo banco (a página da virada do mês)', tom: 'ok' };
  return { empresa: { ...e, arquivos, auditoria: [reg, ...e.auditoria] }, tirados };
}

/**
 * Os extratos importados do computador (ou do e-mail) lidos por um leitor mais velho (Vitor, 26/10/2026: o Stone da 183
 * continuava com o sinal errado depois do leitor novo): o arquivo não fica guardado, então quem relê busca o PDF do mês
 * no Drive (useDriveDaLinha) e só troca quando ele cobre todos os meses do importado.
 */
export function extratosParaRelerPeloDrive(e: EmpresaExtrator): ArquivoImportado[] {
  return e.arquivos.filter(a => a.lado === 'banco' && !a.drive && (a.leitor ?? 1) < VERSAO_DO_LEITOR && a.lancamentos.length > 0 && /\.(pdf|jpe?g|png)$/i.test(a.nome));
}

/**
 * A leitura nova cobre os meses do arquivo? (senão, trocar perderia um mês) O mês com 1 ou 2 lançamentos pode faltar: é o
 * erro do leitor velho que a leitura nova conserta (o "27/07/2026" do cabeçalho do Sicoob do SISBR que virava lançamento
 * com o saldo anterior); os meses com 3 ou mais têm de estar todos. O mês depois da importação não aconteceu (o OCR leu
 * 2026 como 2028): não precisa estar na leitura nova, é justamente o que ela conserta.
 */
/**
 * O PDF lido é de outra conta (28/12/2026, na 174: o setembro da conta do BB guardado, e o Drive achava o "09-2026.pdf" da outra
 * conta do BB da empresa, que não diz o número no nome; o olhinho abria ele, e a releitura parava nele)? Quase nenhum lançamento do
 * mesmo dia e valor dos guardados (no PDF de menos de 10, nenhum). O de pouquíssimos ou com o ano errado não dá para dizer.
 */
export function pareceDeOutraConta(lancamentos: readonly Lancamento[], importadoEm: string | undefined, lido: ArquivoLido): boolean {
  if (lido.erro || lido.lancamentos.length < 3) return false;
  const meses = new Set(lido.lancamentos.map(l => l.data.slice(0, 7)));
  const guardados = lancamentos.filter(l => meses.has(l.data.slice(0, 7)) && !(importadoEm && l.data.slice(0, 7) > importadoEm.slice(0, 7)));
  if (guardados.length < 10) return false;
  const lidos = new Set(lido.lancamentos.map(l => l.data + '|' + Math.abs(l.valor)));
  const iguais = guardados.filter(l => lidos.has(l.data + '|' + Math.abs(l.valor))).length;
  return lido.lancamentos.length < 10 ? iguais === 0 : iguais < guardados.length * 0.1;
}

export function leituraCobreOArquivo(a: ArquivoImportado, lido: ArquivoLido): boolean {
  if (lido.erro || !lido.lancamentos.length || perderiaAsAplicacoes(a, lido) || pareceDeOutraConta(a.lancamentos, a.importadoEm, lido)) return false;
  const lidos = new Set(lido.lancamentos.map(l => l.data.slice(0, 7)));
  const porMes = new Map<string, number>();
  for (const l of a.lancamentos) if (!mesImpossivel(a, l.data.slice(0, 7))) porMes.set(l.data.slice(0, 7), (porMes.get(l.data.slice(0, 7)) || 0) + 1);
  if (!porMes.size) return true;
  return [...porMes].every(([m, n]) => n < 3 || lidos.has(m)) && [...porMes.keys()].some(m => lidos.has(m)) && !perdeDias(a, lido);
}

/**
 * A leitura nova tem menos lançamentos e deixa de fora dias inteiros que a guardada tinha (3 ou mais lançamentos no dia)? Então
 * o PDF do Drive é outro, menor (Vitor, 09/12/2026, na 49: o "04-2026.pdf" do InfinitePay do Drive só ia até 16/04, e o completo
 * estava ao lado como "04-2026 (1).pdf"; a releitura trocou os 1.075 lançamentos de abril por 529 e a segunda quinzena sumiu).
 */
function perdeDias(a: ArquivoImportado, lido: ArquivoLido): boolean {
  if (lido.lancamentos.length >= a.lancamentos.length) return false;
  const lidos = new Set(lido.lancamentos.map(l => l.data));
  const porDia = new Map<string, number>();
  for (const l of a.lancamentos) if (!mesImpossivel(a, l.data.slice(0, 7))) porDia.set(l.data, (porDia.get(l.data) || 0) + 1);
  return [...porDia].some(([d, n]) => n >= 3 && !lidos.has(d));
}

/** O mês depois do mês em que o arquivo foi importado: o extrato não podia ter esse movimento (o ano foi lido errado). */
function mesImpossivel(a: ArquivoImportado, mes: string): boolean {
  return !!a.importadoEm && mes > a.importadoEm.slice(0, 7);
}

/**
 * A releitura automática apagaria lançamentos bons? Sim, quando a leitura nova traz lançamentos mas não cobre os meses do
 * arquivo. A leitura sem lançamentos não troca nada (o relerExtrato só marca a versão), e o arquivo que estava vazio pode
 * receber o que o leitor novo achar; a fatura do cartão continua saindo inteira.
 */
export function releituraPerderiaMes(a: ArquivoImportado, lido: ArquivoLido): boolean {
  if (lido.faturaDeCartao || lido.erro || !lido.lancamentos.length || !a.lancamentos.length) return false;
  return !leituraCobreOArquivo(a, lido) && !leituraAcertaOAno(a, lido);
}

/**
 * A leitura guardada errou o ano e nunca teve o mês do nome do arquivo, e a nova é toda desse mês? Então a nova é a certa
 * (Vitor, 08/12/2026, na 49: o "01-2026.pdf" do Bradesco estava guardado com 12/2025, 12/2027 e 01/2028; a trava de não perder
 * o 12/2025 segurava a leitura boa, e o janeiro aparecia sem extrato).
 */
function leituraAcertaOAno(a: ArquivoImportado, lido: ArquivoLido): boolean {
  const mes = lido.lancamentos[0]?.data.slice(0, 7);
  const guardados = a.lancamentos.map(l => l.data.slice(0, 7));
  return !!mes && lido.lancamentos.every(l => l.data.startsWith(mes)) && falaDaCompetencia(semNumeroDaCopia(a.nome || ''), mes)
    && !guardados.includes(mes) && guardados.some(m => mesImpossivel(a, m));
}

/**
 * A releitura automática trocaria uma leitura que fechava com o saldo do banco por outra que não fecha? Então fica a de antes:
 * a correção feita para o extrato de uma empresa não pode estragar o de outra (10/11/2026).
 * Nem o consolidado do Bradesco pelo simples: o PDF do mês no Drive pode ser o simples, e as aplicações e os resgates do Invest
 * Fácil sumiam (28/12/2026, na 49: 170 lançamentos guardados, 131 no PDF do Drive).
 */
export function releituraPioraOSaldo(a: ArquivoImportado, lido: ArquivoLido): boolean {
  if (a.modeloDoBradesco === 'consolidado' && lido.modeloDoBradesco === 'simples') return true;
  const antes = a.conferenciaPeloSaldo, depois = lido.conferenciaPeloSaldo;
  if (!depois || depois.naoFecham === 0) return false;
  if (antes) return antes.naoFecham === 0;
  // o guardado de antes da conferência: os lançamentos dele dão o saldo impresso onde a leitura nova não fecha (28/12/2026, na 289: o
  // Nubank escaneado, em que o OCR de agora perdia um Pix)
  const abertura = a.saldoAnterior;
  return abertura != null && depois.exemplos.length > 0
    && depois.exemplos.every(x => a.lancamentos.reduce((s, l) => s + (l.data <= x.data ? l.valor : 0), abertura) === x.impresso);
}

/**
 * O mês do Bradesco só com o extrato simples (sem as aplicações e os resgates do Invest Fácil): a célula fica laranja, para pedir
 * o consolidado (Vitor, 09/12/2026). Com o consolidado também no mês, não.
 */
export function semOConsolidadoNoMes(arquivos: readonly ArquivoImportado[], mes: string): boolean {
  const doMes = arquivos.filter(a => a.lado === 'banco' && a.lancamentos.some(l => l.data.startsWith(mes)));
  return doMes.some(a => a.modeloDoBradesco === 'simples') && !doMes.some(a => a.modeloDoBradesco === 'consolidado');
}

const RE_BB_RENDE_FACIL = /\bbb rende f[aá]cil/i;
/** O arquivo guardado que traz as linhas do Rende Fácil do BB. */
const temRendeFacil = (a: Pick<ArquivoImportado, 'lancamentos'>) => a.lancamentos.some(l => RE_BB_RENDE_FACIL.test(l.historico));

/**
 * O mês só com extrato que não lista as aplicações da conta: o Bradesco simples (Invest Fácil) ou o mensal do BB (Rende Fácil;
 * 28/12/2026, na 174). null = completo. A célula fica laranja e a dica diz qual extrato puxar.
 */
export function extratoSemAplicacoesNoMes(arquivos: readonly ArquivoImportado[], mes: string): 'bradesco' | 'bb' | null {
  if (semOConsolidadoNoMes(arquivos, mes)) return 'bradesco';
  const doMes = arquivos.filter(a => a.lado === 'banco' && a.lancamentos.some(l => l.data.startsWith(mes)));
  return doMes.some(a => a.semRendeFacil) && !doMes.some(temRendeFacil) ? 'bb' : null;
}

/** A leitura é a do extrato sem as aplicações, e o guardado as tem? Então ela não serve no lugar dele. */
function perderiaAsAplicacoes(a: ArquivoImportado, lido: ArquivoLido): boolean {
  return (!!lido.semRendeFacil && temRendeFacil(a)) || (lido.modeloDoBradesco === 'simples' && a.modeloDoBradesco === 'consolidado');
}

/** Dos PDFs do mesmo mês, os que listam as aplicações (quando algum lista). */
export function osCompletos<T>(arquivos: readonly T[], lidoDe: (a: T) => Pick<ArquivoLido, 'semRendeFacil' | 'modeloDoBradesco'>): T[] {
  const completos = arquivos.filter(a => { const l = lidoDe(a); return !l.semRendeFacil && l.modeloDoBradesco !== 'simples'; });
  return completos.length ? completos : arquivos.slice();
}

/** O modelo do extrato da leitura nova (o Bradesco consolidado ou simples; o BB sem o Rende Fácil), no arquivo guardado. */
function comOModelo(a: ArquivoImportado, lido: ArquivoLido): ArquivoImportado {
  if (lido.modeloDoBradesco) a.modeloDoBradesco = lido.modeloDoBradesco;
  else delete a.modeloDoBradesco;
  if (lido.semRendeFacil) a.semRendeFacil = true;
  else delete a.semRendeFacil;
  return a;
}

/**
 * Troca os lançamentos do arquivo pelos da leitura nova (o mesmo arquivo, os mesmos meses dele; o que outro arquivo do
 * lado já tem não entra de novo) e marca a versão do leitor. Fica no histórico. Sem lançamentos na leitura nova, só marca.
 * Com mês impossível (o OCR leu 2026 como 2028; na 571, pedaços de 2028-01, 2068-02, 2086-01), "os meses dele" não servem
 * para filtrar — o certo está justamente fora deles: fica tudo o que a leitura nova trouxe. O pedaço só com mês impossível
 * cujo movimento outro extrato já tem sai (senão ficava para sempre, com o leitor novo marcado).
 */
export function relerExtrato(e: EmpresaExtrator, arquivoId: string, lido: ArquivoLido, agora: Date): EmpresaExtrator {
  const a = e.arquivos.find(x => x.id === arquivoId);
  if (!a) return e;
  // a fatura do cartão que entrou como extrato (Vitor, 09/11/2026, na 474) sai inteira: o mês volta a faltar e o Drive traz o extrato
  if (lido.faturaDeCartao || lido.naoEExtrato) {
    const tirou: RegistroAuditoria = { ts: agora.toISOString(), acao: lido.faturaDeCartao ? 'Tirou a fatura do cartão' : 'Tirou o que não era extrato', detalhe: a.nome + ' · ' + a.lancamentos.length + ' lançamento(s): ' + (lido.erro || 'não era o extrato'), tom: 'bad' };
    return { ...e, arquivos: e.arquivos.filter(x => x.id !== arquivoId), auditoria: [tirou, ...e.auditoria] };
  }
  const meses = new Set(a.lancamentos.map(l => l.data.slice(0, 7)));
  const outros = e.arquivos.filter(x => x.id !== arquivoId && x.lado === a.lado && (x.banco || '') === (a.banco || '')).flatMap(x => x.lancamentos);
  const anoErrado = [...meses].some(m => mesImpossivel(a, m));
  const doArquivo = (d: { data: string }) => anoErrado || !meses.size || meses.has(d.data.slice(0, 7));
  // com o ano errado, a mesma data e o mesmo valor bastam: o outro extrato leu o mesmo movimento, com outro histórico. O importado com
  // "apenas novas" também: o leitor novo muda o histórico, e o que ele não tinha guardado entrava de novo (28/12/2026)
  const lidosDoArquivo = lido.erro ? [] : lido.lancamentos.filter(doArquivo);
  const novos = lido.erro ? [] : soNovos(outros, lidosDoArquivo, (anoErrado || a.modo === 'novas') && a.lado === 'banco');
  // o pedaço com o ano errado cujo movimento quase todo já está em outro extrato do banco (o mesmo mês em PDF com texto; o Volponi
  // de janeiro e fevereiro): o que sobra é o que o OCR leu com outro dia ou outro valor, e não movimento novo. Cada um desses deixa
  // um lançamento do outro extrato sem par; sem par nenhum, o que sobra é movimento que só este arquivo tem, e ele fica
  const repetidos = lidosDoArquivo.length - novos.length;
  const mesesLidos = new Set(lidosDoArquivo.map(l => l.data.slice(0, 7)));
  const semPar = outros.filter(o => mesesLidos.has(o.data.slice(0, 7))).length - repetidos;
  const quaseTudoRepetido = novos.length > 0 && repetidos >= novos.length * 2 && novos.length <= semPar;
  if ((!novos.length || quaseTudoRepetido) && !lido.erro && lido.lancamentos.length && meses.size && [...meses].every(m => mesImpossivel(a, m))) {
    const saiu: RegistroAuditoria = { ts: agora.toISOString(), acao: 'Releu o extrato', detalhe: a.nome + ' · ' + a.lancamentos.length + ' lançamento(s) com o ano errado: o movimento já está em outro extrato', tom: 'ok' };
    return { ...e, arquivos: e.arquivos.filter(x => x.id !== arquivoId), auditoria: [saiu, ...e.auditoria] };
  }
  if (!novos.length) return { ...e, arquivos: e.arquivos.map(x => (x.id === arquivoId ? comOModelo({ ...x, leitor: VERSAO_DO_LEITOR }, lido) : x)) };
  // o pedaço de um arquivo cortado por mês (excluirMesesDoArquivo): o saldo anterior é o do PDF mais os meses de antes dele
  const primeiro = anoErrado ? undefined : [...meses].sort()[0];
  const antes = primeiro ? lido.lancamentos.filter(l => l.data < primeiro).reduce((t, l) => t + l.valor, 0) : 0;
  const saldosDoDia = lido.saldosDoDia?.filter(doArquivo);
  const novo: ArquivoImportado = {
    ...a, lancamentos: novos, leitor: VERSAO_DO_LEITOR,
    ...(lido.saldoAnterior != null ? { saldoAnterior: lido.saldoAnterior + antes } : {}), ...(saldosDoDia?.length ? { saldosDoDia } : {}),
  };
  // a conferência pelo saldo é a da leitura nova (a de antes não vale mais)
  if (lido.conferenciaPeloSaldo) novo.conferenciaPeloSaldo = lido.conferenciaPeloSaldo;
  else delete novo.conferenciaPeloSaldo;
  comOModelo(novo, lido);
  const reg: RegistroAuditoria = { ts: agora.toISOString(), acao: 'Releu o extrato', detalhe: a.nome + ' · ' + a.lancamentos.length + ' → ' + novos.length + ' lançamento(s), com o leitor novo', tom: 'ok' };
  return { ...e, arquivos: e.arquivos.map(x => (x.id === arquivoId ? novo : x)), auditoria: [reg, ...e.auditoria] };
}

export function excluirArquivo(e: EmpresaExtrator, id: string, agora: Date): EmpresaExtrator {
  const a = e.arquivos.find(x => x.id === id);
  if (!a) return e;
  const reg: RegistroAuditoria = {
    ts: agora.toISOString(), acao: 'Excluiu arquivo', tom: 'bad',
    detalhe: (a.lado === 'banco' ? 'Extrato: ' : 'Sistema: ') + a.nome + ' · ' + a.lancamentos.length + ' lançamento(s)',
  };
  return { ...e, arquivos: e.arquivos.filter(x => x.id !== id), auditoria: [reg, ...e.auditoria] };
}

/**
 * O arquivo cortado em um por mês (como o PDF que sobe para o Drive), cada um com o saldo anterior dele (o do arquivo mais
 * os lançamentos dos meses de antes) e os saldos do dia dele. O de um mês só volta como está.
 */
export function pedacosPorMes(a: ArquivoImportado): ArquivoImportado[] {
  const meses = [...new Set(a.lancamentos.map(l => l.data.slice(0, 7)))].sort();
  if (meses.length <= 1) return [a];
  return meses.map(m => {
    const lancamentos = a.lancamentos.filter(l => l.data.startsWith(m));
    const antes = a.lancamentos.filter(l => l.data < m).reduce((t, l) => t + l.valor, 0);
    const saldosDoDia = a.saldosDoDia?.filter(s => s.data.startsWith(m));
    return {
      ...a, id: a.id + '|' + m, lancamentos,
      ...(a.saldoAnterior != null ? { saldoAnterior: a.saldoAnterior + antes } : {}),
      ...(a.saldosDoDia ? { saldosDoDia: saldosDoDia || [] } : {}),
    };
  });
}

/**
 * O tamanho de um arquivo importado no banco não pode passar de 1 MB (o limite do documento do Firestore): o razão grande
 * (Vitor, 26/10/2026: o do BB da 237, 6.891 lançamentos, 1,2 MB) não gravava — a tela mostrava, e ele sumia depois de
 * uns minutos ou ao trocar de aba. Acima disto, o arquivo é guardado cortado por mês; o mês que ainda passa (30/10/2026:
 * o de um posto com milhares de lançamentos no mês) é cortado em dias seguidos, cada pedaço com o saldo anterior dele.
 */
export const TAMANHO_PARA_CORTAR = 700_000;
/** O tamanho no banco: os bytes do JSON em UTF-8 (o acento conta 2). */
export const bytesNoBanco = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
const tamanho = (a: ArquivoImportado) => bytesNoBanco(a);

/**
 * O pedaço de um mês ainda grande demais, cortado em dias seguidos que caibam (os lançamentos de cada dia na ordem do
 * arquivo; o dia sozinho grande demais, em partes). Cada pedaço leva o saldo anterior dele (o do mês mais os lançamentos
 * dos pedaços de antes) e os saldos dos dias dele. O que cabe volta como está.
 */
function cortarPorDias(p: ArquivoImportado): ArquivoImportado[] {
  if (tamanho(p) <= TAMANHO_PARA_CORTAR) return [p];
  const fixo = tamanho({ ...p, lancamentos: [] });
  const cabe = Math.max(1, TAMANHO_PARA_CORTAR - fixo);
  const peso = (l: Lancamento) => bytesNoBanco(l) + 1;
  // os blocos: um por dia; o dia que sozinho não cabe, em partes
  const blocos: Lancamento[][] = [];
  for (const dia of [...new Set(p.lancamentos.map(l => l.data))].sort()) {
    let bloco: Lancamento[] = [], soma = 0;
    for (const l of p.lancamentos.filter(x => x.data === dia)) {
      if (bloco.length && soma + peso(l) > cabe) { blocos.push(bloco); bloco = []; soma = 0; }
      bloco.push(l); soma += peso(l);
    }
    if (bloco.length) blocos.push(bloco);
  }
  // os pedaços: os blocos seguidos enquanto cabem
  const grupos: Lancamento[][] = [];
  let atual: Lancamento[] = [], soma = 0;
  for (const b of blocos) {
    const pb = b.reduce((t, l) => t + peso(l), 0);
    if (atual.length && soma + pb > cabe) { grupos.push(atual); atual = []; soma = 0; }
    atual = atual.concat(b); soma += pb;
  }
  if (atual.length) grupos.push(atual);
  // o saldo do dia vai no último pedaço que tem o dia
  const ultimoDoDia = new Map<string, number>();
  grupos.forEach((g, k) => { for (const l of g) ultimoDoDia.set(l.data, k); });
  let antes = 0;
  return grupos.map((lancamentos, k) => {
    const saldosDoDia = p.saldosDoDia?.filter(s => ultimoDoDia.get(s.data) === k);
    const pedaco: ArquivoImportado = {
      ...p, id: p.id + '|' + (k + 1), lancamentos,
      ...(p.saldoAnterior != null ? { saldoAnterior: p.saldoAnterior + antes } : {}),
      ...(p.saldosDoDia ? { saldosDoDia: saldosDoDia || [] } : {}),
    };
    antes += lancamentos.reduce((t, l) => t + l.valor, 0);
    return pedaco;
  });
}

/**
 * O arquivo, ou os pedaços dele quando ele é grande demais para um documento do banco: por mês e, o mês que ainda não
 * cabe, em dias seguidos (cortarPorDias). Cada pedaço fica abaixo de TAMANHO_PARA_CORTAR.
 */
export function caberNoBanco(a: ArquivoImportado): ArquivoImportado[] {
  return tamanho(a) > TAMANHO_PARA_CORTAR ? pedacosPorMes(a).flatMap(cortarPorDias) : [a];
}

/**
 * Tira só os meses escolhidos do arquivo, no extrato e no razão (Vitor, 21/10/2026: "tem vezes que o cliente manda os
 * extratos quebrados… deixa eu conseguir excluir apenas o mês que selecionei, ao invés de excluir tudo"). O arquivo de
 * vários meses é cortado em um por mês (como o PDF que sobe para o Drive), cada um com o saldo anterior dele (o do arquivo
 * mais os lançamentos dos meses de antes) e os saldos do dia dele; os meses escolhidos saem. Sem mês que fique, sai tudo.
 */
export function excluirMesesDoArquivo(e: EmpresaExtrator, id: string, meses: readonly string[], agora: Date): EmpresaExtrator {
  const a = e.arquivos.find(x => x.id === id);
  if (!a) return e;
  const tirar = new Set(meses);
  const doArquivo = [...new Set(a.lancamentos.map(l => l.data.slice(0, 7)))].sort();
  const ficam = doArquivo.filter(m => !tirar.has(m));
  if (!ficam.length) return excluirArquivo(e, id, agora);
  const saem = doArquivo.filter(m => tirar.has(m));
  if (!saem.length) return e;
  const pedacos = pedacosPorMes(a).filter(x => ficam.includes(x.lancamentos[0].data.slice(0, 7)));
  const rot = (m: string) => m.slice(5) + '/' + m.slice(0, 4);
  const qtd = a.lancamentos.filter(l => tirar.has(l.data.slice(0, 7))).length;
  const reg: RegistroAuditoria = {
    ts: agora.toISOString(), acao: 'Excluiu o mês do arquivo', tom: 'bad',
    detalhe: (a.lado === 'banco' ? 'Extrato: ' : 'Sistema: ') + a.nome + ' · ' + saem.map(rot).join(', ') + ' · ' + qtd + ' lançamento(s); ficam ' + ficam.map(rot).join(', '),
  };
  const i = e.arquivos.findIndex(x => x.id === id);
  return { ...e, arquivos: [...e.arquivos.slice(0, i), ...pedacos, ...e.arquivos.slice(i + 1)], auditoria: [reg, ...e.auditoria] };
}

/** Auditoria, mais novo primeiro. */
export function linhasAuditoria(e: EmpresaExtrator): RegistroAuditoria[] {
  return e.auditoria.slice().sort((a, b) => b.ts.localeCompare(a.ts));
}
