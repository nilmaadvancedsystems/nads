// @vitest-environment jsdom
// A base de conhecimento da IA que não foi lida não pode ser gravada por cima (apagava os itens aprovados).
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BaseDaIa } from './BaseDaIa';
import { useBaseDaIa } from './useBaseDaIa';

const falso = vi.hoisted(() => ({ repo: { saber: vi.fn(), gravarSaber: vi.fn(() => Promise.resolve()) }, operador: { operador: { nome: 'Admin Teste', admin: true } }, retorno: { toast: vi.fn(), modal: vi.fn() } }));
vi.mock('../../../robos/dados/repo', () => ({ conversasDoWhatsapp: () => falso.repo }));
vi.mock('../../casca/operador', () => ({ useOperador: () => falso.operador }));
vi.mock('@nads/ui', async original => ({ ...await original<typeof import('@nads/ui')>(), useRetorno: () => falso.retorno }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const item = { id: 'a', pergunta: 'Qual o horário?', resposta: 'Das 8h às 18h.', setor: '' as const, aprovado: true, por: 'Admin Teste', em: '2026-12-01T12:00:00.000Z' };

it('a leitura falhou: mostra o erro sem deixar mexer, e o Tentar de novo lê', async () => {
  falso.repo.saber.mockRejectedValueOnce(new Error('sem internet')).mockResolvedValueOnce([item]);
  render(<BaseDaIa />);
  expect((await screen.findByRole('alert')).textContent).toBe('Não li a base: sem internet');
  expect(screen.queryByText('Novo item')).toBeNull();
  fireEvent.click(screen.getByText('Tentar de novo'));
  expect(await screen.findByText('Qual o horário?')).toBeTruthy();
  expect(screen.getByText('Novo item')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('sem a base lida, guardar não grava nada', async () => {
  falso.repo.saber.mockRejectedValueOnce(new Error('sem internet'));
  const { result } = renderHook(() => useBaseDaIa());
  await act(async () => { await Promise.resolve(); });
  expect(result.current.itens).toBeNull();
  let ok = true;
  await act(async () => { ok = await result.current.guardar(item); });
  expect(ok).toBe(false);
  expect(falso.repo.gravarSaber).not.toHaveBeenCalled();
});
