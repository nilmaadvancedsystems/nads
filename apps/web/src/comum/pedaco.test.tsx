// O pedaço adiantado (22/12/2026): a tela que já chegou abre sem o esqueleto, e a que não veio é pedida de novo ao abrir.
// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adiantarPedacos, estaAdiantando, NaEspera, pedaco } from './pedaco';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function Campo({ rotulo }: { rotulo: string }) {
  const [n, setN] = useState(0);
  return <button type="button" onClick={() => setN(x => x + 1)}>{rotulo} {n}</button>;
}
let raiz: Root, casa: HTMLElement;
beforeEach(() => { casa = document.body.appendChild(document.createElement('div')); raiz = createRoot(casa); });
afterEach(async () => { await act(async () => raiz.unmount()); casa.remove(); });

describe('pedaco', () => {
  it('adiantada: baixa uma vez só e abre na hora, sem o esqueleto', async () => {
    const baixar = vi.fn(async () => ({ Campo }));
    const Tela = pedaco(baixar, 'Campo');
    await adiantarPedacos(<div><Tela rotulo="oi" /></div>);
    act(() => raiz.render(<NaEspera><Tela rotulo="oi" /></NaEspera>));
    expect(casa.textContent).toBe('oi 0');
    expect(baixar).toHaveBeenCalledTimes(1);
  });

  it('sem adiantar: abre pelo caminho de sempre, e o que está na tela não se perde quando ela redesenha', async () => {
    const Tela = pedaco(async () => ({ Campo }), 'Campo');
    await act(async () => raiz.render(<NaEspera><Tela rotulo="a" /></NaEspera>));
    act(() => casa.querySelector('button')!.click());
    await act(async () => raiz.render(<NaEspera><Tela rotulo="b" /></NaEspera>));
    expect(casa.textContent).toBe('b 1');
  });

  it('não deu para adiantar: não quebra nada e a tela pede de novo ao abrir', async () => {
    let falha = true;
    const visto: boolean[] = [];
    const Tela = pedaco(async () => { visto.push(estaAdiantando()); if (falha) throw new Error('Failed to fetch dynamically imported module'); return { Campo }; }, 'Campo');
    await adiantarPedacos(<Tela rotulo="x" />);
    expect(estaAdiantando()).toBe(false);
    falha = false;
    await act(async () => raiz.render(<NaEspera><Tela rotulo="x" /></NaEspera>));
    expect(casa.textContent).toBe('x 0');
    expect(visto).toEqual([true, false]);
  });

  it('a tela com pedaços dentro baixa também o da página', async () => {
    const dentro = vi.fn(async () => ({ Campo }));
    const Dentro = pedaco(dentro, 'Campo');
    function Fora({ rotulo }: { rotulo: string }) { return <Dentro rotulo={rotulo} />; }
    Fora.dentro = (p: { rotulo: string }) => <Dentro rotulo={p.rotulo} />;
    const Tela = pedaco(async () => ({ Fora }), 'Fora');
    await adiantarPedacos(<Tela rotulo="x" />);
    expect(dentro).toHaveBeenCalledTimes(1);
  });
});
