// Tudo inventado. O Excel montado pelo nads: o formato, as fórmulas e se a tela mostra o mesmo que o arquivo.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { calcularFormulas } from './calcular';
import { apurarDefis, COLUNAS_DA_DRE, type MesDoAlterdata } from './apurar';
import { apurarFiscal } from './fiscal';
import { GRUPOS_DO_RESUMO, LINHA_DOS_GRUPOS, modeloDaDefis } from './modelo';
import { numerosDoCliente, preencherPlanilhaDaDefis } from './planilha';

const banco = { reduzida: 2, classificador: '1.1.1.02.001', descricao: 'Banco Exemplo' };
const salarios = { reduzida: 11, classificador: '2.1.2.01.001', descricao: 'Salários a Pagar' };
const janeiro: MesDoAlterdata = {
  competencia: '2026-01',
  contas: [
    { reduzida: 900, classificador: '1.1.1', descricao: 'DISPONIVEL', tipo: 0, saldoAnterior: 0, saldoAtual: 0 },
    { reduzida: 901, classificador: '1.1.1.02', descricao: 'BANCOS', tipo: 0, saldoAnterior: 0, saldoAtual: 0 },
    { ...banco, tipo: 1, saldoAnterior: -5000, saldoAtual: -4000 },
  ],
  lancamentos: [{ data: '2026-01-05', debito: salarios, credito: banco, valor: 1000, lote: '1', documento: '' }],
};
const fiscal = apurarFiscal(2026, [
  { data: '2026-01-10', itens: [{ cfop: 1102, valor: 900 }], duplicatas: [] },
  { data: '2026-01-12', itens: [{ cfop: 5102, valor: 10000 }], duplicatas: [] },
]);

describe('o Excel da DEFIS montado pelo nads', () => {
  it('tem as quatro abas e passa pela mesma conferência do modelo do escritório', async () => {
    const saida = await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apurarDefis(2026, [janeiro]), { empresa: 'EMPRESA EXEMPLO', cnpj: '11.222.333/0001-81', fiscal });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    expect(wb.worksheets.map(w => w.name)).toEqual(['Resumo', 'DRE', 'Distribuição de Lucro', 'DEFIS']);
    const dre = wb.getWorksheet('DRE')!;
    expect(dre.getCell('E3').value).toBe(1000);
    expect(dre.getCell('C19').value).toBe(5000);
    expect(dre.getCell('AL3').formula).not.toContain('P3');
    expect(dre.getCell('C23').formula).toBe('SUM(C17+C18+C19+C21+C20-C22)');
    const lucro = wb.getWorksheet('Distribuição de Lucro')!;
    expect(lucro.getCell('F17').value).toBe(10000);
    expect(lucro.getCell('T58').formula).toBe('SUM(L25+X25)*X36');
    expect(lucro.getCell('D10').value).toBe('CNPJ: 11.222.333/0001-81');
    expect(wb.getWorksheet('DEFIS')!.getCell('G6').value).toBe('EMPRESA EXEMPLO');
  });

  it('o arquivo sai com as fórmulas calculadas, como o Excel calcularia', async () => {
    const saida = await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apurarDefis(2026, [janeiro]), { empresa: 'X', fiscal });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    const resultado = (aba: string, c: string) => wb.getWorksheet(aba)!.getCell(c).result;
    expect(resultado('DRE', 'AL3')).toBe(1900);
    expect(resultado('DRE', 'C15')).toBe(10000);
    expect(resultado('Distribuição de Lucro', 'L29')).toBe(800);
    expect(resultado('DEFIS', 'F23')).toBe(900); // CMV
    expect(resultado('DEFIS', 'C23')).toBe(9100); // lucro bruto
    expect(resultado('DEFIS', 'F47')).toBe(1900); // total geral
    // 10000 de venda + 5000 do banco − 1900 pago − 800 distribuído
    expect(resultado('DEFIS', 'L51')).toBe(12300);
  });

  it('o resumo: toda conta da DRE num grupo só, e os grupos somam o total', async () => {
    const ids = GRUPOS_DO_RESUMO.flatMap(([, contas]) => contas);
    expect([...ids].sort()).toEqual(COLUNAS_DA_DRE.map(c => c.id as string).filter(id => id !== 'irpj').sort());
    const apuracao = apurarDefis(2026, [janeiro]);
    apuracao.mesesSemDados = [];
    apuracao.meses.forEach((m, i) => ids.forEach((id, k) => { (m as unknown as Record<string, number>)[id] = (i + 1) * 100 + k; }));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apuracao, { empresa: 'EMPRESA EXEMPLO' })).buffer);
    const r = wb.getWorksheet('Resumo')!, fim = LINHA_DOS_GRUPOS + GRUPOS_DO_RESUMO.length;
    for (const c of ['C', 'N', 'O']) {
      expect(Number(r.getCell(c + fim).result)).toBeGreaterThan(0);
      expect(GRUPOS_DO_RESUMO.reduce((n, _, k) => n + Number(r.getCell(c + (LINHA_DOS_GRUPOS + k)).result), 0)).toBeCloseTo(Number(r.getCell(c + fim).result), 2);
    }
    expect(r.getCell('F4').value).toBe('EMPRESA EXEMPLO');
  });

  it('os números do cliente fecham entre si e trazem só os sócios que existem', async () => {
    const irpj = { meses: Array.from({ length: 12 }, () => ({ comercio: 10, servico: 0, estimado: true })) };
    const tela = await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apurarDefis(2026, [janeiro]), { empresa: 'X', cnpj: '11.222.333/0001-81', fiscal, irpj, manterSocios: false, socios: [['Ana Exemplo', 50], ['Bruno Exemplo', 30], ['Caio Exemplo', 20]], celulas: { 'DRE!N5': 70 } });
    const r = await numerosDoCliente(tela, 2026, 'X');
    const soma = (v: number[]) => v.reduce((a, b) => a + b, 0);
    expect(r.cnpj).toBe('11.222.333/0001-81');
    expect([r.receitas, r.despesas, r.lucro]).toEqual([10000, 1970, 10000 * 0.08 - 120]);
    expect(soma(r.despesasPorMes)).toBeCloseTo(r.despesas, 2);
    expect(r.despesasPorMes[2]).toBe(70); // o digitado na tela entra
    expect(soma(r.grupos.map(g => g.total))).toBeCloseTo(r.despesas, 2);
    expect(soma(r.atividades.map(a => a.lucro))).toBeCloseTo(r.lucro, 2);
    expect(soma(r.lucroPorMes)).toBeCloseTo(r.lucro, 2);
    expect(r.socios.map(s => [s.nome, s.parte])).toEqual([['Ana Exemplo', 0.5], ['Bruno Exemplo', 0.3], ['Caio Exemplo', 0.2]]);
    for (const s of r.socios) { expect(soma(s.meses)).toBeCloseTo(s.total, 2); expect(s.total).toBeCloseTo(r.lucro * s.parte, 2); }
    expect(r.socios[2].meses[1]).toBeCloseTo(r.lucroPorMes[1] * 0.2, 2);
  });

  it('fórmula que não sei calcular fica sem resultado, e não com o velho', () => {
    const wb = new ExcelJS.Workbook();
    const aba = wb.addWorksheet('A');
    aba.getCell('A1').value = 4;
    aba.getCell('A2').value = { formula: 'VLOOKUP(A1,B:C,2)', result: 99 };
    aba.getCell('A3').value = { formula: 'IF(A1=0,0,(A1+6)/2)', result: 99 };
    calcularFormulas(wb);
    expect(aba.getCell('A2').result).toBeUndefined();
    expect(aba.getCell('A3').result).toBe(5);
  });
});
