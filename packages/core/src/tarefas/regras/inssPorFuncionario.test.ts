import { describe, expect, it } from 'vitest';
import { lerInssPorFuncionario } from './inssPorFuncionario';

describe('lerInssPorFuncionario', () => {
  it('o cabeçalho pelos nomes; o funcionário repete nas verbas dele; o total da planilha à parte', () => {
    const r = lerInssPorFuncionario([
      ['Conferência INSS por Funcionário', null, null, null, null],
      ['Empresa 49 - POSTO DE COMBUSTIVEIS', null, null, null, null],
      ['Contrato', 'Nome', 'Evento', 'Base INSS', 'Valor INSS'],
      [12, 'PAULO SERGIO', 'Salário', 2250.0, 202.56],
      [null, null, 'Diferença de dissídio', 55.8, 5.02],
      [13, 'AILTON ALVES', 'Salário', '2.250,00', '202,56'],
      [null, null, 'Férias', 120, 10.52],
      ['Total', null, null, null, 420.66],
    ]);
    expect(r.lida).toBe(true);
    expect(r.porFuncionario.map(f => [f.codigo, f.funcionario, f.total, f.verbas.length])).toEqual([['13', 'AILTON ALVES', 213.08, 2], ['12', 'PAULO SERGIO', 207.58, 2]]);
    expect(r.porVerba[0]).toEqual({ verba: 'Salário', total: 405.12 });
    expect(r.total).toBe(420.66);
    expect(r.totalDaPlanilha).toBe(420.66);
  });

  it('sem cabeçalho reconhecido: só a planilha crua', () => {
    const r = lerInssPorFuncionario([['a', 'b'], ['1', '2']]);
    expect(r.lida).toBe(false);
    expect(r.crua).toEqual([['a', 'b'], ['1', '2']]);
  });
});
