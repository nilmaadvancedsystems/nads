// @vitest-environment jsdom
// O Pausar do robô do PC: sem sinal há tempo não diz "Rodando"; comando sem resposta avisa.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PausarRoboDoPc, semSinalDesde, SEM_SINAL_MS } from './PausarRoboDoPc';

let em = '';
vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(async () => ({})), collection: vi.fn(), doc: vi.fn(), Timestamp: { fromMillis: (n: number) => n },
  onSnapshot: (_r: unknown, chegou: (s: unknown) => void) => { chegou({ data: () => ({ maquinas: { pc1: { pausado: false, em } } }) }); return () => {}; },
}));
vi.mock('../../tarefas/dados/entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => ({ uid: 'u', email: 'a@b.com' }) }));
vi.mock('../../tarefas/dados/notasDoFiscal.firestore', () => ({ roboDePcDoUsuario: () => ({ maquina: 'pc1' }) }));

const AGORA = new Date(2026, 11, 22, 15, 0).getTime();
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(AGORA); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('o sinal velho', () => {
  expect(semSinalDesde('', AGORA)).toBe('');
  expect(semSinalDesde(new Date(AGORA - SEM_SINAL_MS).toISOString(), AGORA)).toBe('');
  expect(semSinalDesde(new Date(2026, 11, 22, 9, 5).toISOString(), AGORA)).toBe('Sem sinal desde 09:05');
  expect(semSinalDesde(new Date(2026, 11, 21, 18, 0).toISOString(), AGORA)).toBe('Sem sinal desde 21/12 18:00');
});

it('em dia diz Rodando e, depois de um tempo sem ponto, diz desde quando', () => {
  em = new Date(AGORA).toISOString();
  render(<PausarRoboDoPc />);
  expect(screen.queryByText('Rodando')).not.toBeNull();
  act(() => { vi.advanceTimersByTime(SEM_SINAL_MS + 60_000); });
  expect(screen.queryByText('Sem sinal desde 15:00')).not.toBeNull();
});

it('o Pausar sem resposta em 20 s avisa', async () => {
  em = new Date(AGORA).toISOString();
  render(<PausarRoboDoPc />);
  await act(async () => { fireEvent.click(screen.getByRole('button')); });
  await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
  expect(screen.getByRole('alert').textContent).toContain('não respondeu');
});
