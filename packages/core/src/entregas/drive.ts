// O Drive do escritório como o robô do Entregas mapeia (a pasta do ano, uma pasta por cliente). O navegador não
// fala com o Drive: lê o mapa que o robô mantém no banco (driveIndice) e pede a ele os arquivos (aberturasDrive).
//   driveIndice/raiz                    { pastaId, pastaNome, atualizadoEm, clientes: [{ id, nome, nomePasta, codigo, arquivos, pastas, bytes, mod }] }
//   driveIndice/{pasta}/partes/{n}      { itens: [{ i, n, p, t: 'd'|'f'|'g', s?, m?, x? }] }  (lista plana; a árvore sai do p)

/** Um item do mapa: pasta (d), arquivo (f) ou documento do Google (g). */
export interface ItemDoDrive {
  i: string;
  n: string;
  /** a pasta de cima */
  p: string;
  t: 'd' | 'f' | 'g';
  /** bytes */
  s?: number;
  /** modificado em (ISO) */
  m?: string;
  /** tipo (mime) */
  x?: string;
}

/** A pasta de um cliente no mapa (driveIndice/raiz.clientes). */
export interface PastaDeCliente {
  id: string;
  nome: string;
  nomePasta: string;
  /** o código do ERP ("58 - NOME" → "58") */
  codigo: string;
  arquivos: number;
  pastas: number;
  bytes: number;
  mod: string | null;
}

/** Uma pasta de ano na raiz do Meu Drive ("2025"), com o id dela no Drive. */
export interface AnoDoDrive { nome: string; id: string }

export interface MapaDoDrive {
  /** já chegou do banco (ou falhou) */
  carregado: boolean;
  /** o documento existe no banco (um ano anterior que ninguém pediu ainda não tem mapa) */
  mapeado: boolean;
  /** a pasta do ano (2026) */
  pastaAno: { id: string; nome: string } | null;
  clientes: PastaDeCliente[];
  atualizadoEm: string;
  /** só na raiz do ano corrente: as outras pastas de ano que o robô achou no Meu Drive (para o seletor) */
  anos: AnoDoDrive[];
  /** o robô acompanha este ano ao vivo (o ano congelado do seletor não tem a marca) */
  aoVivo?: boolean;
  /** sem permissão, robô sem mapa… */
  erro?: string;
}

export const MAPA_VAZIO: MapaDoDrive = { carregado: false, mapeado: false, pastaAno: null, clientes: [], atualizadoEm: '', anos: [] };

const texto = (v: unknown) => (v == null ? '' : String(v));
const numero = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0);
const ehAno = (s: string) => /^\d{4}$/.test(s);
/** Os produtores rurais que não estão no Cadastro (29/12/2026): fora das pastas de ano, no fim do mesmo seletor. */
export const PASTA_SEM_CADASTRO = 'PRODUTORES SEM CADASTRO';
const noSeletor = (s: string) => ehAno(s) || s === PASTA_SEM_CADASTRO;
/** O nome da pasta na tela: "2025", "Produtores sem cadastro". */
export const rotuloDaPastaDoAno = (nome: string): string => (nome === PASTA_SEM_CADASTRO ? 'Produtores sem cadastro' : nome);

/** O documento driveIndice/raiz (ou driveIndice/raiz-AAAA) conferido. */
export function mapaDaRaiz(doc: Record<string, unknown> | null | undefined): MapaDoDrive {
  if (!doc) return { ...MAPA_VAZIO, carregado: true };
  const clientes = Array.isArray(doc.clientes)
    ? (doc.clientes as Record<string, unknown>[]).map(c => ({
      id: texto(c?.id), nome: texto(c?.nome), nomePasta: texto(c?.nomePasta), codigo: texto(c?.codigo),
      arquivos: numero(c?.arquivos), pastas: numero(c?.pastas), bytes: numero(c?.bytes), mod: texto(c?.mod) || null,
    })).filter(c => c.id)
    : [];
  const anos = Array.isArray(doc.anos)
    ? (doc.anos as Record<string, unknown>[]).map(a => ({ nome: texto(a?.nome).trim(), id: texto(a?.id) })).filter(a => noSeletor(a.nome) && a.id)
    : [];
  return {
    carregado: true,
    mapeado: true,
    pastaAno: doc.pastaId ? { id: texto(doc.pastaId), nome: texto(doc.pastaNome) || 'Drive' } : null,
    clientes, atualizadoEm: texto(doc.atualizadoEm), anos, aoVivo: !!doc.varreduraEm,
  };
}

// ---------- o seletor de ano (Vitor, 12/11/2026: "preciso colocar a seleção de ano no Drive") ----------
// O robô mapeia ao vivo o ano atual e o anterior: um em driveIndice/raiz (o pastaNome diz qual; na virada, o anterior até
// março) e o outro em driveIndice/raiz-AAAA. Os mais velhos também ficam cada um no seu driveIndice/raiz-AAAA (o mesmo formato), e as pastas de cliente deles em driveIndice/{pasta}, como as de agora (o id é o
// da pasta no Drive: não se misturam). A raiz do ano corrente lista em `anos` as outras pastas de ano do Meu Drive.

/** O documento do índice com o mapa do ano: '' (ou o ano corrente) é a raiz; outro ano, raiz-AAAA. */
export function documentoDoAno(ano: string, anoCorrente: string): string {
  return !ano || ano === anoCorrente ? 'raiz' : 'raiz-' + ano;
}

const NAO_LIDO = 'ainda não foi lida pelo robô';
/** O aviso de que o ano pedido ainda não tem mapa (a pasta dele acabou de nascer, ou ainda não existe). */
export const anoAindaNaoLido = (ano: string): string => 'A pasta de ' + ano + ' do Drive ' + NAO_LIDO + '.';
export const ehAnoAindaNaoLido = (erro: unknown): boolean => String((erro as Error)?.message || '').includes(NAO_LIDO);

/** O outro ano ao vivo, o que não está na raiz. ano '' = não há (ou ainda não chegou: carregado false). */
export interface OutroAno { ano: string; clientes: PastaDeCliente[]; carregado: boolean }

/**
 * O ano atual e o anterior ficam ao vivo, e qualquer um dos dois pode ser o da raiz: devolve o outro. O anterior só vale se o
 * robô o acompanha: o congelado do seletor traria empresa que já saiu. mapa: o do repositório.
 */
export function outroAnoAoVivo(mapa: (ano?: string) => MapaDoDrive, hoje = new Date()): OutroAno {
  const raiz = mapa();
  const atual = String(hoje.getFullYear());
  const ano = raiz.pastaAno?.nome === atual ? String(hoje.getFullYear() - 1) : atual;
  if (!raiz.anos.some(a => a.nome === ano)) return { ano: '', clientes: [], carregado: raiz.carregado };
  const m = mapa(ano);
  if (!m.carregado || (ano !== atual && !m.aoVivo)) return { ano: '', clientes: [], carregado: m.carregado };
  return { ano, clientes: m.clientes, carregado: true };
}

/** As pastas de cliente da raiz e as das empresas que só têm pasta no outro ano ao vivo. mapa: o do repositório. */
export function clientesDosAnos(mapa: (ano?: string) => MapaDoDrive, hoje = new Date()): PastaDeCliente[] {
  const raiz = mapa();
  const codigos = new Set(raiz.clientes.map(c => c.codigo).filter(Boolean));
  const soLa = outroAnoAoVivo(mapa, hoje).clientes.filter(c => c.codigo && !codigos.has(c.codigo));
  return soLa.length ? [...raiz.clientes, ...soLa] : raiz.clientes;
}

/** A pasta da empresa: a da raiz ou, sem ela, a do outro ano ao vivo (ano: o do ?a= do Drive; '' = o da raiz). */
export function pastaDaEmpresaNosAnos(mapa: (ano?: string) => MapaDoDrive, codigo: number | string | null | undefined, hoje = new Date()): { pasta: PastaDeCliente | null; ano: string; carregado: boolean } {
  const raiz = mapa();
  const daEmpresa = (c: PastaDeCliente) => c.codigo === String(codigo);
  const naRaiz = codigo == null ? null : raiz.clientes.find(daEmpresa) || null;
  if (codigo == null || naRaiz || !raiz.carregado) return { pasta: naRaiz, ano: '', carregado: raiz.carregado };
  const outro = outroAnoAoVivo(mapa, hoje);
  const pasta = outro.clientes.find(daEmpresa) || null;
  return { pasta, ano: pasta ? outro.ano : '', carregado: outro.carregado };
}

/** Os anos do seletor: o corrente e os que o robô achou no Drive, sem repetir, do mais novo para o mais velho. */
export function anosDoSeletor(raiz: Pick<MapaDoDrive, 'pastaAno' | 'anos'>): AnoDoDrive[] {
  const porNome = new Map<string, AnoDoDrive>();
  if (raiz.pastaAno) porNome.set(raiz.pastaAno.nome, { nome: raiz.pastaAno.nome, id: raiz.pastaAno.id });
  for (const a of raiz.anos) if (noSeletor(a.nome) && !porNome.has(a.nome)) porNome.set(a.nome, a);
  return [...porNome.values()].sort((a, b) => Number(ehAno(b.nome)) - Number(ehAno(a.nome)) || b.nome.localeCompare(a.nome));
}

/** O ano pedido pelo endereço (?a=2025): vale se está no seletor e não é o corrente; senão, '' (o ano corrente). */
export function anoEscolhido(pedido: string | null | undefined, raiz: Pick<MapaDoDrive, 'pastaAno' | 'anos'>): string {
  const a = (pedido || '').trim();
  if (!noSeletor(a) || a === raiz.pastaAno?.nome) return '';
  return anosDoSeletor(raiz).some(x => x.nome === a) ? a : '';
}

/** Os itens das partes de uma pasta de cliente (itens estranhos ficam de fora). */
export function itensDasPartes(partes: readonly { itens?: unknown }[]): ItemDoDrive[] {
  const lista: ItemDoDrive[] = [];
  for (const parte of partes) {
    if (!Array.isArray(parte.itens)) continue;
    for (const x of parte.itens as Record<string, unknown>[]) {
      const t = x?.t === 'd' || x?.t === 'f' || x?.t === 'g' ? x.t : null;
      if (!t || !x.i) continue;
      const it: ItemDoDrive = { i: texto(x.i), n: texto(x.n), p: texto(x.p), t };
      if (typeof x.s === 'number') it.s = x.s;
      if (x.m) it.m = texto(x.m);
      if (x.x) it.x = texto(x.x);
      lista.push(it);
    }
  }
  return lista;
}

const ordemNatural = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/** Os itens de dentro de uma pasta: pastas primeiro, depois os arquivos, em ordem natural ("2" antes de "10"). */
export function filhosDe(itens: readonly ItemDoDrive[], pastaId: string): ItemDoDrive[] {
  return itens.filter(x => x.p === pastaId)
    .sort((a, b) => (a.t === 'd' ? 0 : 1) - (b.t === 'd' ? 0 : 1) || ordemNatural.compare(a.n, b.n));
}

/** O caminho da pasta raiz até o item (sem a raiz): para a trilha "2026 › cliente › …". */
/**
 * A pasta pelo caminho de nomes, a partir da pasta do cliente ("CONTÁBIL/EXTRATOS/2026/08"; maiúsculas e acentos
 * não importam). Devolve o id da pasta mais funda que existe (ou a raiz, se nem a primeira existe).
 */
export function pastaPeloCaminho(itens: readonly ItemDoDrive[], raizId: string, caminho: string): string {
  const igual = (a: string, b: string) => semAcento(a).trim() === semAcento(b).trim();
  let atual = raizId;
  for (const parte of caminho.split('/').filter(Boolean)) {
    const prox = itens.find(x => x.t === 'd' && x.p === atual && igual(x.n, parte));
    if (!prox) break;
    atual = prox.i;
  }
  return atual;
}

export function caminhoAte(itens: readonly ItemDoDrive[], id: string, raizId: string): ItemDoDrive[] {
  const porId = new Map(itens.map(x => [x.i, x]));
  const caminho: ItemDoDrive[] = [];
  let atual = porId.get(id);
  for (let passos = 0; atual && atual.i !== raizId && passos < 60; passos++) {
    caminho.unshift(atual);
    atual = porId.get(atual.p);
  }
  return caminho;
}

/** Tudo o que está dentro da pasta, em qualquer nível. */
export function descendentesDe(itens: readonly ItemDoDrive[], pastaId: string): ItemDoDrive[] {
  const filhos = new Map<string, ItemDoDrive[]>();
  for (const x of itens) { const l = filhos.get(x.p); if (l) l.push(x); else filhos.set(x.p, [x]); }
  const saida: ItemDoDrive[] = [];
  const fila = [pastaId];
  while (fila.length) {
    for (const x of filhos.get(fila.shift() as string) || []) { saida.push(x); if (x.t === 'd') fila.push(x.i); }
  }
  return saida;
}

/** Quantos arquivos e pastas há dentro (em qualquer nível). */
export function quantosDentro(itens: readonly ItemDoDrive[], pastaId: string): { arquivos: number; pastas: number } {
  const d = descendentesDe(itens, pastaId);
  return { arquivos: d.filter(x => x.t !== 'd').length, pastas: d.filter(x => x.t === 'd').length };
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface AchadoNoDrive { item: ItemDoDrive; /** "CONTÁBIL › EXTRATOS › 2026" (as pastas de cima, dentro da pasta da busca) */ onde: string }

/** As palavras que acham o arquivo pelo tipo (31/12/2026: "coloca a pesquisa pra pesquisar um tipo de arquivo também"). */
const PALAVRAS_DO_TIPO: [RegExp, string][] = [
  [/\.(xlsx|xlsm|xls|csv)$/i, 'planilhas excel'], [/\.(docx?|odt)$/i, 'word'], [/\.pptx?$/i, 'apresentacoes powerpoint'],
  [/\.(png|jpe?g|gif|webp|bmp|heic)$/i, 'imagens imagem fotos'], [/\.(zip|rar|7z)$/i, 'zip compactados'], [/\.(msg|eml)$/i, 'emails e-mails'], [/\.txt$/i, 'textos'],
];

/** O termo é o tipo do arquivo ("pdf", "planilha", "imagens")? A pasta não tem tipo. */
function ehDoTipo(it: Pick<ItemDoDrive, 'n' | 't' | 'x'>, termo: string): boolean {
  if (it.t === 'd' || termo.length < 3) return false;
  const palavras = it.t === 'g' ? (/spreadsheet/.test(it.x || '') ? 'planilhas google' : 'google') : PALAVRAS_DO_TIPO.find(([re]) => re.test(it.n))?.[1] ?? '';
  return palavras.split(' ').some(p => p.startsWith(termo)) || (termo === 'pdf' && it.x === 'application/pdf');
}

/** Busca pelo nome ou pelo tipo dentro de uma pasta (em qualquer nível): as pastas primeiro. */
export function buscarNaPasta(itens: readonly ItemDoDrive[], pastaId: string, q: string, limite = 500): AchadoNoDrive[] {
  const termos = semAcento(q.trim()).split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  const porId = new Map(itens.map(x => [x.i, x]));
  const onde = (x: ItemDoDrive) => {
    const nomes: string[] = [];
    let p = porId.get(x.p);
    for (let passos = 0; p && p.i !== pastaId && passos < 60; passos++) { nomes.unshift(p.n); p = porId.get(p.p); }
    return nomes.join(' › ');
  };
  return descendentesDe(itens, pastaId)
    .filter(x => { const n = semAcento(x.n); return termos.every(t => n.includes(t) || ehDoTipo(x, t)); })
    .sort((a, b) => (a.t === 'd' ? 0 : 1) - (b.t === 'd' ? 0 : 1) || ordemNatural.compare(a.n, b.n))
    .slice(0, limite)
    .map(item => ({ item, onde: onde(item) }));
}

/** As pastas de cliente que batem com a busca (código ou nome). */
export function buscarClientes(clientes: readonly PastaDeCliente[], q: string): PastaDeCliente[] {
  const t = semAcento(q.trim());
  const ordenadas = [...clientes].sort((a, b) => (Number(a.codigo) || 1e9) - (Number(b.codigo) || 1e9) || ordemNatural.compare(a.nome, b.nome));
  if (!t) return ordenadas;
  return ordenadas.filter(c => c.codigo === t || c.codigo.startsWith(t) || semAcento(c.nomePasta + ' ' + c.nome).includes(t));
}

/** mais clientes que isto na busca com arquivo: pede para escrever mais do nome (cada um é uma leitura do índice dele) */
export const MAX_CLIENTES_NA_BUSCA = 3;

/**
 * A busca da tela inicial que junta cliente e arquivo ("292 pdf", "planilha padaria"): quais clientes e o que procurar neles.
 * null = a busca é só do cliente, ou não achou cliente nenhum. O índice tem centenas de milhares de arquivos, um pedaço
 * por cliente, então procurar em todos de uma vez não cabe no navegador.
 */
export function clienteEArquivo(clientes: readonly PastaDeCliente[], q: string): { clientes: PastaDeCliente[]; arquivo: string } | null {
  const termos = q.trim().split(/\s+/).filter(Boolean);
  if (termos.length < 2 || buscarClientes(clientes, q).length) return null;
  // uma letra só ainda não é cliente (a pessoa está digitando)
  const achar = (nome: string) => { if (/^\D$/.test(nome)) return []; const l = buscarClientes(clientes, nome); const exato = l.filter(c => c.codigo === nome); return exato.length ? exato : l; };
  // o cliente no começo ou no fim, com o máximo de palavras
  for (let n = termos.length - 1; n >= 1; n--) {
    for (const [nome, arquivo] of [[termos.slice(0, n), termos.slice(n)], [termos.slice(-n), termos.slice(0, -n)]]) {
      const l = achar(nome.join(' '));
      if (l.length && arquivo.join('').length >= 2) return { clientes: l, arquivo: arquivo.join(' ') };
    }
  }
  return null;
}

/** "1,2 MB" */
export function tamanhoLegivel(bytes: number | undefined): string {
  if (!bytes) return '';
  const u = ['bytes', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return (i === 0 ? String(v) : v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 })) + ' ' + u[i];
}

export const ehPdf = (x: Pick<ItemDoDrive, 'n' | 'x'>) => x.x === 'application/pdf' || /\.pdf$/i.test(x.n);

/** Um pedido ao robô: abrir no navegador, baixar, ou juntar vários (ou uma pasta) num .zip. */
export interface PedidoAoDrive {
  modo: 'abrir' | 'baixar' | 'zip';
  /** o arquivo (no zip, o primeiro da lista ou a pasta: a regra do banco exige) */
  fileId: string;
  nome: string;
  fileIds?: string[];
  pastaId?: string;
  nomeZip?: string;
}

/** Até quantos arquivos um .zip leva (a regra do banco). */
export const MAX_NO_ZIP = 500;

/** O pedido de .zip dos itens escolhidos (só arquivos; as pastas entram inteiras pelo pedido da pasta). */
export function pedidoDeZip(itens: readonly ItemDoDrive[], nomeZip: string): PedidoAoDrive | null {
  const arquivos = itens.filter(x => x.t !== 'd').slice(0, MAX_NO_ZIP);
  if (!arquivos.length) return null;
  return { modo: 'zip', fileId: arquivos[0].i, nome: nomeZip, fileIds: arquivos.map(x => x.i), nomeZip: nomeZip.slice(0, 200) };
}

export function pedidoDaPasta(pasta: ItemDoDrive | { i: string; n: string }): PedidoAoDrive {
  return { modo: 'zip', fileId: pasta.i, nome: pasta.n, pastaId: pasta.i, nomeZip: pasta.n.slice(0, 200) };
}

/** Como o robô está respondendo um pedido. */
export interface AndamentoDoPedido {
  status: 'pendente' | 'buscando' | 'pronto' | 'erro';
  url?: string;
  progresso?: string;
  erro?: string;
  tamanho?: number;
  arquivos?: number;
}

export function andamentoDoDocumento(doc: Record<string, unknown> | null | undefined): AndamentoDoPedido {
  const d = doc || {};
  const status = d.status === 'buscando' || d.status === 'pronto' || d.status === 'erro' ? d.status : 'pendente';
  const a: AndamentoDoPedido = { status };
  if (d.url) a.url = texto(d.url);
  if (d.progresso) a.progresso = texto(d.progresso);
  if (d.erro) a.erro = texto(d.erro);
  if (typeof d.tamanho === 'number') a.tamanho = d.tamanho;
  if (typeof d.arquivos === 'number') a.arquivos = d.arquivos;
  return a;
}

// ── O Explorador (Tarefas › Drive): colunas como no Explorador de Arquivos do Windows e a árvore das pastas ──

const TIPOS: [RegExp, string][] = [
  [/\.pdf$/i, 'Documento PDF'],
  [/\.(xlsx|xlsm|xls)$/i, 'Planilha do Excel'],
  [/\.csv$/i, 'Arquivo CSV'],
  [/\.(docx|doc)$/i, 'Documento do Word'],
  [/\.(pptx|ppt)$/i, 'Apresentação do PowerPoint'],
  [/\.(ofx|ofc)$/i, 'Extrato OFX'],
  [/\.xml$/i, 'Documento XML'],
  [/\.txt$/i, 'Documento de texto'],
  [/\.(zip|rar|7z)$/i, 'Pasta compactada'],
  [/\.(png|jpe?g|gif|webp|bmp|heic)$/i, 'Imagem'],
  [/\.(msg|eml)$/i, 'Mensagem de e-mail'],
];

/** "Pasta de arquivos", "Documento PDF", "Planilha do Excel"… (senão "Arquivo XYZ", pela extensão). */
export function tipoDoItem(it: Pick<ItemDoDrive, 'n' | 't' | 'x'>): string {
  if (it.t === 'd') return 'Pasta de arquivos';
  if (it.t === 'g') return /spreadsheet/.test(it.x || '') ? 'Planilha Google' : /presentation/.test(it.x || '') ? 'Apresentação Google' : 'Documento Google';
  for (const [re, nome] of TIPOS) if (re.test(it.n)) return nome;
  if (it.x === 'application/pdf') return 'Documento PDF';
  const ext = /\.([a-z0-9]{1,6})$/i.exec(it.n);
  return ext ? 'Arquivo ' + ext[1].toUpperCase() : 'Arquivo';
}

/** Uma linha do Explorador: pasta de cliente (na raiz), pasta ou arquivo. */
export interface EntradaDoExplorador {
  id: string;
  nome: string;
  pasta: boolean;
  tipo: string;
  /** modificado em (ISO) */
  data: string | null;
  bytes: number;
  /** na busca: as pastas de cima ("CONTÁBIL › EXTRATOS") */
  onde: string;
}

export function entradaDoItem(it: ItemDoDrive, onde = ''): EntradaDoExplorador {
  return { id: it.i, nome: it.n, pasta: it.t === 'd', tipo: tipoDoItem(it), data: it.m || null, bytes: it.s || 0, onde };
}

export function entradaDoCliente(c: PastaDeCliente): EntradaDoExplorador {
  return { id: c.id, nome: c.nomePasta || c.nome, pasta: true, tipo: 'Pasta de cliente', data: c.mod, bytes: c.bytes, onde: '' };
}

export type ColunaDoExplorador = 'nome' | 'data' | 'tipo' | 'tamanho';

/** Como o Explorador: as pastas sempre em cima; dentro de cada grupo, pela coluna (empate: pelo nome). */
export function ordenarEntradas<T extends EntradaDoExplorador>(lista: readonly T[], coluna: ColunaDoExplorador, desc: boolean): T[] {
  const sinal = desc ? -1 : 1;
  const porColuna = (a: T, b: T) => {
    if (coluna === 'data') return (a.data || '').localeCompare(b.data || '');
    if (coluna === 'tipo') return ordemNatural.compare(a.tipo, b.tipo);
    if (coluna === 'tamanho') return a.bytes - b.bytes;
    return 0;
  };
  return [...lista].sort((a, b) => (a.pasta === b.pasta ? 0 : a.pasta ? -1 : 1)
    || sinal * (porColuna(a, b) || ordemNatural.compare(a.nome, b.nome)));
}

/** Um grupo da lista do Drive, como os do Explorador do Windows ("Ontem", "Semana passada"). */
export interface GrupoDeData<T> { id: string; rotulo: string; itens: T[] }

const GRUPOS_DE_DATA = ['Hoje', 'Ontem', 'Anteriormente nesta semana', 'Semana passada', 'Anteriormente neste mês', 'Mês passado', 'Anteriormente neste ano', 'Há muito tempo', 'Sem data'];

function grupoDaData(iso: string | null, agora: Date): number {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return 8;
  const [a, m, dia] = [agora.getFullYear(), agora.getMonth(), agora.getDate()];
  if (d >= new Date(a, m, dia)) return 0;
  if (d >= new Date(a, m, dia - 1)) return 1;
  // a semana começa no domingo, como no calendário daqui
  if (d >= new Date(a, m, dia - agora.getDay())) return 2;
  if (d >= new Date(a, m, dia - agora.getDay() - 7)) return 3;
  if (d >= new Date(a, m, 1)) return 4;
  if (d >= new Date(a, m - 1, 1)) return 5;
  return d >= new Date(a, 0, 1) ? 6 : 7;
}

/** A lista já ordenada, separada por quando foi modificada: do mais novo ao mais velho (ou o contrário); dentro do grupo, a ordem que veio. */
export function agruparPorData<T extends { data: string | null }>(lista: readonly T[], agora: Date, antigosPrimeiro = false): GrupoDeData<T>[] {
  const grupos = GRUPOS_DE_DATA.map((rotulo, i) => ({ id: String(i), rotulo, itens: [] as T[] }));
  for (const x of lista) grupos[grupoDaData(x.data, agora)].itens.push(x);
  const cheios = grupos.filter(g => g.itens.length);
  return antigosPrimeiro ? cheios.reverse() : cheios;
}

/** Uma linha da árvore (painel da esquerda): a pasta de cliente (nível 0) e as pastas de dentro. */
export interface NoDaArvore {
  id: string;
  nome: string;
  nivel: number;
  /** a pasta de cliente onde ele está */
  cliente: string;
  /** tem pasta dentro (mostra a setinha) */
  temFilhos: boolean;
  aberto: boolean;
  /** aberto, mas as pastas de dentro ainda estão chegando do banco */
  carregando: boolean;
  /** um arquivo (com comArquivos): sem setinha; clicar abre */
  arquivo?: boolean;
}

/**
 * A árvore achatada na ordem de desenho: cada pasta de cliente e, se aberta, as pastas de dentro (só pastas, como
 * no painel de navegação do Windows). `itensDe` só é chamado para os clientes abertos (o banco lê sob demanda).
 * comArquivos: os arquivos também, depois das pastas de cada nível (como a árvore do GitHub).
 */
export function linhasDaArvore(
  clientes: readonly PastaDeCliente[],
  aberto: (id: string) => boolean,
  itensDe: (cliente: string) => { carregados: boolean; itens: readonly ItemDoDrive[] },
  comArquivos = false,
): NoDaArvore[] {
  const saida: NoDaArvore[] = [];
  for (const c of clientes) {
    const no: NoDaArvore = { id: c.id, nome: c.nomePasta || c.nome, nivel: 0, cliente: c.id, temFilhos: c.pastas > 0 || (comArquivos && c.arquivos > 0), aberto: aberto(c.id), carregando: false };
    saida.push(no);
    if (!no.aberto || !no.temFilhos) continue;
    const { carregados, itens } = itensDe(c.id);
    if (!carregados) { no.carregando = true; continue; }
    const pastas = new Map<string, ItemDoDrive[]>();
    const arquivos = new Map<string, ItemDoDrive[]>();
    for (const x of itens) {
      const m = x.t === 'd' ? pastas : comArquivos ? arquivos : null;
      if (!m) continue;
      const l = m.get(x.p); if (l) l.push(x); else m.set(x.p, [x]);
    }
    const descer = (pai: string, nivel: number) => {
      if (nivel > 40) return;
      for (const x of (pastas.get(pai) || []).sort((a, b) => ordemNatural.compare(a.n, b.n))) {
        const n: NoDaArvore = { id: x.i, nome: x.n, nivel, cliente: c.id, temFilhos: pastas.has(x.i) || arquivos.has(x.i), aberto: aberto(x.i), carregando: false };
        saida.push(n);
        if (n.aberto && n.temFilhos) descer(x.i, nivel + 1);
      }
      for (const x of (arquivos.get(pai) || []).sort((a, b) => ordemNatural.compare(a.n, b.n))) {
        saida.push({ id: x.i, nome: x.n, nivel, cliente: c.id, temFilhos: false, aberto: false, carregando: false, arquivo: true });
      }
    };
    descer(c.id, 1);
  }
  return saida;
}

// ---------- "Atualizar o mapa" (pedidosMapaDrive, 01/10/2026) ----------
// O robô relê na hora uma pasta de cliente (segundos) ou a pasta do ano inteira (~1 min) e responde no pedido.

export interface AndamentoDoMapa {
  status: 'pendente' | 'atualizando' | 'pronto' | 'erro';
  pastas?: number;
  arquivos?: number;
  erro?: string;
}

export function andamentoDoMapa(doc: Record<string, unknown> | null | undefined): AndamentoDoMapa {
  const d = doc || {};
  const status = d.status === 'atualizando' || d.status === 'pronto' || d.status === 'erro' ? d.status : 'pendente';
  const a: AndamentoDoMapa = { status };
  if (typeof d.pastas === 'number') a.pastas = d.pastas;
  if (typeof d.arquivos === 'number') a.arquivos = d.arquivos;
  if (d.erro) a.erro = texto(d.erro);
  return a;
}
