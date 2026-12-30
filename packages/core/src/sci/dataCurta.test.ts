// A data sem o ano na virada do ano (30/12/2026). Dados inventados.
import { describe, expect, it } from 'vitest';
import { anoDaDataCurta, dataDoTexto, lancamentosDoTexto } from './index';

const em = (texto: string, hoje: Date, mes = '') => dataDoTexto(texto, anoDaDataCurta(mes, hoje));

describe('o ano da data curta', () => {
  it('em janeiro, o "15/12" é o dezembro que passou, digitado ou colado', () => {
    const jan = new Date(2027, 0, 8);
    expect(em('15/12', jan)).toBe('2026-12-15');
    expect(em('30/11', jan)).toBe('2026-11-30');
    expect(em('05/01', jan)).toBe('2027-01-05');
    expect(em('15/12/2027', jan)).toBe('2027-12-15');
    expect(lancamentosDoTexto('15/12;5;7;150;1;Depósito;10', anoDaDataCurta('', jan))[0].data).toBe('2026-12-15');
  });
  it('no resto do ano fica no ano de hoje, e nunca no que vem', () => {
    expect(em('05/01', new Date(2026, 11, 30))).toBe('2026-01-05');
    expect(em('05/12', new Date(2026, 10, 28))).toBe('2026-12-05');
    expect(em('05/02', new Date(2027, 0, 30))).toBe('2027-02-05');
    expect(em('10/03', new Date(2026, 8, 1))).toBe('2026-03-10');
  });
  it('com o mês dos lançamentos, o ano mais perto dele', () => {
    const jan = new Date(2027, 0, 8);
    expect(em('30/12', jan, '2027-01-02')).toBe('2026-12-30');
    expect(em('02/01', jan, '2026-12')).toBe('2027-01-02');
    expect(em('10/02', jan, '2025-12')).toBe('2026-02-10');
  });
  it('29/02 só no ano bissexto', () => {
    expect(em('29/02', new Date(2028, 2, 5))).toBe('2028-02-29');
    expect(em('29/02', new Date(2027, 2, 5))).toBe('');
  });
});
