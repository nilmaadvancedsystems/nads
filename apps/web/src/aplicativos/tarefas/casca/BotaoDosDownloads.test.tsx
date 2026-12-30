// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BotaoDosDownloads } from './BotaoDosDownloads';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('no navegador e no aplicativo antigo, não aparece', () => {
  expect(render(<BotaoDosDownloads />).container.innerHTML).toBe('');
  vi.stubGlobal('nadszapApp', { topo: vi.fn() });
  expect(render(<BotaoDosDownloads />).container.innerHTML).toBe('');
});

it('aparece com o primeiro download, mostra o andamento e abre a lista', () => {
  let r = { baixando: 0, andamento: -1, tem: 0 }, avisar = () => {};
  const abrirDownloads = vi.fn();
  vi.stubGlobal('nadszapApp', { downloads: () => r, aoMudarDownloads: (f: () => void) => { avisar = f; }, abrirDownloads });
  render(<BotaoDosDownloads />);
  expect(screen.queryByRole('button')).toBeNull();
  act(() => { r = { baixando: 2, andamento: 0.456, tem: 2 }; avisar(); });
  fireEvent.click(screen.getByRole('button', { name: 'Baixando 2 arquivos, 46%' }));
  expect(abrirDownloads).toHaveBeenCalledTimes(1);
  act(() => { r = { baixando: 1, andamento: 2, tem: 2 }; avisar(); });
  screen.getByRole('button', { name: 'Baixando 1 arquivo' });
  act(() => { r = { baixando: 0, andamento: -1, tem: 2 }; avisar(); });
  expect(screen.getByRole('button', { name: 'Downloads' }).querySelector('.botao-downloads-barra')).toBeNull();
});
