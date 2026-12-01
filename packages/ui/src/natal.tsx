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

/** A neve caindo de leve, por cima da tela e sem pegar os cliques (some com "reduzir movimento"). */
export function NeveDeNatal() {
  const flocos = useMemo(() => {
    const r = sorteio(1225);
    return Array.from({ length: 38 }, () => ({
      '--x': `${(r() * 100).toFixed(2)}vw`,
      '--tam': `${(2.5 + r() * 4.5).toFixed(1)}px`,
      '--dur': `${(11 + r() * 13).toFixed(1)}s`,
      '--atraso': `${(-r() * 24).toFixed(1)}s`,
      '--balanco': `${(3 + r() * 4).toFixed(1)}s`,
      '--op': (0.35 + r() * 0.45).toFixed(2),
    }) as CSSProperties);
  }, []);
  return (
    <div className="natal-neve" aria-hidden="true">
      {flocos.map((s, i) => <i key={i} style={s} />)}
    </div>
  );
}

/** O pisca-pisca pendurado embaixo do cabeçalho: as lâmpadas coloridas acendendo em duas levas. */
export function PiscaPisca() {
  return (
    <div className="natal-pisca" aria-hidden="true">
      {Array.from({ length: 90 }, (_, i) => <i key={i} />)}
    </div>
  );
}
