import { describe, expect, it } from 'vitest';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4.6 });

// O cabeçalho que o Bradesco "Extrato Consolidado / Por Período" repete no alto de toda página (nomes, CNPJ e valores inventados)
const cabecalho = (folha: string): ItemDeTexto[] => [
  t('Extrato Consolidado / Por Período', 155, 912.41),
  t('empresa ficticia comercio ltda me | CNPJ: 011.222.333/0001-44', 155, 899.21),
  t('Nome do usuário: FULANO DE TAL', 155, 886.76),
  t('Data da operação: 03/06/2026 -15h52', 155, 874.31),
  t('Folha ' + folha, 547, 850),
];

// Com as alturas do PDF de verdade: o tipo 4,4 pontos acima do valor e o favorecido 4,4 abaixo. 17/12/2026 (laboratório, 174 e
// 380): na 2ª página, o cabeçalho inteiro ia para o histórico do 1º lançamento, e o fim do nome do último lançamento da página
// de cima ("LTDA", que o PDF pôs no alto da página seguinte) ia junto
const P1: ItemDeTexto[] = [
  ...cabecalho('1/2'),
  t('Extrato de: Ag: 1234 | CC: 0001111-1 | Entre 01/04/2026 e 30/04/2026', 40, 779.33),
  t('Data', 44, 746.21), t('Lançamento', 104, 746.21), t('Dcto.', 269, 746.21), t('Crédito (R$)', 338, 746.21), t('Débito (R$)', 428, 746.21), t('Saldo (R$)', 519, 746.21),
  t('31/03/2026', 41, 728.14), t('SALDO ANTERIOR', 101, 728.14), t('1,00', 548, 728.14),
  t('01/04/2026', 41, 717.68), t('RESGATE INVEST FACIL', 101, 717.68), t('7000001', 266, 717.68), t('135,36', 364, 717.68), t('136,36', 540, 717.68),
  t('PAGTO ELETRON COBRANCA', 101, 75.94),
  t('2333', 266, 71.55), t('-100,00', 449, 71.55), t('36,36', 544, 71.55),
  t('FORNECEDOR FICTICIO DE PECAS', 101, 67.12),
];
const P2: ItemDeTexto[] = [
  ...cabecalho('2/2'),
  t('LTDA', 101, 826.69),
  t('TARIFA BANCARIA', 101, 816.38),
  t('28/04/2026', 41, 811.99), t('240426', 266, 811.99), t('-9,80', 458, 811.99), t('26,56', 544, 811.99),
  t('TRANSF PGTO PIX', 101, 807.56),
  t('TED-TRANSF ELET DISPON', 101, 797.25),
  t('30/04/2026', 41, 792.86), t('2325728', 266, 792.86), t('217,90', 364, 792.86), t('244,46', 540, 792.86),
  t('REMET.FULANO DE TAL', 101, 788.44),
];

describe('o Bradesco "Extrato Consolidado / Por Período": o cabeçalho da página não é histórico (17/12/2026)', () => {
  const l = lancamentosDoPdf([P1, P2], 'banco', 2026);

  it('as datas e os valores não mudam', () => {
    expect(l.map(x => [x.data, x.valor])).toEqual([['2026-04-01', 13536], ['2026-04-01', -10000], ['2026-04-28', -980], ['2026-04-30', 21790]]);
  });

  it('o 1º lançamento da página 2 fica sem o cabeçalho, e o "LTDA" do alto da página volta para o último da página 1', () => {
    expect(l.map(x => x.historico)).toEqual([
      'RESGATE INVEST FACIL 7000001',
      // (o Dcto. sozinho na linha do valor vai para o fim do histórico: 17/12/2026, laboratório da 54)
      'PAGTO ELETRON COBRANCA FORNECEDOR FICTICIO DE PECAS LTDA 2333',
      'TARIFA BANCARIA TRANSF PGTO PIX 240426',
      'TED-TRANSF ELET DISPON REMET.FULANO DE TAL 2325728',
    ]);
  });
});
