// As Anotações do nads (21/12/2026: "iremos precisar de uma anotação no estilo notion, para anotar coisas na pegada
// scratchpad"): páginas de rascunho de cada pessoa, feitas de blocos como no Notion — texto, títulos, listas, tarefas com
// caixinha, citação e divisor. Cada um vê só as suas (usuarios/{uid}/rascunhos, como as Anotações do Entregas).
// Aqui fica só o Model: os blocos, os atalhos de digitação (# , - , [] …), o Enter e o Backspace, e o que vai para o banco.

export type TipoDeBloco = 'texto' | 'titulo1' | 'titulo2' | 'titulo3' | 'lista' | 'numerada' | 'tarefa' | 'citacao' | 'divisor';
export const TIPOS_DE_BLOCO: readonly TipoDeBloco[] = ['texto', 'titulo1', 'titulo2', 'titulo3', 'lista', 'numerada', 'tarefa', 'citacao', 'divisor'];

export const ROTULO_DO_TIPO: Record<TipoDeBloco, string> = {
  texto: 'Texto', titulo1: 'Título 1', titulo2: 'Título 2', titulo3: 'Título 3', lista: 'Lista', numerada: 'Lista numerada',
  tarefa: 'Tarefa', citacao: 'Citação', divisor: 'Divisor',
};

export interface Bloco {
  id: string;
  tipo: TipoDeBloco;
  texto: string;
  /** só nas tarefas */
  feito?: boolean;
}

export interface PaginaDeRascunho {
  id: string;
  titulo: string;
  blocos: Bloco[];
  criadoEm: string;
  atualizadoEm: string;
}

/** o teto de blocos por página (o documento do banco tem 1 MB; a regra confere o mesmo número) */
export const MAX_BLOCOS = 2000;
export const MAX_TEXTO = 5000;
export const MAX_TITULO = 200;

let seq = 0;
/** um id curto, único no navegador */
export function novoId(): string {
  seq = (seq + 1) % 1e6;
  return Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 6);
}

export function novoBloco(tipo: TipoDeBloco = 'texto', texto = ''): Bloco {
  return tipo === 'tarefa' ? { id: novoId(), tipo, texto, feito: false } : { id: novoId(), tipo, texto };
}

export function novaPagina(agora = new Date().toISOString()): PaginaDeRascunho {
  return { id: novoId(), titulo: '', blocos: [novoBloco()], criadoEm: agora, atualizadoEm: agora };
}

/** O nome na lista: o título; sem título, o começo do primeiro texto; sem nada, "Sem título". */
export function nomeDaPagina(p: Pick<PaginaDeRascunho, 'titulo' | 'blocos'>): string {
  const t = p.titulo.trim();
  if (t) return t;
  const primeiro = p.blocos.find(b => b.texto.trim());
  if (!primeiro) return 'Sem título';
  const s = primeiro.texto.trim().split('\n')[0];
  return s.length > 60 ? s.slice(0, 59) + '…' : s;
}

/** As páginas na lista: a mexida por último primeiro. */
export function ordenarPaginas(lista: PaginaDeRascunho[]): PaginaDeRascunho[] {
  return lista.slice().sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm) || b.criadoEm.localeCompare(a.criadoEm));
}

/** A busca da lista: pelo título e pelo texto dos blocos, sem acento e sem diferença de maiúscula. */
export function buscarPaginas(lista: PaginaDeRascunho[], termo: string): PaginaDeRascunho[] {
  const t = simples(termo.trim());
  if (!t) return lista;
  return lista.filter(p => simples(p.titulo).includes(t) || p.blocos.some(b => simples(b.texto).includes(t)));
}
const simples = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const ATALHOS: readonly [string, TipoDeBloco][] = [
  ['### ', 'titulo3'], ['## ', 'titulo2'], ['# ', 'titulo1'],
  ['- ', 'lista'], ['* ', 'lista'], ['1. ', 'numerada'],
  ['[] ', 'tarefa'], ['[ ] ', 'tarefa'], ['> ', 'citacao'],
];

/**
 * O atalho de digitação do Notion: o texto do bloco começa com "# ", "- ", "[] ", "> "… e o bloco vira esse tipo, sem a
 * marca. "---" sozinho vira o divisor. Só no bloco de texto (num título, "- " fica como está). null quando não é atalho.
 */
export function atalhoDigitado(b: Bloco, texto: string): Bloco | null {
  if (b.tipo !== 'texto') return null;
  if (texto === '---') return { id: b.id, tipo: 'divisor', texto: '' };
  for (const [marca, tipo] of ATALHOS) {
    if (texto.startsWith(marca)) return trocarTipo({ ...b, texto: texto.slice(marca.length) }, tipo);
  }
  return null;
}

export function trocarTipo(b: Bloco, tipo: TipoDeBloco): Bloco {
  const texto = tipo === 'divisor' ? '' : b.texto;
  return tipo === 'tarefa' ? { id: b.id, tipo, texto, feito: !!b.feito } : { id: b.id, tipo, texto };
}

/** os tipos que continuam no Enter (a lista segue lista; o título volta a texto) */
const CONTINUA: readonly TipoDeBloco[] = ['lista', 'numerada', 'tarefa'];

/**
 * O Enter no meio do bloco `i`, com o cursor em `pos`: o que está depois do cursor vai para um bloco novo logo abaixo.
 * Lista, numerada e tarefa continuam; o resto vira texto. Enter num item de lista vazio tira a lista (vira texto), como no
 * Notion. Devolve os blocos e o id do bloco que fica com o cursor (no começo dele).
 */
export function enter(blocos: Bloco[], i: number, pos: number): { blocos: Bloco[]; foco: string; posicao: number } {
  const b = blocos[i];
  if (!b) return { blocos, foco: '', posicao: 0 };
  if (CONTINUA.includes(b.tipo) && !b.texto) {
    const t = trocarTipo(b, 'texto');
    return { blocos: substituir(blocos, i, [t]), foco: b.id, posicao: 0 };
  }
  if (b.tipo === 'divisor') {
    const n = novoBloco();
    return { blocos: substituir(blocos, i, [b, n]), foco: n.id, posicao: 0 };
  }
  const p = Math.max(0, Math.min(pos, b.texto.length));
  const antes = { ...b, texto: b.texto.slice(0, p) };
  const n = novoBloco(CONTINUA.includes(b.tipo) ? b.tipo : 'texto', b.texto.slice(p));
  // Enter no começo de um título: a linha vazia sobe e o título desce, inteiro
  if (p === 0 && b.texto) {
    const vazio = novoBloco(CONTINUA.includes(b.tipo) ? b.tipo : 'texto');
    return { blocos: substituir(blocos, i, [vazio, b]), foco: b.id, posicao: 0 };
  }
  return { blocos: substituir(blocos, i, [antes, n]), foco: n.id, posicao: 0 };
}

/**
 * O Backspace no começo do bloco `i`: um bloco com tipo volta a ser texto (como no Notion); um texto se junta ao de cima,
 * com o cursor onde os dois se encontram. O divisor de cima sai inteiro. null quando não há o que fazer (o primeiro bloco).
 */
export function backspaceNoComeco(blocos: Bloco[], i: number): { blocos: Bloco[]; foco: string; posicao: number } | null {
  const b = blocos[i];
  if (!b) return null;
  if (b.tipo !== 'texto') return { blocos: substituir(blocos, i, [trocarTipo(b, 'texto')]), foco: b.id, posicao: 0 };
  if (i === 0) return null;
  const cima = blocos[i - 1];
  if (cima.tipo === 'divisor') return { blocos: substituir(blocos, i - 1, []), foco: b.id, posicao: 0 };
  const juntos = { ...cima, texto: cima.texto + b.texto };
  const sem = substituir(blocos, i, []);
  return { blocos: substituir(sem, i - 1, [juntos]), foco: cima.id, posicao: cima.texto.length };
}

/** o número do item na lista numerada (conta os numerados seguidos acima, como no Notion) */
export function numeroDoItem(blocos: Bloco[], i: number): number {
  let n = 1;
  for (let j = i - 1; j >= 0 && blocos[j].tipo === 'numerada'; j--) n++;
  return n;
}

/** quantas tarefas a página tem e quantas estão feitas */
export function contarTarefas(blocos: Bloco[]): { feitas: number; total: number } {
  const t = blocos.filter(b => b.tipo === 'tarefa');
  return { feitas: t.filter(b => b.feito).length, total: t.length };
}

function substituir<T>(lista: T[], i: number, novos: T[]): T[] {
  return [...lista.slice(0, i), ...novos, ...lista.slice(i + 1)];
}

// ---------------------------------------------------------------------------------------------------------------------
// o menu dos blocos (21/12/2026, "pesquisa o notion e melhora isso"): como o "Transformar em" e o "/" do Notion — cada tipo
// com um quadradinho que mostra o jeito dele, o nome, o atalho de digitação e os nomes pelos quais a busca do "/" o acha
// ---------------------------------------------------------------------------------------------------------------------

export interface ItemDoMenu {
  tipo: TipoDeBloco;
  rotulo: string;
  /** o que vai no quadradinho (T, H1, •, 1., ☐, ❝, —) */
  marca: string;
  /** o atalho de digitação, para lembrar */
  atalho: string;
  /** outros nomes que a busca do "/" aceita (sem acento) */
  nomes: string[];
  /** a linha curta embaixo do nome, no menu do "/" */
  descricao: string;
}

export const ITENS_DO_MENU: readonly ItemDoMenu[] = [
  { tipo: 'texto', rotulo: 'Texto', marca: 'T', atalho: '', nomes: ['texto', 'paragrafo', 'text', 'normal'], descricao: 'Comece a escrever, sem formatação.' },
  { tipo: 'titulo1', rotulo: 'Título 1', marca: 'H1', atalho: '#', nomes: ['titulo', 'titulo 1', 'h1', 'heading', 'cabecalho'], descricao: 'Título grande de seção.' },
  { tipo: 'titulo2', rotulo: 'Título 2', marca: 'H2', atalho: '##', nomes: ['titulo', 'titulo 2', 'h2', 'subtitulo', 'heading'], descricao: 'Título médio de seção.' },
  { tipo: 'titulo3', rotulo: 'Título 3', marca: 'H3', atalho: '###', nomes: ['titulo', 'titulo 3', 'h3', 'heading'], descricao: 'Título pequeno de seção.' },
  { tipo: 'lista', rotulo: 'Lista', marca: '•', atalho: '-', nomes: ['lista', 'marcador', 'bullet', 'topicos', 'pontos'], descricao: 'Uma lista simples, com marcadores.' },
  { tipo: 'numerada', rotulo: 'Lista numerada', marca: '1.', atalho: '1.', nomes: ['numerada', 'lista numerada', 'numero', 'numbered', 'ordem'], descricao: 'Uma lista com números.' },
  { tipo: 'tarefa', rotulo: 'Tarefa', marca: '☐', atalho: '[]', nomes: ['tarefa', 'checkbox', 'caixinha', 'todo', 'fazer', 'check'], descricao: 'Acompanhe o que falta com a caixinha.' },
  { tipo: 'citacao', rotulo: 'Citação', marca: '❝', atalho: '>', nomes: ['citacao', 'quote', 'destaque', 'aspas'], descricao: 'Destaque um trecho.' },
  { tipo: 'divisor', rotulo: 'Divisor', marca: '—', atalho: '---', nomes: ['divisor', 'linha', 'separador', 'divider', 'hr'], descricao: 'Separe as partes da página.' },
];

/** os itens que a busca do "/" acha: pelo começo do nome ou de um dos outros nomes, sem acento; vazio = todos */
export function filtrarItens(termo: string): ItemDoMenu[] {
  const t = simples(termo.trim());
  if (!t) return ITENS_DO_MENU.slice();
  return ITENS_DO_MENU.filter(i => [i.rotulo, ...i.nomes].some(n => simples(n).startsWith(t) || simples(n).split(' ').some(p => p.startsWith(t))));
}

/**
 * O "/" digitado antes do cursor (no começo do bloco ou depois de um espaço), com o que veio depois dele: é a busca do menu.
 * null quando não há "/" aberto (um espaço depois dele fecha, como no Notion).
 */
export function barraAntesDoCursor(texto: string, cursor: number): { inicio: number; termo: string } | null {
  const antes = texto.slice(0, cursor);
  const m = /(^|\s)\/([^\s/]{0,20})$/.exec(antes);
  if (!m) return null;
  return { inicio: antes.length - m[2].length - 1, termo: m[2] };
}

/**
 * Escolher um tipo no menu do "/": sai o "/busca" do texto. Bloco que fica vazio vira o tipo escolhido; com texto, o novo tipo
 * entra num bloco logo abaixo (como no Notion). Devolve os blocos e onde fica o cursor.
 */
export function escolherNaBarra(blocos: Bloco[], i: number, barra: { inicio: number; termo: string }, tipo: TipoDeBloco): { blocos: Bloco[]; foco: string; posicao: number } {
  const b = blocos[i];
  if (!b) return { blocos, foco: '', posicao: 0 };
  const fim = barra.inicio + 1 + barra.termo.length;
  const sobra = b.texto.slice(0, barra.inicio) + b.texto.slice(fim);
  if (!sobra.trim()) {
    const t = trocarTipo({ ...b, texto: '' }, tipo);
    if (tipo !== 'divisor') return { blocos: substituir(blocos, i, [t]), foco: b.id, posicao: 0 };
    const n = novoBloco();
    return { blocos: substituir(blocos, i, [t, n]), foco: n.id, posicao: 0 };
  }
  const n = novoBloco(tipo);
  const depois = tipo === 'divisor' ? [n, novoBloco()] : [n];
  return { blocos: substituir(blocos, i, [{ ...b, texto: sobra.trimEnd() }, ...depois]), foco: depois[depois.length - 1].id, posicao: 0 };
}

/** o bloco copiado logo abaixo dele (o Duplicar do Notion), com id novo */
export function duplicarBloco(blocos: Bloco[], i: number): { blocos: Bloco[]; foco: string } {
  const b = blocos[i];
  if (!b) return { blocos, foco: '' };
  const c = { ...b, id: novoId() };
  return { blocos: substituir(blocos, i, [b, c]), foco: c.id };
}

/** o bloco uma posição acima (-1) ou abaixo (1); null quando já está na ponta */
export function moverBloco(blocos: Bloco[], i: number, direcao: 1 | -1): Bloco[] | null {
  const j = i + direcao;
  if (!blocos[i] || j < 0 || j >= blocos.length) return null;
  const l = blocos.slice();
  [l[i], l[j]] = [l[j], l[i]];
  return l;
}

/** um bloco novo de texto logo abaixo (o "+" do lado do bloco) */
export function blocoAbaixo(blocos: Bloco[], i: number): { blocos: Bloco[]; foco: string } {
  const n = novoBloco();
  return { blocos: [...blocos.slice(0, i + 1), n, ...blocos.slice(i + 1)], foco: n.id };
}

// ---------------------------------------------------------------------------------------------------------------------
// banco
// ---------------------------------------------------------------------------------------------------------------------

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** O bloco lido do banco (o que não for reconhecido vira texto; nada se perde). */
export function lerBloco(v: unknown): Bloco | null {
  if (!v || typeof v !== 'object') return null;
  const x = v as Record<string, unknown>;
  const id = texto(x.id, 40) || novoId();
  const tipo = TIPOS_DE_BLOCO.includes(x.tipo as TipoDeBloco) ? (x.tipo as TipoDeBloco) : 'texto';
  const b: Bloco = { id, tipo, texto: tipo === 'divisor' ? '' : texto(x.texto, MAX_TEXTO) };
  if (tipo === 'tarefa') b.feito = x.feito === true;
  return b;
}

/** A página lida do banco (usuarios/{uid}/rascunhos/{id}); sem blocos, fica com um texto vazio para digitar. */
export function lerPagina(id: string, v: Record<string, unknown>): PaginaDeRascunho {
  const blocos = (Array.isArray(v.blocos) ? v.blocos : []).map(lerBloco).filter((b): b is Bloco => !!b).slice(0, MAX_BLOCOS);
  return {
    id,
    titulo: texto(v.titulo, MAX_TITULO),
    blocos: blocos.length ? blocos : [novoBloco()],
    criadoEm: texto(v.criadoEm, 40),
    atualizadoEm: texto(v.atualizadoEm, 40) || texto(v.criadoEm, 40),
  };
}

/** O que vai para o banco: só os campos que a regra aceita, cortados no tamanho dela. */
export function paraOBanco(p: PaginaDeRascunho): { titulo: string; blocos: Bloco[]; criadoEm: string; atualizadoEm: string } {
  return {
    titulo: p.titulo.slice(0, MAX_TITULO),
    blocos: p.blocos.slice(0, MAX_BLOCOS).map(b => {
      const t = b.tipo === 'divisor' ? '' : b.texto.slice(0, MAX_TEXTO);
      return b.tipo === 'tarefa' ? { id: b.id, tipo: b.tipo, texto: t, feito: !!b.feito } : { id: b.id, tipo: b.tipo, texto: t };
    }),
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
}
