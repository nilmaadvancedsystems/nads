// ViewModel dos comprovantes do Lançatudo (18/11/2026: "quero a opção de adicionar comprovantes, não só extratos"; "com os
// comprovantes tem como saber o cliente e afins, de maneira mais fácil; ele também precisa puxar os comprovantes do drive").
// Do computador (PDF ou imagem) ou da pasta COMPROVANTES do mês no Drive (a mesma do Extrator: EXTRATOS/<ano>/<mês>/
// COMPROVANTES/<BANCO>): cada arquivo é lido aqui (o texto do PDF; o escaneado e a imagem, pelo OCR) e só a data, o valor, o
// favorecido e o CPF/CNPJ vão para o banco. O do Drive abre de novo pelo link do robô; o do computador, só nesta aba.
import { creditor as cr, extrator as x, lancatudo as lt } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ocrQueAvisa } from '../../../../comum/ocr';
import { driveDoExtrator } from '../../etapas/extrator/dados/fonte';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

x.definirWorkerDoPdf(workerDoPdf);

type Vm = ReturnType<typeof useRegistroDoLancatudo>;

const ACEITAR = ['.pdf', '.png', '.jpg', '.jpeg'];
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const letras = (ps: x.ItemDeTexto[][]) => ps.reduce((s, p) => s + p.reduce((t, i) => t + i.texto.length, 0), 0);
/**
 * "Novembro de 2026", como o resto da tela (17/12/2026: o text-transform capitalize da janela do Drive dava "Agosto De 2026";
 * agora só a primeira letra é maiúscula, aqui, e o CSS não mexe).
 */
export const rotuloDoMes = (c: string) => {
  const t = new Date(c + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/**
 * As páginas do arquivo: o texto do PDF; o PDF escaneado e a imagem, pelo OCR. 17/12/2026: o OCR do comprovante lê a imagem sem o
 * preto e branco de limite 175 do extrato (o BB escaneado tem o texto cinza claro, e o 175 o apagava; ver LimiteDoPreto).
 */
async function paginasDoArquivo(nome: string, bytes: Uint8Array): Promise<x.ItemDeTexto[][]> {
  if (/\.(png|jpe?g)$/i.test(nome)) return ocrQueAvisa(bytes, 'imagem', 'nenhum');
  const paginas = await x.itensDoPdf(bytes);
  if (letras(paginas) >= 30) return paginas;
  return ocrQueAvisa(bytes, 'pdf', 'nenhum');
}

/**
 * Por que o texto não deu comprovante (17/12/2026: o Pix rejeitado e o não efetuado agora são recusados pelo leitor, e "Não achei
 * o valor" confundia quem via o valor no papel).
 */
export function porQueNaoLeu(texto: string): string {
  const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/\b(pix|ted|doc|transferencia|pagamento|transacao|operacao) (rejeitad[oa]|recusad[oa]|nao efetuad[oa]|nao efetivad[oa]|nao realizad[oa])\b|\brejeitad[oa] pelo psp\b/.test(t)) return 'Pagamento rejeitado ou não efetuado: não saiu dinheiro, então não é comprovante.';
  // 18/12/2026: o extrato do BB na pasta de comprovantes dizia "não achei o valor", e o arquivo tinha 90 valores
  if (lt.pareceExtrato(texto)) return 'Isto parece o extrato do banco, não um comprovante: coloque em Extratos.';
  return 'Não achei o valor neste arquivo (é um comprovante?).';
}

/**
 * As páginas de um PDF de vários que parecem comprovante e não foram lidas (28/12/2026: sumiam sem aviso). Só a que tem
 * palavra de pagamento e um valor com cara de dinheiro; verso, termos e página em branco não avisam.
 */
export function paginasNaoLidas(textos: readonly string[], lidas: ReadonlySet<number>): { pagina: number; erro: string }[] {
  return textos.flatMap((texto, i) => {
    const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (lidas.has(i) || !/comprovante|\bpix\b|transferencia|pagamento|\bted\b|boleto/.test(t) || !/(r\$|\bvalor\b)[^\d\n]{0,25}\d[\do.]*,[\do]{2}/.test(t)) return [];
    const porque = porQueNaoLeu(texto);
    return [{ pagina: i + 1, erro: 'Página ' + (i + 1) + ' não foi lida: ' + (porque.startsWith('Não achei o valor') ? 'não achei o valor. Confira o papel e importe de novo.' : porque) }];
  });
}

/**
 * Os comprovantes de fora do mês aberto (17/12/2026, o laboratório: 36 PDFs de janeiro e fevereiro entraram em março sem aviso,
 * e a tela só dizia "36 sem linha no extrato"). Só avisa: o casamento aceita até 3 dias de distância, então os do começo e do
 * fim da folga ficam de fora do aviso. Agrupa por arquivo, com as datas.
 */
// 18/12/2026: a folga passou para o core (lt.dentroDaFolga), que o comprovante de outro mês ou banco também usa
export const FOLGA_DO_MES_EM_DIAS = lt.FOLGA_DO_MES_EM_DIAS;
export function foraDoMes(cs: readonly Pick<lt.ComprovanteDoLancatudo, 'nome' | 'data'>[], competencia: string): { nome: string; quantos: number; de: string; ate: string }[] {
  const [a, m] = competencia.split('-').map(Number);
  if (!a || !m) return [];
  const porArquivo = new Map<string, { nome: string; quantos: number; de: string; ate: string }>();
  for (const c of cs) {
    if (lt.dentroDaFolga(c.data, competencia)) continue; // sem data lida: nada a dizer
    const g = porArquivo.get(c.nome);
    if (g) { g.quantos++; if (c.data < g.de) g.de = c.data; if (c.data > g.ate) g.ate = c.data; } else porArquivo.set(c.nome, { nome: c.nome, quantos: 1, de: c.data, ate: c.data });
  }
  return [...porArquivo.values()];
}
const dataBR = (d: string) => d.split('-').reverse().join('/');
const avisoDeForaDoMes = (g: { quantos: number; de: string; ate: string }, competencia: string) =>
  (g.quantos === 1 ? '1 comprovante é' : g.quantos + ' comprovantes são') + ' de fora de ' + rotuloDoMes(competencia).toLowerCase() + ' (' + (g.de === g.ate ? dataBR(g.de) : dataBR(g.de) + ' a ' + dataBR(g.ate)) + '): foram salvos aqui; na lista, o levar os põe no mês certo quando o extrato de lá já chegou.';

export interface ResumoDaLeitura { lidos: number; jaEstavam: number; erros: { nome: string; erro: string }[] }

// 17/12/2026: a lista do Drive vinha "(1), (10), (11)… (2)"; os números contam como números
const COLLATOR = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
export const porNomeNatural = (a: { nome: string }, b: { nome: string }) => COLLATOR.compare(a.nome, b.nome);

/**
 * Grava aos poucos (17/12/2026: 22 arquivos levavam ~2 min e só gravavam no fim; uma recarga no meio perdia tudo). Cada lido
 * vai para a fila e grava assim que passou o intervalo desde a última gravação (cada uma é um setDoc do mesmo mês: no máximo
 * uma por segundo, longe do disjuntor de gravação); o fim espera o resto do intervalo e grava o que sobrou. gravar devolve
 * false quando não pôde (o mês ou o banco mudou): aí para e não grava mais nada.
 */
export function gravadorAosPoucos<T>(gravar: (xs: T[]) => boolean, intervaloMs = 1000, agora: () => number = Date.now,
  esperar: (ms: number) => Promise<void> = ms => new Promise(r => setTimeout(r, ms))) {
  let fila: T[] = [];
  let ultima = -Infinity;
  let parou = false;
  const descarregar = () => {
    if (parou || !fila.length) return;
    const xs = fila;
    fila = [];
    ultima = agora();
    if (!gravar(xs)) parou = true;
  };
  return {
    get parou() { return parou; },
    juntar(xs: readonly T[]) { if (parou) return; fila.push(...xs); if (agora() - ultima >= intervaloMs) descarregar(); },
    async fim() {
      if (parou || !fila.length) return;
      const falta = intervaloMs - (agora() - ultima);
      if (falta > 0) await esperar(falta);
      descarregar();
    },
  };
}

/** os comprovantes achados no Drive para a pessoa escolher */
export interface ArquivosNoDrive {
  competencia: string;
  /** o banco aberto quando a lista foi feita (os "deste banco" e os "já aqui" são dele) */
  banco: string;
  procurando: boolean; erro: string;
  /** deOutroBanco: o nome do outro banco da empresa de que o arquivo é (pela pasta ou pelo nome); não entra neste */
  arquivos: { id: string; nome: string; doBanco: boolean; ja: boolean; deOutroBanco?: string; levadoPara?: string }[];
}

/** 17/12/2026: sem o mês carregado, o guardar não grava (e a leitura parecia "já estavam"); não deixa nem começar */
export const ESPERE_O_MES = 'Espere o mês carregar para importar comprovantes.';

export function useComprovantesDoLancatudo(vm: Vm) {
  const drive = driveDoExtrator();
  useSyncExternalStore(drive.assinar, drive.versao, drive.versao);
  const [lendo, setLendo] = useState('');
  const [resumo, setResumo] = useState<ResumoDaLeitura | null>(null);
  // os arquivos do computador desta aba (para ver de novo); o do Drive abre pelo link do robô
  const locais = useRef(new Map<string, string>());
  useEffect(() => () => { for (const u of locais.current.values()) URL.revokeObjectURL(u); }, []);
  // o vm da tela de agora: a leitura demora, e o guardar do começo dela pode ser de antes de o mês carregar (17/12/2026)
  const atual = useRef(vm);
  useEffect(() => { atual.current = vm; });

  /**
   * Grava os lidos no mês e no banco em que a leitura começou (17/12/2026). Se a tela trocou de mês ou de banco, ou o mês não
   * carregou, não grava em outro lugar: vira erro, e o resumo só conta como "já estavam" os repetidos de verdade.
   */
  // 17/12/2026: chamado aos poucos (gravadorAosPoucos); soma no resumo e devolve false quando não pôde gravar
  function guardar(novos: lt.ComprovanteDoLancatudo[], alvo: { competencia: string; banco: string }, r: ResumoDaLeitura): boolean {
    if (!novos.length) return true;
    const agora = atual.current;
    const nome = novos.length === 1 ? '1 comprovante lido' : novos.length + ' comprovantes lidos';
    const antes = r.lidos || r.jaEstavam ? ' (os lidos antes ficaram salvos)' : '';
    if (agora.competencia !== alvo.competencia || agora.banco.id !== alvo.banco) { r.erros.push({ nome, erro: 'O mês ou o banco da tela mudou durante a leitura: estes não foram salvos' + antes + '. Importe de novo.' }); return false; }
    if (!agora.pronto) { r.erros.push({ nome, erro: 'O mês ainda não tinha carregado: estes não foram salvos' + antes + '. Importe de novo.' }); return false; }
    // 18/12/2026: o que já foi levado daqui para outro mês ou banco não entra de novo
    const levados = novos.map(c => ({ c, para: agora.lugar.levadoDaqui(c) })).filter(x => x.para);
    for (const x of levados) r.erros.push({ nome: x.c.nome, erro: 'já foi levado para ' + x.para });
    const ficam = levados.length ? novos.filter(c => !levados.some(x => x.c === c)) : novos;
    const entraram = ficam.length ? agora.guardarComprovantes(ficam) : 0;
    for (const g of foraDoMes(ficam, alvo.competencia)) r.erros.push({ nome: g.nome, erro: avisoDeForaDoMes(g, alvo.competencia) });
    r.lidos += entraram;
    r.jaEstavam += ficam.length - entraram; // 18/12/2026: o levado já está nos erros, não conta de novo
    return true;
  }
  const naoPronto = () => setResumo({ lidos: 0, jaEstavam: 0, erros: [{ nome: 'Comprovantes', erro: ESPERE_O_MES }] });

  /**
   * O arquivo lido: um comprovante, ou vários quando o arquivo junta vários (16/12/2026: "esse comprovante tem várias páginas
   * com vários comprovantes de pagamento"). Cada página que tem valor vira um comprovante; e, desde 17/12/2026 (o laboratório:
   * o Sicoob imprime dois boletos pagos na mesma página, e só o 1º era lido), a página com mais de um comprovante vira um por
   * pedaço (repartirComprovantes), com a parte. O identificador (código de barras, ID do Pix, autenticação...) é o do texto lido.
   */
  async function ler(nome: string, bytes: Uint8Array, erros: ResumoDaLeitura['erros'], driveId?: string): Promise<lt.ComprovanteDoLancatudo[]> {
    const base = { ...(driveId ? { driveId } : {}), em: new Date().toISOString(), por: vm.quem };
    const paginas = await paginasDoArquivo(nome, bytes);
    const ehPdf = /\.pdf$/i.test(nome);
    const textos = paginas.map(p => lt.textoEmLinhas([p]));
    const achados = textos.flatMap((texto, i) => {
      const pedacos = lt.repartirComprovantes(texto);
      return pedacos.flatMap((s, j) => { const lido = lt.lerComprovante(s); return lido ? [{ i, j, varios: pedacos.length > 1, s, lido }] : []; });
    });
    // com vários no arquivo, a página que não deu comprovante entra no aviso; os lidos gravam igual (28/12/2026)
    if (achados.length > 1) for (const p of paginasNaoLidas(textos, new Set(achados.map(a => a.i)))) erros.push({ nome, erro: p.erro });
    // duas ou mais páginas (ou pedaços) com valor: um comprovante para cada; senão, o arquivo inteiro como sempre
    if (achados.length > 1) {
      return achados.map(a => ({
        id: novoId(), nome, ...(ehPdf && paginas.length > 1 || a.varios ? { pagina: a.i + 1 } : {}), ...(a.varios ? { parte: a.j } : {}),
        ...a.lido, identificador: lt.identificadorDoComprovante(a.s), ...base,
      }));
    }
    const inteiro = lt.textoEmLinhas(paginas);
    const lido = lt.lerComprovante(inteiro);
    if (!lido) throw new Error(porQueNaoLeu(inteiro));
    return [{ id: novoId(), nome, ...lido, identificador: lt.identificadorDoComprovante(inteiro), ...base }];
  }

  async function doComputador(arquivos: readonly File[]) {
    if (!vm.pronto) { naoPronto(); return; }
    const alvo = { competencia: vm.competencia, banco: vm.banco.id };
    const r: ResumoDaLeitura = { lidos: 0, jaEstavam: 0, erros: [] };
    const lote = gravadorAosPoucos<lt.ComprovanteDoLancatudo>(xs => guardar(xs, alvo, r));
    for (const [i, f] of arquivos.entries()) {
      if (lote.parou) break;
      if (!ACEITAR.some(e => f.name.toLowerCase().endsWith(e))) { r.erros.push({ nome: f.name, erro: 'Só PDF ou imagem (PNG, JPG).' }); continue; }
      setLendo('Lendo ' + (i + 1) + ' de ' + arquivos.length + ': ' + f.name);
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const cs = await ler(f.name, bytes, r.erros);
        const url = URL.createObjectURL(new Blob([bytes.slice()], { type: /\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/' + (/png$/i.test(f.name) ? 'png' : 'jpeg') }));
        for (const c of cs) locais.current.set(c.id, url);
        lote.juntar(cs);
      } catch (e) { r.erros.push({ nome: f.name, erro: mensagem(e) }); }
    }
    await lote.fim();
    setLendo('');
    setResumo(r);
  }

  const acesso = drive.acesso();
  const precisaEntrar = !drive.exemplos && acesso.pronto && !acesso.entrou;

  /**
   * O Drive com opções (16/12/2026: "o importar extratos do Drive deveria ter opções"): primeiro lista os comprovantes da pasta
   * EXTRATOS/aaaa/mm/COMPROVANTES (o mês escolhido), marcando os deste banco e os que já estão aqui; quem escolhe é a pessoa.
   */
  const [noDrive, setNoDrive] = useState<ArquivosNoDrive | null>(null);
  // a última procura (as setas do mês: a resposta de um mês antigo não toma o lugar da do novo)
  const procura = useRef(0);
  async function procurarNoDrive(competencia: string) {
    setResumo(null);
    const n = ++procura.current;
    const banco = vm.banco.id;
    setNoDrive({ competencia, banco, arquivos: [], procurando: true, erro: '' });
    try {
      const pasta = await drive.pastaDoCliente(vm.empresa.codigo, [competencia]);
      if (!pasta) throw new Error('A empresa não tem pasta no Drive (pelo código ' + vm.empresa.codigo + ').');
      const doMes = x.comprovantesNoDrive(pasta.itens, pasta.raiz, [competencia])[competencia] || [];
      const doBanco = new Set(x.comprovantesDoBanco(doMes, cr.bancoDaLinha(vm.banco.nome, vm.banco.id), vm.bancos.length === 1).map(c => c.id));
      const ja = new Set(vm.comprovantes.map(c => c.driveId).filter(Boolean));
      // 17/12/2026: o guardar só grava no banco aberto; o arquivo que diz ser de outro banco da empresa fica para quando ele abrir
      const outro = (b: string | null) => (b ? vm.bancos.find(o => o.id !== banco && cr.bancoDaLinha(o.nome, o.id) === b)?.nome : undefined);
      const arquivos = doMes.map(c => {
        const deOutroBanco = doBanco.has(c.id) ? undefined : outro(c.banco);
        // 18/12/2026: o levado daqui para outro mês ou banco não volta pela importação
        const levadoPara = ja.has(c.id) ? '' : vm.lugar.arquivoLevado(c.id);
        return { id: c.id, nome: c.nome, doBanco: doBanco.has(c.id), ja: ja.has(c.id), ...(deOutroBanco ? { deOutroBanco } : {}), ...(levadoPara ? { levadoPara } : {}) };
      }).sort(porNomeNatural); // 17/12/2026: (2) antes de (10)
      if (n === procura.current) setNoDrive({ competencia, banco, procurando: false, erro: '', arquivos });
    } catch (e) { if (n === procura.current) setNoDrive({ competencia, banco, arquivos: [], procurando: false, erro: mensagem(e) }); }
  }

  /** por que não dá para importar a lista do Drive aqui (vazio = dá): o mês, o banco e a carga do mês (17/12/2026) */
  function motivoDoDrive(d: ArquivosNoDrive): string {
    if (!vm.pronto) return ESPERE_O_MES;
    if (d.competencia !== vm.competencia) return 'Abra ' + rotuloDoMes(d.competencia).toLowerCase() + ' no Infinitus para importar estes';
    if (d.banco !== vm.banco.id) return 'O banco da tela mudou: procure de novo';
    return '';
  }

  async function importarDoDrive(pedidos: readonly { id: string; nome: string }[]) {
    // 17/12/2026: o guardar grava no mês e no banco abertos; os de outro mês ou de outro banco não entram aqui
    const d = noDrive;
    const motivo = d ? motivoDoDrive(d) : 'A lista do Drive fechou.';
    if (!d || motivo) { setNoDrive(null); setResumo({ lidos: 0, jaEstavam: 0, erros: [{ nome: 'Drive', erro: motivo }] }); return; }
    const deOutro = new Set(d.arquivos.filter(a => a.deOutroBanco || a.levadoPara).map(a => a.id));
    const escolhidos = pedidos.filter(a => !deOutro.has(a.id));
    const alvo = { competencia: d.competencia, banco: d.banco };
    setNoDrive(null);
    const r: ResumoDaLeitura = { lidos: 0, jaEstavam: 0, erros: [] };
    const lote = gravadorAosPoucos<lt.ComprovanteDoLancatudo>(xs => guardar(xs, alvo, r));
    for (const [i, c] of escolhidos.entries()) {
      if (lote.parou) break;
      setLendo('Baixando do Drive ' + (i + 1) + ' de ' + escolhidos.length + ': ' + c.nome);
      try {
        const bytes = new Uint8Array(await drive.baixar(c.id, c.nome, t => setLendo(t + ' (' + (i + 1) + ' de ' + escolhidos.length + ')')));
        setLendo('Lendo ' + (i + 1) + ' de ' + escolhidos.length + ': ' + c.nome);
        lote.juntar(await ler(c.nome, bytes, r.erros, c.id));
      } catch (e) { r.erros.push({ nome: c.nome, erro: mensagem(e) }); }
    }
    await lote.fim();
    setLendo('');
    setResumo(r);
  }

  /** abre a janela já (senão o navegador bloqueia) e põe o link do robô quando ele responder */
  /**
   * Ver o comprovante numa janela do nads, por cima da tela (16/12/2026: "a pré-visualização deveria ocorrer numa janela flutuante
   * no nads, não abrir outra tela"): o arquivo da aba ou o baixado do Drive, aberto na página do comprovante.
   */
  const [vendo, setVendo] = useState<{ nome: string; url: string; tipo: string; pagina?: number; carregando: string; erro: string } | null>(null);
  const baixados = useRef(new Map<string, string>());
  useEffect(() => () => { for (const u of baixados.current.values()) URL.revokeObjectURL(u); }, []);
  const tipoDe = (nome: string) => (/\.pdf$/i.test(nome) ? 'application/pdf' : 'image/' + (/png$/i.test(nome) ? 'png' : 'jpeg'));
  async function ver(c: Pick<lt.ComprovanteDoLancatudo, 'id' | 'nome' | 'driveId' | 'pagina'>) {
    const local = locais.current.get(c.id) || (c.driveId ? baixados.current.get(c.driveId) : undefined);
    if (local) { setVendo({ nome: c.nome, url: local, tipo: tipoDe(c.nome), pagina: c.pagina, carregando: '', erro: '' }); return; }
    if (!c.driveId) { setResumo({ lidos: 0, jaEstavam: 0, erros: [{ nome: c.nome, erro: 'Veio do computador de quem enviou: o arquivo não ficou guardado no nads.' }] }); return; }
    setVendo({ nome: c.nome, url: '', tipo: tipoDe(c.nome), pagina: c.pagina, carregando: 'Buscando no Drive…', erro: '' });
    try {
      const bytes = new Uint8Array(await drive.baixar(c.driveId, c.nome, t => setVendo(v => (v ? { ...v, carregando: t } : v))));
      const url = URL.createObjectURL(new Blob([bytes.slice()], { type: tipoDe(c.nome) }));
      baixados.current.set(c.driveId, url);
      setVendo(v => (v && v.nome === c.nome ? { ...v, url, carregando: '' } : v));
    } catch (e) { setVendo(v => (v ? { ...v, carregando: '', erro: mensagem(e) } : v)); }
  }

  return {
    lendo, resumo, fecharResumo: () => setResumo(null), aceitar: ACEITAR.join(','),
    doComputador: (fs: readonly File[]) => { void doComputador(fs); },
    /** a escolha do Drive: o mês, os arquivos achados (deste banco? já aqui?) e o importar dos marcados */
    noDrive, motivoDoDrive, procurarNoDrive: (competencia: string) => { void procurarNoDrive(competencia); }, fecharDrive: () => setNoDrive(null),
    importarDoDrive: (xs: readonly { id: string; nome: string }[]) => { void importarDoDrive(xs); },
    precisaEntrar, entrarNoDrive: () => { drive.entrarComGoogle().catch(e => setResumo({ lidos: 0, jaEstavam: 0, erros: [{ nome: 'Drive', erro: mensagem(e) }] })); },
    ver: (c: Pick<lt.ComprovanteDoLancatudo, 'id' | 'nome' | 'driveId' | 'pagina'>) => { void ver(c); }, vendo, fecharVer: () => setVendo(null), podeVer: (c: Pick<lt.ComprovanteDoLancatudo, 'id' | 'driveId'>) => !!c.driveId || locais.current.has(c.id),
  };
}
