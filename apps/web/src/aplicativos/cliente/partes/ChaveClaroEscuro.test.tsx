// @vitest-environment jsdom
// A chave do claro e escuro (29/12/2026): o tema troca com ou sem o círculo, e a marca do movimento não fica presa na página.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChaveClaroEscuro } from './ChaveClaroEscuro';

const pedirMenosMovimento = (sim: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: sim }));
const comTroca = (f: unknown) => { Object.defineProperty(document, 'startViewTransition', { value: f, configurable: true }); };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); Reflect.deleteProperty(document, 'startViewTransition'); });

it.each([['terminou', () => Promise.resolve()], ['foi pulado', () => Promise.reject(new Error('pulou'))]])('o círculo %s: troca uma vez e limpa a marca', async (_, fim) => {
  pedirMenosMovimento(false);
  const mudar = vi.fn();
  comTroca((f: () => void) => { f(); return { ready: fim(), finished: fim() }; });
  render(<ChaveClaroEscuro escuro={false} mudar={mudar} />);
  fireEvent.click(screen.getByRole('switch'));
  expect(mudar.mock.calls).toEqual([[true]]);
  expect(document.documentElement.classList.contains('abrindo-tema')).toBe(true);
  await new Promise(pronto => setTimeout(pronto, 0));
  expect(document.documentElement.classList.contains('abrindo-tema')).toBe(false);
});

it('quem pediu menos movimento, ou navegador sem o círculo: troca na hora', () => {
  const mudar = vi.fn();
  const troca = vi.fn();
  render(<ChaveClaroEscuro escuro mudar={mudar} />);
  pedirMenosMovimento(true); comTroca(troca);
  fireEvent.click(screen.getByRole('switch'));
  pedirMenosMovimento(false); Reflect.deleteProperty(document, 'startViewTransition');
  fireEvent.click(screen.getByRole('switch'));
  expect(mudar.mock.calls).toEqual([[false], [false]]);
  expect(troca).not.toHaveBeenCalled();
});
