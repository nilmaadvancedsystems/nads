import { describe, expect, it } from 'vitest';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4.6 });

const CABECALHO = (y0: number): ItemDeTexto[] => [
  t('02/12/2026, 21:53', 24, y0), t('Internet Banking BNB', 306, y0),
];
const RODAPE = (pagina: string): ItemDeTexto[] => [t('https://nel.bnb.gov.br/pop_imp.htm', 24, 16.17), t(pagina, 560, 16.17)];

// O "Extrato Consolidado" do BNB pelo Internet Banking, com as alturas do PDF de verdade (nomes, contas e valores inventados):
// várias contas correntes e fundos num PDF; só a conta com movimento tem o "DEMONSTRATIVO DA MOVIMENTACAO DE CONTA CORRENTE",
// com o dia sem o mês ("3") e o sinal depois do valor ("105,00-"); o mês só no "Mês: Novembro/2026". 17/12/2026 (laboratório,
// 413): o leitor genérico não achava nada ("Não achei lançamentos com data e valor") e o extrato não entrava
const P1: ItemDeTexto[] = [
  ...CABECALHO(819.42),
  t('Extrato Consolidado', 31, 769.61),
  t('Titular: EMPRESA FICTICIA LTDA', 34, 733.21),
  t('Informações Gerais', 185, 710.29),
  t('Mês: Novembro/2026', 39, 694.11), t('Data de Emissão: 02/12/2026', 291, 694.11),
  t('Detalhamento do Extrato', 174, 657.04),
  t('< RESUMO DAS MOVIMENTACOES NO PERIODO >', 135, 635.47),
  t('> CONTA CORRENTE', 37, 616.59),
  t('AGENCIA: 12 CONTA 11.111-1 - EMPRESA FICTICIA LTDA', 42, 597.72),
  t('SALDO CONTA CORRENTE..............................', 46, 588.28), t('1.386,23', 330, 588.28),
  t('SALDO POUPANCA CORRENTE ATE 03/05/2012............', 46, 578.85), t('0,00', 344, 578.85),
  t('SALDO ATUAL.......................................', 46, 550.54), t('1.386,23', 330, 550.54),
  t('> DEMONSTRATIVO DA MOVIMENTACAO DE CONTA CORRENTE', 37, 512.79),
  t('___________________________________________________________________________________', 37, 503.35),
  t('DIA', 37, 493.91), t('HISTORICO', 59, 493.91), t('DOCUMENTO', 162, 493.91), t('VALOR', 264, 493.91), t('SALDO', 362, 493.91),
  t('SALDO ANTERIOR', 55, 484.48), t('0,00', 277, 484.48), t('991,23', 371, 484.48),
  t('3', 46, 475.04), t('TARIFA PACOTE DE TARIFAS', 55, 475.04), t('1234', 184, 475.04), t('105,00-', 268, 475.04), t('886,23', 371, 475.04),
  t('10', 42, 465.6), t('DEPOSITO EM DINHEIRO', 55, 465.6), t('5678', 184, 465.6), t('500,00', 270, 465.6), t('1.386,23', 366, 465.6),
  t('***NAO HOUVE MOVIMENTACAO NESTA CONTA NO MES DE REFERENCIA***.', 37, 456.17),
  t('> CONTA CORRENTE', 37, 427.86),
  t('AGENCIA: 12 CONTA 22.222-2 - EMPRESA FICTICIA LTDA', 42, 408.98),
  t('SALDO CONTA CORRENTE..............................', 46, 399.55), t('0,00', 344, 399.55),
  t('***NAO HOUVE MOVIMENTACAO NESTA CONTA NO MES DE REFERENCIA***.', 37, 324.05),
  t('> APLICACOES FINANCEIRAS: FUNDOS DE INVESTIMENTOS', 37, 295.74),
  t('BNB AUTOMATICO FIF................................', 46, 286.3), t('1.027,18', 326, 286.3),
  ...RODAPE('1/2'),
];
const P2: ItemDeTexto[] = [
  ...CABECALHO(819.42),
  t('> MOVIMENTACOES BNB AUTOMATICO FIF - CNPJ: 00.000.000/0001-00', 37, 645.58),
  t('DIA', 42, 636.14), t('HISTORICO', 64, 636.14), t('QUANT. COTAS', 184, 636.14), t('VALOR COTA', 260, 636.14), t('VALOR EM R$', 348, 636.14),
  t('SALDO INICIAL', 64, 617.27), t('68,252', 215, 617.27), t('15,089419', 264, 617.27), t('1.029,88', 362, 617.27),
  t('RESGATE', 64, 607.83), t('0,725', 220, 607.83), t('15,204847', 264, 607.83), t('11,02', 375, 607.83),
  t('I.R. FEDERAL', 64, 598.39), t('11,02', 375, 598.39),
  t('SALDO FINAL', 64, 588.96), t('67,527', 215, 588.96), t('15,211336', 264, 588.96), t('1.027,18', 362, 588.96),
  ...RODAPE('2/2'),
];

describe('o "Extrato Consolidado" do BNB com movimento na conta corrente (17/12/2026)', () => {
  it('lê o dia com o mês do "Mês:", o sinal depois do valor, e só a conta corrente', () => {
    const l = lancamentosDoPdf([P1, P2], 'banco', 2026);
    expect(l.map(x => [x.data, x.valor, x.historico])).toEqual([
      ['2026-11-03', -10500, 'TARIFA PACOTE DE TARIFAS 1234'],
      ['2026-11-10', 50000, 'DEPOSITO EM DINHEIRO 5678'],
    ]);
  });
});
