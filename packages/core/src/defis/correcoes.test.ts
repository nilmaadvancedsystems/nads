// Os erros achados na revisão de 30/12/2026. Tudo aqui é inventado: o plano, os lançamentos e as notas.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis, type LadoDaDefis, type LancamentoDaDefis } from './apurar';
import { comODas, irpjDoDas } from './das';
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
  it('a provisão do 13º também não, com qualquer grafia', () => {
    for (const nome of ['Provisão para 13º Salário', 'Provisão para 13° Salário', 'Provisão 13 Salário']) expect(apurarDefis(2026, [mes(1, l(ferias, lado(12, '2.1.2.002', nome), 100)), mes(2, l(banco, venda, 1))]).meses[1].decimo13).toBe(0);
    expect(apurarDefis(2026, [mes(1, l(ferias, lado(13, '2.1.2.003', '13º Salário a Pagar'), 100)), mes(2, l(banco, venda, 1))]).meses[1].decimo13).toBe(100);
  });
  it('o adiantamento na folha não paga a guia que está na mesma partida', () => {
    const guia = lado(14, '2.1.2.004', 'FGTS a Recolher'), folha = lado(22, '3.2.003', 'Salários'), fgts = lado(23, '3.2.004', 'FGTS');
    const m = apurarDefis(2026, [mes(1, l(folha, null, 3000), l(fgts, null, 240), l(null, salarios, 2500), l(null, adiantado, 500), l(null, guia, 240))]).meses;
    expect([m[0].salario, m[0].fgts, m[1].salario, m[1].fgts]).toEqual([500, 0, 2500, 240]);
  });
  it('a conta de luz não conta na despesa e de novo no pagamento, mesmo com nomes diferentes', () => {
    const energiaAPagar = lado(15, '2.1.3.001', 'Energia elétrica a pagar'), contas15 = lado(16, '2.1.3.002', 'Contas a Pagar');
    const soma = (nome: string, aPagar: LadoDaDefis) => { const m = apurarDefis(2026, [mes(1, l(lado(24, '3.2.005', nome), aPagar, 90)), mes(2, l(aPagar, banco, 90))]).meses; return [m[0].energia + m[1].energia, m[0].agua + m[1].agua, m[0].internet + m[1].internet, m[0].outros + m[1].outros]; };
    expect(soma('Água e Luz', energiaAPagar)).toEqual([90, 0, 0, 0]);
    expect(soma('Água', energiaAPagar)).toEqual([0, 90, 0, 0]);
    expect(soma('Internet', contas15)).toEqual([0, 0, 90, 0]);
    expect(soma('Brindes', contas15)).toEqual([0, 0, 0, 90]);
  });
  describe('a conta a pagar de várias despesas', () => {
    const aPagar = lado(16, '2.1.3.002', 'Contas a Pagar'), internet = lado(24, '3.2.005', 'Internet'), brindes = lado(26, '3.2.007', 'Brindes');
    const ver = (...m: ReturnType<typeof mes>[]) => apurarDefis(2026, m).meses.map(x => [x.internet, x.outros]);
    it('só o que já contou no lançamento sai do pagamento', () => {
      for (const [a, b] of [[90, 90], [60, 40], [40, 60]]) expect(ver(mes(1, l(internet, aPagar, a), l(brindes, aPagar, b)), mes(2, l(aPagar, banco, a + b))).slice(0, 2)).toEqual([[a, 0], [0, b]]);
    });
    it('o pagamento não abate o que só foi lançado depois dele', () => {
      expect(ver(mes(1, l(aPagar, banco, 50)), mes(2, l(internet, aPagar, 90)), mes(3, l(aPagar, banco, 90))).slice(0, 3)).toEqual([[0, 50], [90, 0], [0, 0]]);
    });
    it('a internet de dezembro paga em janeiro é despesa do ano passado', () => {
      const janeiro = { ...mes(1, l(aPagar, banco, 90), l(internet, aPagar, 95)), contas: [...contas, { reduzida: 16, classificador: '2.1.3.002', descricao: 'Contas a Pagar', tipo: 1, saldoAnterior: 90, saldoAtual: 95 }] };
      expect(ver(janeiro).slice(0, 1)).toEqual([[95, 0]]);
    });
    it('a dívida baixada sem dinheiro não abate a despesa seguinte, e o pagamento devolvido não vira despesa negativa', () => {
      const desconto = lado(28, '3.4.001', 'Descontos obtidos'), issRetido = lado(19, '2.1.4.002', 'ISS retido a recolher');
      const outros = (...m: Parameters<typeof apurarDefis>[1]) => apurarDefis(2026, m).meses.slice(0, 4).map(x => x.outros);
      expect(outros(mes(1, l(internet, aPagar, 1000), l(aPagar, fornecedor, 1000)), mes(2, l(fornecedor, banco, 1000), l(brindes, aPagar, 400)), mes(3, l(aPagar, banco, 400)))).toEqual([0, 0, 400, 0]);
      expect(outros(mes(1, l(internet, aPagar, 1000)), mes(2, l(aPagar, banco, 900), l(aPagar, desconto, 100), l(brindes, aPagar, 100)), mes(3, l(aPagar, banco, 100)))[2]).toBe(100);
      expect(outros(mes(1, l(internet, aPagar, 1000), l(aPagar, issRetido, 50)), mes(2, l(aPagar, banco, 950), l(brindes, aPagar, 40)), mes(3, l(aPagar, banco, 40)))[2]).toBe(40);
      expect(outros(mes(1, l(internet, aPagar, 90)), mes(2, l(aPagar, banco, 90)), mes(3, l(banco, aPagar, 90)))).toEqual([0, 0, 0, 0]);
      expect(outros(mes(1, l(internet, aPagar, 90)), mes(2, l(aPagar, banco, 90)), mes(3, l(banco, aPagar, 90)), mes(4, l(aPagar, banco, 90)))).toEqual([0, 0, 0, 0]);
    });
    it('na partida em linhas separadas também', () => {
      expect(ver(mes(1, l(internet, null, 90), l(null, aPagar, 90)), mes(2, l(aPagar, banco, 90))).slice(0, 2)).toEqual([[90, 0], [0, 0]]);
      const servico = lado(27, '3.2.008', 'Serviços de Terceiros'), iss = lado(19, '2.1.4.002', 'ISS retido a recolher');
      const m = apurarDefis(2026, [mes(1, l(servico, null, 1000), l(null, fornecedor, 950), l(null, iss, 50)), mes(2, l(iss, banco, 50), l(fornecedor, banco, 950))]);
      expect([m.meses[0].servicosTomados, m.meses[1].outros, m.fornecedores[1]]).toEqual([1000, 0, 950]);
    });
    it('a despesa sem coluna estornada ou passada ao fornecedor não faz a internet contar de novo', () => {
      const energia = lado(29, '3.2.009', 'Energia');
      const outros = (...m: ReturnType<typeof mes>[]) => ver(...m).slice(0, 3).map(x => x[1]);
      const lanca = [l(internet, aPagar, 1000), l(brindes, aPagar, 400)], paga = l(aPagar, banco, 1000);
      expect(outros(mes(1, ...lanca, l(aPagar, brindes, 400)), mes(2, paga))).toEqual([0, 0, 0]);
      expect(outros(mes(1, ...lanca), mes(2, l(aPagar, brindes, 400)), mes(3, paga))).toEqual([0, 0, 0]);
      expect(outros(mes(1, ...lanca, l(aPagar, null, 400), l(null, brindes, 400)), mes(2, paga))).toEqual([0, 0, 0]);
      const passada = apurarDefis(2026, [mes(1, ...lanca, l(aPagar, fornecedor, 400)), mes(2, paga, l(fornecedor, banco, 400))]);
      expect([passada.meses[1].outros, passada.fornecedores[1]]).toEqual([0, 400]);
      // a internet é que foi passada ao fornecedor: o pagamento é dos brindes
      expect(outros(mes(1, ...lanca, l(aPagar, fornecedor, 1000)), mes(2, l(aPagar, banco, 400)))).toEqual([0, 400, 0]);
      // os brindes já pagos não seguram a baixa da despesa que contou no lançamento
      expect(outros(mes(1, l(brindes, aPagar, 400)), mes(2, l(aPagar, banco, 400)), mes(3, l(internet, aPagar, 700), l(energia, aPagar, 300), l(aPagar, fornecedor, 900), l(brindes, aPagar, 50), l(aPagar, banco, 150)))).toEqual([0, 400, 50]);
    });
    it('a baixa sem sinal de qual dívida é não consome a despesa que só conta quando é paga', () => {
      const energia = lado(29, '3.2.009', 'Energia'), desconto = lado(28, '3.4.001', 'Descontos obtidos');
      const outros = (...m: ReturnType<typeof mes>[]) => ver(...m).slice(0, 3).map(x => x[1]);
      const lanca = [l(internet, aPagar, 1000), l(brindes, aPagar, 400)], paga = mes(3, l(aPagar, banco, 400));
      // duas despesas passadas juntas ao fornecedor, com outra em aberto
      expect(outros(mes(1, l(internet, aPagar, 300), l(energia, aPagar, 200), l(brindes, aPagar, 400)), mes(2, l(aPagar, fornecedor, 500)), paga)).toEqual([0, 0, 400]);
      // a internet passada em partes, em qualquer ordem
      for (const partes of [[600, 400], [400, 600], [300, 400, 300]]) expect(outros(mes(1, ...lanca), mes(2, ...partes.map(v => l(aPagar, fornecedor, v))), paga)).toEqual([0, 0, 400]);
      expect(outros(mes(1, ...lanca), mes(2, l(aPagar, banco, 900), l(aPagar, desconto, 100)), paga)).toEqual([0, 0, 400]);
      // a nota com as duas juntas e o estorno só da internet, inteiro ou em parte
      const junta = mes(1, l(internet, null, 1000), l(brindes, null, 400), l(null, aPagar, 1400));
      expect(outros(junta, mes(2, l(aPagar, null, 1000), l(null, internet, 1000)), paga)).toEqual([0, 0, 400]);
      expect(outros(junta, mes(2, l(aPagar, null, 400), l(null, internet, 400)), mes(3, l(aPagar, banco, 1000)))).toEqual([0, 0, 400]);
      // a baixa que está no arquivo antes da internet do mesmo mês
      expect(outros(mes(1, l(brindes, aPagar, 400)), mes(2, l(aPagar, fornecedor, 1000), l(internet, aPagar, 1000)), paga)).toEqual([0, 0, 400]);
      // e o estorno só dos brindes
      expect(outros(junta, mes(2, l(aPagar, null, 400), l(null, brindes, 400)), mes(3, l(aPagar, banco, 1000)))).toEqual([0, 0, 0]);
      // os brindes do mês anterior, já pagos, não servem de par para a baixa
      expect(outros(mes(1, l(brindes, aPagar, 400)), mes(2, l(aPagar, banco, 400)), mes(3, ...lanca.slice(0, 1), l(brindes, aPagar, 50), l(aPagar, fornecedor, 400), l(aPagar, banco, 650)))).toEqual([0, 400, 50]);
    });
    it('o pagamento do mesmo valor da despesa sem coluna é dela, e a baixa seguinte não se engana', () => {
      const outros = (...m: ReturnType<typeof mes>[]) => ver(...m).slice(0, 3).map(x => x[1]);
      // a internet de janeiro passa ao fornecedor em fevereiro; os brindes foram pagos em janeiro
      const depois = [mes(2, l(internet, aPagar, 1000), l(aPagar, fornecedor, 450)), mes(3, l(aPagar, banco, 1000))];
      expect(outros(mes(1, l(internet, aPagar, 450), l(brindes, aPagar, 950), l(aPagar, banco, 950)), ...depois)).toEqual([950, 0, 0]);
      // com outra conta paga no mesmo mês, vale o valor de cada pagamento, e não a soma
      expect(outros(mes(1, l(internet, aPagar, 450), l(internet, aPagar, 300), l(brindes, aPagar, 950), l(aPagar, banco, 300), l(aPagar, banco, 950)), ...depois)).toEqual([950, 0, 0]);
      // o pagamento dos brindes que o banco devolveu, no mesmo mês ou no seguinte, conta quando é refeito
      expect(outros(mes(1, l(internet, aPagar, 1000), l(brindes, aPagar, 950), l(aPagar, banco, 1000), l(aPagar, banco, 950), l(banco, aPagar, 950)), mes(2, l(aPagar, banco, 950)))).toEqual([0, 950, 0]);
      expect(outros(mes(1, l(internet, aPagar, 450), l(brindes, aPagar, 950), l(aPagar, banco, 950)), mes(2, l(banco, aPagar, 950)), mes(3, l(aPagar, banco, 950)))).toEqual([950, -950, 950]);
      // uma dívida de cada com o mesmo valor: sem saber qual foi paga, abate primeiro
      expect(outros(mes(1, l(internet, aPagar, 400), l(brindes, aPagar, 400), l(aPagar, banco, 400)), mes(2, l(aPagar, banco, 400)))).toEqual([0, 400, 0]);
    });
    it('a retenção na mesma partida da nota não é descontada duas vezes', () => {
      const servico = lado(27, '3.2.008', 'Serviços de Terceiros'), iss = lado(19, '2.1.4.002', 'ISS retido a recolher');
      const ver2 = (...nota: LancamentoDaDefis[]) => { const m = apurarDefis(2026, [mes(1, ...nota), mes(2, l(aPagar, banco, 950), l(iss, banco, 50))]).meses; return [m[0].servicosTomados, m[0].outros, m[1].outros]; };
      expect(ver2(l(servico, null, 1000), l(aPagar, null, 50), l(null, aPagar, 1000), l(null, iss, 50))).toEqual([1000, 0, 0]);
      expect(ver2(l(servico, null, 1000), l(null, aPagar, 950), l(null, iss, 50))).toEqual([1000, 0, 0]);
      // a dívida antiga de outra conta baixada na mesma partida continua baixada
      const outra = lado(33, '2.1.3.003', 'Outras Contas a Pagar');
      const m = apurarDefis(2026, [mes(1, l(internet, outra, 300)), mes(2, l(servico, null, 1000), l(outra, null, 300), l(null, fornecedor, 1300)), mes(3, l(brindes, outra, 80), l(outra, banco, 80))]).meses;
      expect(m[2].outros).toBe(80);
      // e a da própria conta, na partida que também traz uma nota nova
      const n = apurarDefis(2026, [mes(1, l(internet, aPagar, 1000)), mes(2, l(brindes, null, 400), l(aPagar, null, 1000), l(null, aPagar, 400), l(null, fornecedor, 1000)), mes(3, l(aPagar, banco, 400))]).meses;
      expect(n[2].outros).toBe(400);
    });
    it('o combustível lançado contra ela conta só na duplicata, e a despesa estornada não abate', async () => {
      const a = apurarDefis(2026, [mes(1, l(combustivel, aPagar, 900)), mes(2, l(aPagar, banco, 900))]);
      expect([a.contabil.duplicatas[0].dupUsoPrazo, a.meses[1].outros]).toEqual([900, 0]);
      expect(ver(mes(1, l(internet, aPagar, 90), l(aPagar, internet, 90), l(brindes, aPagar, 40)), mes(2, l(aPagar, banco, 40)))[1]).toEqual([0, 40]);
    });
  });
  it('a folha e a guia quitadas juntas, com adiantamento, ficam cada uma com o seu valor', () => {
    const guia = lado(14, '2.1.2.004', 'FGTS a Recolher');
    const m = apurarDefis(2026, [mes(1, l(salarios, null, 1000), l(guia, null, 1000), l(null, adiantado, 500), l(null, banco, 1500))]).meses[0];
    expect([m.salario, m.fgts]).toEqual([1000, 1000]);
  });
  it('a depreciação não é gasto do mês', () => {
    expect(apurarDefis(2026, [mes(1, l(lado(25, '3.2.006', 'Depreciação de rede de esgoto'), lado(5, '1.2.1.001', 'Depreciação acumulada'), 26))]).meses[0].agua).toBe(0);
  });
  it('o aporte em capital realizado ou em adiantamento para aumento de capital é capital recebido', () => {
    for (const nome of ['Capital Realizado', 'Capital a Realizar', 'Adiantamento para Futuro Aumento de Capital']) expect(apurarDefis(2026, [mes(1, l(banco, lado(17, '2.3.1.001', nome), 1000))]).capitalRecebido).toBe(1000);
  });
  it('a devolução de compra lançada contra o estoque', () => {
    expect(apurarDefis(2026, [mes(1, l(estoque, fornecedor, 1000), l(fornecedor, estoque, 200))]).contabil.saidas.devolucaoCompra).toBe(200);
  });
  it('o DAS do Fiscal preenche o mês que o contábil deixou vazio, menos o que foi pago junto da guia de um mês seguinte', () => {
    const aRecolher = lado(18, '2.1.4.001', 'Simples Nacional a Recolher');
    const das = [['2025-12', 70, null, 'I', 1], ['2026-01', 51, null, 'I', 1], ['2026-02', 40, null, 'I', 1], ['2026-03', 60, null, 'I', 1]] as Parameters<typeof comODas>[1];
    const paga = (m: number, v: number) => mes(m, l(aRecolher, banco, v));
    const soApura = comODas(apurarDefis(2026, [mes(1, l(simples, aRecolher, 51)), mes(2, l(simples, aRecolher, 40))]), das);
    expect(soApura.meses.slice(0, 5).map(m => m.das)).toEqual([70, 51, 40, 60, 0]);
    expect(soApura.previstos).toEqual(expect.arrayContaining(['das:0', 'das:3']));
    expect(comODas(apurarDefis(2026, [paga(2, 51), paga(4, 60)]), das).meses.slice(0, 4).map(m => m.das)).toEqual([70, 51, 40, 60]);
    // apurado a mais num mês não quer dizer que janeiro foi pago ali
    expect(comODas(apurarDefis(2026, [mes(1, l(simples, aRecolher, 500))]), das).meses.slice(0, 2).map(m => m.das)).toEqual([70, 500]);
    // fevereiro pago em março, com a multa do atraso
    const atrasado = comODas(apurarDefis(2026, [paga(1, 70), paga(3, 92), paga(4, 60)]), das);
    expect(atrasado.meses.slice(0, 4).map(m => m.das)).toEqual([70, 0, 92, 60]);
    expect(atrasado.previstos).toEqual([]);
    // janeiro pago em março, e março sem guia própria (fevereiro não faturou)
    const semFevereiro = das.filter(x => x[0] !== '2026-02');
    expect(comODas(apurarDefis(2026, [paga(1, 70), paga(3, 52), paga(4, 60)]), semFevereiro).meses.slice(0, 4).map(m => m.das)).toEqual([70, 0, 52, 60]);
    // um valor bem maior é a guia do próprio mês que falta no Fiscal
    expect(comODas(apurarDefis(2026, [paga(1, 70), paga(3, 200), paga(4, 60)]), semFevereiro).meses.slice(0, 4).map(m => m.das)).toEqual([70, 51, 200, 60]);
  });
  it('o estorno do imposto sobre a venda não é venda', () => {
    expect(apurarDefis(2026, [mes(1, l(banco, venda, 1000), l(salarios, simples, 20))]).contabil.saidas.venda).toBe(1000);
  });
  it('cada nome de conta na coluna certa', () => {
    const coluna = (nome: string) => Object.entries(apurarDefis(2026, [mes(1, l(lado(50, '2.1.2.009', nome), banco, 10))]).meses[0]).filter(([, v]) => v).map(([c]) => c).join();
    expect(['13° Salário a Pagar', '13. Salário', '13º Salário a Pagar', 'INSS s/ 13º Salário', 'INSS s/ Férias', 'IRRF s/ Pró-labore', 'Multa Rescisória', 'Juros s/ INSS', 'FGTS s/ Férias', 'Férias a Pagar', '13º a Pagar', 'IRPF a Recolher'].map(coluna))
      .toEqual(['decimo13', 'decimo13', 'decimo13', 'gps', 'gps', 'irrf', 'juros', 'juros', 'fgts', 'ferias', 'decimo13', 'irrf']);
  });
});

describe('o contábil parado no meio do ano', () => {
  const vazia = apurarDefis(2026, []);
  const parado = { ...vazia, mesesSemLancamento: vazia.mesesSemLancamento.slice(6), meses: vazia.meses.map((m, i) => (i < 6 ? { ...m, gps: 2000, servicosTomados: 1000 } : m)) };
  const doze = <T,>(f: (m: string) => T) => Array.from({ length: 12 }, (_, i) => f('2026-' + String(i + 1).padStart(2, '0')));
  it('o GPS do DP preenche só o que falta', () => {
    for (const v of [900, 1100]) expect(comODp(parado, { folha: doze(m => [m, 'gps', v]), empregados: null }).meses.map(m => m.gps)).toEqual([...Array(6).fill(2000), ...Array(6).fill(v)]);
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
  it('uma devolução sozinha no Fiscal não zera as compras nem as vendas do contábil', async () => {
    const v = await montar(contabil, fiscalDosTotais(2026, { ...semNada, entradas: [['2026-03', '1202', 0, 10]], saidas: [['2026-03', '5202', 20]] }));
    expect(['C2', 'C7', 'C11', 'C13'].map(c => v('DRE', c))).toEqual([300, 10, 1000, 20]);
  });
  it('o combustível que só está no contábil fica; havendo nota de uso e consumo no Fiscal, vale só ela', async () => {
    const a = apurarDefis(2026, [mes(1, l(combustivel, fornecedor, 900), l(estoque, fornecedor, 300))]);
    const compra: TotaisDoFiscal['entradas'][number] = ['2026-02', '1102', 0, 40];
    const so = await montar(a, fiscalDosTotais(2026, { ...semNada, entradas: [compra] }));
    expect([so('DRE', 'C2'), so('DRE', 'C3'), so('DRE', 'X3'), so('DRE', 'V3')]).toEqual([40, 900, 900, 0]);
    const comNota = await montar(a, fiscalDosTotais(2026, { ...semNada, entradas: [compra, ['2026-02', '1556', 0, 5]] }));
    expect([comNota('DRE', 'C3'), comNota('DRE', 'X3'), comNota('DRE', 'Y4')]).toEqual([5, 0, 5]);
  });
  it('três sócios de 33,33% fecham 100%', async () => {
    const v = await montar(contabil, { socios: [['A', 33.33], ['B', 33.33], ['C', 33.33]] });
    expect(['D36', 'H36', 'L36'].reduce((x, c) => x + Number(v('Distribuição de Lucro', c)), 0)).toBeCloseTo(1, 10);
  });
  it('a parte digitada arredondada fecha 100%; faltando sócio ou longe de 100%, fica como está', async () => {
    const S = 'Distribuição de Lucro', cel = (...p: number[]) => Object.fromEntries(p.map((v, k) => [S + '!' + ['D36', 'H36', 'L36'][k], v]));
    const soma = async (dados: Parameters<typeof montar>[1]) => { const v = await montar(contabil, dados); return ['D36', 'H36', 'L36'].reduce((x, c) => x + Number(v(S, c)), 0); };
    expect(await soma({ celulas: cel(0.3333, 0.3333, 0.3333) })).toBeCloseTo(1, 10);
    expect(await soma({ socios: [['A', 33.33], ['B', 33.33], ['C', 33.34]], celulas: cel(0.333) })).toBeCloseTo(1, 10);
    expect(await soma({ celulas: cel(0.6, 0.3) })).toBeCloseTo(0.9, 10);
    expect(await soma({ celulas: { ...cel(0.6, 0.3997), [S + '!J36']: 'C' } })).toBeCloseTo(0.9997, 10);
  });
  it('o percentual do sócio sai 50%, e não "50,%"; quebrado, com duas casas', async () => {
    const formatos = async (dados: Partial<Parameters<typeof preencherPlanilhaDaDefis>[2]>) => {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), contabil, { empresa: 'X', ...dados })).buffer);
      return ['D36', 'H36', 'L36'].map(c => wb.getWorksheet('Distribuição de Lucro')!.getCell(c).numFmt);
    };
    expect(await formatos({ socios: [['A', 50], ['B', 50]] })).toEqual(['0%', '0%', '0%']);
    expect(await formatos({ socios: [['A', 33.33], ['B', 33.33], ['C', 33.34]] })).toEqual(['0.00%', '0.00%', '0.00%']);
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
