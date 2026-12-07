// Tudo aqui é inventado: o plano, os lançamentos e a empresa.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis, COLUNAS_DA_DRE, type ContaDaDefis, type LadoDaDefis, type LancamentoDaDefis, type MesDoAlterdata } from './apurar';
import { apurarFiscal } from './fiscal';
import { preencherPlanilhaDaDefis } from './planilha';

const lado = (reduzida: number, classificador: string, descricao: string): LadoDaDefis => ({ reduzida, classificador, descricao });
const caixa = lado(1, '1.1.1.01.001', 'Caixa Geral');
const banco = lado(2, '1.1.1.02.001', 'Banco Exemplo');
const economica = lado(3, '1.1.1.02.002', 'Caixa Economica Exemplo');
const clientes = lado(4, '1.1.2.01.001', 'Clientes Diversos');
const estoque = lado(5, '1.1.3.01.001', 'Mercadorias para Revenda');
const fornecedor = lado(10, '2.1.1.01.001', 'Comercial Agua Boa Ltda');
const salarios = lado(11, '2.1.2.01.001', 'Salários a Pagar');
const fgts = lado(12, '2.1.2.01.002', 'FGTS a Recolher');
const das = lado(13, '2.1.3.01.001', 'Simples Nacional a Recolher');
const emprestimo = lado(14, '2.1.4.01.001', 'Capital de Giro Banco Exemplo');
const capital = lado(15, '2.3.1.01.001', 'Capital Subscrito');
const energia = lado(20, '4.1.2.01.001', 'Energia Elétrica');
const juros = lado(21, '4.1.2.01.002', 'Juros e Multas Passivos');
const decimo = lado(22, '4.1.1.01.001', '13º Salário');
const estranha = lado(23, '4.1.2.01.009', 'Brindes e Mimos');
const vendas = lado(30, '3.1.1.01.001', 'Venda de Mercadorias');

const sinteticas: [string, string][] = [
  ['1', 'ATIVO'], ['1.1', 'CIRCULANTE'], ['1.1.1', 'DISPONÍVEL'], ['1.1.1.01', 'CAIXA'], ['1.1.1.02', 'BANCOS CONTA MOVIMENTO'], ['1.1.2', 'CRÉDITOS'], ['1.1.2.01', 'CLIENTES'], ['1.1.3', 'ESTOQUES'], ['1.1.3.01', 'MERCADORIAS'],
  ['2', 'PASSIVO'], ['2.1', 'CIRCULANTE'], ['2.1.1', 'FORNECEDORES'], ['2.1.1.01', 'FORNECEDORES NACIONAIS'], ['2.1.2', 'OBRIGAÇÕES TRABALHISTAS'], ['2.1.3', 'OBRIGAÇÕES TRIBUTÁRIAS'], ['2.1.4', 'EMPRÉSTIMOS'], ['2.3', 'PATRIMÔNIO LÍQUIDO'], ['2.3.1', 'CAPITAL SOCIAL'],
];
const conta = (l: LadoDaDefis, saldoAnterior = 0, saldoAtual = 0): ContaDaDefis => ({ ...l, tipo: 1, saldoAnterior, saldoAtual });
const plano = (analiticas: ContaDaDefis[]): ContaDaDefis[] => [
  ...sinteticas.map(([classificador, descricao], i) => ({ reduzida: 900 + i, classificador, descricao, tipo: 0, saldoAnterior: 0, saldoAtual: 0 })),
  ...analiticas,
];
const lanc = (data: string, debito: LadoDaDefis | null, credito: LadoDaDefis | null, valor: number, documento = ''): LancamentoDaDefis => ({ data, debito, credito, valor, lote: '1', documento });
const mes = (competencia: string, lancamentos: LancamentoDaDefis[], analiticas: ContaDaDefis[] = []): MesDoAlterdata => ({
  competencia, lancamentos,
  contas: plano(analiticas.length ? analiticas : [caixa, banco, economica, clientes, estoque, fornecedor, salarios, energia].map(l => conta(l))),
});

// devedor é negativo, como no Alterdata
const janeiro = mes('2026-01', [
  lanc('2026-01-05', salarios, banco, 1000.10),
  lanc('2026-01-06', fgts, caixa, 80),
  lanc('2026-01-07', das, economica, 300),
  lanc('2026-01-08', fornecedor, banco, 500),
  lanc('2026-01-09', energia, banco, 120),
  lanc('2026-01-10', banco, energia, 20), // estorno
  lanc('2026-01-11', banco, caixa, 999), // entre caixa e banco
  lanc('2026-01-12', clientes, vendas, 2000), // venda a prazo
  lanc('2026-01-13', banco, clientes, 1500), // recebimento
  lanc('2026-01-14', banco, emprestimo, 5000),
  lanc('2026-01-15', emprestimo, banco, 450),
  lanc('2026-01-16', banco, capital, 700),
  lanc('2026-01-17', estranha, caixa, 33),
  lanc('2026-01-20', salarios, energia, 77), // não passa pelo caixa
  // múltipla que fecha: o fornecedor e os juros saem do banco juntos
  lanc('2026-01-21', fornecedor, null, 200, 'B1'),
  lanc('2026-01-21', juros, null, 5, 'B1'),
  lanc('2026-01-21', null, banco, 205, 'B1'),
  // múltipla misturada: não dá para saber quanto de cada saiu do banco
  lanc('2026-01-22', salarios, null, 1000, 'M1'),
  lanc('2026-01-22', null, banco, 900, 'M1'),
  lanc('2026-01-22', null, fgts, 100, 'M1'),
], [
  conta(caixa, -1000), conta(banco, -2500.50), conta(economica, -500), conta(estoque, -8000), conta(clientes, -100),
]);
const dezembro = mes('2026-12', [lanc('2026-12-20', decimo, banco, 650)], [conta(estoque, -8000, -9100)]);

describe('apuração da DEFIS pelo razão', () => {
  const a = apurarDefis(2026, [janeiro, dezembro]);

  it('separa o que foi pago nas colunas pelo nome da conta, já sem o estorno', () => {
    expect(a.meses[0]).toMatchObject({ salario: 1000.10, fgts: 80, das: 300, energia: 100, juros: 5, agua: 0 });
    expect(a.meses[11].decimo13).toBe(650);
  });

  it('o fornecedor não é julgado pelo nome (Água Boa não é conta de água)', () => {
    expect(a.fornecedores[0]).toBe(700);
    expect(a.meses[0].agua).toBe(0);
  });

  it('o que não casa fica sem coluna, e não em Outros', () => {
    expect(a.meses[0].outros).toBe(0);
    expect(a.contas.find(c => c.descricao === 'Brindes e Mimos')).toMatchObject({ destino: null, total: 33 });
  });

  it('o ajuste à mão vale no lugar da regra', () => {
    expect(apurarDefis(2026, [janeiro], { 23: 'outros' }).meses[0].outros).toBe(33);
  });

  it('empréstimo: o que entrou, o capital e a parcela paga ficam separados', () => {
    expect(a.emprestimosRecebidos).toBe(5000);
    expect(a.emprestimosPagos[0]).toBe(450);
    expect(a.capitalRecebido).toBe(700);
  });

  it('a partida múltipla misturada não é repartida', () => {
    expect(a.naoRepartido[0]).toBe(900);
  });

  it('os saldos do começo do ano: a Caixa Econômica é banco', () => {
    expect(a).toMatchObject({ caixaInicial: 1000, bancoInicial: 3000.50, estoqueInicial: 8000, estoqueFinal: 9100 });
  });

  it('mês que falta é avisado e sem janeiro não há saldo inicial', () => {
    expect(a.mesesSemDados).toHaveLength(10);
    expect(apurarDefis(2026, [dezembro])).toMatchObject({ caixaInicial: null, bancoInicial: null });
    expect(apurarDefis(2026, [dezembro]).avisos.join(' ')).toContain('janeiro');
  });
});

/** um modelo mínimo, com o que importa: o cabeçalho, uma fórmula e sobras de outra empresa */
async function modelo() {
  const wb = new ExcelJS.Workbook();
  const dre = wb.addWorksheet('DRE');
  for (const c of COLUNAS_DA_DRE) dre.getCell(c.letra + '2').value = c.rotulo;
  dre.getCell('D3').value = new Date(Date.UTC(2025, 0, 1));
  dre.getCell('V3').value = 123;
  dre.getCell('C2').value = 456;
  dre.getCell('C9').value = { formula: 'C2+C3', result: 987654 };
  wb.addWorksheet('DEFIS').getCell('G6').value = 'OUTRA EMPRESA';
  const lucro = wb.addWorksheet('Distribuição de Lucro');
  lucro.getCell('B36').value = 'FULANO ANTIGO';
  lucro.getCell('D36').value = 0.95;
  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}

describe('preencher a planilha da DEFIS', () => {
  it('limpa o que era de outra empresa, preenche e mantém as fórmulas', async () => {
    const saida = await preencherPlanilhaDaDefis(await modelo(), apurarDefis(2026, [janeiro, dezembro]), { empresa: 'EMPRESA EXEMPLO' });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    const dre = wb.getWorksheet('DRE')!;
    expect(dre.getCell('E3').value).toBe(1000.10);
    expect(dre.getCell('V3').value).toBeNull();
    expect(dre.getCell('C2').value).toBeNull();
    expect(dre.getCell('C9').formula).toBe('C2+C3');
    expect(dre.getCell('C9').result).toBeUndefined(); // o resultado guardado era da outra empresa
    expect(dre.getCell('C17').value).toBe(1000);
    expect(dre.getCell('E4').value).toBeNull(); // fevereiro sem balancete
    expect((dre.getCell('D3').value as Date).getUTCFullYear()).toBe(2026);
    expect(wb.getWorksheet('DEFIS')!.getCell('G6').value).toBe('EMPRESA EXEMPLO');
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('B36').value).toBe('Sócio 1');
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('D36').value).toBe(0);
    expect(wb.getWorksheet('Conferir')!.getCell('B3').value).toBe('Brindes e Mimos');
  });

  it('com as notas do Fiscal, preenche o quadro e as duplicatas no mês do vencimento', async () => {
    const fiscal = apurarFiscal(2026, [{ data: '2026-01-10', itens: [{ cfop: 1102, valor: 900 }], duplicatas: [{ vencimento: '2026-02-10', valor: 900, aVista: false }] }]);
    const saida = await preencherPlanilhaDaDefis(await modelo(), apurarDefis(2026, [janeiro]), { empresa: 'EMPRESA EXEMPLO', fiscal });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    const dre = wb.getWorksheet('DRE')!;
    expect(dre.getCell('C2').value).toBe(900);
    expect(dre.getCell('V4').value).toBe(900); // fevereiro, mesmo sem o balancete do mês
    expect(dre.getCell('V3').value).toBe(0);
  });

  it('recusa uma planilha que não é o modelo', async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('DRE').getCell('E2').value = 'OUTRA COISA';
    wb.addWorksheet('DEFIS');
    await expect(preencherPlanilhaDaDefis(new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer), apurarDefis(2026, []), { empresa: 'X' })).rejects.toThrow('não é o modelo');
  });
});
