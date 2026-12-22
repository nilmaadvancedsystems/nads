// @vitest-environment jsdom
// O mural só conta como lido na tela que o mostra (22/12/2026: "Só ao abrir o Início").
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useMuralLido, useMuralNovo } from './useMuralNovo';

const { aviso, mural } = vi.hoisted(() => ({ aviso: vi.fn(), mural: { avisos: [] as object[] } }));
vi.mock('./operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana', departamento: 'fiscal', admin: true } }) }));
vi.mock('../dados/repo', () => ({ useAvisos: () => ({ lista: () => ({ carregados: true, avisos: mural.avisos }) }), useTarefasDelegadas: () => ({ eu: () => ({ uid: 'ana', nome: 'Ana' }) }) }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso }) }));

beforeEach(() => { localStorage.clear(); mural.avisos = []; aviso.mockClear(); });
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

it('só avisa e conta o que vale hoje e é para a pessoa, também para o admin (22/12/2026)', () => {
  const { result, rerender } = renderHook(() => useMuralNovo());
  const base = { texto: 'x', por: 'Direção', em: '2026-12-22T12:00:00.000Z' };
  mural.avisos = [
    { ...base, id: 'dp', para: { tipo: 'setor', setores: ['dp'] } }, { ...base, id: 'velho', ate: '2020-01-01' },
    { ...base, id: 'meu', porUid: 'ana' },
  ];
  rerender();
  expect(result.current.naoLidos).toBe(0);
  expect(aviso).not.toHaveBeenCalled();
  mural.avisos = [...mural.avisos, { ...base, id: 'fiscal', para: { tipo: 'setor', setores: ['fiscal'] } }];
  rerender();
  expect(result.current.naoLidos).toBe(1);
  expect(aviso).toHaveBeenCalledTimes(1);
});
