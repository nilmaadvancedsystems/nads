// O Pix da guia (28/12/2026: "Pix primeiro"): o DAS, a DARF, o DAE e a guia do FGTS trazem o QR Code do Pix no próprio PDF; aqui
// a página é desenhada num canvas, o QR é lido e vira o "copia e cola". Tudo no aparelho do cliente, com o PDF que ele já
// pode baixar: nada passa por fora. Só vale o código íntegro (o CRC do fim confere), em reais e, quando o QR diz o valor, o
// mesmo valor da guia; na dúvida, não há Pix e a guia continua como antes.
import { areaCliente as ac } from '@nads/core';
import { desenharPaginas } from './paginasDoPdf';

const { pixQueVale, SEM_PIX: SEM } = ac;
export const crcDoPix = ac.crcDoPix;
export type PixLido = ac.PixLido;

/** O Pix que está no PDF da guia. Lança erro se o PDF não abrir. `parar`: a pessoa já saiu da guia, não vale seguir. */
export async function pixDoPdf(arquivo: Blob, valorDaGuia: number, parar: () => boolean = () => false): Promise<PixLido> {
  const { default: lerQr } = await import('jsqr');
  let achado = SEM;
  // o QR pequeno do DAE só sai a partir da escala 2; a 3 é a segunda tentativa
  for (const escala of [2, 3]) {
    if (parar()) break;
    await desenharPaginas(arquivo, { escala, maximo: 2 }, (c, ctx) => {
      if (parar()) return false;
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      const r = pixQueVale(lerQr(data, c.width, c.height, { inversionAttempts: 'dontInvert' })?.data, valorDaGuia);
      if (r.falta !== 'sem') achado = r;
      return r.falta === 'sem';
    });
    if (achado !== SEM) break;
  }
  return achado;
}
