// O Pix da guia (28/12/2026: "Pix primeiro"): o DAS, a DARF, o DAE e a guia do FGTS trazem o QR Code do Pix no próprio PDF; aqui
// a página é desenhada num canvas, o QR é lido e vira o "copia e cola". Tudo no aparelho do cliente, com o PDF que ele já
// pode baixar: nada passa por fora. Só vale o código íntegro (o CRC do fim confere), em reais e, quando o QR diz o valor, o
// mesmo valor da guia; na dúvida, não há Pix e a guia continua como antes.
import { areaCliente as ac } from '@nads/core';
import { desenharPaginas } from './paginasDoPdf';

/** o CRC do fim do copia e cola (CRC-16/CCITT-FALSE sobre tudo até o "6304") */
export function crcDoPix(texto: string): string {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** os campos do copia e cola (dois dígitos do campo, dois do tamanho, o conteúdo); null se não fecha certinho */
function camposDoPix(texto: string): Map<string, string> | null {
  const campos = new Map<string, string>();
  let i = 0;
  while (i < texto.length) {
    const m = /^(\d{2})(\d{2})$/.exec(texto.slice(i, i + 4));
    if (!m) return null;
    const fim = i + 4 + Number(m[2]);
    if (fim > texto.length) return null;
    campos.set(m[1], texto.slice(i + 4, fim));
    i = fim;
  }
  return campos;
}

/** o Pix da guia; sem ele, o porquê: não há (ou não deu para ler) ou o valor do QR não é o da guia */
export interface PixLido { pix: string; falta?: 'sem' | 'valor' }
const SEM: PixLido = { pix: '', falta: 'sem' };

/** O copia e cola lido do QR, se é mesmo um Pix e não contradiz o valor da guia. */
export function pixQueVale(lido: unknown, valorDaGuia: number): PixLido {
  const pix = ac.pixValido(lido);
  if (!pix) return SEM;
  const campos = camposDoPix(pix);
  if (!campos || !/6304[0-9A-Fa-f]{4}$/.test(pix) || campos.get('63')?.toUpperCase() !== crcDoPix(pix.slice(0, -4))) return SEM;
  if (campos.get('53') !== '986' || ![...campos].some(([n, v]) => Number(n) >= 26 && Number(n) <= 51 && /br\.gov\.bcb\.pix/i.test(v))) return SEM;
  // muitas guias não dizem o valor no QR (o banco busca na hora); quando dizem, tem de ser o da guia
  const valor = campos.get('54');
  if (valor !== undefined && valorDaGuia > 0 && Math.round(Number(valor) * 100) !== Math.round(valorDaGuia * 100)) return { pix: '', falta: 'valor' };
  return { pix };
}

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
