// Os relatórios contábeis no Juntar (chamado HXFCRM do Fernando, 09/12/2026: "Juntar relatórios: Balanço, termo, DRE e Termo.
// Editar assinatura e acrescentar /MG na frente da Sigla CRC"). O Alterdata solta quatro PDFs: o Balanço, o termo dele ("IMPORTA O
// PRESENTE BALANÇO PATRIMONIAL…"), a DRE e o termo dela ("IMPORTA A PRESENTE DEMONSTRAÇÃO DE RESULTADO…"). Aqui: qual é cada um, a
// ordem deles e o "CRC: 000000/O-0" da assinatura, que sai como "CRC/MG: 000000/O-0". Puro: sem tela, sem rede; quem lê o texto
// do PDF é a tela (pdf.js).
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export type RelatorioContabil = 'balanco' | 'termo-balanco' | 'dre' | 'termo-dre';

/** A ordem do documento: o termo vem logo depois do relatório dele. */
export const ORDEM_DOS_RELATORIOS: readonly RelatorioContabil[] = ['balanco', 'termo-balanco', 'dre', 'termo-dre'];
export const ROTULO_DO_RELATORIO: Record<RelatorioContabil, string> = {
  balanco: 'Balanço', 'termo-balanco': 'Termo do balanço', dre: 'DRE', 'termo-dre': 'Termo da DRE',
};

/** Qual relatório é, pelo texto da primeira página (null = outro documento). */
export function relatorioDoTexto(texto: string): RelatorioContabil | null {
  const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ');
  if (/TERMO DE (AUTENTICACAO|ABERTURA|ENCERRAMENTO)/.test(t)) return null; // o livro inteiro
  if (/IMPORTA A PRESENTE DEMONSTRACAO/.test(t)) return 'termo-dre';
  if (/IMPORTA O PRESENTE BALANCO/.test(t)) return 'termo-balanco';
  if (/DEMONSTRACAO D[OE] RESULTADO/.test(t)) return 'dre';
  return /BALANCO PATRIMONIAL/.test(t) ? 'balanco' : null;
}

/**
 * A lista na ordem Balanço, termo, DRE e termo; o que não é relatório vai para o fim, na ordem em que estava. Com dois do mesmo
 * tipo (duas empresas, dois anos), não dá para saber qual termo é de quem: fica como a pessoa pôs.
 */
export function naOrdemDosRelatorios<T extends { relatorio?: RelatorioContabil | null }>(itens: readonly T[]): T[] {
  const tipos = itens.flatMap(i => (i.relatorio ? [i.relatorio] : []));
  if (tipos.length < 2 || new Set(tipos).size < tipos.length) return itens.slice();
  const lugar = (i: T) => (i.relatorio ? ORDEM_DOS_RELATORIOS.indexOf(i.relatorio) : ORDEM_DOS_RELATORIOS.length);
  return itens.map((i, k) => ({ i, k })).sort((a, b) => lugar(a.i) - lugar(b.i) || a.k - b.k).map(x => x.i);
}

/** Um pedaço de texto da página como o pdf.js devolve: a matriz [a, b, c, d, x, y] e a largura, em pontos. */
export interface PedacoDaPagina { texto: string; matriz: readonly number[]; largura: number; fonte?: string }

/** Onde trocar: a página (a partir de 0), o texto novo, o começo da linha de base, a largura do que estava e o que cabe. */
export interface TrocaDoCrc { pagina: number; texto: string; x: number; y: number; giro: number; tamanho: number; largura: number; espaco: number; fonte: string }

const CRC_SEM_UF = /\bCRC(\s*[:\-–]?\s*(?:N[º°O.]*\s*)?\d[\d.]{3,8}\s*\/?\s*[OPTS]\s*(?:-\s*\d)?)(?![A-Z0-9])/gi;

/** O "CRC: 000000/O-0" sem o estado, em cada linha da página (o "CRC/MG" que já está certo não entra). */
export function crcSemEstado(pedacos: readonly PedacoDaPagina[], pagina: number): TrocaDoCrc[] {
  const linhas: { giro: number; v: number; itens: { p: PedacoDaPagina; u: number; tamanho: number }[] }[] = [];
  for (const p of pedacos) {
    if (!p.texto.trim()) continue;
    const [a, b, , , x, y] = p.matriz;
    const giro = Math.atan2(b, a), tamanho = Math.hypot(a, b);
    if (!tamanho) continue;
    // ao longo da linha (u) e atravessado nela (v), para a página deitada valer igual
    const u = x * Math.cos(giro) + y * Math.sin(giro), v = -x * Math.sin(giro) + y * Math.cos(giro);
    const l = linhas.find(m => Math.abs(m.giro - giro) < 0.01 && Math.abs(m.v - v) < tamanho * 0.25);
    if (l) l.itens.push({ p, u, tamanho }); else linhas.push({ giro, v, itens: [{ p, u, tamanho }] });
  }
  const trocas: TrocaDoCrc[] = [];
  for (const l of linhas) {
    l.itens.sort((a, b) => a.u - b.u);
    // a linha inteira num texto só, com a posição de cada letra (a largura do pedaço dividida pelas letras dele)
    let texto = '';
    const us: number[] = [];
    let fim = -Infinity;
    for (const { p, u, tamanho } of l.itens) {
      if (texto && u - fim > tamanho * 0.15) { texto += ' '; us.push(fim); }
      for (let i = 0; i < p.texto.length; i++) us.push(u + larguraAte(p.texto, i) * p.largura);
      texto += p.texto;
      fim = u + p.largura;
    }
    us.push(fim);
    for (const m of texto.matchAll(CRC_SEM_UF)) {
      const de = us[m.index], ate = us[m.index + m[0].length];
      const item = [...l.itens].reverse().find(i => i.u <= de + 0.01) ?? l.itens[0];
      // o que vem depois na mesma linha: o texto novo, mais largo, não pode passar por cima
      const resto = texto.slice(m.index + m[0].length).search(/\S/);
      const proximo = resto < 0 ? Infinity : us[m.index + m[0].length + resto];
      trocas.push({
        pagina, texto: m[0].slice(0, 3) + '/MG' + m[1], giro: l.giro, tamanho: item.tamanho, largura: ate - de, espaco: proximo - de - item.tamanho * 0.2, fonte: item.p.fonte ?? '',
        x: de * Math.cos(l.giro) - l.v * Math.sin(l.giro), y: de * Math.sin(l.giro) + l.v * Math.cos(l.giro),
      });
    }
  }
  return trocas;
}

/** A fração da largura do texto até a letra i: letra larga, estreita ou número (a média das fontes comuns). */
function larguraAte(texto: string, i: number): number {
  const peso = (c: string) => (/[ilI.,:;'|/\-! ]/.test(c) ? 0.3 : /[A-ZÀ-ÚmwMW]/.test(c) ? 0.7 : 0.54);
  const somar = (t: string) => [...t].reduce((s, c) => s + peso(c), 0);
  return somar(texto.slice(0, i)) / (somar(texto) || 1);
}

/** O PDF tem assinatura digital? Mexer nele invalida a assinatura. */
export function temAssinaturaDigital(bytes: Uint8Array): boolean {
  const alvo = [...'/ByteRange'].map(c => c.charCodeAt(0));
  for (let i = bytes.indexOf(alvo[0]); i >= 0; i = bytes.indexOf(alvo[0], i + 1)) if (alvo.every((c, k) => bytes[i + k] === c)) return true;
  return false;
}

function fonteParecida(nome: string): StandardFonts {
  const negrito = /bold|black|negrito/i.test(nome);
  if (/courier|mono|consol/i.test(nome)) return negrito ? StandardFonts.CourierBold : StandardFonts.Courier;
  if (/times|(^|[^-])\bserif|georgia|roman|cambria/i.test(nome) && !/sans/i.test(nome)) return negrito ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
  return negrito ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
}

/** Escreve o "CRC/MG" no lugar do que estava, no mesmo tamanho (menor só se não couber até o texto seguinte). */
export async function trocarCrc(bytes: Uint8Array, trocas: readonly TrocaDoCrc[]): Promise<Uint8Array> {
  if (!trocas.length) return bytes;
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const paginas = doc.getPages();
  for (const t of trocas) {
    const pagina = paginas[t.pagina];
    if (!pagina) continue;
    const fonte = await doc.embedFont(fonteParecida(t.fonte));
    const natural = fonte.widthOfTextAtSize(t.texto, t.tamanho);
    const tamanho = natural > t.espaco ? t.tamanho * Math.max(0.6, t.espaco / natural) : t.tamanho;
    const giro = degrees(t.giro * 180 / Math.PI);
    // o branco por cima do que estava, da descida das letras até o alto delas
    const desce = t.tamanho * 0.22;
    pagina.drawRectangle({
      x: t.x + desce * Math.sin(t.giro), y: t.y - desce * Math.cos(t.giro), width: Math.min(t.largura + t.tamanho * 0.1, t.espaco), height: t.tamanho * 0.98, rotate: giro, color: rgb(1, 1, 1),
    });
    pagina.drawText(t.texto, { x: t.x, y: t.y, size: tamanho, font: fonte, color: rgb(0, 0, 0), rotate: giro });
  }
  return doc.save();
}
