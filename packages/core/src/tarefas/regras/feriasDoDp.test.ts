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

  it('o recibo individual do "XLS Relatório Arquivo" (dados inventados, no desenho da primeira real)', () => {
    const recibo = (nome: string, gozo: [string, string], ev: [string, string, number, 'r' | 'd'][], det: unknown[][], liquido: number): unknown[][] => [
      ['RECIBO DE FÉRIAS INDIVIDUAIS'],
      ['Empresa:', '/ EMPRESA EXEMPLO LTDA', '(', '00001', ')'],
      ['Funcionário:'],
      [nome, '(', '000007', ')', '/', 'Depto.:', '0001'],
      ['Admissão:', 'Função:'],
      ['CTPS: 0001 / 0002', '01/03/2023', 'AUXILIAR'],
      ['PERÍODOS'],
      ['Faltas', 'Período aquisitivo', 'Período a ser gozado', 'Duração', 'Retorno', 'Abono Pecuniário'],
      [0, 'Dias', '01/03/2025', 'a', '28/02/2026', gozo[0], 'a', gozo[1], 30, 'Dias', '01/07/2026'],
      ['Salário Base + média:', 1500],
      [null, null, null, null, 'Descrição', null, null, null, null, 'Rendimentos', null, null, null, null, 'Descontos'],
      // como na real: o valor à direita do título (a quebra de caixa uma coluna antes dos outros rendimentos)
      ...ev.map(([c, d, v, k]) => [c, d, null, null, null, null, null, null, null, null, null, k === 'r' && /quebra/i.test(d) ? v : null, k === 'r' && !/quebra/i.test(d) ? v : null, null, null, null, k === 'd' ? v : null]),
      ['Detalhamento do Cálculo do INSS'],
      ...det,
      [3000, 'Líquido:', '******', liquido],
    ];
    const linhas = [
      ...recibo('FULANA DE TESTE', ['01/06/2026', '30/06/2026'], [['009', 'Férias', 1000, 'r'], ['597', '1/3 Férias', 333.33, 'r'], ['999', 'Arredondamento', 0.5, 'r'], ['902', 'INSS Férias', 100.5, 'd']],
        [['Ref.', '30/06/2026', 'Base', 1333.33, 'Aliq.', 7.5, 100.5, 'Valor', 5000]], 1233.33),
      ...recibo('BELTRANO EXEMPLO', ['20/04/2026', '19/05/2026'], [['009', 'Férias', 2000, 'r'], ['014', 'Quebra de Caixa 10%', 200, 'r'], ['597', '1/3 Férias', 733.33, 'r'],
        ['902', 'INSS Férias', 250, 'd'], ['913', 'IRRF Férias', 40, 'd']],
        [['Ref.', '30/04/2026', 'Base', 1000, 'Aliq.', 7.5, 75, 'Valor', 8000], ['01/05/2026', 1933.33, 9.05, 175, 8000]], 2643.33),
    ];
    const r = lerFeriasDoDp(linhas);
    expect(r.lida).toBe(true);
    expect(r.funcionarios.map(f => f.funcionario)).toEqual(['FULANA DE TESTE', 'BELTRANO EXEMPLO']);
    const [a, b] = r.funcionarios;
    expect(a.gozo).toEqual({ de: '01/06/2026', ate: '30/06/2026' });
    expect(a.bruto).toBe(1333.83);   // com o arredondamento: 1333,83 − 100,50 = o líquido
    expect(a.inss).toEqual([{ evento: 'INSS 06/2026', valor: 100.5 }]);
    expect(a.irrf).toBeNull();
    expect(a.liquido).toBe(1233.33);
    expect(b.gozo).toEqual({ de: '20/04/2026', ate: '19/05/2026' });
    expect(b.bruto).toBe(2933.33);
    expect(b.inss).toEqual([{ evento: 'INSS 04/2026', valor: 75 }, { evento: 'INSS 05/2026', valor: 175 }]);
    expect(b.irrf).toBe(40);
    expect(b.liquido).toBe(2643.33);
    expect(b.eventos.map(e => e.evento)).toContain('014 Quebra de Caixa 10%');
  });
  it('sem funcionário: só a planilha crua', () => {
    const r = lerFeriasDoDp([['qualquer', 'coisa'], ['1', '2']]);
    expect(r.lida).toBe(false);
    expect(r.crua.length).toBe(2);
  });
});
