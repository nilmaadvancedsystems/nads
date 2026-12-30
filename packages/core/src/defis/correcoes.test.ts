// Os erros achados na revisão de 30/12/2026. Tudo aqui é inventado: o plano, os lançamentos e as notas.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis, type LadoDaDefis, type LancamentoDaDefis } from './apurar';
import { irpjDoDas } from './das';
import { comODp } from './dp';
import { modeloDaDefis } from './modelo';
import { preencherPlanilhaDaDefis } from './planilha';
import { comOsTomados } from './tomados';
import { fiscalDosTotais, type TotaisDoFiscal } from './totais';

const lado = (reduzida: number, classificador: string, descricao: string): LadoDaDefis => ({ reduzida, classificador, descricao });
const banco = lado(1, '1.1.1.001', 'Banco Exemplo'), estoque = lado(2, '1.1.3.001', 'Mercadorias'), adiantado = lado(3, '1.1.4.001', 'Adiantamento de Salários');
const adiantadoForn = lado(4, '1.1.4.002', 'Adiantamento a Fornecedores');
const fornecedor = lado(10, '2.1.1.001', 'Comercial Exemplo'), salarios = lado(11, '2.1.2.001', 'Salários a Pagar'), provisao = lado(12, '2.1.2.002', 'Provisão para Férias');
const combustivel = lado(20, '3.2.001', 'Combustíveis'), ferias = lado(21, '3.2.002', 'Férias'), venda = lado(30, '3.1.001', 'Venda de Mercadorias'), simples = lado(31, '3.3.001', 'Simples Nacional');
const nomes: [string, string][] = [['1.1.1', 'DISPONÍVEL'], ['1.1.3', 'ESTOQUES'], ['1.1.4', 'ADIANTAMENTOS'], ['2.1.1', 'FORNECEDORES'], ['2.1.2', 'OBRIGAÇÕES TRABALHISTAS'], ['3', 'RECEITA BRUTA'], ['3.3', 'DEDUÇÕES DA RECEITA BRUTA']];
const contas = nomes.map(([classificador, descricao], i) => ({ reduzida: 900 + i, classificador, descricao, tipo: 0, saldoAnterior: 0, saldoAtual: 0 }));
const l = (debito: LadoDaDefis | null, credito: LadoDaDefis | null, valor: number): LancamentoDaDefis => ({ data: '2026-01-10', debito, credito, valor, lote: '1', documento: 'A' });
const mes = (m: number, ...lancamentos: LancamentoDaDefis[]) => ({ competencia: '2026-' + String(m).padStart(2, '0'), contas, lancamentos });
const semNada: TotaisDoFiscal = { entradas: [], saidas: [], duplicatas: [], servicos: [], estoque: [] };
const montar = async (a: ReturnType<typeof apurarDefis>, dados: Partial<Parameters<typeof preencherPlanilhaDaDefis>[2]>) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), a, { empresa: 'X', ...dados })).buffer);
  return (aba: string, celula: string) => wb.getWorksheet(aba)!.getCell(celula).value;
};

describe('o contábil', () => {
  it('a baixa de adiantamento na partida múltipla conta', () => {
    expect(apurarDefis(2026, [mes(1, l(salarios, null, 2000), l(null, adiantado, 800), l(null, banco, 1200))]).meses[0].salario).toBe(2000);
  });
  it('a compra paga com adiantamento é à vista; a baixa do estoque não é outra compra', () => {
    const { entradas, duplicatas } = apurarDefis(2026, [mes(1, l(estoque, adiantadoForn, 500), l(estoque, fornecedor, 1000), l(combustivel, estoque, 1000))]).contabil;
    expect([entradas.compra, entradas.usoConsumo, duplicatas[0].dupComercioVista, duplicatas[0].dupComercioPrazo]).toEqual([1500, 0, 500, 1000]);
  });
  it('a provisão de férias não vira pagamento previsto; o salário apurado, sim', () => {
    const a = apurarDefis(2026, [mes(1, l(ferias, provisao, 100), l(ferias, salarios, 70)), mes(2, l(ferias, provisao, 100))]);
    expect(a.meses.map(m => m.ferias).some(Boolean)).toBe(false);
    expect(a.meses[1].salario).toBe(70);
  });
  it('o estorno do imposto sobre a venda não é venda', () => {
    expect(apurarDefis(2026, [mes(1, l(banco, venda, 1000), l(salarios, simples, 20))]).contabil.saidas.venda).toBe(1000);
  });
  it('cada nome de conta na coluna certa', () => {
    const coluna = (nome: string) => Object.entries(apurarDefis(2026, [mes(1, l(lado(50, '2.1.2.009', nome), banco, 10))]).meses[0]).filter(([, v]) => v).map(([c]) => c).join();
    expect(['13° Salário a Pagar', '13. Salário', '13º Salário a Pagar', 'INSS s/ 13º Salário', 'INSS s/ Férias', 'IRRF s/ Pró-labore', 'Multa Rescisória', 'Juros s/ INSS', 'FGTS s/ Férias', 'Férias a Pagar'].map(coluna))
      .toEqual(['decimo13', 'decimo13', 'decimo13', 'gps', 'gps', 'irrf', 'juros', 'juros', 'fgts', 'ferias']);
  });
});

describe('o contábil parado no meio do ano', () => {
  const vazia = apurarDefis(2026, []);
  const parado = { ...vazia, mesesSemLancamento: vazia.mesesSemLancamento.slice(6), meses: vazia.meses.map((m, i) => (i < 6 ? { ...m, gps: 2000, servicosTomados: 1000 } : m)) };
  const doze = <T,>(f: (m: string) => T) => Array.from({ length: 12 }, (_, i) => f('2026-' + String(i + 1).padStart(2, '0')));
  it('o GPS do DP preenche só o que falta', () => {
    expect(comODp(parado, { folha: doze(m => [m, 'gps', 900]), empregados: null }).meses.map(m => m.gps)).toEqual([...Array(6).fill(2000), ...Array(6).fill(900)]);
  });
  it('os serviços tomados também', () => {
    for (const nota of [400, 600]) expect(comOsTomados(parado, doze(m => [m, nota, 0])).meses.map(m => m.servicosTomados)).toEqual([...Array(6).fill(1000), ...Array(6).fill(nota)]);
  });
});

describe('o Fiscal e o contábil juntos', () => {
  const contabil = apurarDefis(2026, [mes(1, l(banco, venda, 1000), l(estoque, fornecedor, 300))]);
  it('o lado sem nenhuma nota no Fiscal fica com o do contábil', async () => {
    const vazio = await montar(contabil, fiscalDosTotais(2026, semNada));
    expect([vazio('DRE', 'C2'), vazio('DRE', 'C11'), vazio('Distribuição de Lucro', 'F17')]).toEqual([300, 1000, 1000]);
    const soVenda = await montar(contabil, fiscalDosTotais(2026, { ...semNada, saidas: [['2026-02', '5102', 50]] }));
    expect([soVenda('DRE', 'C2'), soVenda('DRE', 'C11'), soVenda('Distribuição de Lucro', 'F17'), soVenda('Distribuição de Lucro', 'F18')]).toEqual([300, 50, 0, 50]);
  });
  it('uma nota 1933 não esconde os serviços tomados', async () => {
    const a = comOsTomados(contabil, [['2026-03', 5100, 0]]);
    expect((await montar(a, fiscalDosTotais(2026, { ...semNada, entradas: [['2026-03', '1933', 0, 100]] })))('DRE', 'C5')).toBe(5100);
  });
  it('a compra que só vence no ano seguinte não é despesa deste ano', () => {
    const { fiscal } = fiscalDosTotais(2026, { ...semNada, entradas: [['2026-12', '1556', 1, 5000]] });
    expect([fiscal.temColunas, fiscal.duplicatas[11].dupUsoPrazo]).toEqual([true, 0]);
  });
  it('venda e frete no mês: o IRPJ dos dois anexos fica no comércio', () => {
    const das = [['2025-12', 400, 22, 'I', 1], ['2025-12', 600, 24, 'III', 1]] as Parameters<typeof irpjDoDas>[1];
    expect(irpjDoDas(2026, das, [{ comercio: 20000, servico: 0 }]).meses[0]).toMatchObject({ comercio: 46, servico: 0 });
    expect(irpjDoDas(2026, das, [{ comercio: 20000, servico: 5 }]).meses[0]).toMatchObject({ comercio: 22, servico: 24 });
  });
  it('o IRPJ corrigido na distribuição de lucro chega à DRE, a não ser que ela também tenha sido digitada', async () => {
    const T17 = 'Distribuição de Lucro!T17';
    expect((await montar(contabil, { celulas: { [T17]: 100 } }))('DRE', 'P4')).toBe(100);
    expect((await montar(contabil, { celulas: { [T17]: 100, 'DRE!P4': 7 } }))('DRE', 'P4')).toBe(7);
  });
});
