// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AtualizarOAplicativo } from './AtualizarOAplicativo';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('no navegador e no aplicativo antigo, não aparece', () => {
  expect(render(<AtualizarOAplicativo />).container.innerHTML).toBe('');
  vi.stubGlobal('nadszapApp', { topo: vi.fn() });
  expect(render(<AtualizarOAplicativo />).container.innerHTML).toBe('');
});

it('aparece quando a versão nova termina de baixar, e o clique atualiza uma vez só', () => {
  let versao = '', avisar = () => {};
  const atualizar = vi.fn();
  vi.stubGlobal('nadszapApp', { versaoNova: () => versao, aoMudarVersao: (f: () => void) => { avisar = f; }, atualizar });
  render(<AtualizarOAplicativo />);
  expect(screen.queryByRole('button')).toBeNull();
  act(() => { versao = '9.9.9'; avisar(); });
  const b = screen.getByRole('button', { name: 'Atualizar' });
  expect(b.title).toContain('9.9.9');
  fireEvent.click(b); fireEvent.click(b);
  expect(atualizar).toHaveBeenCalledTimes(1);
  expect(b.textContent).toBe('Atualizando…');
});
