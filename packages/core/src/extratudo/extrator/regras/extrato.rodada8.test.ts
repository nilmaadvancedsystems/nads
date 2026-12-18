// Rodada 8 do laboratório do Infinitus (18/12/2026): a leitura do extrato (OFX de outra conta, saldo do OFX sem data, cabeçalho
// do Nubank e do BNB, o período do BB com intervalo, o relatório do sistema). Nomes, contas e valores inventados.
import { describe, expect, it } from 'vitest';
import { lerArquivo } from '../arquivos/leitura';
import { lancamentosDoPdf, periodoDoExtrato, type ItemDeTexto } from './extrato';
import { identificacaoDoOfx, lancamentosDoOfx, saldoAnteriorDoOfx } from './ofx';
import { bancoDoTexto, contasDoConsolidado, contasDoTexto, deOutraConta, deOutroBanco, preVerificarExtrato } from './preVerificacao';
import type { Lancamento } from '../tipos';

const ofx = (o: { bankid?: string; acctid?: string; dtstart?: string; dtend?: string; asof?: string; balamt?: string; trn: [string, string, string][] }) =>
  'OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM>'
  + (o.bankid ? '<BANKID>' + o.bankid : '') + (o.acctid ? '<ACCTID>' + o.acctid : '') + '<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST>'
  + (o.dtstart ? '<DTSTART>' + o.dtstart : '') + (o.dtend ? '<DTEND>' + o.dtend : '')
  + o.trn.map(([d, v, m]) => '<STMTTRN><TRNTYPE>OTHER<DTPOSTED>' + d + '<TRNAMT>' + v + '<MEMO>' + m + '</STMTTRN>').join('')
  + '</BANKTRANLIST>' + (o.balamt ? '<LEDGERBAL><BALAMT>' + o.balamt + '<DTASOF>' + (o.asof ?? '') + '</LEDGERBAL>' : '') + '</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
const bytes = (s: string) => new TextEncoder().encode(s);

describe('EXT-1: o OFX diz o banco e a conta (BANKID e ACCTID)', () => {
  const contaA = ofx({ bankid: '001', acctid: '11111-1', trn: [['20261005', '-10.00', 'TARIFA']] });
  const contaB = ofx({ bankid: '001', acctid: '22222-2', trn: [['20261005', '-10.00', 'TARIFA']] });
  it('o banco pelo código, com ou sem os zeros, e a conta como vem e sem os zeros', () => {
    expect(identificacaoDoOfx(contaA)).toEqual({ banco: 'banco-do-brasil', contas: ['11111-1'] });
    expect(identificacaoDoOfx(ofx({ bankid: '0104', acctid: '000123456789', trn: [] }))).toEqual({ banco: 'caixa', contas: ['000123456789', '123456789'] });
    expect(identificacaoDoOfx(ofx({ bankid: '0237', acctid: '4321', trn: [] })).banco).toBe('bradesco');
    expect(identificacaoDoOfx(ofx({ bankid: '999', trn: [] }))).toEqual({ banco: null, contas: [] });
  });
  it('o OFX de outra conta do mesmo banco avisa; o da conta, não', async () => {
    const a = await lerArquivo('a.ofx', bytes(contaA), 'banco', 2026);
    const b = await lerArquivo('b.ofx', bytes(contaB), 'banco', 2026);
    expect(a.bancoNoTexto).toBe('banco-do-brasil');
    expect(deOutraConta(a.contasNoTexto, '22222-2')).toBe('11111-1');
    expect(deOutraConta(b.contasNoTexto, '22222-2')).toBeNull();
  });
  it('o OFX da Caixa na conta do BB é de outro banco', async () => {
    const c = await lerArquivo('c.ofx', bytes(ofx({ bankid: '0104', acctid: '000123456789', trn: [['20261005', '5.00', 'DEP']] })), 'banco', 2026);
    expect(deOutroBanco(c.bancoNoTexto, 'banco-do-brasil')).toBe(true);
    expect(deOutroBanco(c.bancoNoTexto, 'caixa')).toBe(false);
  });
  it('o OFX sem movimento também diz a conta', async () => {
    const v = await lerArquivo('v.ofx', bytes(ofx({ bankid: '001', acctid: '11111-1', dtstart: '20261001', dtend: '20261031', trn: [] })), 'banco', 2026);
    expect(v.semMovimento).toEqual(['2026-10']);
    expect(v.contasNoTexto).toEqual(['11111-1']);
  });
  // 18/12/2026: o ACCTID do Itaú e da Caixa vem com a agência ou a operação e os zeros na frente: a conta do cadastro ainda casa
  it('o ACCTID com a agência e os zeros na frente é a mesma conta do cadastro', () => {
    const caixa = identificacaoDoOfx(ofx({ bankid: '0104', acctid: '0001234567890', trn: [] })).contas;
    expect(deOutraConta(caixa, '123456789-0')).toBeNull();
    expect(deOutraConta(caixa, '98765432-1')).toBe('0001234567890');
    const itau = identificacaoDoOfx(ofx({ bankid: '0341', acctid: '0123456789', trn: [] })).contas;
    expect(deOutraConta(itau, '45678-9')).toBeNull();
    expect(deOutraConta(itau, '11111-1')).toBe('0123456789');
  });
});

describe('EXT-2: o saldo do OFX sem data confiável não vira saldo anterior', () => {
  const l = (t: string) => lancamentosDoOfx(t);
  it('o do Bradesco: DTASOF zerado, DTSTART igual ao DTEND, gerado no mês seguinte, vírgula decimal', () => {
    const t = ofx({ bankid: '0237', acctid: '4321', dtstart: '20260404120000', dtend: '20260404120000', balamt: '9876,54', asof: '00000000',
      trn: [['20260313', '-1,00', 'TARIFA'], ['20260316', '1,00', 'ESTORNO']] });
    expect(saldoAnteriorDoOfx(t, l(t))).toBeNull();
  });
  it('só o DTASOF zerado, ou só o DTEND depois do mês dos lançamentos, já basta', () => {
    const zerado = ofx({ dtstart: '20260301', dtend: '20260331', balamt: '100.00', asof: '00000000', trn: [['20260310', '-10.00', 'X']] });
    expect(saldoAnteriorDoOfx(zerado, l(zerado))).toBeNull();
    const depois = ofx({ dtstart: '20260301', dtend: '20260405', balamt: '100.00', trn: [['20260310', '-10.00', 'X']] });
    expect(saldoAnteriorDoOfx(depois, l(depois))).toBeNull();
  });
  it('o OFX com DTEND e DTASOF no fim do mês continua valendo', () => {
    const t = ofx({ dtstart: '20260301', dtend: '20260331', balamt: '100.00', asof: '20260331', trn: [['20260310', '-10.00', 'X']] });
    expect(saldoAnteriorDoOfx(t, l(t))).toBe(11000);
    const comHora = ofx({ dtstart: '20260301000000', dtend: '20260331235959', balamt: '100,00', asof: '20260331235959', trn: [['20260310', '-10,00', 'X']] });
    expect(saldoAnteriorDoOfx(comHora, l(comHora))).toBe(11000);
  });
  it('o DTEND às 00:00 do dia 1º seguinte com o DTASOF no fim do mês continua valendo', () => {
    const t = ofx({ dtstart: '20260301', dtend: '20260401000000', balamt: '100.00', asof: '20260331', trn: [['20260310', '-10.00', 'X']] });
    expect(saldoAnteriorDoOfx(t, l(t))).toBe(11000);
    // o DTASOF antes do último lançamento não serve
    const antes = ofx({ dtstart: '20260301', dtend: '20260405', balamt: '100.00', asof: '20260305', trn: [['20260310', '-10.00', 'X']] });
    expect(saldoAnteriorDoOfx(antes, l(antes))).toBeNull();
  });
});

describe('EXT-3: o cabeçalho do Nubank para no resumo', () => {
  const nubank = 'EMPRESA TESTE LTDA 12.345.678/0001-90 0001 CNPJ Agência Conta 11223344-5 a 01 DE MARÇO DE 2026 31 DE MARÇO DE 2026 '
    + 'VALORES EM R$ Saldo final do período R$ 1.000,00 Saldo inicial Rendimento líquido Total de entradas Total de saídas Saldo final do período '
    + '500,00 +0,00 +900,00 -400,00 1.000,00 Movimentações 02 MAR 2026 Total de entradas + 900,00 Transferência Recebida FORNECEDOR X - '
    + 'ITAÚ UNIBANCO S.A. (0341) Agência: 1111 Conta: 55555-5 900,00 Total de saídas - 400,00 Transferência enviada pelo Pix EMPRESA TESTE - '
    + 'BANCO EXEMPLO Agência: 2222 Conta: 66666-6 400,00 Saldo do dia 1.000,00 Ouvidoria nubank.com.br/contatos#ouvidoria';
  it('só a conta do Nubank; as "Conta:" das transferências ficam de fora', () => {
    expect(contasDoTexto(nubank)).toEqual(['11223344-5']);
    expect(deOutraConta(contasDoTexto(nubank), '66666-6')).toBe('11223344-5');
  });
  it('o banco é o Nubank, não o Itaú da contraparte', () => {
    expect(bancoDoTexto(nubank)).toBe('nubank');
  });
  it('o extrato comum com "Saldo anterior" segue igual', () => {
    expect(contasDoTexto('Banco Exemplo Agência 1234 Conta 98765-4 Saldo anterior 10,00 01/03 PIX Conta 55555-5')).toEqual(['98765-4']);
    expect(bancoDoTexto('Banco Bradesco Extrato Saldo anterior 10,00 TED REMET.PAGSEGURO')).toBe('bradesco');
  });
});

describe('EXT-4: o BB "Consultas" com o período "de dd / mm / aaaa até dd / mm / aaaa"', () => {
  it('o mês sai do intervalo dentro de um mês; o que vira o mês, não', () => {
    expect(periodoDoExtrato('Período do extrato de 01 / 04 / 2026 até 30 / 04 / 2026')).toBe('2026-04');
    expect(periodoDoExtrato('Período do extrato de 15 / 03 / 2026 até 14 / 04 / 2026')).toBeNull();
    expect(periodoDoExtrato('Período do extrato 02 / 2026')).toBe('2026-02');
  });
  const pagina = (linhas: [string, number][][]): ItemDeTexto[] =>
    linhas.flatMap((l, i) => l.map(([texto, x]) => ({ texto, x, y: 800 - i * 14, largura: texto.length * 5 })));
  const linhas = (mes: string, fim: string): [string, number][][] => [
    [['Consultas - Extrato de conta corrente', 120]], [['Período do extrato', 40], ['de 01 / ' + mes + ' / 2026 até ' + fim + ' / ' + mes + ' / 2026', 160]],
    [['Dt.', 40], ['Dt.', 100], ['Histórico', 200], ['Valor R$', 400], ['Saldo', 480]], [['balancete', 40], ['movimento', 100]],
    [['30/04/2026', 40], ['13601 123 Cobrança de Juros', 200], ['20,00 D', 400]],
    [['30/04/2026', 40], ['04/05/2026', 100], ['12378 619 Devolução Juros-Lim Esp', 200], ['20,00 C', 400]],
    [['04/05/2026', 40], ['04/05/2026', 100], ['624 Cobrança', 200], ['10,00 C', 400]],
  ];
  it('a devolução de juros de balancete 30/04 e movimento 04/05 fica em 30/04 no extrato de abril; no de maio, pela Dt. movimento com a Dt. balancete', () => {
    expect(lancamentosDoPdf([pagina(linhas('04', '30'))], 'banco', 2026).map(x => [x.data, x.valor])).toEqual([['2026-04-30', -2000], ['2026-04-30', 2000]]);
    expect(lancamentosDoPdf([pagina(linhas('05', '31'))], 'banco', 2026).map(x => [x.data, x.valor, x.balancete])).toEqual([['2026-05-04', 2000, '2026-04-30'], ['2026-05-04', 1000, undefined]]);
  });
});

describe('EXT-5: o relatório do sistema (ERP) não é o extrato do banco', () => {
  const lanc = [{ data: '2026-10-01', valor: -100, historico: 'REFERENTE TARIFA' }] as Lancamento[];
  it('os filtros, a conta bancária e as colunas do sistema: recusa', () => {
    const t = 'Empresa Teste Extrato Conta X - CC: 1234 Gerado em 01/11/2026 Filtros aplicados Período: 01/10/2026 a 31/10/2026 Conta bancária: Conta X - CC: 1234 '
      + 'SALDO INICIAL R$ 10,00 TOTAL DE ENTRADAS R$ 0,00 SALDO FINAL R$ 9,00 DATA CONTA ORIGEM/DESTINO PRODUTOR DESCRIÇÃO VALOR (R$) SALDO 01/10/2026 Conta X REFERENTE TARIFA -1,00 9,00';
    expect(preVerificarExtrato(t, lanc)?.tipo).toBe('relatorio-sistema');
    expect(preVerificarExtrato(t, lanc)?.motivo).toMatch(/relatório do sistema/);
  });
  it('o extrato do banco que cita "produtor" no histórico continua aceito', () => {
    const t = 'Extrato de conta corrente Agência 1 Conta 2 Saldo anterior 10,00 01/10 PIX PRODUTOR RURAL EXEMPLO 1,00 Conta bancaria';
    expect(preVerificarExtrato(t, lanc)).toBeNull();
  });
});

describe('EXT-7: o consolidado do BNB diz a conta de cada bloco e o banco', () => {
  const pag1 = 'Extrato Consolidado Titular: EMPRESA TESTE LTDA Mês: Março/2026 < RESUMO DAS MOVIMENTACOES NO PERIODO > > CONTA CORRENTE AGENCIA: 10 CONTA 12.345-6 - EMPRESA TESTE LTDA SALDO CONTA CORRENTE..... 735,00 Internet Banking BNB';
  const pag2 = '> CONTA CORRENTE AGENCIA: 10 CONTA 23.456-7 - EMPRESA TESTE LTDA SALDO CONTA CORRENTE..... 0,00 Internet Banking BNB';
  it('a conta com " - NOME" depois entra; o consolidado traz as de todas as páginas', () => {
    expect(contasDoTexto(pag1)).toEqual(['12.345-6']);
    expect(contasDoConsolidado(pag1 + '\n' + pag2)).toEqual(['12.345-6', '23.456-7']);
    expect(deOutraConta(contasDoConsolidado(pag1 + '\n' + pag2), '23.456-7')).toBeNull();
    expect(deOutraConta(contasDoConsolidado(pag1 + '\n' + pag2), '99.999-9')).toBe('12.345-6');
  });
  it('"Internet Banking BNB" diz o banco; a "Conta: 1234-5" de uma transferência, não entra pelo consolidado', () => {
    expect(bancoDoTexto(pag1)).toBe('bnb');
    expect(contasDoConsolidado('Pix Agência: 9999 Conta: 11111-1 50,00')).toEqual([]);
  });
});
