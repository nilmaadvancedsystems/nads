// Tudo inventado. O Excel montado pelo nads: o formato, as fórmulas e se a tela mostra o mesmo que o arquivo.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis, COLUNAS_DA_DRE, type MesDoAlterdata } from './apurar';
import { apurarFiscal } from './fiscal';
import { modeloDaDefis } from './modelo';
import { preencherPlanilhaDaDefis } from './planilha';
import { quadroDaDefis } from './quadro';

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
  it('tem as três abas e passa pela mesma conferência do modelo do escritório', async () => {
    const saida = await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apurarDefis(2026, [janeiro]), { empresa: 'EMPRESA EXEMPLO', cnpj: '11.222.333/0001-81', fiscal });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    expect(wb.worksheets.map(w => w.name)).toEqual(['DRE', 'Distribuição de Lucro', 'DEFIS', 'Conferir']);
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

  it('a tela mostra os mesmos números das colunas do Excel', async () => {
    const a = apurarDefis(2026, [janeiro]);
    const q = quadroDaDefis(a, fiscal);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), a, { empresa: 'X', fiscal })).buffer);
    const dre = wb.getWorksheet('DRE')!;
    for (const col of COLUNAS_DA_DRE) expect(Number(dre.getCell(col.letra + '3').value ?? 0), col.id).toBe(q.linhas.find(l => l.id === col.id)!.meses[0]);
    expect(q).toMatchObject({ bancoInicial: 5000, totalGeral: 1900, cmv: 900, lucroBruto: 9100, lucroDistribuido8: 800 });
    // 10000 de venda + 5000 do banco − 1900 pago − 800 distribuído
    expect(q.caixa).toBe(12300);
  });
});
