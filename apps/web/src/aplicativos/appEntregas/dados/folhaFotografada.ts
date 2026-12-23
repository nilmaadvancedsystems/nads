// A folha fotografada pelo digitalizador do app (23/12/2026): a foto da câmera vira um JPEG menor (o lado maior com 1800
// pontos: dá para ler o CNPJ e o PDF de várias folhas não passa do limite do envio) e o texto dela sai do OCR do navegador
// (comum/ocr.ts, o Tesseract servido pelo próprio site; nada vai para fora).
import { ocrDoArquivo } from '../../../comum/ocr';

const LADO_MAIOR = 1800;
const QUALIDADE = 0.82;

/** A foto pronta: o JPEG que vai para o PDF e o endereço da miniatura (soltar com URL.revokeObjectURL). */
export interface FotoPronta { jpeg: Uint8Array; url: string }

export async function prepararFoto(arquivo: Blob): Promise<FotoPronta> {
  // a foto do celular vem deitada com a marca de rotação: 'from-image' a põe em pé
  const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  const escala = Math.min(1, LADO_MAIOR / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  const ctx = canvas.getContext('2d');
  if (!ctx) { bmp.close(); throw new Error('o aparelho não desenhou a foto'); }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', QUALIDADE));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('o aparelho não gravou a foto');
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
}

/** O texto da folha, linha por linha (as palavras na mesma altura, da esquerda para a direita). */
export async function textoDaFoto(jpeg: Uint8Array): Promise<string> {
  // 'nenhum': a foto fica como veio (a sombra do celular vira mancha preta com o corte fixo do extrato)
  const [itens] = await ocrDoArquivo(jpeg, 'imagem', undefined, 'nenhum');
  const linhas: { y: number; palavras: { x: number; texto: string }[] }[] = [];
  for (const i of [...(itens || [])].sort((a, b) => b.y - a.y)) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && Math.abs(ultima.y - i.y) <= 4) ultima.palavras.push({ x: i.x, texto: i.texto });
    else linhas.push({ y: i.y, palavras: [{ x: i.x, texto: i.texto }] });
  }
  return linhas.map(l => l.palavras.sort((a, b) => a.x - b.x).map(p => p.texto).join(' ')).join('\n');
}
