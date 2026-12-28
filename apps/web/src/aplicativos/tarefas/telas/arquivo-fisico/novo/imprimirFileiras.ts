// As etiquetas só das fileiras pedidas (a que está aberta, ou as de uma prateleira): a de hoje, em imprimirEtiquetas.ts,
// imprime sempre todas.
import { arquivoFisico as af } from '@nads/core';
import { imprimirHtml } from '../../dp/imprimirHtml';

export async function imprimirEtiquetasDosLugares(lugares: readonly af.Lugar[]): Promise<void> {
  if (!lugares.length) return;
  // a biblioteca vem embrulhada no default no navegador (como em imprimirEtiquetas.ts)
  const m = await import('qrcode');
  const { toString } = m.default ?? m;
  const qr: Record<string, string> = {};
  for (const l of lugares) qr[af.codigoDoLugar(l)] = await toString(af.linkDoLugar(window.location.origin, l), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  imprimirHtml(af.htmlDasEtiquetasDasFileiras({ lugares, qr }));
}
