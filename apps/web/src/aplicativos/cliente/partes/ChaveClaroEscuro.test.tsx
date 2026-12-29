// @vitest-environment jsdom
// A chave do claro e escuro (29/12/2026): o tema troca uma vez só, no escuro do eclipse, e não se perde se a tela fechar antes.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ChaveClaroEscuro } from './ChaveClaroEscuro';

const pedirMenosMovimento = (sim: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: sim }));
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('troca no meio do eclipse, uma vez, mesmo com dois toques', () => {
  pedirMenosMovimento(false);
  const mudar = vi.fn();
  render(<ChaveClaroEscuro escuro={false} mudar={mudar} />);
  const chave = screen.getByRole('switch');
  fireEvent.click(chave); fireEvent.click(chave);
  expect(chave.getAttribute('aria-checked')).toBe('true');
  expect(document.querySelector('.eclipse-ceu.vai')).not.toBeNull();
  act(() => { vi.advanceTimersByTime(900); });
  expect(mudar).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(3000); });
  expect(mudar.mock.calls).toEqual([[true]]);
  expect(document.querySelector('.eclipse-ceu')).toBeNull();
  expect(document.documentElement.classList.contains('troca-seca')).toBe(false);
});

it('a tela fechou no meio: a troca pedida vale', () => {
  pedirMenosMovimento(false);
  const mudar = vi.fn();
  const { unmount } = render(<ChaveClaroEscuro escuro mudar={mudar} />);
  fireEvent.click(screen.getByRole('switch'));
  unmount();
  expect(mudar.mock.calls).toEqual([[false]]);
  vi.advanceTimersByTime(3000);
  expect(mudar).toHaveBeenCalledTimes(1);
});

it('quem pediu menos movimento troca na hora, sem eclipse', () => {
  pedirMenosMovimento(true);
  const mudar = vi.fn();
  render(<ChaveClaroEscuro escuro={false} mudar={mudar} />);
  fireEvent.click(screen.getByRole('switch'));
  expect(mudar.mock.calls).toEqual([[true]]);
  expect(document.querySelector('.eclipse-ceu')).toBeNull();
});
