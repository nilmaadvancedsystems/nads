// A chave do claro e escuro (29/12/2026; o dono, com o vídeo de um botão em que o sol vira lua: "esse tmb"). Já voltaram atrás:
// a página só misturando as cores, e um botão grande de vidro com a página inteira anoitecendo por 2 segundos ("ficou uma
// bosta"). Agora a chave é do tamanho do menu, o eclipse é rápido e acontece dentro dela, e o tema novo se abre num círculo
// que nasce ali e toma a página.
import { useId, useRef, useState } from 'react';
import { abrirEmCirculo } from './movimento';
import './chaveClaroEscuro.css';

export function ChaveClaroEscuro({ escuro, mudar, recolhida }: { escuro: boolean; mudar: (escuro: boolean) => void; /** só o botão, sem o trilho */ recolhida?: boolean }) {
  const mascara = useId();
  const botao = useRef<HTMLSpanElement>(null);
  // o eclipse só depois do toque: ao abrir a tela, a chave já está parada no lugar
  const [mexeu, setMexeu] = useState(false);
  return (
    <button type="button" role="switch" aria-checked={escuro} aria-label="Modo escuro" title={escuro ? 'Mudar para o claro' : 'Mudar para o escuro'}
      className={'cli-eclipse' + (escuro ? ' noite' : '') + (recolhida ? ' recolhida' : '') + (mexeu ? ' mexeu' : '')}
      onClick={() => abrirEmCirculo(botao.current, () => { setMexeu(true); mudar(!escuro); })}>
      <span ref={botao} className="eclipse-botao" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <mask id={mascara} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
            <rect width="24" height="24" fill="#fff" />
            <circle className="eclipse-sombra" cx="12" cy="12" r="6.2" fill="#000" />
          </mask>
          <g className="eclipse-raios" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            {[0, 45, 90, 135, 180, 225, 270, 315].map(g => <path key={g} d="M12 2.4v1.8" transform={'rotate(' + g + ' 12 12)'} />)}
          </g>
          <circle className="eclipse-corpo" cx="12" cy="12" r="5" fill="currentColor" mask={'url(#' + mascara + ')'} />
          <circle className="eclipse-anel" cx="12" cy="12" r="6.4" fill="none" strokeWidth="1.4" />
        </svg>
      </span>
    </button>
  );
}
