import { describe, expect, it } from 'vitest';
import { lerFeriasDoDp } from './feriasDoDp';

describe('os recibos de férias do DP (10/12/2026)', () => {
  it('pelos rótulos, como o recibo da tela', () => {
    const r = lerFeriasDoDp([
      ['RECIBO DE FÉRIAS'],
      ['Nome:', null, 'FULANO DE TAL', 'Matrícula', '12'],
      ['Período de gozo', '04/05/2026 a 02/06/2026'],
      ['Férias', '2.000,00'],
      ['1/3 de férias', '666,67'],
      ['Total de Proventos', null, '2.666,67'],
      ['INSS 05/2026', '180,00'],
      ['INSS 06/2026', '20,52'],
      ['IRRF', '15,30'],
      ['Líquido', '2.450,85'],
      ['Nome:', 'CICRANO'],
      ['Férias', '1.000,00'],
      ['Líquido', '1.000,00'],
    ]);
    expect(r.lida).toBe(true);
    const [a, b] = r.funcionarios;
    expect(a.funcionario).toBe('FULANO DE TAL');
    expect(a.gozo).toEqual({ de: '04/05/2026', ate: '02/06/2026' });
    expect(a.bruto).toBe(2666.67);
    expect(a.inss.map(x => x.valor)).toEqual([180, 20.52]);
    expect(a.irrf).toBe(15.3);
    expect(a.liquido).toBe(2450.85);
    expect(b.funcionario).toBe('CICRANO');
    expect(b.liquido).toBe(1000);
  });

  it('pelas colunas, uma linha por evento', () => {
    const r = lerFeriasDoDp([
      ['Nome', 'Início gozo', 'Fim gozo', 'Evento', 'Valor'],
      ['FULANO', 46146, 46175, 'Férias', 2000],
      [null, null, null, 'INSS', 200.52],
      [null, null, null, 'Líquido Férias', 1799.48],
    ]);
    expect(r.lida).toBe(true);
    expect(r.funcionarios[0].gozo).toEqual({ de: '04/05/2026', ate: '02/06/2026' });
    expect(r.funcionarios[0].inss).toEqual([{ evento: 'INSS', valor: 200.52 }]);
    expect(r.funcionarios[0].liquido).toBe(1799.48);
  });

  it('sem funcionário: só a planilha crua', () => {
    const r = lerFeriasDoDp([['qualquer', 'coisa'], ['1', '2']]);
    expect(r.lida).toBe(false);
    expect(r.crua.length).toBe(2);
  });
});
