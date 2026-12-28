// A foto do celular costuma passar do limite do envio (700 KB) e o cliente recebia "Mande um arquivo menor" (28/12/2026). A JPG ou
// PNG grande é diminuída aqui antes de enviar, só até caber, sem perder a leitura. PDF, XML e ZIP continuam como vieram.
import { areaCliente as ac } from '@nads/core';

/** do maior para o menor: o lado maior em px e a qualidade */
const TENTATIVAS: [lado: number, qualidade: number][] = [[2200, 0.85], [2000, 0.75], [1700, 0.7], [1400, 0.65], [1200, 0.6]];

export const precisaDiminuir = (a: Pick<File, 'name' | 'size'>) => a.size > ac.MAIOR_ENVIO && /\.(jpe?g|png)$/i.test(a.name);

/** o mesmo arquivo, ou a foto menor em JPG; se não der para abrir a imagem, devolve o original (e o aviso de tamanho aparece) */
export async function caberNoEnvio(a: File): Promise<File> {
  if (!precisaDiminuir(a)) return a;
  const url = URL.createObjectURL(a);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const maior = Math.max(img.naturalWidth, img.naturalHeight);
    const tela = document.createElement('canvas'), ctx = tela.getContext('2d');
    if (!maior || !ctx) return a;
    for (const [lado, qualidade] of TENTATIVAS) {
      const k = Math.min(1, lado / maior);
      tela.width = Math.round(img.naturalWidth * k);
      tela.height = Math.round(img.naturalHeight * k);
      ctx.fillStyle = '#fff'; // o PNG transparente não vira preto
      ctx.fillRect(0, 0, tela.width, tela.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, tela.width, tela.height);
      const b = await new Promise<Blob | null>(ok => tela.toBlob(ok, 'image/jpeg', qualidade));
      if (b && b.size <= ac.MAIOR_ENVIO) return new File([b], a.name.replace(/\.(jpe?g|png)$/i, '.jpg'), { type: 'image/jpeg', lastModified: a.lastModified });
    }
    return a;
  } catch { return a; } finally { URL.revokeObjectURL(url); }
}
