// A chave do claro e escuro (29/12/2026; o dono, com o vídeo de um botão em que o sol vira lua: "esse tmb"). A primeira versão
// misturava uma cor na outra e ele não gostou ("no video ficou bom, o nosso ficou bem bosta"): agora é um eclipse de verdade.
// Tocou: o sol vai sendo coberto e a página inteira anoitece com ele; no eclipse total só o anel dourado ilumina a tela, e é
// aí, no escuro, que o tema troca; a sombra sai e a luz volta já no tema novo.
// Enquanto dura, a noite cobre a página e a chave vai solta por cima dela, no mesmo lugar (createPortal). Os cliques passam.
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { semMovimento } from './movimento';
import './chaveClaroEscuro.css';

/** quanto dura e em que ponto o tema troca, com a página toda no escuro (os mesmos tempos do chaveClaroEscuro.css) */
const DURA_MS = 2100;
const TROCA_MS = 1030;

export function ChaveClaroEscuro({ escuro, mudar, recolhida }: { escuro: boolean; mudar: (escuro: boolean) => void; /** só o botão, sem o trilho */ recolhida?: boolean }) {
  const botao = useRef<HTMLButtonElement>(null);
  /** o eclipse no ar: para que lado vai e onde a chave está na tela */
  const [eclipse, setEclipse] = useState<{ paraOEscuro: boolean; x: number; y: number } | null>(null);
  // a troca que ainda falta fazer: se a tela fechar no meio, ela vale do mesmo jeito
  const falta = useRef<(() => void) | null>(null);
  const relogios = useRef<number[]>([]);
  // o tema troca de uma vez: com as transições de cor de cada peça, a página aparecia manchada quando a luz voltava
  const trocar = useCallback(() => {
    const f = falta.current;
    falta.current = null;
    if (!f) return;
    const html = document.documentElement;
    html.classList.add('troca-seca');
    f();
    void document.body.offsetWidth;   // o navegador já calcula as cores novas aqui, com as transições desligadas
    window.setTimeout(() => html.classList.remove('troca-seca'), 120);
  }, []);
  useEffect(() => () => { relogios.current.forEach(clearTimeout); trocar(); }, [trocar]);

  const tocar = () => {
    if (eclipse) return;
    const r = botao.current?.getBoundingClientRect();
    if (!r || semMovimento()) { mudar(!escuro); return; }
    falta.current = () => mudar(!escuro);
    setEclipse({ paraOEscuro: !escuro, x: r.left, y: r.top });
    relogios.current = [window.setTimeout(trocar, TROCA_MS), window.setTimeout(() => setEclipse(null), DURA_MS)];
  };

  const forma = recolhida ? ' recolhida' : '';
  return (
    <>
      <button ref={botao} type="button" role="switch" aria-checked={eclipse ? eclipse.paraOEscuro : escuro} aria-label="Modo escuro" title={escuro ? 'Mudar para o claro' : 'Mudar para o escuro'}
        className={'cli-eclipse' + forma} onClick={tocar}>
        <Desenho lado={(escuro ? 'noite' : 'dia') + (eclipse ? ' guardada' : '')} />
      </button>
      {eclipse && createPortal(
        <div className={'eclipse-ceu ' + (eclipse.paraOEscuro ? 'vai' : 'volta')} aria-hidden="true" style={{ '--x': eclipse.x + 'px', '--y': eclipse.y + 'px', '--meio': recolhida ? '28px' : '66px' } as CSSProperties}>
          <i className="eclipse-noite" />
          <i className="eclipse-clarao" />
          <div className={'cli-eclipse solta' + forma}><Desenho lado={eclipse.paraOEscuro ? 'noite' : 'dia'} /></div>
        </div>, document.body)}
    </>
  );
}

/** O trilho com o nome e, por cima, a lente de vidro com o sol (ou a lua). As cores são da própria chave, não do tema. */
function Desenho({ lado }: { lado: string }) {
  const id = useId();
  return (
    <span className={'eclipse-chave ' + lado} aria-hidden="true">
      <span className="eclipse-trilho"><i /><b className="claro">Claro</b><b className="escuro">Escuro</b></span>
      <span className="eclipse-lente">
        <i className="vidro-dia" /><i className="vidro-noite" /><i className="vidro-ouro" />
        <svg className="eclipse-labios" viewBox="0 0 56 56">
          <path d="M9 11.5C9.6 5 18 3 28 3s18.4 2 19 8.500c.2 2.3-2 2.9-5 2.5-8-1.1-20-1.1-28 0-3 .4-5.2-.2-5-2.500Z" />
          <path d="M9 44.500C9.6 51 18 53 28 53s18.4-2 19-8.500c.2-2.3-2-2.9-5-2.5-8 1.1-20 1.1-28 0-3-.4-5.2.2-5 2.500Z" />
        </svg>
        <svg className="eclipse-astro" viewBox="0 0 32 32">
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
            <rect width="32" height="32" fill="#fff" />
            <circle className="eclipse-sombra" cx="16" cy="16" r="6.7" fill="#000" />
          </mask>
          <g className="eclipse-raios" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {[0, 45, 90, 135, 180, 225, 270, 315].map(g => <path key={g} d="M16 5.200v1.7" transform={'rotate(' + g + ' 16 16)'} />)}
          </g>
          <circle className="eclipse-corpo" cx="16" cy="16" r="6.5" fill="currentColor" mask={'url(#' + id + ')'} />
          <g className="eclipse-anel"><circle cx="16" cy="16" r="6.8" /><circle className="eclipse-brilhante" cx="20.9" cy="11.2" r="1.3" /></g>
        </svg>
      </span>
    </span>
  );
}
