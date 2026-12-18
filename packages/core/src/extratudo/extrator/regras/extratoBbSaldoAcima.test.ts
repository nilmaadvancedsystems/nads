import { describe, expect, it } from 'vitest';
import { extratoDoPdf, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number, largura = texto.length * 4.6): ItemDeTexto => ({ texto, x, y, largura });

// o BB "Consultas" com as alturas do PDF de verdade (18/12/2026, a 408 de nov/2026; nomes, documentos e valores inventados): na
// última linha de cada dia a coluna Saldo sai 4,8 pontos acima da linha e o "C" 4,8 abaixo. O saldo virava um crédito
// "(sem histórico)" no dia; e, quando a linha de cima era o detalhe "19/11 18:10 FULANO" (lido como data), grudava nela.
const BB: ItemDeTexto[] = [
  t('Dt. balancete', 60, 634.88), t('Dt. movimento', 118, 634.88), t('Lote Histórico', 226, 634.88), t('Documento', 401, 634.88), t('Valor R$', 463, 634.88), t('Saldo', 525, 634.88),
  t('30/10/2026', 65, 614.1), t('0000', 191, 614.1), t('00000 000 Saldo Anterior', 223, 614.1), t('1.000,00 C', 506, 614.1),
  t('03/11/2026', 65, 597.49), t('0000', 191, 597.49), t('14397 821 Pix - Recebido', 223, 597.49), t('31.018.202.682.102', 373, 597.49), t('500,00 C', 457, 597.49, 39),
  t('03/11 10:18 FULANO DE TAL', 247.5, 585.68),
  t('1.495,20', 506.5, 502.99, 41.3),
  t('03/11/2026', 65, 498.23), t('0000', 191, 498.23), t('13113 124 Débito Serviço Cobrança', 223, 498.23), t('2.224.158.017.019', 377, 498.23), t('4,80 D', 472.6, 498.23, 24.3),
  t('C', 541.8, 493.42, 6),
  t('Tar. agrupadas - ocorrencia 03/11/2026', 247.5, 481.61),
  // o valor do crédito acima da linha da data sem valor (o caso do SISBR, que já era juntado) e, no lançamento seguinte, o saldo
  t('2.000,00', 455.6, 402.94, 41.3),
  t('19/11/2026', 65, 398.17), t('0101', 191, 398.17), t('99015 870 Transferência recebida', 223, 398.17), t('550.101.000.088.519', 368, 398.17),
  t('C', 490.9, 393.38, 6),
  t('19/11 18:10 BELTRANO LTDA', 247.5, 381.56),
  t('3.295,20', 506.5, 369.75, 41.3),
  t('19/11/2026', 65, 364.99), t('0000', 191, 364.99), t('13105 109 Pagamento de Boleto', 223, 364.99), t('111.901', 416, 364.99), t('200,00 D', 452, 364.99, 39),
  t('C', 541.8, 360.19, 6),
  t('FINANCEIRA FICTICIA SA', 247.5, 348.38),
  t('30/11/2026', 65, 300), t('0000', 191, 300), t('00000 999 S A L D O', 223, 300), t('3.295,20 C', 506, 300),
];

describe('o BB "Consultas" com o saldo do dia acima da linha (18/12/2026)', () => {
  const r = extratoDoPdf([BB], 'banco', 2026);
  it('o saldo não vira lançamento e cada lançamento fica com o próprio detalhe', () => {
    expect(r.lancamentos.map(x => [x.data, x.valor])).toEqual([
      ['2026-11-03', 50000], ['2026-11-03', -480], ['2026-11-19', 200000], ['2026-11-19', -20000],
    ]);
    expect(r.lancamentos[2].historico).toContain('BELTRANO LTDA');
    expect(r.lancamentos.some(x => !x.historico || x.historico === '(sem histórico)')).toBe(false);
  });
  it('o saldo do dia confere', () => {
    expect(r.conferenciaPeloSaldo?.naoFecham ?? 0).toBe(0);
  });
});
