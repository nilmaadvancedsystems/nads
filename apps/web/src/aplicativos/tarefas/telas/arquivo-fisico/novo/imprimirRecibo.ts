// O recibo da entrega ao cliente, em duas vias (o papel é do core): com o nome do escritório e a logo dos outros impressos.
import { arquivoFisico as af, robos } from '@nads/core';
import { logoNilmaParaImprimir } from '@nads/ui';
import { imprimirHtml } from '../../dp/imprimirHtml';

/** `data`: o dia da entrega, AAAA-MM-DD. Sem `recebidoPor`, sai o risco para escrever à mão. */
export function imprimirRecibo({ caixas, recebidoPor, entreguePor, data }: { caixas: readonly af.Caixa[]; recebidoPor: string; entreguePor: string; data: string }): void {
  if (!caixas.length) return;
  imprimirHtml(af.htmlDoReciboDeEntrega({ caixas, recebidoPor, entreguePor, data, escritorio: robos.ESCRITORIO_NA_ASSINATURA, logo: logoNilmaParaImprimir('colorida') }));
}
