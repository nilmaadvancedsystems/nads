// O que a tela e o Worker do desenho das páginas (desenhoDaPagina.worker.ts) dividem: o pedido, a resposta e o preto e branco.

/** O pedido ao Worker: a página desenhada (o ImageBitmap vai transferido) e o que fazer com ela. */
export interface PedidoDoDesenho {
  id: number;
  bitmap: ImageBitmap;
  /** a imagem da tela: a largura e a qualidade do JPEG */
  tela: readonly [number, number];
  /** a imagem do Claude: as tentativas (largura, qualidade), a primeira que couber em maiorParaLer bytes */
  paraLer: readonly (readonly [number, number])[];
  maiorParaLer: number;
  /** também a página em preto e branco (PNG) para o OCR */
  preto: boolean;
  limite: number;
}

export interface RespostaDoDesenho { id: number; imagem?: Blob; imagemParaLer?: Blob; preta?: Blob | null; erro?: string }

/** O cinza claro do fundo vira branco e o texto fica preto (o OCR erra menos); mexe nos próprios pixels (RGBA). */
export function pretoEBrancoNosPixels(d: Uint8ClampedArray, limite: number): void {
  for (let i = 0; i < d.length; i += 4) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < limite ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
}
