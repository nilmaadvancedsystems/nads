import { describe, expect, it } from 'vitest';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4.6 });

// o BB "Consultas" com as alturas do PDF de verdade (nomes, documentos e valores inventados): cada lançamento tem a linha de
// baixo com o detalhe, a 11,81 ou 11,82 pontos da linha dele e da linha do lançamento seguinte (o PDF arredonda a altura no
// centésimo). 17/12/2026: o detalhe ia para o lançamento de baixo quando a distância para cima dava 0,01 a mais
const BB: ItemDeTexto[] = [
  t('Dt. balancete', 60, 639.79), t('Dt. movimento Ag. origem Lote Histórico', 118, 639.79), t('Documento', 412, 639.79), t('Valor R$', 471, 639.79), t('Saldo', 525, 639.79),
  t('30/10/2026', 65, 628.72), t('0000', 191, 628.72), t('00000 000 Saldo Anterior', 225, 628.72), t('0,00 C', 523, 628.72),
  t('03/11/2026', 65, 616.91), t('1234', 191, 616.91), t('99031 830 Dep CORBAN dinheiro', 225, 616.91), t('11.111.111.000.001', 384, 616.91), t('2.000,00 C', 464, 616.91),
  t('1234-00-VILA NOVA-VILA NOVA,MG', 249, 605.1),
  t('30/10/2026', 65, 593.29), t('03/11/2026', 126, 593.29), t('0000', 191, 593.29), t('12378 619 Devolução Juros-Lim Esp', 225, 593.29), t('500.000.001', 411, 593.29), t('22,64 C', 476, 593.29),
  t('dias sem juros', 249, 581.47),
  t('03/11/2026', 65, 569.66), t('0000', 191, 569.66), t('14397 821 Pix - Recebido', 225, 569.66), t('10.600.000.000.001', 384, 569.66), t('39,83 C', 476, 569.66),
  t('01/11 06:09 FULANO DE TAL', 249, 557.84),
  t('03/11/2026', 65, 546.03), t('0000', 191, 546.03), t('14397 821 Pix - Recebido', 225, 546.03), t('10.600.000.000.002', 384, 546.03), t('29,87 C', 476, 546.03),
  t('01/11 11:43 BELTRANO SILVA', 249, 534.22),
  t('03/11/2026', 65, 522.41), t('0000', 191, 522.41), t('13105 144 Pix - Enviado', 225, 522.41), t('100.001', 427, 522.41), t('900,00 D', 464, 522.41),
  t('03/11 10:15 CICRANO SOUZA', 249, 510.59),
  t('03/11/2026', 65, 498.78), t('0000', 191, 498.78), t('13105 109 Pagamento de Boleto', 225, 498.78), t('100.002', 427, 498.78), t('1.000,00 D', 464, 498.78),
  t('DISTRIBUIDORA FICTICIA DE PE', 249, 486.96),
  t('03/11/2026', 65, 475.15), t('0000', 191, 475.15), t('13013 133 Seg Créd Proteg Empresa', 225, 475.15), t('16.000', 432, 475.15), t('100,00 D', 471, 475.15),
  t('BB SEGURO CRED PROT EMPR', 249, 463.34),
  t('03/11/2026', 65, 451.52), t('0000', 191, 451.52), t('00000 999 S A L D O', 225, 451.52), t('92,34 C', 523, 451.52),
];

describe('o BB "Consultas": o detalhe na linha de baixo é do lançamento de cima (17/12/2026)', () => {
  it('cada lançamento fica com o próprio detalhe, sem pedaço da linha vizinha, e os valores e as datas não mudam', () => {
    const l = lancamentosDoPdf([BB], 'banco', 2026);
    expect(l.map(x => [x.data, x.valor])).toEqual([
      ['2026-11-03', 200000], ['2026-11-03', 2264], ['2026-11-03', 3983], ['2026-11-03', 2987],
      ['2026-11-03', -90000], ['2026-11-03', -100000], ['2026-11-03', -10000],
    ]);
    expect(l.map(x => x.historico)).toEqual([
      '1234 99031 830 Dep CORBAN dinheiro 11.111.111.000.001 1234-00-VILA NOVA-VILA NOVA,MG',
      '0000 12378 619 Devolução Juros-Lim Esp 500.000.001 dias sem juros',
      '0000 14397 821 Pix - Recebido 10.600.000.000.001 06:09 FULANO DE TAL',
      '0000 14397 821 Pix - Recebido 10.600.000.000.002 11:43 BELTRANO SILVA',
      '0000 13105 144 Pix - Enviado 100.001 10:15 CICRANO SOUZA',
      '0000 13105 109 Pagamento de Boleto 100.002 DISTRIBUIDORA FICTICIA DE PE',
      '0000 13013 133 Seg Créd Proteg Empresa 16.000 BB SEGURO CRED PROT EMPR',
    ]);
  });
});
