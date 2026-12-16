import { describe, expect, it } from 'vitest';
import { acharRegioes, naMedidaOriginal, regiaoNoPonto } from './regioes';

// uma "tela" branca de 300x120 com um quadro (a moldura de um campo) e um valor escrito dentro (traços pretos de letra)
function tela() {
  const w = 300, h = 120;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const preto = (x: number, y: number) => { const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = 20; };
  // a moldura de 20,20 até 200,70
  for (let x = 20; x <= 200; x++) { preto(x, 20); preto(x, 70); }
  for (let y = 20; y <= 70; y++) { preto(20, y); preto(200, y); }
  // o "valor": 5 letras de 6x12 com 2 px entre elas, em 40..78 x 38..49
  for (let l = 0; l < 5; l++) for (let y = 38; y < 50; y++) { preto(40 + l * 8, y); preto(45 + l * 8, y); }
  // outra palavra longe, fora do quadro: 230..252 x 90..101
  for (let l = 0; l < 3; l++) for (let y = 90; y < 102; y++) { preto(230 + l * 8, y); preto(235 + l * 8, y); }
  return { width: w, height: h, data };
}

describe('a leitura do print', () => {
  const r = acharRegioes(tela());
  it('acha o quadro e os dois textos', () => {
    expect(r.filter(x => x.tipo === 'quadro')).toHaveLength(1);
    expect(r.filter(x => x.tipo === 'texto').length).toBeGreaterThanOrEqual(2);
  });
  it('o ponteiro no valor pega o valor; dentro do quadro, fora do valor, pega o quadro', () => {
    const valor = regiaoNoPonto(r, 50, 44);
    expect(valor?.tipo).toBe('texto');
    expect(valor!.x).toBeLessThanOrEqual(40);
    expect(valor!.x + valor!.w).toBeGreaterThanOrEqual(77);
    expect(regiaoNoPonto(r, 150, 60)?.tipo).toBe('quadro');
    expect(regiaoNoPonto(r, 280, 10)).toBeNull();
  });
  it('volta para a medida original', () => {
    expect(naMedidaOriginal({ x: 10, y: 10, w: 20, h: 10, tipo: 'quadro' }, 0.5, 1000, 1000)).toEqual({ tipo: 'quadro', x: 18, y: 18, w: 44, h: 24 });
  });
});
