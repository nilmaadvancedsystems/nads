import { describe, expect, it } from 'vitest';
import { lerFolhaDoDp } from './folhaDoDp';

// dados inventados, no desenho comum da folha do Alterdata (o real se confere na primeira puxada)
describe('a folha de pagamento do DP (10/12/2026)', () => {
  it('um bloco por funcionário: eventos, proventos, base do INSS, INSS, IRRF e líquido', () => {
    const linhas: unknown[][] = [
      ['FOLHA DE PAGAMENTO - 05/2026'],
      ['Ref.:', 46143, 'a', 46173],
      ['Cód.', null, 'Descrição', null, 'Referência', 'Proventos', null, 'Descontos'],
      ['000007', 'FULANA DE TESTE', null, 'AUXILIAR'],
      ['001', null, 'Salário', null, '30,00', null, '1.500,00'],
      ['903', null, 'INSS', null, '7,50', null, null, '112,50'],
      ['Total de Proventos', 1500, 'Total de Descontos', 112.5, 'Líquido', 1387.5],
      ['Base INSS', 1500, 'Base FGTS', 1500, 'Base IRRF', 1387.5],
      ['000009', 'BELTRANO EXEMPLO'],
      ['001', null, 'Saldo de Salário', null, '2,00', null, '162,67'],
      ['009', null, 'Férias', null, '28,00', null, '2.000,00'],
      ['903', null, 'INSS', null, '7,50', null, null, '12,20'],
      ['913', null, 'IRRF', null, null, null, null, '10,00'],
      ['Base INSS', '162,67'],
    ];
    const r = lerFolhaDoDp(linhas);
    expect(r.lida).toBe(true);
    expect(r.referencia).toEqual({ de: '01/05/2026', ate: '31/05/2026' });
    const [a, b] = r.funcionarios;
    expect(a.funcionario).toBe('FULANA DE TESTE');
    expect(a.proventos).toBe(1500);
    expect(a.inss).toBe(112.5);
    expect(a.baseInss).toBe(1500);
    expect(a.liquido).toBe(1387.5);
    expect(b.funcionario).toBe('BELTRANO EXEMPLO');
    expect(b.eventos.map(e => [e.codigo, e.desconto])).toEqual([['001', false], ['009', false], ['903', true], ['913', true]]);
    expect(b.proventos).toBe(2162.67);
    expect(b.baseInss).toBe(162.67);
    expect(b.inss).toBe(12.2);
    expect(b.irrf).toBe(10);
    expect(b.liquido).toBe(2140.47);
  });
  it('sem funcionário: só a planilha crua', () => {
    const r = lerFolhaDoDp([['qualquer'], ['coisa', 1]]);
    expect(r.lida).toBe(false);
    expect(r.crua.length).toBe(2);
  });
});
