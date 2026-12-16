// As imagens de cada página dos papéis fora da tela (11/12/2026, "fica travando quando eu troco de pagina"): reduzir a página
// de ~300 dpi para a imagem da tela e a do Claude, e passar para preto e branco para o OCR, prendia a tela por um quarto de
// segundo a cada etapa num computador mais lento. Aqui o trabalho é o mesmo de ocr.ts (desenharPaginas), num Worker.
import { pretoEBrancoNosPixels, type PedidoDoDesenho, type RespostaDoDesenho } from './desenhoDaPagina';

const aqui = self as unknown as { onmessage: ((e: MessageEvent<PedidoDoDesenho>) => void) | null; postMessage: (r: RespostaDoDesenho) => void };

function menor(bm: ImageBitmap, largura: number, qualidade: number): Promise<Blob> {
  const f = Math.min(1, largura / bm.width);
  const c = new OffscreenCanvas(Math.round(bm.width * f), Math.round(bm.height * f));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('sem o desenho fora da tela');
  ctx.drawImage(bm, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: 'image/jpeg', quality: qualidade });
}

async function desenhar(p: PedidoDoDesenho): Promise<RespostaDoDesenho> {
  const bm = p.bitmap;
  try {
    const imagem = await menor(bm, p.tela[0], p.tela[1]);
    let imagemParaLer: Blob | null = null;
    for (const [largura, qualidade] of p.paraLer) {
      imagemParaLer = await menor(bm, largura, qualidade);
      if (imagemParaLer.size <= p.maiorParaLer) break;
    }
    let preta: Blob | null = null;
    if (p.preto) {
      const c = new OffscreenCanvas(bm.width, bm.height);
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('sem o desenho fora da tela');
      ctx.drawImage(bm, 0, 0);
      const pixels = ctx.getImageData(0, 0, c.width, c.height);
      pretoEBrancoNosPixels(pixels.data, p.limite);
      ctx.putImageData(pixels, 0, 0);
      preta = await c.convertToBlob({ type: 'image/png' });
    }
    return { id: p.id, imagem, imagemParaLer: imagemParaLer as Blob, preta };
  } finally {
    bm.close();
  }
}

aqui.onmessage = e => {
  const id = e.data.id;
  void desenhar(e.data).then(r => aqui.postMessage(r), (err: unknown) => aqui.postMessage({ id, erro: err instanceof Error ? err.message : String(err) }));
};
