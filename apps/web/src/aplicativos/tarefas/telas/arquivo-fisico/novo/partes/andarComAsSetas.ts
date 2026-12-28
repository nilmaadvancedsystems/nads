import type { KeyboardEvent } from 'react';

const PASSOS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
/** As setas andam de tábua em tábua (data-celula="linha-coluna", a coluna contada na sala inteira); da última fileira, a seta
    para baixo passa para a estante desenhada embaixo (data-por-tabela), e a para cima volta. O Tab continua na ordem natural. */
export function andarComAsSetas(e: KeyboardEvent<HTMLElement>) {
  // Alt + seta é o voltar do navegador
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const passo = PASSOS[e.key];
  const de = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-celula]') : null;
  if (!passo || !de) return;
  const [linha, coluna] = (de.dataset.celula || '').split('-').map(Number);
  const pagina = e.currentTarget;
  const tabua = (l: number, c: number) => pagina.querySelector<HTMLElement>('[data-celula="' + l + '-' + c + '"]');
  let para = tabua(linha + passo[0], coluna + passo[1]);
  const tabela = para || !passo[0] ? null : de.closest('table');
  if (tabela) para = tabua(passo[0] > 0 ? 0 : tabela.tBodies[0].rows.length - 1, coluna + passo[0] * Number(tabela.dataset.porTabela));
  if (!para) return;
  e.preventDefault();
  para.focus();
}
