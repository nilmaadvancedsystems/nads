import { describe, expect, it } from 'vitest';
import { PEDACO, subirAoDrive } from './subirAoDrive';

const nada = async () => {};
/** Um Google de mentira: guarda os bytes pela posição e devolve 308 até o último. */
function google(falhas: Record<number, number | 'rede'> = {}) {
  const pedidos: string[] = [];
  let recebido = new Uint8Array(0);
  const buscar = (async (_u: string, i: RequestInit) => {
    const faixa = String((i.headers as Record<string, string>)['Content-Range']);
    pedidos.push(faixa);
    const f = falhas[pedidos.length];
    if (f === 'rede') throw new TypeError('Failed to fetch');
    if (f) return new Response(null, { status: f });
    const [, de, ate, total] = /bytes (\d+)-(\d+)\/(\d+)/.exec(faixa)!.map(Number);
    const novo = new Uint8Array(ate + 1);
    novo.set(recebido); novo.set(new Uint8Array(await (i.body as Blob).arrayBuffer()), de);
    recebido = novo;
    return new Response(null, { status: ate + 1 === total ? 200 : 308 });
  }) as unknown as typeof fetch;
  return { buscar, pedidos, recebido: () => Array.from(recebido) };
}
const bytes = Array.from({ length: 10 }, (_, i) => i);
const arquivo = new Blob([new Uint8Array(bytes)]);

describe('subir direto ao Drive', () => {
  it('manda em pedaços, na ordem, e chega inteiro', async () => {
    const g = google(); const p: number[] = [];
    await subirAoDrive('x', arquivo, n => p.push(n), { buscar: g.buscar, esperar: nada, pedaco: 4 });
    expect(g.pedidos).toEqual(['bytes 0-3/10', 'bytes 4-7/10', 'bytes 8-9/10']);
    expect(g.recebido()).toEqual(bytes);
    expect(p).toEqual([40, 80, 100]);
    expect(PEDACO % (256 * 1024)).toBe(0);
  });
  it('a rede que cai ou o Google que falha repete só aquele pedaço', async () => {
    const g = google({ 2: 'rede', 3: 503 });
    await subirAoDrive('x', arquivo, () => {}, { buscar: g.buscar, esperar: nada, pedaco: 4 });
    expect(g.pedidos.filter(x => x === 'bytes 4-7/10')).toHaveLength(3);
    expect(g.recebido()).toEqual(bytes);
  });
  it('o Google guardou só parte do pedaço: continua de onde ele parou', async () => {
    const vistos: string[] = [];
    const buscar = (async (_u: string, i: RequestInit) => {
      vistos.push(String((i.headers as Record<string, string>)['Content-Range']));
      return vistos.length === 1 ? new Response(null, { status: 308, headers: { range: 'bytes=0-1' } }) : new Response(null, { status: vistos.length === 3 ? 200 : 308 });
    }) as unknown as typeof fetch;
    await subirAoDrive('x', arquivo, () => {}, { buscar, esperar: nada, pedaco: 4 });
    expect(vistos).toEqual(['bytes 0-3/10', 'bytes 2-5/10', 'bytes 6-9/10']);
  });
  it('recusado: para na hora; sem conexão desde o começo: desiste em 3', async () => {
    const r = google({ 1: 404 });
    await expect(subirAoDrive('x', arquivo, () => {}, { buscar: r.buscar, esperar: nada, pedaco: 4 })).rejects.toThrow('404');
    expect(r.pedidos).toHaveLength(1);
    const s = google({ 1: 'rede', 2: 'rede', 3: 'rede' });
    await expect(subirAoDrive('x', arquivo, () => {}, { buscar: s.buscar, esperar: nada, pedaco: 4 })).rejects.toThrow('sem conexão');
    expect(s.pedidos).toHaveLength(3);
  });
});
