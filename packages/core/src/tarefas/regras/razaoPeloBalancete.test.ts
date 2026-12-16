import { describe, expect, it } from 'vitest';
import { mesesDoBalancete, mesesErrados } from './razao';

describe('os saldos da conta pelo balancete dinâmico, sem o razão (Vitor, 09/12/2026, no Pró-labore da 49)', () => {
  it('o saldo do fim de cada mês no sinal do razão (credor positivo); o dinâmico vem devedor positivo', () => {
    const m = mesesDoBalancete(-1518, { '2026-01': -1518, '2026-02': -1621, '2026-03': 0 }, ['2026-02', '2026-03'])!;
    expect(m.map(x => [x.mes, x.saldoInicial, x.saldoFinal, x.lancamentos.length])).toEqual([['2026-02', 1518, 1621, 0], ['2026-03', 1621, 0, 0]]);
    expect(mesesErrados(m, 'clientes')).toEqual([]);
  });
  it('o mês devedor aparece; o primeiro mês sai do saldo anterior do balancete', () => {
    const m = mesesDoBalancete(-1518, { '2026-01': 200 }, ['2026-01'])!;
    expect(m[0].saldoInicial).toBe(1518);
    expect(mesesErrados(m, 'clientes')).toEqual(['2026-01']);
  });
  it('sem todos os meses no balancete, nada (a etapa pede o razão)', () => {
    expect(mesesDoBalancete(0, { '2026-01': -10 }, ['2026-01', '2026-02'])).toBeNull();
    expect(mesesDoBalancete(0, {}, [])).toBeNull();
  });
});
