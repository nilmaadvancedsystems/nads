// A capa do PDF anexado (Vitor, 10/12/2026: "o anexo, se for pdf, deixa um icone quadrado, meio que com um preview"): a primeira
// página desenhada pequena pelo pdf.js (o mesmo da pré-visualização da guia), em JPEG. O anexo encolhido em gzip volta antes.
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

/** Os bytes do arquivo como ele é (o gzip do encolherAnexo desfeito). */
export async function bytesOriginais(bytes: Uint8Array, gzip?: boolean): Promise<Uint8Array> {
  if (!gzip) return bytes;
  const s = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** A primeira página do PDF em data URL, com até `lado` px no lado maior. Lança erro se o pdf.js não abrir. */
export async function capaDoPdf(bytes: Uint8Array, lado = 240): Promise<string> {
  const p = await import('pdfjs-dist/legacy/build/pdf.mjs');
  p.GlobalWorkerOptions.workerSrc = workerDoPdf;
  const tarefa = p.getDocument({ data: bytes.slice() });
  try {
    const doc = await tarefa.promise;
    const pagina = await doc.getPage(1);
    const base = pagina.getViewport({ scale: 1 });
    const vista = pagina.getViewport({ scale: lado / Math.max(base.width, base.height) });
    const c = document.createElement('canvas');
    c.width = Math.round(vista.width);
    c.height = Math.round(vista.height);
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('o navegador não desenhou a página');
    await pagina.render({ canvas: c, canvasContext: ctx, viewport: vista }).promise;
    return c.toDataURL('image/jpeg', 0.8);
  } finally {
    await tarefa.destroy();
  }
}
