import { describe, expect, it } from 'vitest';
import { prazoDaEtapa } from './prazos';

describe('o dia do prazo do Cadastro maior que o mês do vencimento', () => {
  it('fica no último dia do mês, antecipando', () => {
    expect(prazoDaEtapa('dp', 'dp-s1299', '2026-05', 31)!.legal).toBe('2026-06-30');
    expect(prazoDaEtapa('dp', 'dp-s1299', '2027-01', 30)!.legal).toBe('2027-02-26');
  });
});
