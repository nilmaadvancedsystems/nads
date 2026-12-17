// O limite do preto e branco pelo método de Otsu (17/12/2026, o laboratório: 11 comprovantes escaneados do BB têm o texto em
// cinza claro, entre 112 e 240; com o limite fixo de 175 o texto virava branco e o OCR devolvia lixo). Pega o corte que melhor
// separa o escuro (texto) do claro (fundo) no histograma da própria página. O extrato zebrado continua com o 175 fixo.

/** O brilho do pixel (o mesmo do pretoEBrancoNosPixels). */
const brilho = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** Abaixo disto o corte comeria o traço fino do texto; acima daquilo, o zebrado cinza claro viraria texto. */
const MENOR = 100;
const MAIOR = 240;

/**
 * O limite (para o pretoEBrancoNosPixels: o que for menor que ele vira preto) que o método de Otsu acha nos pixels RGBA.
 * Sem contraste (página toda de uma cor), devolve o padrão. Fica entre 100 e 240.
 */
export function limiteDeOtsu(d: Uint8ClampedArray, padrao = 175): number {
  const h = new Array<number>(256).fill(0);
  let total = 0;
  for (let i = 0; i < d.length; i += 4) { h[Math.min(255, Math.round(brilho(d, i)))]++; total++; }
  if (!total) return padrao;
  let somaTudo = 0;
  for (let t = 0; t < 256; t++) somaTudo += t * h[t];
  let pesoDoEscuro = 0, somaDoEscuro = 0, melhor = -1, corte = -1;
  for (let t = 0; t < 256; t++) {
    pesoDoEscuro += h[t];
    if (!pesoDoEscuro) continue;
    const pesoDoClaro = total - pesoDoEscuro;
    if (!pesoDoClaro) break;
    somaDoEscuro += t * h[t];
    const m1 = somaDoEscuro / pesoDoEscuro, m2 = (somaTudo - somaDoEscuro) / pesoDoClaro;
    const entreClasses = pesoDoEscuro * pesoDoClaro * (m1 - m2) ** 2;
    if (entreClasses > melhor) { melhor = entreClasses; corte = t; }
  }
  if (corte < 0) return padrao;
  // o pixel de brilho igual ao corte é do escuro: o limite é "menor que", então soma 1
  return Math.max(MENOR, Math.min(MAIOR, corte + 1));
}
