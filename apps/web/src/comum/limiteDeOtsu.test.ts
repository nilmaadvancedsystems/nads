// 17/12/2026: o limite do preto e branco do comprovante escaneado (o texto cinza claro do BB sumia com o 175 fixo)
import { describe, expect, it } from 'vitest';
import { pretoEBrancoNosPixels } from './desenhoDaPagina';
import { limiteDeOtsu } from './limiteDeOtsu';

/** uma "página" de pixels: fundo branco e uma fração de texto no cinza dado */
function pagina(textoCinza: number, fracaoDeTexto = 0.05, n = 4000): Uint8ClampedArray {
  const d = new Uint8ClampedArray(n * 4);
  for (let p = 0; p < n; p++) {
    const v = p < n * fracaoDeTexto ? textoCinza : 255;
    d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = v; d[p * 4 + 3] = 255;
  }
  return d;
}
const pretos = (d: Uint8ClampedArray) => { let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 0) k++; return k; };

describe('limiteDeOtsu', () => {
  it('texto cinza claro (180): o 175 fixo apaga o texto, o Otsu mantém', () => {
    const fixa = pagina(180); pretoEBrancoNosPixels(fixa, 175);
    expect(pretos(fixa)).toBe(0);
    const d = pagina(180);
    const limite = limiteDeOtsu(d);
    expect(limite).toBeGreaterThan(180);
    pretoEBrancoNosPixels(d, limite);
    expect(pretos(d)).toBe(200);
  });
  it('texto preto: o limite cai no meio e o fundo continua branco', () => {
    const d = pagina(0);
    const limite = limiteDeOtsu(d);
    expect(limite).toBeGreaterThanOrEqual(100);
    expect(limite).toBeLessThan(255);
    pretoEBrancoNosPixels(d, limite);
    expect(pretos(d)).toBe(200);
  });
  it('nunca passa de 240 (o zebrado cinza claro não vira texto)', () => {
    expect(limiteDeOtsu(pagina(235))).toBeLessThanOrEqual(240);
  });
  it('página de uma cor só ou vazia: o padrão', () => {
    expect(limiteDeOtsu(pagina(255, 0))).toBe(175);
    expect(limiteDeOtsu(new Uint8ClampedArray(0), 150)).toBe(150);
  });
});
