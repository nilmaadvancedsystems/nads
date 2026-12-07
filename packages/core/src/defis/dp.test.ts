// Números inventados.
import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comODp, lerTotaisDoDp } from './dp';

describe('a folha do DP na DEFIS', () => {
  const a = { ...apurarDefis(2026, []), previstos: ['fgts:1', 'das:1'] };
  a.meses = a.meses.map(m => ({ ...m, salario: 5, gps: 7 }));
  const dp = lerTotaisDoDp(JSON.stringify({ folha: [['2026-01', 'salario', 100.1], ['2026-01', 'salario', 0.2], ['2026-02', 'fgts', 8], ['2025-12', 'gps', 9]], empregados: { inicio: 1, fim: 2 } }));
  const r = comODp(a, dp);

  it('a coluna que o DP tem vale no ano inteiro; a que não tem fica como o contábil deixou', () => {
    expect(r.meses.slice(0, 2).map(m => [m.salario, m.gps, m.fgts])).toEqual([[100.3, 7, 0], [0, 7, 8]]);
    expect(dp.empregados).toEqual({ inicio: 1, fim: 2 });
  });
  it('o que veio do DP deixa de ser previsto, e o mês com folha deixa de estar sem dados', () => {
    expect(r.previstos).toEqual(['das:1']);
    expect(r.mesesSemDados).not.toContain('2026-01');
    expect(r.mesesSemDados).toContain('2026-03');
  });
  it('o GPS do contábil, quando é maior no ano, fica', () => {
    const folha = (v: number) => comODp(a, { folha: [['2026-03', 'gps', v]], empregados: null }).meses[2].gps;
    expect(folha(83)).toBe(7);
    expect(folha(85)).toBe(85);
  });
  it('a guia negativa vira zero', () => {
    expect(comODp(a, { folha: [['2026-01', 'fgts', -5], ['2026-02', 'fgts', 9]], empregados: null }).meses.slice(0, 2).map(m => m.fgts)).toEqual([0, 9]);
  });
  it('fora do formato, recusa', () => {
    expect(() => lerTotaisDoDp('{"folha":[["2026-01","nome",1]]}')).toThrow('DP');
  });
});
