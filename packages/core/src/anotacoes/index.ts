// As Anotações do nads (21/12/2026: "iremos precisar de uma anotação no estilo notion, para anotar coisas na pegada
// scratchpad"): páginas de rascunho de cada pessoa, feitas de blocos como no Notion — texto, títulos, listas, tarefas com
// caixinha, bloco que abre e fecha, citação, destaque, código e divisor; com recuo (Tab), cor e o ícone da página. Cada um vê
// só as suas (usuarios/{uid}/rascunhos, como as Anotações do Entregas).
// Aqui fica só o Model: os blocos, os atalhos de digitação (# , - , [] , > …), o Enter, o Backspace, o recuo, o arrastar e o
// que vai para o banco.

export type TipoDeBloco = 'texto' | 'titulo1' | 'titulo2' | 'titulo3' | 'lista' | 'numerada' | 'tarefa' | 'alternar' | 'citacao' | 'destaque' | 'codigo' | 'divisor';
export const TIPOS_DE_BLOCO: readonly TipoDeBloco[] = ['texto', 'titulo1', 'titulo2', 'titulo3', 'lista', 'numerada', 'tarefa', 'alternar', 'citacao', 'destaque', 'codigo', 'divisor'];

export const ROTULO_DO_TIPO: Record<TipoDeBloco, string> = {
  texto: 'Texto', titulo1: 'Título 1', titulo2: 'Título 2', titulo3: 'Título 3', lista: 'Lista', numerada: 'Lista numerada',
  tarefa: 'Tarefa', alternar: 'Abre e fecha', citacao: 'Citação', destaque: 'Destaque', codigo: 'Código', divisor: 'Divisor',
};

/** as cores do Notion: do texto, ou do fundo (fundo-…) */
export const CORES = ['cinza', 'marrom', 'laranja', 'amarelo', 'verde', 'azul', 'roxo', 'rosa', 'vermelho'] as const;
export type Cor = typeof CORES[number];
export type CorDoBloco = Cor | `fundo-${Cor}`;
export const ROTULO_DA_COR: Record<Cor, string> = {
  cinza: 'Cinza', marrom: 'Marrom', laranja: 'Laranja', amarelo: 'Amarelo', verde: 'Verde', azul: 'Azul', roxo: 'Roxo', rosa: 'Rosa', vermelho: 'Vermelho',
};
const COR_VALIDA = new Set<string>([...CORES, ...CORES.map(c => 'fundo-' + c)]);

/** o recuo máximo (Tab) */
export const MAX_NIVEL = 6;

export interface Bloco {
  id: string;
  tipo: TipoDeBloco;
  texto: string;
  /** só nas tarefas */
  feito?: boolean;
  /** o recuo (Tab), de 0 a MAX_NIVEL; sem ele, 0 */
  nivel?: number;
  /** só no bloco que abre e fecha: aberto mostra os blocos recuados embaixo dele */
  aberto?: boolean;
  /** a cor do texto ou do fundo */
  cor?: CorDoBloco;
}

export interface PaginaDeRascunho {
  id: string;
  /** o ícone da página (como o do Notion), um de ICONES_DA_PAGINA; sem ícone, não existe */
  icone?: IconeDaPagina;
  titulo: string;
  blocos: Bloco[];
  criadoEm: string;
  atualizadoEm: string;
}

/** os ícones que o seletor da página oferece: os nomes dos ícones de traço do nads (21/12/2026, o dono: "pega icone nao emoji") */
export const ICONES_DA_PAGINA = [
  'fileText', 'checklist', 'calendar', 'clock', 'lampada', 'alfinete', 'alert', 'ajuda', 'alvo',
  'pasta', 'arquivo', 'briefcase', 'predio', 'landmark', 'cifrao', 'dinheiro', 'recibo', 'comprovante',
  'barChart', 'relatorio', 'equipe', 'usuario', 'telefone', 'envelope', 'mensagem', 'link', 'lock',
  'wrench', 'trofeu', 'sino', 'zap', 'escudo', 'mapaPin', 'caminhao', 'folhas', 'list',
] as const;
export type IconeDaPagina = (typeof ICONES_DA_PAGINA)[number];
/** o ícone guardado vale só se for um da lista (um nome velho ou estranho vira "sem ícone") */
export const iconeValido = (v: unknown): IconeDaPagina | '' => ((ICONES_DA_PAGINA as readonly string[]).includes(v as string) ? (v as IconeDaPagina) : '');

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

export function novoBloco(tipo: TipoDeBloco = 'texto', texto = '', nivel = 0): Bloco {
  const b: Bloco = { id: novoId(), tipo, texto };
  if (tipo === 'tarefa') b.feito = false;
  if (tipo === 'alternar') b.aberto = true;
  if (nivel > 0) b.nivel = nivel;
  return b;
}

export function novaPagina(agora = new Date().toISOString()): PaginaDeRascunho {
  return { id: novoId(), titulo: '', blocos: [novoBloco()], criadoEm: agora, atualizadoEm: agora };
}

export const nivelDe = (b: Bloco | undefined) => b?.nivel || 0;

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

// os atalhos do Notion: "> " é o bloco que abre e fecha; '" ' é a citação; "```" é o código
const ATALHOS: readonly [string, TipoDeBloco][] = [
  ['### ', 'titulo3'], ['## ', 'titulo2'], ['# ', 'titulo1'],
  ['- ', 'lista'], ['* ', 'lista'], ['1. ', 'numerada'],
  ['[] ', 'tarefa'], ['[ ] ', 'tarefa'], ['> ', 'alternar'], ['" ', 'citacao'], ['```', 'codigo'],
];

/**
 * O atalho de digitação do Notion: o texto do bloco começa com "# ", "- ", "[] ", "> "… e o bloco vira esse tipo, sem a
 * marca. "---" sozinho vira o divisor. Só no bloco de texto (num título, "- " fica como está). null quando não é atalho.
 */
export function atalhoDigitado(b: Bloco, texto: string): Bloco | null {
  if (b.tipo !== 'texto') return null;
  if (texto === '---') return trocarTipo({ ...b, texto: '' }, 'divisor');
  for (const [marca, tipo] of ATALHOS) {
    if (texto.startsWith(marca)) return trocarTipo({ ...b, texto: texto.slice(marca.length) }, tipo);
  }
  return null;
}

/** troca o tipo, mantendo o recuo e a cor; a tarefa leva a caixinha, o que abre e fecha nasce aberto */
export function trocarTipo(b: Bloco, tipo: TipoDeBloco): Bloco {
  const n: Bloco = { id: b.id, tipo, texto: tipo === 'divisor' ? '' : b.texto };
  if (tipo === 'tarefa') n.feito = !!b.feito;
  if (tipo === 'alternar') n.aberto = b.aberto ?? true;
  if (b.nivel) n.nivel = b.nivel;
  if (b.cor) n.cor = b.cor;
  return n;
}

/** os tipos que continuam no Enter (a lista segue lista; o título volta a texto) */
const CONTINUA: readonly TipoDeBloco[] = ['lista', 'numerada', 'tarefa', 'alternar'];

/**
 * O Enter no meio do bloco `i`, com o cursor em `pos`: o que está depois do cursor vai para um bloco novo logo abaixo, no
 * mesmo recuo. Lista, numerada, tarefa e o que abre e fecha continuam; o resto vira texto. Enter num item vazio primeiro tira
 * o recuo e depois a lista, como no Notion. No bloco que abre e fecha aberto, o novo entra dentro dele (recuado). Devolve os
 * blocos e o id do bloco que fica com o cursor (no começo dele).
 */
export function enter(blocos: Bloco[], i: number, pos: number): { blocos: Bloco[]; foco: string; posicao: number } {
  const b = blocos[i];
  if (!b) return { blocos, foco: '', posicao: 0 };
  const nivel = nivelDe(b);
  if (CONTINUA.includes(b.tipo) && !b.texto) {
    const t = nivel > 0 ? { ...b, nivel: nivel - 1 || undefined } : trocarTipo(b, 'texto');
    if (!t.nivel) delete t.nivel;
    return { blocos: substituir(blocos, i, [t]), foco: b.id, posicao: 0 };
  }
  if (b.tipo === 'divisor') {
    const n = novoBloco('texto', '', nivel);
    return { blocos: substituir(blocos, i, [b, n]), foco: n.id, posicao: 0 };
  }
  const p = Math.max(0, Math.min(pos, b.texto.length));
  const tipoNovo: TipoDeBloco = CONTINUA.includes(b.tipo) ? b.tipo : 'texto';
  // Enter no começo: a linha vazia sobe e o bloco desce, inteiro
  if (p === 0 && b.texto) {
    const vazio = novoBloco(tipoNovo, '', nivel);
    return { blocos: substituir(blocos, i, [vazio, b]), foco: b.id, posicao: 0 };
  }
  const antes = { ...b, texto: b.texto.slice(0, p) };
  // no que abre e fecha aberto, o resto do texto vira o primeiro bloco de dentro (como no Notion)
  if (b.tipo === 'alternar' && b.aberto !== false) {
    const dentro = novoBloco('texto', b.texto.slice(p), nivel + 1 > MAX_NIVEL ? MAX_NIVEL : nivel + 1);
    return { blocos: substituir(blocos, i, [antes, dentro]), foco: dentro.id, posicao: 0 };
  }
  // fechado, o novo vem depois de tudo o que está escondido dentro dele
  const fim = b.tipo === 'alternar' ? fimDaArvore(blocos, i) : i;
  const n = novoBloco(tipoNovo, b.texto.slice(p), nivel);
  const l = substituir(blocos, i, [antes]);
  return { blocos: [...l.slice(0, fim + 1), n, ...l.slice(fim + 1)], foco: n.id, posicao: 0 };
}

/**
 * O Backspace no começo do bloco `i`: um bloco com tipo volta a ser texto (como no Notion); um texto recuado perde o recuo;
 * um texto sem recuo se junta ao de cima, com o cursor onde os dois se encontram. O divisor de cima sai inteiro. null quando
 * não há o que fazer (o primeiro bloco).
 */
export function backspaceNoComeco(blocos: Bloco[], i: number): { blocos: Bloco[]; foco: string; posicao: number } | null {
  const b = blocos[i];
  if (!b) return null;
  if (b.tipo !== 'texto') return { blocos: substituir(blocos, i, [trocarTipo(b, 'texto')]), foco: b.id, posicao: 0 };
  if (nivelDe(b) > 0) { const r = recuar(blocos, i, -1); return r && { blocos: r, foco: b.id, posicao: 0 }; }
  if (i === 0) return null;
  const cima = blocos[i - 1];
  if (cima.tipo === 'divisor') return { blocos: substituir(blocos, i - 1, []), foco: b.id, posicao: 0 };
  const juntos = { ...cima, texto: cima.texto + b.texto };
  const sem = substituir(blocos, i, []);
  return { blocos: substituir(sem, i - 1, [juntos]), foco: cima.id, posicao: cima.texto.length };
}

/** o último índice da árvore do bloco `i` (ele e os blocos mais recuados logo abaixo dele) */
export function fimDaArvore(blocos: Bloco[], i: number): number {
  const n = nivelDe(blocos[i]);
  let j = i;
  while (j + 1 < blocos.length && nivelDe(blocos[j + 1]) > n) j++;
  return j;
}

/**
 * O Tab (1) e o Shift+Tab (-1): o bloco e os de dentro dele ganham ou perdem um recuo. Só recua debaixo de um bloco do mesmo
 * nível ou mais fundo (não dá para pular dois níveis), como no Notion. null quando não dá.
 */
export function recuar(blocos: Bloco[], i: number, direcao: 1 | -1): Bloco[] | null {
  const b = blocos[i];
  if (!b) return null;
  const n = nivelDe(b);
  if (direcao === 1 && (i === 0 || n + 1 > nivelDe(blocos[i - 1]) + 1 || n + 1 > MAX_NIVEL)) return null;
  if (direcao === -1 && n === 0) return null;
  const fim = fimDaArvore(blocos, i);
  return blocos.map((x, j) => {
    if (j < i || j > fim) return x;
    const novo = nivelDe(x) + direcao;
    const y = { ...x };
    if (novo > 0) y.nivel = novo; else delete y.nivel;
    return y;
  });
}

/** Os índices dos blocos à vista: os que estão dentro de um "abre e fecha" fechado somem (o bloco dele continua). */
export function blocosVisiveis(blocos: Bloco[]): number[] {
  const vis: number[] = [];
  let escondeAbaixoDe = Infinity;
  blocos.forEach((b, i) => {
    const n = nivelDe(b);
    if (n > escondeAbaixoDe) return;
    escondeAbaixoDe = Infinity;
    vis.push(i);
    if (b.tipo === 'alternar' && b.aberto === false) escondeAbaixoDe = n;
  });
  return vis;
}

/** o bloco que abre e fecha tem algo dentro? (para mostrar "vazio" quando aberto sem nada) */
export const temFilhos = (blocos: Bloco[], i: number) => fimDaArvore(blocos, i) > i;

/** o número do item na lista numerada (conta os numerados seguidos acima no mesmo recuo, como no Notion) */
export function numeroDoItem(blocos: Bloco[], i: number): number {
  const n = nivelDe(blocos[i]);
  let k = 1;
  for (let j = i - 1; j >= 0; j--) {
    const nj = nivelDe(blocos[j]);
    if (nj > n) continue;
    if (nj < n || blocos[j].tipo !== 'numerada') break;
    k++;
  }
  return k;
}

/** quantas tarefas a página tem e quantas estão feitas */
export function contarTarefas(blocos: Bloco[]): { feitas: number; total: number } {
  const t = blocos.filter(b => b.tipo === 'tarefa');
  return { feitas: t.filter(b => b.feito).length, total: t.length };
}

/** a cópia da página (o Duplicar do botão direito): ids novos, " (cópia)" no título, datas de agora */
export function duplicarPagina(p: PaginaDeRascunho, agora = new Date().toISOString()): PaginaDeRascunho {
  const titulo = p.titulo.trim() ? (p.titulo.trim() + ' (cópia)').slice(0, MAX_TITULO) : '';
  return { ...p, id: novoId(), titulo, blocos: p.blocos.map(b => ({ ...b, id: novoId() })), criadoEm: agora, atualizadoEm: agora };
}

/** a página em texto simples, no jeito do Markdown (o "Copiar o texto" do botão direito): título, recuo de 2 espaços por nível */
export function textoDaPagina(p: Pick<PaginaDeRascunho, 'titulo' | 'blocos'>): string {
  const linhas: string[] = [];
  if (p.titulo.trim()) linhas.push('# ' + p.titulo.trim(), '');
  p.blocos.forEach((b, i) => {
    const recuo = '  '.repeat(nivelDe(b));
    const t = b.texto;
    switch (b.tipo) {
      case 'titulo1': linhas.push('', '## ' + t); break;
      case 'titulo2': linhas.push('', '### ' + t); break;
      case 'titulo3': linhas.push('', '#### ' + t); break;
      case 'lista': linhas.push(recuo + '- ' + t); break;
      case 'numerada': linhas.push(recuo + numeroDoItem(p.blocos, i) + '. ' + t); break;
      case 'tarefa': linhas.push(recuo + (b.feito ? '- [x] ' : '- [ ] ') + t); break;
      case 'citacao': linhas.push(recuo + '> ' + t); break;
      case 'destaque': linhas.push(recuo + '💡 ' + t); break;
      case 'codigo': linhas.push('```', t, '```'); break;
      case 'divisor': linhas.push('---'); break;
      default: linhas.push(recuo + t);
    }
  });
  const nl = String.fromCharCode(10);
  let r = linhas.join(nl);
  while (r.includes(nl + nl + nl)) r = r.split(nl + nl + nl).join(nl + nl);
  return r.trim() + nl;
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
  /** o que vai no quadradinho (T, H1, •, 1., ☐, ▸, ❝, 💡, </>, —) */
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
  { tipo: 'alternar', rotulo: 'Abre e fecha', marca: '▸', atalho: '>', nomes: ['abre e fecha', 'alternar', 'toggle', 'recolher', 'esconder', 'sanfona'], descricao: 'Esconda detalhes embaixo de uma linha.' },
  { tipo: 'citacao', rotulo: 'Citação', marca: '❝', atalho: '"', nomes: ['citacao', 'quote', 'aspas'], descricao: 'Destaque um trecho com a barra.' },
  { tipo: 'destaque', rotulo: 'Destaque', marca: '💡', atalho: '', nomes: ['destaque', 'callout', 'aviso', 'nota', 'lembrete'], descricao: 'Um aviso com ícone e fundo.' },
  { tipo: 'codigo', rotulo: 'Código', marca: '</>', atalho: '```', nomes: ['codigo', 'code', 'script', 'sql', 'monoespacado'], descricao: 'Texto como está, em fonte de código.' },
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
  const nivel = nivelDe(b);
  if (!sobra.trim()) {
    const t = trocarTipo({ ...b, texto: '' }, tipo);
    if (tipo !== 'divisor') return { blocos: substituir(blocos, i, [t]), foco: b.id, posicao: 0 };
    const n = novoBloco('texto', '', nivel);
    return { blocos: substituir(blocos, i, [t, n]), foco: n.id, posicao: 0 };
  }
  const n = novoBloco(tipo, '', nivel);
  const depois = tipo === 'divisor' ? [n, novoBloco('texto', '', nivel)] : [n];
  return { blocos: substituir(blocos, i, [{ ...b, texto: sobra.trimEnd() }, ...depois]), foco: depois[depois.length - 1].id, posicao: 0 };
}

/** o bloco (com o que está dentro dele) copiado logo abaixo (o Duplicar do Notion), com ids novos */
export function duplicarBloco(blocos: Bloco[], i: number): { blocos: Bloco[]; foco: string } {
  const b = blocos[i];
  if (!b) return { blocos, foco: '' };
  const fim = fimDaArvore(blocos, i);
  const copia = blocos.slice(i, fim + 1).map(x => ({ ...x, id: novoId() }));
  return { blocos: [...blocos.slice(0, fim + 1), ...copia, ...blocos.slice(fim + 1)], foco: copia[0].id };
}

/** o bloco uma posição acima (-1) ou abaixo (1); null quando já está na ponta */
export function moverBloco(blocos: Bloco[], i: number, direcao: 1 | -1): Bloco[] | null {
  const j = i + direcao;
  if (!blocos[i] || j < 0 || j >= blocos.length) return null;
  const l = blocos.slice();
  [l[i], l[j]] = [l[j], l[i]];
  return l;
}

/**
 * O arrastar pela alça ⋮⋮: o bloco `de` (com o que está dentro dele) vai para antes ou depois do bloco `alvo`, no recuo do
 * alvo. Depois de um bloco com coisas dentro, vai depois de tudo. null quando não muda nada ou o alvo está dentro do próprio.
 */
export function moverPara(blocos: Bloco[], de: string, alvo: string, depois: boolean): Bloco[] | null {
  const i = blocos.findIndex(b => b.id === de);
  const a = blocos.findIndex(b => b.id === alvo);
  if (i < 0 || a < 0 || i === a) return null;
  const fim = fimDaArvore(blocos, i);
  if (a > i && a <= fim) return null;
  const delta = nivelDe(blocos[a]) - nivelDe(blocos[i]);
  const arvore = blocos.slice(i, fim + 1).map(x => {
    const y = { ...x };
    const n = Math.max(0, Math.min(MAX_NIVEL, nivelDe(x) + delta));
    if (n > 0) y.nivel = n; else delete y.nivel;
    return y;
  });
  const sem = [...blocos.slice(0, i), ...blocos.slice(fim + 1)];
  const a2 = sem.findIndex(b => b.id === alvo);
  const onde = depois ? fimDaArvore(sem, a2) + 1 : a2;
  const r = [...sem.slice(0, onde), ...arvore, ...sem.slice(onde)];
  return r.every((b, k) => b.id === blocos[k].id && nivelDe(b) === nivelDe(blocos[k])) ? null : r;
}

/** um bloco novo de texto logo abaixo, no mesmo recuo (o "+" do lado do bloco) */
export function blocoAbaixo(blocos: Bloco[], i: number): { blocos: Bloco[]; foco: string } {
  const n = novoBloco('texto', '', nivelDe(blocos[i]));
  return { blocos: [...blocos.slice(0, i + 1), n, ...blocos.slice(i + 1)], foco: n.id };
}

/** a cor do bloco (null tira a cor) */
export function pintar(b: Bloco, cor: CorDoBloco | null): Bloco {
  const y = { ...b };
  if (cor) y.cor = cor; else delete y.cor;
  return y;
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
  if (tipo === 'alternar') b.aberto = x.aberto !== false;
  const nivel = typeof x.nivel === 'number' ? Math.max(0, Math.min(MAX_NIVEL, Math.floor(x.nivel))) : 0;
  if (nivel > 0) b.nivel = nivel;
  if (typeof x.cor === 'string' && COR_VALIDA.has(x.cor)) b.cor = x.cor as CorDoBloco;
  return b;
}

/** A página lida do banco (usuarios/{uid}/rascunhos/{id}); sem blocos, fica com um texto vazio para digitar. */
export function lerPagina(id: string, v: Record<string, unknown>): PaginaDeRascunho {
  const blocos = (Array.isArray(v.blocos) ? v.blocos : []).map(lerBloco).filter((b): b is Bloco => !!b).slice(0, MAX_BLOCOS);
  const p: PaginaDeRascunho = {
    id,
    titulo: texto(v.titulo, MAX_TITULO),
    blocos: blocos.length ? blocos : [novoBloco()],
    criadoEm: texto(v.criadoEm, 40),
    atualizadoEm: texto(v.atualizadoEm, 40) || texto(v.criadoEm, 40),
  };
  const icone = iconeValido(v.icone);
  if (icone) p.icone = icone;
  return p;
}

/** O que vai para o banco: só os campos que a regra aceita, cortados no tamanho dela (o que é vazio ou padrão não vai). */
export function paraOBanco(p: PaginaDeRascunho): { titulo: string; icone?: string; blocos: Bloco[]; criadoEm: string; atualizadoEm: string } {
  const r: { titulo: string; icone?: string; blocos: Bloco[]; criadoEm: string; atualizadoEm: string } = {
    titulo: p.titulo.slice(0, MAX_TITULO),
    blocos: p.blocos.slice(0, MAX_BLOCOS).map(b => {
      const y: Bloco = { id: b.id, tipo: b.tipo, texto: b.tipo === 'divisor' ? '' : b.texto.slice(0, MAX_TEXTO) };
      if (b.tipo === 'tarefa') y.feito = !!b.feito;
      if (b.tipo === 'alternar') y.aberto = b.aberto !== false;
      if (b.nivel && b.nivel > 0) y.nivel = Math.min(MAX_NIVEL, b.nivel);
      if (b.cor && COR_VALIDA.has(b.cor)) y.cor = b.cor;
      return y;
    }),
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
  if (iconeValido(p.icone)) r.icone = p.icone;
  return r;
}
