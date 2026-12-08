import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comOsTomados, type LinhaDoTomado } from './tomados';

const vazia = apurarDefis(2026, []);
const com = (id: 'honorarios' | 'servicosTomados', valor: number) => ({ ...vazia, meses: vazia.meses.map((m, i) => (i ? m : { ...m, [id]: valor })) });
const notas: LinhaDoTomado[] = [['2025-12', 999, 1], ['2026-02', 300, 1], ['2026-04', 310, 1], ['2026-04', 130.5, 0]];

describe('os serviços tomados do Fiscal na DEFIS', () => {
  it('sem nada no contábil, preenchem o honorário, os serviços tomados e o quadro, só no ano', () => {
    const a = comOsTomados(vazia, notas);
    expect(a.meses.map(m => m.honorarios)).toEqual([0, 300, 0, 310, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(a.meses[3].servicosTomados).toBe(130.5);
    expect(a.contabil.entradas.servico).toBe(130.5);
    expect(a.mesesSemDados).not.toContain('2026-04');
    expect(a.mesesSemDados).toContain('2026-01');
  });
  it('não somam com o contábil: no honorário vale o maior no ano; nos outros serviços, o contábil', () => {
    expect(comOsTomados(com('honorarios', 700), notas).meses.map(m => m.honorarios).slice(0, 4)).toEqual([700, 0, 0, 0]);
    expect(comOsTomados(com('honorarios', 100), notas).meses.map(m => m.honorarios).slice(0, 4)).toEqual([0, 300, 0, 310]);
    expect(comOsTomados(com('servicosTomados', 5), notas).meses.map(m => m.servicosTomados).slice(0, 4)).toEqual([5, 0, 0, 0]);
  });
});
