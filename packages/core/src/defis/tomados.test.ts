import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comOsTomados, type LinhaDoTomado } from './tomados';

const vazia = apurarDefis(2026, []);
const com = (...meses: Partial<(typeof vazia.meses)[number]>[]) => ({ ...vazia, mesesSemLancamento: [] as string[], meses: vazia.meses.map((m, i) => ({ ...m, ...meses[i] })) });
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
  it('o honorário não soma com o do contábil: em cada mês vale o maior', () => {
    expect(comOsTomados(com({ honorarios: 300 }, { honorarios: 300 }), notas).meses.map(m => m.honorarios).slice(0, 5)).toEqual([300, 300, 0, 310, 0]);
  });
  it('o contábil em dia fica; no mês em que ele está pela metade, valem as notas', () => {
    const servicos: LinhaDoTomado[] = [['2026-01', 900, 0], ['2026-02', 2900, 0]];
    // em janeiro, os 20 que faltam podem estar em Outros; em fevereiro, não cabem
    const a = comOsTomados(com({ servicosTomados: 880, outros: 5000 }, { servicosTomados: 270, internet: 190 }), servicos);
    expect(a.meses.map(m => m.servicosTomados).slice(0, 3)).toEqual([880, 2900, 0]);
    expect(a.contabil.entradas.servico).toBe(3780);
  });
  it('o contábil com mais que as notas no ano fica como está', () => {
    const a = com({}, { servicosTomados: 500 });
    expect(comOsTomados(a, [['2026-01', 400, 0]])).toBe(a);
  });
  it('faltando no ano inteiro, valem só as notas: a mesma nota noutro mês do contábil não conta de novo', () => {
    expect(comOsTomados(com({}, { servicosTomados: 50 }), [['2026-01', 50, 0], ['2026-03', 70, 0]]).meses.map(m => m.servicosTomados).slice(0, 4)).toEqual([50, 0, 70, 0]);
  });
});
