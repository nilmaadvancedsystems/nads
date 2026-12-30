import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comAsContasDeConsumo } from './consumo';
import type { TotaisDoFiscal } from './totais';

const vazia = apurarDefis(2026, []);
// valores inventados
const notas: TotaisDoFiscal['entradas'] = [
  ['2025-12', '1253', 0, 999], ['2026-02', '1253', 0, 100.1], ['2026-02', '2252', 1, 50.2], ['2026-02', '1303', 0, 90], ['2026-03', '1556', 0, 70], ['2026-04', '1251', 0, 8000], ['2026-05', '1253', 0, 120],
];

describe('as contas de luz e de internet pelo CFOP (30/12/2026)', () => {
  it('sem contábil, cada uma vai para a coluna dela, no mês da nota e só no ano', () => {
    const a = comAsContasDeConsumo(vazia, notas, vazia.mesesSemDados);
    expect(a.meses.map(m => m.energia)).toEqual([0, 150.3, 0, 0, 120, 0, 0, 0, 0, 0, 0, 0]);
    expect(a.meses[1].internet).toBe(90);
    expect(a.mesesSemDados).toContain('2026-03');
    expect(a.mesesSemDados).not.toContain('2026-02');
  });
  it('no mês que tem contábil vale o contábil, mesmo que a folha ou o DAS já tenham mexido na lista de meses', () => {
    const comContabil = { ...vazia, meses: vazia.meses.map((m, i) => (i === 1 ? { ...m, energia: 140 } : m)), mesesSemDados: [] };
    const a = comAsContasDeConsumo(comContabil, notas, vazia.mesesSemDados.filter(m => m !== '2026-02'));
    expect(a.meses.map(m => m.energia).slice(0, 5)).toEqual([0, 140, 0, 0, 120]);
    expect(a.meses[1].internet).toBe(0);
  });
  it('sem nota dessas, devolve a mesma apuração', () => {
    expect(comAsContasDeConsumo(vazia, [['2026-01', '1556', 0, 10]], vazia.mesesSemDados)).toBe(vazia);
  });
});
