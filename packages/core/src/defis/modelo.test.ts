// Tudo inventado. O Excel montado pelo nads: o formato, as fórmulas e se a tela mostra o mesmo que o arquivo.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { calcularFormulas } from './calcular';
import { apurarDefis, COLUNAS_DA_DRE, type MesDoAlterdata } from './apurar';
import { apurarFiscal } from './fiscal';
import { GRUPOS_DO_RESUMO, LINHA_DAS_CONTAS, modeloDaDefis } from './modelo';
import { defisParaOCliente, preencherPlanilhaDaDefis } from './planilha';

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

  it('o resumo: toda conta da DRE num grupo só, os grupos somam o total e o que não tem valor some', async () => {
    const ids = GRUPOS_DO_RESUMO.flatMap(([, contas]) => contas.map(([id]) => id));
    expect([...ids].sort()).toEqual(COLUNAS_DA_DRE.map(c => c.id as string).filter(id => id !== 'irpj').sort());
    const apuracao = apurarDefis(2026, [janeiro]);
    apuracao.meses.forEach((m, i) => ids.forEach((id, k) => { if (id !== 'telefone') (m as unknown as Record<string, number>)[id] = (i + 1) * 100 + k; }));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apuracao, { empresa: 'EMPRESA EXEMPLO' })).buffer);
    const r = wb.getWorksheet('Resumo')!;
    let l = LINHA_DAS_CONTAS;
    const grupos = GRUPOS_DO_RESUMO.map(([, contas]) => { const x = l; l += contas.length + 1; return x; });
    for (const c of ['C', 'N', 'O']) expect(grupos.reduce((n, x) => n + Number(r.getCell(c + x).result), 0)).toBeCloseTo(Number(r.getCell(c + l).result), 2);
    expect(r.getCell('F4').value).toBe('EMPRESA EXEMPLO');
    const ocultas: unknown[] = [];
    for (let x = LINHA_DAS_CONTAS; x <= l; x++) if (r.getRow(x).hidden) ocultas.push(r.getCell('B' + x).value);
    expect(ocultas).toEqual(['Telefone']);
  });

  it('o arquivo do cliente: os mesmos números, sem as cores da equipe e sem o que está vazio', async () => {
    const apuracao = { ...apurarDefis(2026, [janeiro]), previstos: ['salario:0'] };
    const tela = await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apuracao, { empresa: 'X', fiscal, manterSocios: false, socios: [['Ana Exemplo', 50], ['Bruno Exemplo', 30], ['Caio Exemplo', 20]], celulas: { 'DRE!N3': 70 } });
    const abrir = async (b: Uint8Array<ArrayBuffer>) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(b.buffer); return wb; };
    const antes = await abrir(tela), depois = await abrir(await defisParaOCliente(tela));
    for (const nome of ['DRE', 'DEFIS']) antes.getWorksheet(nome)!.eachRow(l => l.eachCell(c => expect(depois.getWorksheet(nome)!.getCell(c.address).value).toEqual(c.value)));
    const dre = depois.getWorksheet('DRE')!, lucro = depois.getWorksheet('Distribuição de Lucro')!;
    expect(antes.getWorksheet('DRE')!.getCell('E3').font.color?.argb).toBe('FFE26B0A');
    for (const c of ['E3', 'N3']) expect(dre.getCell(c).font.color?.argb).toBe('FF26262B');
    expect(['F', 'N', 'O', 'W', 'AK', 'AL'].map(c => !!dre.getColumn(c).hidden)).toEqual([false, false, true, false, true, false]);
    // três sócios: o quadro do quarto fica em branco, e o par do quinto e do sexto some
    expect(lucro.getCell('B46').value).toBe('Caio Exemplo');
    expect(lucro.getCell('N46').value).toBeNull();
    expect(['D36', 'H36', 'L36', 'P36'].map(c => lucro.getCell(c).numFmt)).toEqual(['0.00%', '0.00%', '0.00%', ';;;']);
    expect([46, 53, 58].map(l => !!lucro.getRow(l).hidden)).toEqual([false, true, true]);
    expect(lucro.getCell('L29').result).toBe(antes.getWorksheet('Distribuição de Lucro')!.getCell('L29').result);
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
