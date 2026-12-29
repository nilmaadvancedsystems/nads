// A chave do claro e escuro (29/12/2026; o dono, com o vídeo de um botão em que o sol vira lua: "esse tmb"). Já voltaram atrás:
// a página só misturando as cores, e um botão grande de vidro com a página inteira anoitecendo por 2 segundos ("ficou uma
// bosta"). Agora a chave é do tamanho do menu e o eclipse sai dela ("quero a transcisao de eclipse bem aparente"): o botão
// cresce, a sombra cobre o sol, o anel brilha, e o tema novo se abre num círculo que nasce ali e toma a página.
import { useId, useState, type CSSProperties } from 'react';
import { abrirEmCirculo } from './movimento';
import './chaveClaroEscuro.css';

export function ChaveClaroEscuro({ escuro, mudar, recolhida }: { escuro: boolean; mudar: (escuro: boolean) => void; /** só o botão, sem o trilho */ recolhida?: boolean }) {
  const mascara = useId();
  // o eclipse só depois do toque: ao abrir a tela, a chave já está parada no lugar
  const [mexeu, setMexeu] = useState(false);
  return (
    <button type="button" role="switch" aria-checked={escuro} aria-label="Modo escuro" title={escuro ? 'Mudar para o claro' : 'Mudar para o escuro'}
      className={'cli-eclipse' + (escuro ? ' noite' : '') + (recolhida ? ' recolhida' : '') + (mexeu ? ' mexeu' : '')}
      onClick={e => abrirEmCirculo(e.currentTarget, () => { setMexeu(true); mudar(!escuro); })}>
      <span className="eclipse-botao" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <mask id={mascara} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
            <rect width="24" height="24" fill="#fff" />
            <circle className="eclipse-sombra" cx="12" cy="12" r="6.2" fill="#000" />
          </mask>
          <g className="eclipse-astro">
            <g className="eclipse-raios" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <path key={i} d="M12 2.4v1.8" style={{ '--i': i, '--g': i * 45 + 'deg' } as CSSProperties} />)}
            </g>
            <circle className="eclipse-corpo" cx="12" cy="12" r="5" fill="currentColor" mask={'url(#' + mascara + ')'} />
          </g>
          <g className="eclipse-anel">
            <circle cx="12" cy="12" r="6.6" fill="none" strokeWidth="1.5" />
            <path className="eclipse-brilhante" d="M16.9 3.6l.9 2.7 2.7.9-2.7.9-.9 2.7-.9-2.7-2.7-.9 2.7-.9z" />
          </g>
          <g className="eclipse-estrelas">
            <path d="M18.2 5.2l.75 1.75 1.75.75-1.75.75-.75 1.75-.75-1.75-1.75-.75 1.75-.75z" />
            <path d="M15.6 11.2l.5 1.1 1.1.5-1.1.5-.5 1.1-.5-1.1-1.1-.5 1.1-.5z" />
          </g>
        </svg>
      </span>
    </button>
  );
}
