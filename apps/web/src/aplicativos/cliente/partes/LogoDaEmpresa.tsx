// A logo da empresa na Área do Cliente: a que se segura sozinha (logoSolta.ts) sai sem o quadrado branco atrás. Quem tira o
// quadrado é o cliente.css, pela marca data-solta.
import { useState } from 'react';
import { logoFicaSolta } from './logoSolta';

const LADO = 48;
/** a resposta de cada imagem já olhada: a logo se repete na tela */
const vistas = new Map<string, boolean>();

function olhar(img: HTMLImageElement): boolean {
  const antes = vistas.get(img.src);
  if (antes !== undefined) return antes;
  let solta = false;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = LADO;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (x) { x.drawImage(img, 0, 0, LADO, LADO); solta = logoFicaSolta(x.getImageData(0, 0, LADO, LADO).data); }
  } catch { /* o navegador não deixou ler a imagem: fica com o fundo branco */ }
  vistas.set(img.src, solta);
  return solta;
}

export function LogoDaEmpresa({ src, alt }: { src: string; alt: string }) {
  const [solta, setSolta] = useState(() => vistas.get(src) ?? false);
  return <img src={src} alt={alt} data-solta={solta || undefined} onLoad={e => setSolta(olhar(e.currentTarget))} />;
}
