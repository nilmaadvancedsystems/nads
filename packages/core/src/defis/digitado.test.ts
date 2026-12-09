import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comODigitado, lerDigitado } from './digitado';

describe('o aluguel e o parcelamento digitados na DEFIS', () => {
  it('valem no lugar do Alterdata, só nos meses digitados', () => {
    const vazia = apurarDefis(2026, []);
    const a = comODigitado({ ...vazia, meses: vazia.meses.map(m => ({ ...m, aluguel: 500 })) }, { aluguel: { '02': 800 }, parcelamento: { '03': 120.5 }, celulas: {} });
    expect(a.meses.map(m => m.aluguel).slice(0, 3)).toEqual([500, 800, 500]);
    expect(a.meses.map(m => m.parcelamento).slice(0, 4)).toEqual([0, 0, 120.5, 0]);
    expect(a.mesesSemDados.slice(0, 2)).toEqual(['2026-01', '2026-04']);
  });
  it('do banco só passa mês e valor que servem', () => {
    expect(lerDigitado({ aluguel: { '01': 10, '13': 5, '02': 'x', '03': -1 }, outra: { '01': 9 } })).toEqual({ aluguel: { '01': 10 }, parcelamento: {}, celulas: {} });
    expect(lerDigitado(undefined)).toEqual({ aluguel: {}, parcelamento: {}, celulas: {} });
  });
  it('das células, só as de digitar, com número ou texto curto', () => {
    expect(lerDigitado({ celulas: { 'DRE!AF5': 900, 'DEFIS!F21': 1.5, 'Distribuição de Lucro!B36': 'Ana', 'DRE!A1': 5, 'DRE!AF6': {}, 'DEFIS!C21': 'x'.repeat(121) } }).celulas)
      .toEqual({ 'DRE!AF5': 900, 'DEFIS!F21': 1.5, 'Distribuição de Lucro!B36': 'Ana' });
  });
});
