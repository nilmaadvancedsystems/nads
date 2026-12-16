import { describe, expect, it } from 'vitest';
import { lerFolhaDoDp } from './folhaDoDp';

// dados inventados, no desenho comum da folha do Alterdata (o real se confere na primeira puxada)
describe('a folha de pagamento do DP (10/12/2026)', () => {
  it('o desenho da "Folha de Pagamento" do Alterdata (dados inventados, no desenho da primeira real, na 49)', () => {
    const C = (o: Record<number, unknown>) => Array.from({ length: 18 }, (_, i) => (i in o ? o[i] : null));
    const linhas: unknown[][] = [
      C({ 7: 'FOLHA DE PAGAMENTO' }),
      C({ 0: 'Empresa :', 1: 'EMPRESA EXEMPLO LTDA', 8: '(', 9: '00001', 10: ')' }),
      C({ 0: 'Ref.:', 1: 46143, 3: 'a', 4: 46173, 6: 'Dpto :', 7: 'TODOS' }),
      C({ 0: 'Código', 3: 'Nome', 6: 'Ref.', 7: 'Sal. Contratual', 9: 'Adicionais', 12: 'Descontos', 14: 'Líquido', 16: 'Recibo' }),
      C({ 0: '000003', 1: 'FULANA DE TESTE', 8: 1500.5, 9: 'Função :', 10: 'AUXILIAR' }),
      C({ 9: 'Admissão :', 10: 45000 }),
      C({ 0: 'Férias de 01/05/2026 até 30/05/2026' }),
      C({ 0: '001', 1: 'Salario Base', 6: '007:20', 9: 50.02 }),
      C({ 0: '110', 1: 'Cesta Básica - Informativa', 9: 100 }),
      C({ 0: '999', 1: 'Arredondamento', 9: 0.5 }),
      C({ 0: '903', 1: 'INSS Folha', 12: 3.75 }),
      C({ 9: 150.52, 12: 3.75, 15: 146.77, 16: '*****' }),
      C({ 0: '____/____/______' }),
      C({ 0: 'Base INSS: 50,02  (Aliq.: 7,5%)', 5: 'Base FGTS:  50,02 (Valor: 4,00)', 14: 0, 15: 0 }),
      C({ 0: '000004', 1: 'BELTRANO EXEMPLO', 8: 2000, 9: 'Função :', 10: 'FRENTISTA' }),
      C({ 0: '001', 1: 'Salario Base', 6: '220:00', 9: 2000 }),
      C({ 0: '903', 1: 'INSS Folha', 12: 158.82 }),
      C({ 0: '913', 1: 'IRRF Folha', 12: 10 }),
      C({ 9: 2000, 12: 168.82, 14: 1831.18 }),
      C({ 0: 'Base INSS: 2.000,00  (Aliq.: 7,94%)', 14: 'Base IRRF Folha:  1.841,18' }),
      C({ 0: 'Resumo da folha', 10: 'Informações adicionais' }),
      C({ 0: '( = ) Total Líquido', 4: 1977.95, 10: 'Total IRRF', 14: 10 }),
    ];
    const r = lerFolhaDoDp(linhas);
    expect(r.lida).toBe(true);
    expect(r.referencia).toEqual({ de: '01/05/2026', ate: '31/05/2026' });
    const [a, b] = r.funcionarios;
    expect(a.funcionario).toBe('FULANA DE TESTE');
    expect(a.avisos).toEqual(['Férias de 01/05/2026 até 30/05/2026']);
    expect(a.eventos.map(e => [e.codigo, e.valor, e.desconto])).toEqual([['001', 50.02, false], ['110', 100, false], ['999', 0.5, false], ['903', 3.75, true]]);
    expect(a.proventos).toBe(150.52);
    expect(a.baseInss).toBe(50.02);
    expect(a.inss).toBe(3.75);
    expect(a.irrf).toBeNull();
    expect(a.liquido).toBe(146.77);
    expect(b.funcionario).toBe('BELTRANO EXEMPLO');
    expect(b.proventos).toBe(2000);
    expect(b.baseInss).toBe(2000);
    expect(b.inss).toBe(158.82);
    expect(b.irrf).toBe(10);
    expect(b.liquido).toBe(1831.18);
    expect(r.funcionarios).toHaveLength(2);
  });
  it('sem funcionário: só a planilha crua', () => {
    const r = lerFolhaDoDp([['qualquer'], ['coisa', 1]]);
    expect(r.lida).toBe(false);
    expect(r.crua.length).toBe(2);
  });
});
