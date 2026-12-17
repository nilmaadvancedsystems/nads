// Rodada 6 do laboratório do Infinitus (17/12/2026): o leitor de extrato. Layouts e alturas dos PDFs de verdade; nomes, contas,
// documentos e valores inventados.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extratoDoPdf, lancamentosDoPdf, mesesSemMovimento, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4.6 });
const linha = (y: number, partes: [string, number][]): ItemDeTexto[] => partes.map(([s, x]) => t(s, x, y));

// ───────────────────────── o "Extrato Consolidado" do BNB pelo Internet Banking
const CABECALHO_BNB = (y0: number): ItemDeTexto[] => [t('05/05/2026, 22:28', 24, y0), t('Internet Banking BNB', 306, y0)];
const RODAPE_BNB = (pagina: string): ItemDeTexto[] => [t('https://nel.bnb.gov.br/pop_imp.htm', 24, 16.17), t(pagina, 560, 16.17)];
/** a linha do demonstrativo: o dia (ou nada), o histórico, o documento, o valor com o sinal depois e o saldo */
const mov = (y: number, dia: string, hist: string, doc: string, valor: string, saldo: string): ItemDeTexto[] => [
  ...(dia ? [t(dia, dia.length > 1 ? 42 : 46, y)] : []), t(hist, 55, y), t(doc, 184, y), t(valor, 268, y), t(saldo, 371, y),
];
const titulo = (y: number): ItemDeTexto[] => [
  t('> DEMONSTRATIVO DA MOVIMENTACAO DE CONTA CORRENTE', 37, y),
  t('___________________________________________________________________________________', 37, y - 9.44),
  t('DIA', 37, y - 18.88), t('HISTORICO', 59, y - 18.88), t('DOCUMENTO', 162, y - 18.88), t('VALOR', 264, y - 18.88), t('SALDO', 362, y - 18.88),
];
const NAO_HOUVE = (y: number) => t('***NAO HOUVE MOVIMENTACAO NESTA CONTA NO MES DE REFERENCIA***.', 37, y);

describe('o BNB consolidado: o crédito com o "+" depois do valor (412-S3 e 415-S1)', () => {
  // 415: "TRANSF C/C MESMO TITULAR 111111 20,00+ 20,00" saía com o saldo no valor e o "20,00+" no histórico
  const P: ItemDeTexto[] = [
    ...CABECALHO_BNB(819.42),
    t('Extrato Consolidado', 31, 769.61),
    t('Mês: Abril/2026', 39, 694.11), t('Data de Emissão: 05/05/2026', 291, 694.11),
    t('> CONTA CORRENTE', 37, 616.59),
    t('AGENCIA: 12 CONTA 11.111-1 - EMPRESA FICTICIA LTDA', 42, 597.72),
    ...titulo(512.79),
    t('SALDO ANTERIOR', 55, 484.48), t('0,00', 277, 484.48), t('0,00', 371, 484.48),
    ...mov(475.04, '8', 'TRANSF C/C MESMO TITULAR', '111111', '20,00+', '20,00'),
    ...mov(465.6, '', 'TRANSF C/C MESMO TITULAR', '222222', '100,00+', '120,00'),
    ...mov(456.17, '9', 'TARIFA PACOTE DE TARIFAS', '3333', '50,00-', '70,00'),
    NAO_HOUVE(446.73),
    ...RODAPE_BNB('1/1'),
  ];
  it('o valor é o do "+", o histórico fica sem ele, e o saldo confere', () => {
    const r = extratoDoPdf([P], 'banco', 2026);
    expect(r.lancamentos.map(x => [x.data, x.valor, x.historico])).toEqual([
      ['2026-04-08', 2000, 'TRANSF C/C MESMO TITULAR 111111'],
      ['2026-04-08', 10000, 'TRANSF C/C MESMO TITULAR 222222'],
      ['2026-04-09', -5000, 'TARIFA PACOTE DE TARIFAS 3333'],
    ]);
    expect(r.saldoAnteriorConferido).toBe(0);
    expect(r.conferenciaPeloSaldo).toMatchObject({ conferidos: 3, naoFecham: 0 });
    expect(r.saldosDoDia).toEqual([{ data: '2026-04-08', saldo: 12000 }, { data: '2026-04-09', saldo: 7000 }]);
  });
});

describe('o BNB consolidado com mais de uma conta com movimento (415-S2)', () => {
  const P1: ItemDeTexto[] = [
    ...CABECALHO_BNB(819.42),
    t('Extrato Consolidado', 31, 769.61),
    t('Mês: Abril/2026', 39, 694.11), t('Data de Emissão: 05/05/2026', 291, 694.11),
    t('> CONTA CORRENTE', 37, 616.59),
    t('AGENCIA: 12 CONTA 11.111-1 - EMPRESA FICTICIA LTDA', 42, 597.72),
    ...titulo(512.79),
    t('SALDO ANTERIOR', 55, 484.48), t('0,00', 277, 484.48), t('0,00', 371, 484.48),
    ...mov(475.04, '8', 'TRANSF C/C MESMO TITULAR', '111111', '30,00+', '30,00'),
    ...mov(465.6, '', 'TRANSF C/C MESMO TITULAR', '222222', '100,00+', '130,00'),
    ...mov(456.17, '9', 'TARIFA PACOTE DE TARIFAS', '9999', '40,00-', '90,00'),
    NAO_HOUVE(446.73),
    t('> CONTA CORRENTE', 37, 427.86),
    t('AGENCIA: 34 CONTA 22.222-2 - EMPRESA FICTICIA LTDA', 42, 408.98),
    ...titulo(380.67),
    t('SALDO ANTERIOR', 55, 352.36), t('0,00', 277, 352.36), t('50,00', 368, 352.36),
    ...mov(342.92, '1', 'TARIFA MANUT CTA INATIVA', '1234', '10,00-', '40,00'),
    NAO_HOUVE(333.49),
    ...RODAPE_BNB('1/1'),
  ];
  it('a ordem é a das datas, cada linha diz a conta, e o saldo de cada conta confere', () => {
    const r = extratoDoPdf([P1], 'banco', 2026);
    expect(r.lancamentos.map(x => [x.data, x.valor, x.historico])).toEqual([
      ['2026-04-01', -1000, 'TARIFA MANUT CTA INATIVA 1234 (AG 34 CC 22.222-2)'],
      ['2026-04-08', 3000, 'TRANSF C/C MESMO TITULAR 111111 (AG 12 CC 11.111-1)'],
      ['2026-04-08', 10000, 'TRANSF C/C MESMO TITULAR 222222 (AG 12 CC 11.111-1)'],
      ['2026-04-09', -4000, 'TARIFA PACOTE DE TARIFAS 9999 (AG 12 CC 11.111-1)'],
    ]);
    // o saldo das contas juntas: o de antes (0 + 50) mais o movimento dá o do fim (90 + 40)
    expect(r.saldoAnteriorConferido).toBe(5000);
    expect(r.saldosDoDia).toEqual([{ data: '2026-04-01', saldo: 4000 }, { data: '2026-04-08', saldo: 17000 }, { data: '2026-04-09', saldo: 13000 }]);
    expect(r.conferenciaPeloSaldo).toMatchObject({ conferidos: 4, naoFecham: 0 });
  });
});

describe('o BNB consolidado só com a "REFERENCIA: OUTUB" (417-S1)', () => {
  // sem o "Extrato Consolidado", sem o "Mês: Outubro/2026" e sem ano nenhum: era lido como sem movimento (a frase do "NAO
  // HOUVE" das outras contas) e os 7 lançamentos sumiam
  const P: ItemDeTexto[] = [
    t('Internet Banking BNB', 306, 819.42),
    t('REFERENCIA: OUTUB', 37, 790.5),
    t('< RESUMO DAS MOVIMENTACOES NO PERIODO >', 135, 772.0),
    t('> CONTA CORRENTE', 37, 753.1),
    t('AGENCIA: 999 CONTA 11.111-1 - EMPRESA EXEMPLO LTDA', 42, 734.2),
    t('SALDO ATUAL.......................................', 46, 724.8), t('0,00', 344, 724.8),
    NAO_HOUVE(715.4),
    t('> APLICACOES FINANCEIRAS: FUNDOS DE INVESTIMENTOS', 37, 696.5),
    t('FUNDO EXEMPLO FIF.................................', 46, 687.1), t('1.000,00', 330, 687.1),
    NAO_HOUVE(677.6),
    ...titulo(658.7),
    t('SALDO ANTERIOR', 55, 630.4), t('0,00', 277, 630.4), t('0,00', 371, 630.4),
    ...mov(621.0, '2', 'RESGATE FUNDOS AUTOMATICO', '11111', '40,00+', '40,00'),
    ...mov(611.5, '', 'TARIFA MANUTENCAO CONTA', '2222', '40,00-', '0,00'),
    ...mov(602.1, '7', 'TRANSF RECURSOS VIA TED', '3333', '5.000,00+', '5.000,00'),
    ...mov(592.7, '', 'APLICACAO FUNDO BN', '11112', '5.000,00-', '0,00'),
    ...mov(583.2, '21', 'RESGATE FUNDOS AUTOMATICO', '11111', '1.500,00+', '1.500,00'),
    ...mov(573.8, '', 'PAGAMENTO ENCARGOS', '400001', '300,00-', '1.200,00'),
    ...mov(564.3, '', 'DEBITO PRINCIPAL', '400001', '1.200,00-', '0,00'),
    NAO_HOUVE(554.9),
    t('> CONTA CORRENTE', 37, 536.0),
    t('AGENCIA: 999 CONTA 22.222-2 - EMPRESA EXEMPLO LTDA', 42, 517.1),
    NAO_HOUVE(507.7),
  ];
  it('lê os lançamentos com o mês da referência e o ano da competência', () => {
    const r = extratoDoPdf([P], 'banco', 2026);
    expect(r.lancamentos.map(x => [x.data, x.valor])).toEqual([
      ['2026-10-02', 4000], ['2026-10-02', -4000], ['2026-10-07', 500000], ['2026-10-07', -500000],
      ['2026-10-21', 150000], ['2026-10-21', -30000], ['2026-10-21', -120000],
    ]);
    expect(r.conferenciaPeloSaldo).toMatchObject({ conferidos: 7, naoFecham: 0 });
  });
  it('não é sem movimento: o demonstrativo tem linha com valor', () => {
    expect(mesesSemMovimento(P.map(i => i.texto).join('\n'))).toBeNull();
  });
  // (17/12/2026, revisão: sem a data de emissão, o ano não pode vir do ano de hoje às cegas; a tela não passa o ano, e em
  // janeiro o extrato de dezembro ia para dezembro do ano que vem)
  afterEach(() => { vi.useRealTimers(); });
  it('sem a emissão e sem o ano: o mês depois do mês de hoje é do ano de antes', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 8, 10));
    const r = extratoDoPdf([P], 'banco');
    expect(r.lancamentos[0].data).toBe('2026-10-02');
  });
  it('sem a emissão e sem o ano: o mês até o de hoje é do ano de hoje', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 17, 10));
    expect(extratoDoPdf([P], 'banco').lancamentos[0].data).toBe('2026-10-02');
  });
  it('a conta do rótulo é a do "> CONTA CORRENTE", não o AGENCIA de uma aplicação no meio', () => {
    // duas contas com movimento; entre a 2ª conta e o demonstrativo dela vem uma aplicação com o AGENCIA dela
    const Q: ItemDeTexto[] = [
      ...P.slice(0, P.length - 3),
      t('> CONTA CORRENTE', 37, 536.0),
      t('AGENCIA: 999 CONTA 22.222-2 - EMPRESA EXEMPLO LTDA', 42, 517.1),
      t('> APLICACOES FINANCEIRAS: FUNDOS DE INVESTIMENTOS', 37, 498.2),
      t('AGENCIA: 888 CONTA 33.333-3 - EMPRESA EXEMPLO LTDA', 42, 488.8),
      ...titulo(470.0),
      t('SALDO ANTERIOR', 55, 441.7), t('0,00', 277, 441.7), t('10,00', 368, 441.7),
      ...mov(432.3, '9', 'TARIFA MANUT CTA INATIVA', '5555', '10,00-', '0,00'),
      NAO_HOUVE(422.9),
    ];
    const r = extratoDoPdf([Q], 'banco', 2026);
    expect(r.lancamentos.find(x => x.valor === -1000)?.historico).toBe('TARIFA MANUT CTA INATIVA 5555 (AG 999 CC 22.222-2)');
  });
  it('o consolidado em que nenhuma conta tem movimento continua sem movimento', () => {
    const vazio = ['Internet Banking BNB', 'Extrato Consolidado', 'Mês: Outubro/2026', '> CONTA CORRENTE', 'AGENCIA: 1 CONTA 1.111-1 - X LTDA',
      'SALDO ATUAL 0,00', '***NAO HOUVE MOVIMENTACAO NESTA CONTA NO MES DE REFERENCIA***.'].join('\n');
    expect(mesesSemMovimento(vazio)).toEqual(['2026-10']);
  });
});

// ───────────────────────── o BNB "Extrato de Conta Corrente - no período": o histórico centrado na linha do valor
describe('o BNB "no período": o histórico em várias linhas centradas no valor (54-S2) e o documento no fim (54-S1)', () => {
  const P: ItemDeTexto[] = [
    ...linha(700, [['Extrato de Conta Corrente - no período', 34]]),
    ...linha(679.28, [['Saldo Anterior:', 34.3], ['R$ 0,00', 95.3], ['Período:', 227.9], ['01/03/2025', 262.7], ['até', 314.6], ['31/03/2025', 329.2]]),
    ...linha(633.45, [['Data', 58.3], ['Histórico', 134], ['Documento', 209.7], ['Valor R$', 271.4], ['Saldo R$', 329.9]]),
    ...linha(617.94, [['RESGATE FUNDOS', 98]]),
    ...linha(611.88, [['02/03/2025', 43], ['11111', 208.5], ['50,00', 293.2], ['50,00', 350.5]]),
    ...linha(605.81, [['AUTOMATICO', 98]]),
    ...linha(590.31, [['TARIFA PACOTE DE', 98]]),
    ...linha(584.24, [['02/03/2025', 43], ['2222', 208.5], ['- 50,00', 286], ['0,00', 355.6]]),
    ...linha(578.17, [['TARIFAS', 98]]),
    ...linha(562.67, [['TRANSF RECURSOS VIA', 98]]),
    ...linha(550.54, [['TED', 98]]),
    ...linha(546.49, [['10/03/2025', 43], ['3333', 208.5], ['9.000,00', 275.3], ['9.000,00', 332.6]]),
    ...linha(539.75, [['COMERCIAL FICTICIA', 98]]),
    ...linha(529.64, [['LTDA', 98]]),
    ...linha(514.81, [['10/03/2025', 43], ['APLICACAO FUNDO BN', 98], ['44444', 208.5], ['- 9.000,00', 268.1], ['0,00', 355.6]]),
  ];
  it('cada linha do histórico fica com o lançamento dela, e o número do documento vai para o fim', () => {
    const l = lancamentosDoPdf([P], 'banco', 2025);
    expect(l.map(x => [x.data, x.valor, x.historico])).toEqual([
      ['2025-03-02', 5000, 'RESGATE FUNDOS AUTOMATICO 11111'],
      ['2025-03-02', -5000, 'TARIFA PACOTE DE TARIFAS 2222'],
      ['2025-03-10', 900000, 'TRANSF RECURSOS VIA TED COMERCIAL FICTICIA LTDA 3333'],
      ['2025-03-10', -900000, 'APLICACAO FUNDO BN 44444'],
    ]);
  });
});

describe('o Bradesco por período: o "Dcto." sozinho na linha do valor vai para o fim do histórico (54-S1)', () => {
  const P: ItemDeTexto[] = [
    ...linha(790, [['Extrato Consolidado / Por Período', 40]]),
    ...linha(779, [['Extrato de: Ag: 1234 | CC: 0000001-1 | Entre', 40], ['01/05/2026', 215], ['e', 259], ['31/05/2026', 265]]),
    ...linha(746, [['Data', 44], ['Lançamento', 105], ['Dcto.', 273], ['Crédito (R$)', 330], ['Débito (R$)', 420], ['Saldo (R$)', 515]]),
    ...linha(728, [['30/04/2026', 41], ['SALDO ANTERIOR', 102], ['1,00', 540]]),
    ...linha(717.4, [['PIX RECEBIDO', 102]]),
    ...linha(713, [['04/05/2026', 41], ['650001', 270], ['5.000,00', 350], ['5.001,00', 530]]),
    ...linha(708.6, [['REM: FULANO DE TAL SILVA 04/05', 102]]),
    ...linha(697.4, [['PIX RECEBIDO', 102]]),
    ...linha(693, [['724002', 270], ['100,00', 358], ['5.101,00', 530]]),
    ...linha(688.6, [['REM: BELTRANO SOUZA 01/05', 102]]),
  ];
  it('o texto do histórico fica contíguo, como no razão do Mister', () => {
    const l = lancamentosDoPdf([P], 'banco', 2026);
    expect(l.map(x => [x.data, x.valor, x.historico])).toEqual([
      ['2026-05-04', 500000, 'PIX RECEBIDO REM: FULANO DE TAL SILVA 04/05 650001'],
      ['2026-05-04', 10000, 'PIX RECEBIDO REM: BELTRANO SOUZA 01/05 724002'],
    ]);
  });
});

// ───────────────────────── o BB "Consultas": o detalhe no alto da página seguinte (417-S2)
describe('o BB "Consultas": o detalhe que cai no alto da página seguinte é do último lançamento da de cima (417-S2)', () => {
  const p1: ItemDeTexto[] = [
    t('Consultas - Extrato de conta corrente', 148.3, 767.51),
    t('Agência', 55.5, 709.01), t('1234-5', 147, 709.01),
    t('Conta corrente', 55.5, 697.95), t('99999-9EMPRESA TESTE LTDA', 147, 697.95),
    t('Período do extrato', 55.5, 686.89), t('de 01 / 10 / 2026 até 31 / 10 / 2026', 147, 686.89),
    t('Dt. balancete', 59.8, 639.79), t('Dt. movimento', 118.3, 639.79), t('Ag. origem', 180.6, 639.79), t('Lote', 231.3, 639.79), t('Histórico', 254.2, 639.79), t('Documento', 418.1, 639.79), t('Valor R$', 485.9, 639.79), t('Saldo', 525.3, 639.79),
    t('30/09/2026', 64.9, 628.72), t('0000', 193, 628.72), t('00000 000 Saldo Anterior', 228.6, 628.72), t('4.000,00 C', 523.4, 628.72),
    t('05/10/2026', 64.9, 616.91), t('0000', 193, 616.91), t('13105 144 Pix - Enviado', 228.6, 616.91), t('100.001', 433.6, 616.91), t('50,00 D', 490.5, 616.91),
    t('05/10 09:00 FULANO DE TAL', 254.2, 605.1),
    t('22/10/2026', 64.9, 40.16), t('0000', 193, 40.16), t('13105 144 Pix - Enviado', 228.6, 40.16), t('102.204', 433.6, 40.16), t('3.087,30 D', 479, 40.16),
  ];
  const p2: ItemDeTexto[] = [
    t('22/10 08:41 CASA DE MATERIAIS EXEMPLO', 254.2, 798.19),
    t('22/10/2026', 64.9, 786.38), t('0000', 193, 786.38), t('13105 109 Pagamento de Boleto', 228.6, 786.38), t('102.205', 433.6, 786.38), t('587,66 D', 485.9, 786.38),
    t('BENEFICIARIO EXEMPLO', 254.2, 774.56),
  ];
  it('o nome fica no Pix da página de cima, e o boleto de baixo não leva o nome dele', () => {
    const l = lancamentosDoPdf([p1, p2], 'banco', 2026);
    expect(l.map(x => [x.data, x.valor])).toEqual([['2026-10-05', -5000], ['2026-10-22', -308730], ['2026-10-22', -58766]]);
    expect(l[1].historico).toMatch(/Pix - Enviado 102\.204 08:41 CASA DE MATERIAIS EXEMPLO$/);
    expect(l[2].historico).toMatch(/Pagamento de Boleto 102\.205 BENEFICIARIO EXEMPLO$/);
  });
});

// ───────────────────────── o "extrato mensal" do Itaú com a aplicação automática (474-S1)
describe('o "extrato mensal" do Itaú com a Aplic Aut Mais: a conferência pelo saldo não parte do saldo com a aplicação (474-S1)', () => {
  const P: ItemDeTexto[] = [
    ...linha(763.69, [['extrato', 405.8], ['mensal', 426.5], ['ag 1234 cc 56789-0', 466.1], ['mar 2026', 514.3]]),
    ...linha(502.45, [['01. Conta Corrente e Aplicações Automáticas', 57.6], ['R$ 500,00', 435.6], ['R$ 2,00', 509.5]]),
    ...linha(247.55, [['data', 150.5], ['descrição', 207.6], ['entradas R$', 357.4], ['saídas R$', 426.2], ['saldo R$', 520.6]]),
    ...linha(230.24, [['20/02', 150.5], ['Saldo anterior', 207.6], ['500,00', 527.3]]),
    ...linha(206.48, [['02/03', 150.5], ['TAR PACOTE SERVICOS', 207.6], ['50,00-', 436.1]]),
    ...linha(196.64, [['PIX TRANSF EMPRESA X', 207.6], ['1.000,00', 369.8]]),
    ...linha(186.8, [['JUROS LIMITE DA CONTA', 207.6], ['200,00-', 436.1]]),
    ...linha(176.96, [['Apl Aplic Aut Mais', 207.6], ['750,00-', 436.1], ['1,00', 535]]),
    ...linha(160.0, [['05/03', 150.5], ['PIX TRANSF EMPRESA X', 207.6], ['300,00', 375]]),
    ...linha(150.16, [['SALDO DO DIA', 207.6], ['301,00', 527.3]]),
  ];
  it('o saldo anterior é o da conta, e a conferência fecha', () => {
    const r = extratoDoPdf([P], 'banco', 2026);
    expect(r.lancamentos.map(x => x.valor)).toEqual([-5000, 100000, -20000, -75000, 30000]);
    expect(r.saldoAnteriorConferido).toBe(100);
    expect(r.conferenciaPeloSaldo).toMatchObject({ naoFecham: 0 });
    expect(r.conferenciaPeloSaldo?.conferidos).toBeGreaterThan(0);
  });
});
