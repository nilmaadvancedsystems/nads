import { describe, expect, it } from 'vitest';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4.6 });

// O BB "Extrato de Conta Corrente" com as alturas do PDF de verdade (nomes, documentos e valores inventados): o tipo do
// lançamento ("Pix - Enviado") vem numa linha, a data sozinha 5,24 pontos abaixo e o lote, o documento, o histórico e o valor
// mais 5,24 abaixo; às vezes a data e o tipo vêm na mesma linha e o detalhe embaixo do valor. 17/12/2026 (laboratório, 495):
// o tipo ia para o lançamento de cima e o histórico saía trocado em 2/3 das linhas
const BB: ItemDeTexto[] = [
  t('Extrato de Conta Corrente', 70, 810.72),
  t('Lançamentos', 30, 745.69),
  t('Dia', 30, 731.04), t('Lote', 91, 731.04), t('Documento', 152, 731.04), t('Histórico', 266, 731.04), t('Valor', 547, 731.04),
  t('26/03/2026', 30, 719.12), t('Saldo Anterior', 266, 713.88), t('0,00', 539, 713.88), t('(+)', 558, 713.88),
  // 1) o tipo acima da data sozinha
  t('Recebimentos Diversos', 266, 698.86),
  t('01/04/2026', 30, 693.62),
  t('14134', 91, 688.38), t('1000', 152, 688.38), t('11.222.333/0001-81 EMPRESA FICTICIA', 266, 688.38), t('6.025,00', 521, 688.38), t('(+)', 558, 688.38),
  t('Pix-Envio devolvido', 266, 667.86),
  t('01/04/2026', 30, 662.62),
  t('14397', 91, 657.38), t('11506083317561', 152, 657.38), t('01/04 15:06 FULANO CONSULTORIA', 266, 657.38), t('3.465,00', 521, 657.38), t('(+)', 558, 657.38),
  // 2) a data e o tipo na mesma linha, o detalhe embaixo do valor
  t('01/04/2026', 30, 544.12), t('Pix - Enviado', 266, 544.12),
  t('13105', 91, 538.88), t('40101', 152, 538.88), t('800,00', 531, 538.88), t('(-)', 558, 538.88),
  t('01/04 13:40 BELTRANO SILVA', 266, 533.65),
  // 3) de novo o tipo acima da data sozinha, logo depois do detalhe do de cima
  t('Pix - Enviado', 266, 523.86),
  t('01/04/2026', 30, 518.62),
  t('13105', 91, 513.38), t('40102', 152, 513.38), t('01/04 13:40 CICRANO SOUZA', 266, 513.38), t('2.000,00', 518, 513.38), t('(-)', 558, 513.38),
  t('Tarifa Pix Enviado', 266, 492.86),
  t('01/04/2026', 30, 487.62),
  t('13113', 91, 482.38), t('890911200000001', 152, 482.38), t('Tar. agrupadas - ocorrencia', 266, 482.38), t('7,52', 541, 482.38), t('(-)', 559, 482.38),
  t('01/04/2026', 30, 462.12), t('BB Rende Fácil', 266, 462.12),
  t('9903', 152, 456.88), t('2.317,52', 521, 456.88), t('(+)', 558, 456.88),
  t('Rende Facil', 266, 451.65),
  t('00/00/0000', 30, 442.12),
  t('13105', 91, 436.88), t('Saldo do dia', 266, 436.88), t('0,00', 539, 436.88), t('(+)', 558, 436.88),
  // 4) o histórico em duas linhas (o nome continua embaixo do valor)
  t('Pix - Recebido', 266, 421.86),
  t('06/04/2026', 30, 416.62),
  t('14397', 91, 411.38), t('61925500000001', 152, 411.38), t('06/04 19:25 FULANA DE TAL', 266, 411.38), t('1.000,00', 521, 411.38), t('(+)', 558, 411.38),
  t('Pix - Enviado', 266, 390.86),
  t('06/04/2026', 30, 385.62),
  t('13105', 91, 380.38), t('40602', 152, 380.38), t('06/04 12:21 MARIA FICTICIA DOS', 266, 380.38), t('999,43', 523, 380.38), t('(-)', 558, 380.38),
  t('SANTOS', 266, 369.91),
  t('Pix - Enviado', 266, 359.86),
  t('06/04/2026', 30, 354.62),
  t('13105', 91, 349.38), t('40603', 152, 349.38), t('06/04 12:30 JOSE INVENTADO', 266, 349.38), t('3,57', 523, 349.38), t('(-)', 558, 349.38),
];

describe('o BB "Extrato de Conta Corrente": o tipo acima da data sozinha é do lançamento de baixo (17/12/2026)', () => {
  const l = lancamentosDoPdf([BB], 'banco', 2026);

  it('as datas e os valores não mudam', () => {
    expect(l.map(x => [x.data, x.valor])).toEqual([
      ['2026-04-01', 602500], ['2026-04-01', 346500], ['2026-04-01', -80000], ['2026-04-01', -200000],
      ['2026-04-01', -752], ['2026-04-01', 231752], ['2026-04-06', 100000], ['2026-04-06', -99943], ['2026-04-06', -357],
    ]);
  });

  it('cada lançamento abre com o próprio tipo e fica com o próprio detalhe', () => {
    const h = l.map(x => x.historico);
    expect(h[0]).toMatch(/^Recebimentos Diversos 14134 .*EMPRESA FICTICIA$/);
    expect(h[1]).toMatch(/^Pix-Envio devolvido 14397 .*FULANO CONSULTORIA$/);
    expect(h[2]).toMatch(/^Pix - Enviado 13105 40101 .*BELTRANO SILVA$/);
    expect(h[3]).toMatch(/^Pix - Enviado 13105 40102 .*CICRANO SOUZA$/);
    expect(h[4]).toMatch(/^Tarifa Pix Enviado 13113 .*Tar\. agrupadas - ocorrencia$/);
    // (o documento sozinho na linha do valor vai para o fim do histórico: 17/12/2026, laboratório da 54)
    expect(h[5]).toMatch(/^BB Rende Fácil Rende Facil 9903$/);
    expect(h[6]).toMatch(/^Pix - Recebido 14397 .*FULANA DE TAL$/);
    expect(h[7]).toMatch(/^Pix - Enviado 13105 40602 .*MARIA FICTICIA DOS SANTOS$/);
    expect(h[8]).toMatch(/^Pix - Enviado 13105 40603 .*JOSE INVENTADO$/);
  });
});

// A virada da página: o cabeçalho se repete, e o fim do nome do último lançamento da página de cima ("CLAUDI") cai no alto da
// página seguinte, antes do tipo do 1º lançamento dela (17/12/2026, laboratório da 495)
const P1: ItemDeTexto[] = [
  t('Extrato de Conta Corrente', 70, 810.72),
  t('Dia', 30, 731.04), t('Lote', 91, 731.04), t('Documento', 152, 731.04), t('Histórico', 266, 731.04), t('Valor', 547, 731.04),
  t('26/03/2026', 30, 719.12), t('Saldo Anterior', 266, 713.88), t('0,00', 539, 713.88), t('(+)', 558, 713.88),
  t('20/04/2026', 30, 35.12), t('Pix - Enviado', 266, 35.12),
  t('13105', 91, 28.38), t('42003', 152, 28.38), t('3.000,00', 523, 28.38), t('(-)', 558, 28.38),
  t('20/04 13:18 ANTONIO', 266, 24.65),
];
const P2: ItemDeTexto[] = [
  t('Extrato de Conta Corrente', 70, 810.72),
  t('Cliente EMPRESA FICTICIA', 71, 788.72),
  t('Agência: 1234-5 Conta: 11111-1', 220, 767.72),
  t('Lançamentos', 30, 750.69),
  t('Dia', 30, 736.04), t('Lote', 91, 736.04), t('Documento', 152, 736.04), t('Histórico', 266, 736.04), t('Valor', 547, 736.04),
  t('CLAUDI', 266, 721.38),
  t('Pix - Enviado', 266, 708.86),
  t('20/04/2026', 30, 703.62),
  t('13105', 91, 698.38), t('42004', 152, 698.38), t('20/04 13:18 BELTRANO SOUZA', 266, 698.38), t('209,59', 531, 698.38), t('(-)', 558, 698.38),
];

describe('o BB "Extrato de Conta Corrente" na virada da página (17/12/2026)', () => {
  it('o cabeçalho da página não é histórico, e o pedaço do nome no alto da página volta para o lançamento de cima', () => {
    const l = lancamentosDoPdf([P1, P2], 'banco', 2026);
    expect(l.map(x => [x.data, x.valor])).toEqual([['2026-04-20', -300000], ['2026-04-20', -20959]]);
    expect(l[0].historico).toMatch(/^Pix - Enviado 13105 42003 .*ANTONIO CLAUDI$/);
    expect(l[1].historico).toMatch(/^Pix - Enviado 13105 42004 .*BELTRANO SOUZA$/);
  });
});
