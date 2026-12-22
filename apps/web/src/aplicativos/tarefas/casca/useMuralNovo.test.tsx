// @vitest-environment jsdom
// O mural só conta como lido na tela que o mostra (22/12/2026: "Só ao abrir o Início").
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useMuralLido } from './useMuralNovo';

vi.mock('./operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana' } }) }));
vi.mock('../dados/repo', () => ({ useAvisos: () => ({}) }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso: () => {} }) }));

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });

const lidos = () => localStorage.getItem('nads-mural-lidos:Ana');

it('quem só conta (null) não marca nada como lido', () => {
  renderHook(() => useMuralLido(null));
  expect(lidos()).toBeNull();
});

it('na tela do mural, marca; ao sair dela, o aviso novo continua não lido', () => {
  const { rerender } = renderHook(({ ids }: { ids: string[] | null }) => useMuralLido(ids), { initialProps: { ids: ['a'] as string[] | null } });
  expect(lidos()).toBe('["a"]');
  rerender({ ids: null });
  expect(lidos()).toBe('["a"]');
  rerender({ ids: ['a', 'b'] });
  expect(lidos()).toBe('["a","b"]');
});
