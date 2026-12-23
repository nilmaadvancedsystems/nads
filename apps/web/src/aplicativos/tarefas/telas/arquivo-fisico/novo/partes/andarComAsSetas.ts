import type { KeyboardEvent } from 'react';

const PASSOS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
/** As setas andam de tábua em tábua (data-celula="linha-coluna"); o Tab continua na ordem natural. */
export function andarComAsSetas(e: KeyboardEvent<HTMLElement>) {
  // Alt + seta é o voltar do navegador
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const passo = PASSOS[e.key];
  const de = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-celula]') : null;
  if (!passo || !de) return;
  const [linha, coluna] = (de.dataset.celula || '').split('-').map(Number);
  const para = e.currentTarget.querySelector<HTMLElement>('[data-celula="' + (linha + passo[0]) + '-' + (coluna + passo[1]) + '"]');
  if (!para) return;
  e.preventDefault();
  para.focus();
}
