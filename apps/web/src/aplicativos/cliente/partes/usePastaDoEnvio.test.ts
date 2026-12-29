// @vitest-environment jsdom
// A pasta do envio (29/12/2026): cada folha entra na sua vez, no fim a caixa volta a ser o convite, e quem pediu menos
// movimento não espera nada.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { usePastaDoEnvio } from './usePastaDoEnvio';

const movimento = (menos: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: menos }));
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const passar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

it('dois arquivos: chegam, entram um por vez, a pasta guarda e a caixa volta', async () => {
  movimento(false);
  const { result } = renderHook(() => usePastaDoEnvio());
  act(() => { void (async () => { const p = result.current; void p.chegar(['a.pdf', 'b.xml'], { x: 5, y: 6 }); await p.entrar(); await p.entrar(); await p.guardar(); })(); });
  expect(result.current.cena).toMatchObject({ fase: 'chegando', dentro: 0, de: { x: 5, y: 6 } });
  await passar(100);
  expect(result.current.cena).toMatchObject({ fase: 'indo', dentro: 0 });
  await passar(600);
  expect(result.current.cena).toMatchObject({ fase: 'indo', dentro: 1 });
  await passar(300);
  expect(result.current.cena).toMatchObject({ fase: 'indo', dentro: 2 });
  await passar(600);
  expect(result.current.cena?.fase).toBe('guardou');
  await passar(2500);
  expect(result.current.cena).toBeNull();
});

it('não foi: avisa na folha que faltou e a caixa volta', async () => {
  movimento(false);
  const { result } = renderHook(() => usePastaDoEnvio());
  act(() => { void (async () => { const p = result.current; void p.chegar(['a.pdf']); await p.falhar(); })(); });
  await passar(700);
  expect(result.current.cena).toMatchObject({ fase: 'falhou', dentro: 0 });
  await passar(2000);
  expect(result.current.cena).toBeNull();
});

it('menos movimento: sem cena e sem espera', async () => {
  movimento(true);
  const { result } = renderHook(() => usePastaDoEnvio());
  await act(async () => { const p = result.current; await p.chegar(['a.pdf']); await p.entrar(); await p.guardar(); });
  expect(result.current.cena).toBeNull();
});
