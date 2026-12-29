// A maquete 3D do centro de Taiobeiras, a mesma do site da contabilidade (29/12/2026: "coloca o mapinha 3d, nessa pagina de fale com o
// escritorio"). A imagem aparece primeiro; o filme (carros e pessoas andando) só é buscado com o mapa à vista, e não toca para quem pede
// menos movimento ou economia de dados. Os nomes são etiquetas por cima. O gerador está em scripts/mapa-do-centro, no desenvolvimento.
import { useEffect, useRef } from 'react';
import filmeEmPe from './mapa/mapa-celular.mp4';
import emPe from './mapa/mapa-celular.webp';
import deitado from './mapa/mapa-media.webp';
import filmeDeitado from './mapa/mapa.mp4';
import './mapaDoCentro.css';

const EM_PE = '(max-width: 699px)';
const VIZINHOS = [['tdeb', 'TdeB!'], ['farma', "D'Farma"], ['pink', 'Pink Bijoux'], ['mercado', 'Mercado Municipal']];

export function MapaDoCentro({ rua, link }: { rua: string; link: string }) {
  const filme = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = filme.current;
    const economia = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!v || economia || !window.matchMedia || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tela = window.matchMedia(EM_PE);
    let aVista = false;
    const tocar = () => {
      const qual = tela.matches ? filmeEmPe : filmeDeitado;
      if (v.getAttribute('src') !== qual) { v.classList.remove('toca'); v.src = qual; }
      if (aVista) v.play().catch(() => { /* o aparelho pode não deixar (bateria fraca): fica a imagem */ });
    };
    const comecou = () => v.classList.add('toca');
    const virou = () => { if (v.getAttribute('src')) tocar(); };
    const olho = new IntersectionObserver(([e]) => { aVista = e.isIntersecting; if (aVista) tocar(); else v.pause(); });
    v.addEventListener('playing', comecou);
    tela.addEventListener('change', virou);
    olho.observe(v);
    return () => { olho.disconnect(); tela.removeEventListener('change', virou); v.removeEventListener('playing', comecou); v.pause(); };
  }, []);
  return (
    <div className="cli-mapa">
      <div className="cli-mapa-corte"><div className="cli-mapa-quadro">
        <div className="cli-mapa-cidade">
          <picture>
            <source media={EM_PE} srcSet={emPe} width={1080} height={1230} />
            <img src={deitado} width={1440} height={864} decoding="async" alt="Maquete do centro de Taiobeiras vista de cima, com o prédio da Nilma Contabilidade perto do Mercado Municipal e da praça" />
          </picture>
          <video ref={filme} muted loop playsInline preload="none" disablePictureInPicture tabIndex={-1} aria-hidden="true" />
        </div>
        {VIZINHOS.map(([id, nome]) => <span key={id} className={'cli-mapa-marca ' + id} aria-hidden="true"><b>{nome}</b></span>)}
        <a className="cli-mapa-marca nilma" href={link} target="_blank" rel="noopener noreferrer" title="Abrir no Google Maps"><b>Nilma Contabilidade<small>{rua}</small></b></a>
      </div></div>
      <p className="cli-mapa-fonte">Mapa: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></p>
    </div>
  );
}
