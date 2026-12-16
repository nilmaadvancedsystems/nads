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
    expect(a.meses[0]).toMatchObject({ salario: 1900.10, fgts: 80, das: 300, energia: 100, juros: 5, agua: 0 });
    expect(a.meses[11].decimo13).toBe(650);
  });

  it('o fornecedor não é julgado pelo nome (Água Boa não é conta de água)', () => {
    expect(a.fornecedores[0]).toBe(700);
    expect(a.meses[0].agua).toBe(0);
  });

  it('a despesa sem coluna própria vai para Outros; a conta a pagar que ninguém conhece também', () => {
    expect(a.meses[0].outros).toBe(33);
    expect(a.contas.find(c => c.descricao === 'Brindes e Mimos')).toMatchObject({ destino: 'outros', total: 33 });
    const desconhecida = lado(60, '2.1.9.01.001', 'Valores a Repassar');
    const r = apurarDefis(2026, [mes('2026-01', [lanc('2026-01-05', desconhecida, banco, 10)])]);
    expect(r.contas[0].destino).toBe('outros');
    expect(r.meses[0].outros).toBe(10);
  });

  it('o ajuste à mão vale no lugar da regra', () => {
    expect(apurarDefis(2026, [janeiro], { 23: 'aluguel' }).meses[0]).toMatchObject({ aluguel: 33, outros: 0 });
  });

  it('empréstimo: o que entrou, o capital e a parcela paga ficam separados', () => {
    expect(a.emprestimosRecebidos).toBe(5000);
    expect(a.emprestimosPagos[0]).toBe(450);
    expect(a.capitalRecebido).toBe(700);
  });

  it('a partida múltipla: reparte o que saiu do banco; a que não fecha fica de fora', () => {
    // 900 saíram do banco para os salários (os outros 100 ficaram retidos)
    expect(a.meses[0].salario).toBe(1900.10);
    expect(a.naoRepartido[0]).toBe(0);
    const r = apurarDefis(2026, [mes('2026-01', [
      lanc('2026-01-05', juros, null, 10, 'T'), lanc('2026-01-05', caixa, null, 500, 'T'), lanc('2026-01-05', null, banco, 510, 'T'),
      lanc('2026-01-06', juros, null, 7, 'X'), lanc('2026-01-06', null, banco, 90, 'X'),
    ])]);
    expect(r.meses[0].juros).toBe(10);
    expect(r.naoRepartido[0]).toBe(90);
  });

  it('o saldo no balancete é o do último mês lido', () => {
    expect(a.saldoNoBalancete).toEqual({ competencia: '2026-12', caixa: 0, banco: 0 });
  });

  it('os saldos do começo do ano: a Caixa Econômica é banco', () => {
    expect(a).toMatchObject({ caixaInicial: 1000, bancoInicial: 3000.50, estoqueInicial: 8000, estoqueFinal: 9100 });
  });

  it('estoque sem lançamento no ano: o final fica em branco, com aviso', () => {
    const r = apurarDefis(2026, [janeiro, mes('2026-12', [], [conta(estoque, -8000, -8000)])]);
    expect(r.estoqueFinal).toBeNull();
    expect(r.avisos.join(' ')).toContain('inventário');
  });

  it('mês que falta é avisado e sem janeiro não há saldo inicial', () => {
    expect(a.mesesSemDados).toHaveLength(10);
    expect(apurarDefis(2026, [dezembro])).toMatchObject({ caixaInicial: null, bancoInicial: null });
    expect(apurarDefis(2026, [dezembro]).avisos.join(' ')).toContain('janeiro');
  });
});

describe('as regras acertadas nas outras empresas', () => {
  const grupos: [string, string][] = [['1.1.5', 'OUTROS CREDITOS'], ['1.2', 'IMOBILIZADO'], ['2.1.7', 'OUTRAS OBRIGACOES'], ['4', 'DESPESAS'], ['4.1', 'DESPESAS ADMINISTRATIVAS'], ['5', 'RECEITAS'], ['5.1', 'RECEITAS NAO OPERACIONAIS']];
  const apurar = (...l: LancamentoDaDefis[]) => {
    const m = mes('2026-01', l);
    return apurarDefis(2026, [{ ...m, contas: [...m.contas, ...grupos.map(([classificador, descricao], i) => ({ reduzida: 700 + i, classificador, descricao, tipo: 0, saldoAnterior: 0, saldoAtual: 0 }))] }]);
  };
  const dia = '2026-01-05';
  const manutencao = lado(70, '4.1.3.01.001', 'Conservação e Manutenção');
  const cartao = lado(71, '2.1.7.01.001', 'Cartão de Crédito a Pagar');

  it('a despesa a prazo de fornecedor conta uma vez, no lançamento', () => {
    const a = apurar(lanc(dia, manutencao, fornecedor, 80), lanc(dia, fornecedor, banco, 80));
    expect(a.meses[0].outros).toBe(80);
  });
  it('o cartão de crédito é meio de pagamento: a fatura paga não conta de novo', () => {
    const a = apurar(lanc(dia, manutencao, cartao, 60), lanc(dia, cartao, banco, 60));
    expect(a.meses[0].outros).toBe(60);
  });
  it('maquininha e lucro distribuído não são despesa; imposto do Presumido é', () => {
    const a = apurar(
      lanc(dia, lado(72, '1.1.5.01.001', 'Maquininha Adm. Cartões'), banco, 500),
      lanc(dia, lado(73, '2.1.7.01.002', 'Lucros a Distribuir'), banco, 900),
      lanc(dia, lado(74, '2.1.7.01.003', 'Provisão Contribuição Social s/ Lucro Líquido'), banco, 40),
    );
    expect(a.meses[0].outros).toBe(40);
  });
  it('o terreno parcelado vai para o ativo a prazo, e o bem pago na hora conta uma vez', async () => {
    const a = apurar(lanc(dia, lado(75, '2.1.7.01.004', 'Terreno a Pagar'), banco, 300), lanc(dia, lado(76, '1.2.1.01.001', 'Máquinas'), fornecedor, 100), lanc(dia, lado(76, '1.2.1.01.001', 'Máquinas'), banco, 50));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modelo(), a, { empresa: 'X' })).buffer);
    expect(wb.getWorksheet('DRE')!.getCell('AB3').value).toBe(400);
    expect(wb.getWorksheet('DRE')!.getCell('AC3').value).toBe(50);
    expect(a.meses[0].outros).toBe(0);
  });
  it('a conta a pagar sem a despesa na coluna vale pelo pagamento', () => {
    expect(apurar(lanc(dia, lado(77, '2.1.7.01.005', 'Aluguel a Pagar'), banco, 700)).meses[0].aluguel).toBe(700);
  });
  it('o imposto apurado sem pagamento conta no mês seguinte, em laranja; o pago não conta duas vezes', async () => {
    const despesa = lado(82, '4.1.3.01.009', '(-) Simples Nacional');
    const m = (n: string, ...l: LancamentoDaDefis[]) => mes('2026-' + n, l);
    const a = apurarDefis(2026, [
      m('01', lanc('2026-01-31', despesa, das, 100)),
      m('02', lanc('2026-02-20', das, banco, 102), lanc('2026-02-28', despesa, das, 200)),
      m('03', lanc('2026-03-31', despesa, das, 300)),
    ]);
    // fevereiro foi pago; março e abril são o apurado de fevereiro e de março, até o que ficou em aberto (498)
    expect(a.meses.slice(0, 5).map(x => x.das)).toEqual([0, 102, 198, 300, 0]);
    expect(a.previstos).toEqual(['das:3', 'das:2']);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modelo(), a, { empresa: 'X' })).buffer);
    expect(wb.getWorksheet('DRE')!.getCell('Q5').font.color?.argb).toBe('FFE26B0A');
    expect(wb.getWorksheet('DRE')!.getCell('Q4').font?.color?.argb).not.toBe('FFE26B0A');
  });
  it('o ICMS antecipado e a diferença de alíquota vencem dois meses depois, e o ICMS-ST, três', () => {
    const despesa = lado(82, '4.1.3.01.009', 'ICMS');
    const antecipado = lado(83, '2.1.3.01.002', 'ICMS Antecipação a Recolher'), difal = lado(84, '2.1.3.01.003', 'ICMS Diferença de Alíquota a Recolher'), st = lado(85, '2.1.3.01.004', 'ICMS ST a Recolher');
    const a = apurarDefis(2026, [
      mes('2026-01', [antecipado, difal, st].map(c => lanc('2026-01-31', despesa, c, 100)).concat(lanc('2026-01-15', antecipado, banco, 70)), [conta(antecipado, 90)]),
      // o pago em fevereiro ainda é do ano anterior (havia 90 em aberto): não abate o de janeiro
      mes('2026-02', [lanc('2026-02-15', antecipado, banco, 20), lanc('2026-02-28', despesa, antecipado, 40)]),
      mes('2026-03', [lanc('2026-03-15', antecipado, banco, 100)]),
      mes('2026-11', [lanc('2026-11-30', despesa, st, 500)]),
    ]);
    const coluna = (id: 'icmsAntecipado' | 'difal' | 'icmsSt') => a.meses.map(m => m[id]);
    expect(coluna('icmsAntecipado')).toEqual([70, 20, 100, 40, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(coluna('difal')).toEqual([0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // o de novembro vence no outro ano
    expect(coluna('icmsSt')).toEqual([0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it('o honorário do escritório na conta de serviços tomados vai para a coluna Honorário', () => {
    const tomados = lado(86, '4.1.2.01.020', 'Despesas com Serviços Tomados'), escritorio = lado(87, '2.1.1.01.050', 'Nilma Dias Oliveira - ME');
    const a = apurar(lanc(dia, tomados, escritorio, 300), lanc(dia, tomados, fornecedor, 80), lanc(dia, escritorio, banco, 300), lanc(dia, escritorio, tomados, 50));
    expect(a.meses[0].honorarios).toBe(250);
    expect(a.meses[0].servicosTomados).toBe(80);
    expect(a.contabil.entradas.servico).toBe(80);
  });
  it('o transporte de carga é serviço no quadro e 8% no lucro; o de passageiros fica nos 32%', () => {
    const a = apurar(lanc(dia, caixa, lado(80, '5.1.1.01.003', 'Prestação de Serviços de Transporte'), 400), lanc(dia, caixa, lado(81, '5.1.1.01.004', 'Prestação de Serviço de Transporte de Passageiros'), 70));
    expect(a.contabil.saidas.servico).toBe(470);
    expect(a.contabil.faturamento.comercio[0]).toBe(400);
    expect(a.contabil.faturamento.servico[0]).toBe(70);
  });
  it('a venda fora da receita bruta é achada pelo nome; a do imobilizado, não', () => {
    const a = apurar(lanc(dia, caixa, lado(78, '5.1.1.01.001', 'Vendas de Mercadorias'), 1000), lanc(dia, caixa, lado(79, '5.1.1.01.002', 'Vendas de Bens do Ativo Imobilizado'), 99));
    expect(a.contabil.saidas.venda).toBe(1000);
  });
});

describe('as regras acertadas contra a planilha preenchida à mão', () => {
  const outras: [string, string][] = [['1.1.4', 'ADIANTAMENTOS'], ['3', 'DESPESAS/CUSTOS'], ['3.1', 'DESPESAS OPERACIONAIS'], ['3.1.1', 'DESPESAS COM VENDAS'], ['3.1.2', 'DESPESAS ADMINISTRATIVAS'], ['3.2', 'CUSTOS'], ['3.2.1', 'CMV - CUSTOS DAS MERCADORIAS'], ['4', 'RECEITAS'], ['4.1', 'RECEITA BRUTA']];
  const aguaAPagar = lado(40, '2.1.5.01.001', 'Água e Esgoto a Pagar');
  const agua = lado(41, '3.1.2.01.001', 'Água e Esgoto');
  const material = lado(42, '3.1.2.01.002', 'Materiais para Uso e Consumo');
  const freteVendas = lado(43, '3.1.1.01.001', 'Fretes e Carretos');
  const freteCusto = lado(44, '3.2.1.01.001', 'Fretes e Carretos');
  const adiantamento = lado(45, '1.1.4.01.001', 'Adiantamento a Funcionários');
  const ferias = lado(46, '2.1.2.01.003', 'Férias a Pagar');
  const consignado = lado(47, '2.1.6.01.001', 'Crédito Consignado a Pagar');
  const venda = lado(48, '4.1.1.01.001', 'Venda de Mercadorias');
  const servico = lado(49, '4.1.1.01.002', 'Venda de Serviços');
  const comPlano = (m: MesDoAlterdata): MesDoAlterdata => ({ ...m, contas: [...m.contas, ...outras.map(([classificador, descricao], i) => ({ reduzida: 800 + i, classificador, descricao, tipo: 0, saldoAnterior: 0, saldoAtual: 0 }))] });
  const jan = comPlano(mes('2026-01', [
    lanc('2026-01-03', agua, aguaAPagar, 180),
    lanc('2026-01-04', consignado, fgts, 50),
    lanc('2026-01-05', material, fornecedor, 700),
    lanc('2026-01-06', material, caixa, 30),
    lanc('2026-01-07', freteVendas, banco, 99),
    lanc('2026-01-08', freteCusto, fornecedor, 250),
    lanc('2026-01-09', adiantamento, caixa, 1000),
    lanc('2026-01-10', ferias, adiantamento, 950),
    lanc('2026-01-11', caixa, venda, 5000),
    lanc('2026-01-12', clientes, servico, 400),
  ]));
  const fev = comPlano(mes('2026-02', [lanc('2026-02-05', aguaAPagar, banco, 180), lanc('2026-02-07', fgts, banco, 450)]));
  const a = apurarDefis(2026, [jan, fev]);

  it('a água vale pelo lançamento da conta, e o pagamento não conta de novo', () => {
    expect(a.meses[0].agua).toBe(180);
    expect(a.meses[1].agua).toBe(0);
  });
  it('as férias contam na baixa do adiantamento, e não quando o dinheiro sai', () => {
    expect(a.meses[0].ferias).toBe(950);
    expect(a.contas.find(c => c.reduzida === 45)).toMatchObject({ destino: 'fora', total: 1000 });
  });
  it('do FGTS sai o consignado do mês anterior', () => {
    expect(a.meses[1].fgts).toBe(400);
  });
  it('o frete do custo é o CT-e; o da despesa com vendas vai para Outros', () => {
    expect(a.meses[0].dupFreteVista).toBe(250);
    expect(a.contas.find(c => c.reduzida === 43)?.destino).toBe('outros');
  });
  it('o ICMS pago é o antecipado, e o combustível já está nas compras de uso e consumo', () => {
    const icms = lado(61, '2.1.3.01.009', 'ICMS a Recolher');
    const combustivel = lado(62, '3.1.2.01.007', 'Combustíveis');
    const r = apurarDefis(2026, [comPlano(mes('2026-01', [lanc('2026-01-05', icms, banco, 22), lanc('2026-01-06', combustivel, caixa, 700)]))]);
    expect(r.meses[0]).toMatchObject({ icmsAntecipado: 22, outros: 0 });
    expect(r.contas.find(c => c.reduzida === 62)?.destino).toBe('fora');
    expect(r.contabil.entradas.usoConsumo).toBe(700);
  });
  it('o quadro, as duplicatas estimadas e o faturamento saem do contábil', () => {
    expect(a.contabil.entradas).toMatchObject({ usoConsumo: 730, cte: 250 });
    expect(a.contabil.saidas).toMatchObject({ venda: 5000, servico: 400 });
    expect(a.contabil.duplicatas[0]).toMatchObject({ dupUsoPrazo: 700, dupUsoVista: 30 });
    expect(a.contabil.faturamento.comercio[0]).toBe(5000);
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
    expect(dre.getCell('E3').value).toBe(1900.10);
    expect(dre.getCell('V3').value).toBeNull();
    expect(dre.getCell('C2').value).toBe(0); // o 456 era da outra empresa; agora vale o contábil
    expect(dre.getCell('C9').formula).toBe('C2+C3');
    expect(dre.getCell('C9').result).toBe(0); // o 987654 guardado era da outra empresa: recalculado
    expect(dre.getCell('C17').value).toBe(1000);
    expect(dre.getCell('E4').value).toBeNull(); // fevereiro sem balancete
    expect((dre.getCell('D3').value as Date).getUTCFullYear()).toBe(2026);
    expect(wb.getWorksheet('DEFIS')!.getCell('G6').value).toBe('EMPRESA EXEMPLO');
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('B36').value).toBe('Sócio 1');
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('D36').value).toBe(0);
    expect(wb.getWorksheet('Conferir')).toBeUndefined();
  });

  it('sendo o modelo da mesma empresa, os sócios ficam', async () => {
    const saida = await preencherPlanilhaDaDefis(await modelo(), apurarDefis(2026, [janeiro]), { empresa: 'EMPRESA EXEMPLO', manterSocios: true });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('B36').value).toBe('FULANO ANTIGO');
  });

  it('reconhece o modelo da mesma empresa pelo nome, sem o LTDA', async () => {
    const saida = await preencherPlanilhaDaDefis(await modelo(), apurarDefis(2026, [janeiro]), { empresa: 'Outra Empresa Ltda - ME' });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(saida.buffer);
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('B36').value).toBe('FULANO ANTIGO');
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

  it('o digitado na tela vale por cima, em azul, e o nome do sócio desce para os quadros', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modelo(), apurarDefis(2026, [janeiro]), { empresa: 'X', celulas: { 'DRE!AF3': 1234.5, 'Distribuição de Lucro!B36': 'Ana', 'DRE!A1': 9 } })).buffer);
    expect(wb.getWorksheet('DRE')!.getCell('AF3').value).toBe(1234.5);
    expect(wb.getWorksheet('DRE')!.getCell('AF3').font.color?.argb).toBe('FF1F4E9E');
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('B39').value).toBe('Ana');
    expect(wb.getWorksheet('DRE')!.getCell('A1').value).not.toBe(9);
  });
  it('recusa uma planilha que não é o modelo', async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('DRE').getCell('E2').value = 'OUTRA COISA';
    wb.addWorksheet('DEFIS');
    await expect(preencherPlanilhaDaDefis(new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer), apurarDefis(2026, []), { empresa: 'X' })).rejects.toThrow('não é o modelo');
  });
});
