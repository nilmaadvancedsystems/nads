// O tema de Natal (Vitor, 01/12/2026: "algumas partes do NADS com efeitos de natal, juntamente com alguma neve, pisca
// pisca, as cores do botão verde natal… as cores e coisas que você iria usar na versão final"). Por ora liga junto com o
// modo desenvolvedor (comum/modoDesenvolvedor.ts põe a classe natal no <html>); para a versão final basta ligar a classe.
// As peças estão sempre na casca, mas o CSS só as mostra com :root.natal (nads.css, "O tema de Natal").
import { useMemo, type CSSProperties } from 'react';

// um sorteio fixo (sempre os mesmos flocos e lâmpadas): nada muda de uma renderização para outra
function sorteio(semente: number) {
  let s = semente;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/** A neve leve (Vitor: "sistema com uma leve neve"): poucos flocos pequenos, devagar, por cima da tela e sem pegar os cliques (some com "reduzir movimento"). */
export function NeveDeNatal() {
  const flocos = useMemo(() => {
    const r = sorteio(1225);
    return Array.from({ length: 24 }, () => ({
      '--x': `${(r() * 100).toFixed(2)}vw`,
      '--tam': `${(2 + r() * 2).toFixed(1)}px`,
      '--dur': `${(20 + r() * 14).toFixed(1)}s`,
      '--atraso': `${(-r() * 34).toFixed(1)}s`,
      '--balanco': `${(4 + r() * 4).toFixed(1)}s`,
      '--op': (0.3 + r() * 0.35).toFixed(2),
    }) as CSSProperties);
  }, []);
  return (
    <div className="natal-neve" aria-hidden="true">
      {flocos.map((s, i) => <i key={i} style={s} />)}
    </div>
  );
}

/** O pisca-pisca discreto: as lâmpadas pequenas acendendo e apagando devagar, cada uma no seu tempo. Embaixo do cabeçalho
 *  e, mais curto, no alto da gaveta do ☰ (className="na-gaveta"). */
export function PiscaPisca({ className = '', quantas = 70 }: { className?: string; quantas?: number }) {
  return (
    <div className={'natal-pisca' + (className ? ' ' + className : '')} aria-hidden="true">
      {Array.from({ length: quantas }, (_, i) => <i key={i} />)}
    </div>
  );
}

/**
 * O Papai Noel (Vitor, 01/12/2026: "Papai noel, cadê?"): o trenó com as duas renas passando devagar pelo alto da tela de
 * vez em quando, pequeno e em silhueta (só o Papai Noel de vermelho e o nariz da rena da frente). Não pega o clique; com
 * "reduzir movimento" ele fica parado no canto de baixo.
 */
export function TrenoDoPapaiNoel() {
  const rena = (x: number, nariz?: boolean) => (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx="10" cy="18" rx="8" ry="3.6" />
      <path d="M15 16.5 19.5 10l3.6.5-2 2.8-3.4 5.2Z" />
      <path d="M20 10.2 18.8 5.6M20 10.2l1.6-4.6M19.3 7.6l-1.9-1M20.9 7.8l1.9-1.1M2.4 18l-1.6-1" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <path d="M4.5 20.5 1.8 24.5M7 21.2l-.8 4.8M13.5 21.2l2.6 4M16 20.3l4 2.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      {nariz && <circle cx="23.3" cy="10.9" r="1.1" fill="#E0313F" />}
    </g>
  );
  return (
    <div className="natal-treno" aria-hidden="true">
      <svg viewBox="0 0 120 32" fill="currentColor">
        {/* as rédeas, do trenó às renas */}
        <path d="M43 17.5C56 19 68 18 82 16.6M82 16.6c4 .3 8 .2 12-.6" fill="none" stroke="currentColor" strokeWidth=".7" />
        {rena(70)}
        {rena(94, true)}
        {/* o Papai Noel: o gorro, o rosto e o casaco vermelhos; o saco de presentes atrás */}
        <circle cx="13.5" cy="12" r="4.4" />
        <path d="M18 17.5c.6-6 2.6-8.6 5.4-8.6s4.8 2.6 5.4 8.6Z" fill="#C8303D" />
        <circle cx="23.4" cy="6.6" r="2.4" />
        <path d="M20.6 5.6 26.4 5c-.6-2.6-2.4-4-4.4-4.2l-1.6 1.4Z" fill="#C8303D" />
        <circle cx="21.6" cy="1.2" r="1" />
        {/* o trenó e o patim */}
        <path d="M5 22h29.5c4.6 0 7-2.4 8.4-6.4l1.8-5.2h-3.4l-1.4 4c-.8 2.2-2.2 3.2-4.6 3.2H11.6L9.8 12.6H5.4Z" />
        <path d="M2.5 27.5h37c3.2 0 5.2-1.6 6-4.4M10 22v5.5M33 22v5.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    </div>
  );
}
