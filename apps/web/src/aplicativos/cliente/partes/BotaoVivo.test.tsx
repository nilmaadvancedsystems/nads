// @vitest-environment jsdom
// O botão que responde nele mesmo (29/12/2026): diz "Copiado" só quando deu, não repete o pedido no meio e volta ao que era.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BotaoVivo } from './BotaoVivo';

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('matchMedia', () => ({ matches: true })); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const passar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const status = () => screen.getByRole('status').textContent;

it('mostra que deu, sem repetir o pedido, e depois volta', async () => {
  const fazer = vi.fn(() => new Promise<boolean>(r => setTimeout(() => r(true), 300)));
  render(<BotaoVivo rotulo="Copiar Pix" feito="Copiado" fazer={fazer} />);
  const botao = screen.getByRole('button');
  fireEvent.click(botao); fireEvent.click(botao);
  expect(status()).toBe('');
  await passar(310);
  expect(status()).toBe('Copiado');
  fireEvent.click(botao);
  expect(fazer).toHaveBeenCalledTimes(1);
  await passar(1600);
  expect(status()).toBe('');
  expect(botao.className).toContain('parado');
});

it('não diz que deu quando não deu', async () => {
  render(<BotaoVivo rotulo="Baixar" feito="Baixado" fazer={() => Promise.resolve(false)} />);
  fireEvent.click(screen.getByRole('button'));
  await passar(10);
  expect(status()).toBe('');
  expect(screen.getByRole('button').className).toContain('parado');
});
