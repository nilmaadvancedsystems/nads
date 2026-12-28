// @vitest-environment jsdom
// Desfazer a REINF de um mês antigo: os meses seguintes também voltam a pendente, então pede confirmação antes (28/12/2026).
import { tarefas as t } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarReinfMemoria, type RepoReinf } from '../../../dados/reinf';

let repo: RepoReinf;
let competencia = '2026-09';
const execucoes = { carregada: true, execucoes: [] };
vi.mock('../../../dados/repo', () => ({ useReinfDoFiscal: () => repo, useRepo: () => ({ gravar: vi.fn() }), useExecucoes: () => execucoes }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana', admin: false, departamento: 'fiscal' } }) }));
vi.mock('../../dp/useClientesDoDp', () => ({ useClientesDoDp: () => ({ clientes: [{ codigo: 10, nomeNaTela: 'EMPRESA EXEMPLO', responsavel: 'BIA' }] }) }));
const confirmar = vi.fn();
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso: vi.fn(), confirmar }) }));

const abrir = async () => {
  vi.resetModules();
  const { useAcoesDaReinf } = await import('./useAcoesDaReinf');
  for (const c of ['2026-09', '2026-10', '2026-11']) await repo.mudar(10, e => t.transmitirReinf(e, c, 'Ana', new Date()));
  return renderHook(() => useAcoesDaReinf(competencia)).result;
};

beforeEach(() => { repo = criarReinfMemoria(); competencia = '2026-09'; confirmar.mockReset(); localStorage.clear(); });
afterEach(cleanup);

it('pede confirmação com os meses seguintes; recusando, nada muda', async () => {
  confirmar.mockResolvedValue(false);
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(confirmar).toHaveBeenCalledTimes(1);
  expect(confirmar.mock.calls[0][1]).toContain('10/2026, 11/2026');
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-11');
});

it('confirmando, desfaz', async () => {
  confirmar.mockResolvedValue(true);
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-08');
});

it('no último mês transmitido não pergunta', async () => {
  competencia = '2026-11';
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(confirmar).not.toHaveBeenCalled();
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-10');
});
