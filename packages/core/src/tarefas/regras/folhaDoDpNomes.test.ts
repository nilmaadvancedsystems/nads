import { describe, expect, it } from 'vitest';
import { lerFolhaDoDp } from './folhaDoDp';

// dados inventados (28/12/2026): sobrenome com hífen e com o apóstrofo tipográfico
const C = (o: Record<number, unknown>) => Array.from({ length: 18 }, (_, i) => (i in o ? o[i] : null));
const bloco = (cod: string, nome: string, salario: number) => [
  C({ 0: cod, 1: nome, 8: salario, 9: 'Função :', 10: 'AUXILIAR' }),
  C({ 0: '001', 1: 'Salario Base', 9: salario }),
];

describe('a folha do DP: nomes com hífen e apóstrofo', () => {
  it('cada um fica com os seus eventos', () => {
    const r = lerFolhaDoDp([
      C({ 0: 'Código', 3: 'Nome', 9: 'Adicionais', 12: 'Descontos', 14: 'Líquido' }),
      ...bloco('000001', 'FULANA DE TESTE', 1500.5),
      ...bloco('000002', 'BELTRANA EXEMPLO-TESTE', 2000.5),
      C({ 0: '903', 1: 'INSS Folha', 12: 158.82 }),
      ...bloco('000003', 'CICRANO D’TESTE', 1000.5),
    ]);
    expect(r.funcionarios.map(f => [f.funcionario, f.proventos, f.inss])).toEqual([
      ['FULANA DE TESTE', 1500.5, null],
      ['BELTRANA EXEMPLO-TESTE', 2000.5, 158.82],
      ['CICRANO D’TESTE', 1000.5, null],
    ]);
  });
  it('um evento em maiúsculas com " - " e valor inteiro não vira funcionário', () => {
    const r = lerFolhaDoDp([...bloco('000001', 'FULANA DE TESTE', 1500.5), C({ 0: '110', 1: 'CESTA BASICA - INFORMATIVA', 9: 100 })]);
    expect(r.funcionarios).toHaveLength(1);
    expect(r.funcionarios[0].eventos).toHaveLength(2);
  });
});
