// A tela é de celular (até 640px)? Decide entre a tabela e os cartões, que nunca ficam os dois no DOM.
import { useSyncExternalStore } from 'react';

const ESTREITA = '(max-width: 640px)';

const ler = () => typeof window !== 'undefined' && !!window.matchMedia?.(ESTREITA).matches;

function assinar(f: () => void) {
  const m = typeof window !== 'undefined' ? window.matchMedia?.(ESTREITA) : undefined;
  m?.addEventListener('change', f);
  return () => m?.removeEventListener('change', f);
}

export const useTelaEstreita = (): boolean => useSyncExternalStore(assinar, ler, () => false);
