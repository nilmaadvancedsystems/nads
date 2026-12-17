// O OCR do extrato escaneado (Vitor, 13/10/2026: "às vezes o cliente manda scanner ou algo do tipo"): o Tesseract roda
// aqui no navegador, com o português e o motor servidos pelo próprio site (/ocr/, copiados no build pelo vite.config):
// nada vai para fora. O PDF escaneado é desenhado página por página (pdf.js) e a imagem (foto, scanner) vai direto;
// cada linha que o OCR acha vira os pedaços com a posição, no mesmo formato do texto de um PDF, e o leitor de extrato
// do core faz o resto. Tudo só carrega na primeira vez que precisa (o motor tem uns 4 MB).
import type { extrator } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { pretoEBrancoNosPixels, type PedidoDoDesenho, type RespostaDoDesenho } from './desenhoDaPagina';
import { limiteDeOtsu } from './limiteDeOtsu';

type Item = extrator.ItemDeTexto;
/** a escala do desenho do PDF: 3 = ~216 dpi (Vitor, 14/10/2026: a 2 o BNB escaneado perdia linhas e trocava letras) */
const ESCALA = 3;
/** o limite do preto e branco: o que for mais claro vira branco (o zebrado cinza das tabelas some; o texto, mesmo azul, fica) */
const LIMITE_DO_PRETO = 175;
/** a imagem solta vira uma página do tamanho de um A4 (595 pontos de largura), como o PDF */
const LARGURA_A4 = 595;

type Trabalhador = { setParameters: (p: Record<string, string>) => Promise<unknown>; recognize: (img: HTMLCanvasElement | Blob, opts?: object, saida?: object) => Promise<{ data: Resultado }>; terminate: () => Promise<unknown> };
interface Caixa { x0: number; y0: number; x1: number; y1: number }
interface Resultado { blocks?: { paragraphs: { lines: { bbox: Caixa; words: { text: string; bbox: Caixa }[] }[] }[] }[] | null }

async function novoTrabalhador(): Promise<Trabalhador> {
  const { createWorker } = await import('tesseract.js');
  const t = await (createWorker('por', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', gzip: true }) as unknown as Promise<Trabalhador>);
  // a página como um bloco de linhas (o extrato é uma tabela): não junta duas linhas nem troca a ordem das palavras
  await t.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1', user_defined_dpi: String(Math.round(72 * ESCALA)) });
  return t;
}

let trabalhador: Promise<Trabalhador> | null = null;
function oTrabalhador(): Promise<Trabalhador> {
  if (!trabalhador) {
    trabalhador = novoTrabalhador();
    trabalhador.catch(() => { trabalhador = null; });
  }
  return trabalhador;
}

/** As palavras de uma imagem (o canvas da página, ou o arquivo da foto), em pontos com o y para cima (como o pdf.js). */
async function itensDaImagem(img: HTMLCanvasElement | Blob, alturaPx: number, escala: number, quem: Promise<Trabalhador> = oTrabalhador()): Promise<Item[]> {
  const t = await quem;
  const { data } = await t.recognize(img, {}, { blocks: true });
  const itens: Item[] = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    for (const w of l.words) {
      const texto = w.text.trim();
      // cada palavra na altura do meio dela (Vitor, 14/10/2026: com a altura da linha do OCR, duas linhas da tabela viravam
      // uma); o leitor junta de novo o que está na mesma altura
      const y = (alturaPx - (w.bbox.y0 + w.bbox.y1) / 2) / escala;
      // o traço ou a barra solta que o OCR inventa nas bordas da tabela não é texto
      if (texto && !/^[—–|_~=]+$/.test(texto)) itens.push({ texto, x: w.bbox.x0 / escala, y, largura: Math.max(1, (w.bbox.x1 - w.bbox.x0) / escala) });
    }
  }
  return itens;
}

/**
 * O limite do preto e branco: um número, 'otsu' (o corte pelo histograma da página) ou 'nenhum' (a imagem como veio; o Tesseract
 * faz a própria binarização). 17/12/2026: o comprovante escaneado do BB tem o texto cinza claro e o 175 fixo o apagava; no
 * laboratório, em 2 empresas, o 'nenhum' leu melhor que o 'otsu' e que o 175 (no BB da 413 o Otsu leu 10 de 11, mas com o valor
 * e o ano trocados em vários). O padrão continua 175, para o extrato zebrado.
 */
export type LimiteDoPreto = number | 'otsu' | 'nenhum';

/** A página em preto e branco: o cinza claro do fundo vira branco e o texto fica preto (o OCR erra menos). */
function pretoEBranco(ctx: CanvasRenderingContext2D, w: number, h: number, limite: LimiteDoPreto = LIMITE_DO_PRETO) {
  if (limite === 'nenhum') return;
  const img = ctx.getImageData(0, 0, w, h);
  pretoEBrancoNosPixels(img.data, limite === 'otsu' ? limiteDeOtsu(img.data, LIMITE_DO_PRETO) : limite);
  ctx.putImageData(img, 0, 0);
}

/** O Worker que faz as imagens da página fora da tela (desenhoDaPagina.worker.ts); null = este navegador não tem como. */
function desenhoForaDaTela(): { fazer(p: Omit<PedidoDoDesenho, 'id'>): Promise<Required<Omit<RespostaDoDesenho, 'erro' | 'id'>>>; fechar(): void } | null {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return null;
  let w: Worker;
  try { w = new Worker(new URL('./desenhoDaPagina.worker.ts', import.meta.url), { type: 'module' }); } catch { return null; }
  let proximo = 1;
  const esperando = new Map<number, { ok: (r: RespostaDoDesenho) => void; falha: (e: Error) => void }>();
  const falharTodos = (e: Error) => { for (const x of esperando.values()) x.falha(e); esperando.clear(); };
  w.onmessage = (e: MessageEvent<RespostaDoDesenho>) => { const x = esperando.get(e.data.id); esperando.delete(e.data.id); x?.ok(e.data); };
  w.onerror = e => { e.preventDefault(); falharTodos(new Error('o desenho fora da tela parou')); };
  return {
    fazer(p) {
      const id = proximo++;
      return new Promise((ok, falha) => {
        esperando.set(id, { ok: r => (r.erro || !r.imagem || !r.imagemParaLer ? falha(new Error(r.erro || 'sem a imagem da página')) : ok({ imagem: r.imagem, imagemParaLer: r.imagemParaLer, preta: r.preta ?? null })), falha });
        w.postMessage({ ...p, id } satisfies PedidoDoDesenho, [p.bitmap]);
      });
    },
    fechar() { w.terminate(); falharTodos(new Error('fechado')); },
  };
}


/** O OCR do arquivo: uma lista de pedaços por página (o formato do extrator.ItemDeTexto). aoAndar: as páginas já lidas (as Ferramentas mostram o andamento). */
export async function ocrDoArquivo(bytes: Uint8Array, tipo: 'pdf' | 'imagem', aoAndar?: (feitas: number, total: number) => void, limite: LimiteDoPreto = LIMITE_DO_PRETO): Promise<Item[][]> {
  if (tipo === 'imagem') {
    aoAndar?.(0, 1);
    // a foto também em preto e branco (o OCR erra menos)
    const bmp = await createImageBitmap(new Blob([bytes.slice()]));
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('o navegador não desenhou a imagem');
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    pretoEBranco(ctx, canvas.width, canvas.height, limite);
    const itens = await itensDaImagem(canvas, canvas.height, canvas.width / LARGURA_A4);
    canvas.width = canvas.height = 0;
    aoAndar?.(1, 1);
    return [itens];
  }
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const tarefa = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await tarefa.promise;
  try {
    const paginas: Item[][] = [];
    aoAndar?.(0, doc.numPages);
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const vista = pagina.getViewport({ scale: ESCALA });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vista.width);
      canvas.height = Math.ceil(vista.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('o navegador não desenhou a página');
      // fundo branco: o PDF escaneado às vezes vem com transparência
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // intent 'print': sem o requestAnimationFrame, que para quando a aba fica escondida (a pessoa troca de aba e o OCR
      // continuava parado)
      await pagina.render({ canvas, canvasContext: ctx, viewport: vista, intent: 'print' }).promise;
      pretoEBranco(ctx, canvas.width, canvas.height, limite);
      paginas.push(await itensDaImagem(canvas, canvas.height, ESCALA));
      aoAndar?.(n, doc.numPages);
      canvas.width = canvas.height = 0;
    }
    return paginas;
  } finally {
    await tarefa.destroy();
  }
}

/** Uma página desenhada (o "Conferir papéis" do LCDPR), ainda sem o OCR. */
export interface PaginaDesenhada {
  /** o texto que o PDF já trazia ('' = digitalizada: só o OCR, ou o Claude, sabe o que está escrito) */
  texto: string;
  /** os códigos de barras que o navegador achou */
  codigos: string[];
  /** a imagem para mostrar */
  imagem: Blob;
  /** a maior, para o Claude ler o escrito à mão */
  imagemParaLer: Blob;
  /** a página em preto e branco para o OCR (criarLeitoresDeOcr); null quando o texto veio no PDF */
  paraOcr: { imagem: Blob; altura: number; escala: number } | null;
}

/** largura da imagem que a tela mostra (o bastante para ler o "PG Sicoob 05/10" escrito à mão) */
const LARGURA_DA_IMAGEM = 1100;
/**
 * A imagem do escrito à mão (10/12/2026): a 1100 pixels o "PG / Sicoob" inclinado saía "76" e "5/10"; a 1700, certo nas
 * 142 páginas medidas. Vai num documento do banco (até 1 MB, em base64): a primeira que cabe.
 */
const IMAGENS_PARA_LER = [[1700, 0.82], [1700, 0.65], [1400, 0.65], [1100, 0.6]] as const;
const MAIOR_IMAGEM_PARA_LER = 720_000;
/**
 * a escala do desenho dos papéis: 4 = ~288 dpi, quase a do scanner (300). Abaixo disso o OCR embaralha a DANFE (a 180 dpi
 * a NF 9985 da Ditrasa saía como página sem leitura; a 288 dpi, o número, o CNPJ e o valor certos, em ~6 s); a 144 dpi
 * "2.454,48" virava "454,48". (Os minutos por página de antes eram o computador ocupado, não a escala.)
 */
const ESCALA_DOS_PAPEIS = 4;

interface Detector { detect(fonte: unknown): Promise<{ rawValue: string }[]> }

/** As palavras do OCR em linhas: a mesma altura vira uma linha, da esquerda para a direita. */
function linhasDosItens(itens: readonly Item[]): string {
  const ordem = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas: Item[][] = [];
  for (const i of ordem) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && Math.abs(ultima[0].y - i.y) < 4) ultima.push(i); else linhas.push([i]);
  }
  return linhas.map(l => l.sort((a, b) => a.x - b.x).map(i => i.texto).join(' ')).join('\n');
}

/**
 * Cada página do PDF digitalizado (ou a foto) desenhada uma vez: a imagem para a tela, os códigos de barras (o
 * BarcodeDetector, quando o navegador tem; o do Windows não tem), o texto do PDF (quando ele tem) e a imagem para o OCR.
 * Sem o OCR aqui (11/12/2026: "essa parte ta muito lenta"): ele leva uns 11 s por página, uma de cada vez, e a página só ia
 * para o Claude do PC depois dele; um PDF de 100 páginas levava 20 minutos. aoAndar: as páginas já desenhadas. parar: a
 * pessoa fechou a janela.
 */
export async function desenharPaginas(bytes: Uint8Array, tipo: 'pdf' | 'imagem', o: {
  aoAndar?: (feitas: number, total: number) => void; parar?: () => boolean; aoDesenhar: (pagina: PaginaDesenhada, indice: number) => void;
  /** antes de cada página: espera quem lê alcançar (11/12/2026, "fica travando quando eu troco de pagina": desenhar todas de uma vez
   *  ocupava a tela nos primeiros segundos) */
  antesDaPagina?: () => Promise<void>;
}): Promise<void> {
  const { aoAndar, parar, aoDesenhar, antesDaPagina } = o;
  const Construtor = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  const detector = Construtor ? new Construtor({ formats: ['code_128', 'qr_code', 'itf'] }) : null;
  const imagemDe = (canvas: HTMLCanvasElement, largura: number = LARGURA_DA_IMAGEM, qualidade: number = 0.82) => {
    const f = Math.min(1, largura / canvas.width);
    const menor = document.createElement('canvas');
    menor.width = Math.round(canvas.width * f); menor.height = Math.round(canvas.height * f);
    menor.getContext('2d')?.drawImage(canvas, 0, 0, menor.width, menor.height);
    return new Promise<Blob>((ok, falha) => menor.toBlob(b => { menor.width = menor.height = 0; if (b) ok(b); else falha(new Error('o navegador não gerou a imagem da página')); }, 'image/jpeg', qualidade));
  };
  const imagemParaLerDe = async (canvas: HTMLCanvasElement) => {
    let b: Blob | null = null;
    for (const [largura, qualidade] of IMAGENS_PARA_LER) {
      b = await imagemDe(canvas, largura, qualidade);
      if (b.size <= MAIOR_IMAGEM_PARA_LER) break;
    }
    return b as Blob;
  };
  const codigosDe = async (canvas: HTMLCanvasElement) => (detector ? (await detector.detect(canvas).catch(() => [])).map(c => c.rawValue) : []);
  // as imagens fora da tela quando o navegador deixa; senão, aqui mesmo (soltando a tela entre uma etapa e outra)
  let fora = desenhoForaDaTela();
  const paginaDoCanvas = async (canvas: HTMLCanvasElement, escala: number, textoDoPdf: string): Promise<PaginaDesenhada> => {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('o navegador não desenhou a página');
    const comTexto = textoDoPdf.replace(/\s/g, '').length >= 80;
    if (fora) {
      try {
        const codigos = await codigosDe(canvas);
        const r = await fora.fazer({ bitmap: await createImageBitmap(canvas), tela: [LARGURA_DA_IMAGEM, 0.82], paraLer: IMAGENS_PARA_LER, maiorParaLer: MAIOR_IMAGEM_PARA_LER, preto: !comTexto, limite: LIMITE_DO_PRETO });
        if (comTexto || !r.preta) return { texto: comTexto ? textoDoPdf : '', codigos, imagem: r.imagem, imagemParaLer: r.imagemParaLer, paraOcr: null };
        return { texto: '', codigos, imagem: r.imagem, imagemParaLer: r.imagemParaLer, paraOcr: { imagem: r.preta, altura: canvas.height, escala } };
      } catch {
        // o Worker falhou: daqui em diante, aqui mesmo
        fora.fechar();
        fora = null;
      }
    }
    const imagem = await imagemDe(canvas);
    await soltarATela();
    const imagemParaLer = await imagemParaLerDe(canvas);
    await soltarATela();
    const codigos = await codigosDe(canvas);
    await soltarATela();
    // o PDF digitalizado não tem texto (ou só tem o carimbo da impressora): o OCR lê
    if (comTexto) return { texto: textoDoPdf, codigos, imagem, imagemParaLer, paraOcr: null };
    const altura = canvas.height;
    pretoEBranco(ctx, canvas.width, canvas.height);
    await soltarATela();
    const preta = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/png'));
    if (!preta) throw new Error('o navegador não gerou a imagem da página');
    return { texto: '', codigos, imagem, imagemParaLer, paraOcr: { imagem: preta, altura, escala } };
  };

  try {
    if (tipo === 'imagem') {
      aoAndar?.(0, 1);
      const bmp = await createImageBitmap(new Blob([bytes.slice()]));
      const canvas = document.createElement('canvas');
      const f = Math.min(1, (LARGURA_A4 * ESCALA_DOS_PAPEIS) / bmp.width);
      canvas.width = Math.round(bmp.width * f); canvas.height = Math.round(bmp.height * f);
      canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const pagina = await paginaDoCanvas(canvas, canvas.width / LARGURA_A4, '');
      canvas.width = canvas.height = 0;
      aoDesenhar(pagina, 0);
      aoAndar?.(1, 1);
      return;
    }
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = workerDoPdf;
    const tarefa = pdfjs.getDocument({ data: bytes.slice() });
    const doc = await tarefa.promise;
    try {
      aoAndar?.(0, doc.numPages);
      for (let n = 1; n <= doc.numPages; n++) {
        await antesDaPagina?.();
        if (parar?.()) break;
        const pagina = await doc.getPage(n);
        const conteudo = await pagina.getTextContent();
        const textoDoPdf = conteudo.items.map(i => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '')).join('');
        const vista = pagina.getViewport({ scale: ESCALA_DOS_PAPEIS });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vista.width);
        canvas.height = Math.ceil(vista.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('o navegador não desenhou a página');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pagina.render({ canvas, canvasContext: ctx, viewport: vista, intent: 'print' }).promise;
        await soltarATela();
        aoDesenhar(await paginaDoCanvas(canvas, ESCALA_DOS_PAPEIS, textoDoPdf), n - 1);
        canvas.width = canvas.height = 0;
        pagina.cleanup();
        aoAndar?.(n, doc.numPages);
      }
    } finally {
      await tarefa.destroy();
    }
  } finally {
    fora?.fechar();
  }
}

/**
 * Solta a tela entre uma etapa e outra do desenho da página (cada uma prende a tela por um instante; juntas, por meio segundo
 * num computador mais lento): o clique que chegar no meio é atendido antes de a próxima começar.
 */
const soltarATela = () => new Promise<void>(ok => setTimeout(ok, 0));

/** Quantas páginas o OCR lê ao mesmo tempo neste computador (metade dos núcleos, até 4: o resto do PC continua andando). */
export const maisLeitoresDeOcr = () => Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2)));

export interface LeitoresDeOcr {
  /** o texto da página, em linhas (um por vez em cada leitor; quem chama não passa de maisLeitoresDeOcr ao mesmo tempo) */
  ler(p: NonNullable<PaginaDesenhada['paraOcr']>): Promise<string>;
  /** a janela fechou: para o que estiver lendo e solta a memória */
  fechar(): void;
}

/** Leitores de OCR lado a lado, um por página sendo lida; cada um abre na primeira vez que precisa. */
export function criarLeitoresDeOcr(): LeitoresDeOcr {
  const livres: Promise<Trabalhador>[] = [];
  const todos = new Set<Promise<Trabalhador>>();
  let fechado = false;
  const soltar = (t: Promise<Trabalhador>) => { todos.delete(t); t.then(x => x.terminate()).catch(() => undefined); };
  return {
    async ler(p) {
      const t = livres.pop() ?? novoTrabalhador();
      todos.add(t);
      try {
        const texto = linhasDosItens(await itensDaImagem(p.imagem, p.altura, p.escala, t));
        if (!fechado) livres.push(t);
        return texto;
      } catch (e) {
        // o leitor que deu erro não volta para a fila
        soltar(t);
        throw e;
      }
    },
    fechar() {
      fechado = true;
      livres.length = 0;
      for (const t of [...todos]) soltar(t);
    },
  };
}

/**
 * O OCR que avisa quem está ouvindo (16/11/2026: o andamento da Importação mostra "lendo pelo OCR, página 2 de 5" em vez de
 * só girar): é o que vai no extrator.definirOcr; ouvirOcr devolve o desligar.
 */
const ouvintesDoOcr = new Set<(feitas: number, total: number) => void>();
export function ouvirOcr(f: (feitas: number, total: number) => void): () => void {
  ouvintesDoOcr.add(f);
  return () => { ouvintesDoOcr.delete(f); };
}
/** limite: o do preto e branco ('nenhum' no comprovante escaneado; sem = o 175 do extrato) */
export const ocrQueAvisa = (bytes: Uint8Array, tipo: 'pdf' | 'imagem', limite?: LimiteDoPreto) => ocrDoArquivo(bytes, tipo, (feitas, total) => { for (const f of ouvintesDoOcr) f(feitas, total); }, limite);
