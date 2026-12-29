// Só das páginas de olhar as animações (29/12/2026, versão de exemplo): um quarto da velocidade, no relógio da animação e no da espera.
import { useEffect } from 'react';

export function useDevagar(lento: boolean) {
  useEffect(() => {
    if (!lento) return;
    const st = window.setTimeout;
    window.setTimeout = ((f: () => void, ms?: number) => st(f, (ms ?? 0) * 4)) as typeof window.setTimeout;
    let quadro = 0;
    const frear = () => { document.getAnimations().forEach(a => { if (a.playbackRate === 1) a.playbackRate = .25; }); quadro = requestAnimationFrame(frear); };
    frear();
    return () => { window.setTimeout = st; cancelAnimationFrame(quadro); };
  }, [lento]);
}
