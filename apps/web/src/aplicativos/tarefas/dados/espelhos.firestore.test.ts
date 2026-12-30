import { describe, expect, it } from 'vitest';
import { comOsMaisNovos, espelhoVale } from './espelhos.firestore';

describe('o espelho dos clientes e do cadastro (robo/espelhos.js)', () => {
  const agora = Date.parse('2026-11-12T15:00:00Z');
  const h = (n: number) => new Date(agora - n * 36e5).toISOString();
  it('vale com documentos (ou partes) e o sinal do robô nas últimas 12 h', () => {
    expect(espelhoVale({ vivoEm: h(1), docs: {} }, agora)).toBe(true);
    expect(espelhoVale({ vivoEm: h(11), partes: 2 }, agora)).toBe(true);
  });
  it('sem espelho, velho ou vazio: as telas ouvem a coleção', () => {
    expect(espelhoVale(undefined, agora)).toBe(false);
    expect(espelhoVale({ vivoEm: h(13), docs: {} }, agora)).toBe(false);
    expect(espelhoVale({ vivoEm: h(1) }, agora)).toBe(false);
    expect(espelhoVale({ docs: {} }, agora)).toBe(false);
  });
  it('o cadastro gravado depois do espelho vale no lugar do que está nele (30/12/2026)', () => {
    const espelho = { a: { atualizadoEm: '2026-12-30T10:00:00.000Z', v: 1 }, b: { atualizadoEm: '2026-12-30T09:00:00.000Z', v: 1 } };
    expect(comOsMaisNovos(espelho, new Map())).toBe(espelho);
    // o espelho já alcançou (ou passou): fica o dele
    expect(comOsMaisNovos(espelho, new Map([['a', { atualizadoEm: '2026-12-30T10:00:00.000Z', v: 2 }]]))).toBe(espelho);
    const junto = comOsMaisNovos(espelho, new Map([['b', { atualizadoEm: '2026-12-30T10:05:00.000Z', v: 2 }], ['c', { atualizadoEm: '2026-12-30T10:06:00.000Z', v: 1 }]]));
    expect([junto.a.v, junto.b.v, junto.c.v]).toEqual([1, 2, 1]);
    expect(espelho.b.v).toBe(1);
  });
});
