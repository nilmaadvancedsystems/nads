// @vitest-environment jsdom
// Desfazer a REINF de um mês antigo: os meses seguintes também voltam a pendente, então pede confirmação antes (28/12/2026).
// No DP, a marca dos meses seguintes também sai (30/12/2026).
import { tarefas as t } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarReinfMemoria, type RepoReinf } from '../../../dados/reinf';

let repo: RepoReinf;
let competencia = '2026-09';
const execucoes = { carregada: true, execucoes: [] };
/** o DP de cada mês; o que não está aqui ainda não chegou do banco */
const doDp = new Map<string, t.Execucao[]>();
const ouvintes = new Set<() => void>();
const gravar = vi.fn();
const tarefas = {
  gravar, execucoes: (c: string) => doDp.get(c) || [], carregada: (c: string) => doDp.has(c),
  assinar: (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
};
const transmitidaNoDp = (c: string, empresa = 'EMPRESA EXEMPLO') => t.reinfPeloFiscal(t.execucaoNova(empresa, 10, c, 'dp'), 'Ana', '', new Date()).execucao;
const desmarcados = () => gravar.mock.calls.map(([ex]) => (ex as t.Execucao)).filter(ex => !t.reinfTransmitida(ex)).map(ex => ex.competencia).sort();
vi.mock('../../../dados/repo', () => ({ useReinfDoFiscal: () => repo, useRepo: () => tarefas, useExecucoes: () => execucoes }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana', admin: false, departamento: 'fiscal' } }) }));
vi.mock('../../dp/useClientesDoDp', () => ({ useClientesDoDp: () => ({ clientes: [{ codigo: 10, nomeNaTela: 'EMPRESA EXEMPLO', responsavel: 'BIA' }] }) }));
const modal = vi.fn();
const aviso = vi.fn();
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso, modal }) }));

const abrir = async () => {
  vi.resetModules();
  const { useAcoesDaReinf } = await import('./useAcoesDaReinf');
  for (const c of ['2026-09', '2026-10', '2026-11']) await repo.mudar(10, e => t.transmitirReinf(e, c, 'Ana', new Date()));
  return renderHook(() => useAcoesDaReinf(competencia)).result;
};

beforeEach(() => { repo = criarReinfMemoria(); competencia = '2026-09'; modal.mockReset(); aviso.mockReset(); gravar.mockReset(); ouvintes.clear(); doDp.clear(); for (const c of ['2026-10', '2026-11']) doDp.set(c, [transmitidaNoDp(c)]); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('pede confirmação com os meses seguintes; recusando, nada muda', async () => {
  modal.mockResolvedValue(false);
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(modal).toHaveBeenCalledTimes(1);
  expect(modal.mock.calls[0][0].texto).toContain('10/2026, 11/2026');
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-11');
});

it('confirmando, desfaz', async () => {
  modal.mockResolvedValue(true);
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-08');
});

it('no DP, a marca dos meses seguintes também sai, mesmo com outro nome naquele mês', async () => {
  doDp.set('2026-11', [transmitidaNoDp('2026-11', 'EMPRESA EXEMPLO ANTIGA')]);
  modal.mockResolvedValue(true);
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(desmarcados()).toEqual(['2026-10', '2026-11']);
  expect(aviso).not.toHaveBeenCalled();
});

it('um colega transmitiu mais um mês com a pergunta aberta: o DP dele também', async () => {
  doDp.set('2026-12', [transmitidaNoDp('2026-12')]);
  modal.mockImplementation(async () => { await repo.mudar(10, e => t.transmitirReinf(e, '2026-12', 'Bia', new Date())); return true; });
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(desmarcados()).toEqual(['2026-10', '2026-11', '2026-12']);
});

it('o mês que ainda não chegou é esperado; o que não chega não é gravado, e o aviso diz qual', async () => {
  doDp.clear();
  modal.mockResolvedValue(true);
  const r = await abrir();
  vi.useFakeTimers();
  let feito!: Promise<void>;
  await act(async () => { feito = r.current.desfazer(10); await vi.advanceTimersByTimeAsync(1000); });
  expect(r.current.gravando.has(10)).toBe(true);
  // chegou primeiro a cópia velha, sem a marca, e depois a do banco
  await act(async () => { doDp.set('2026-10', []); ouvintes.forEach(f => f()); await vi.advanceTimersByTimeAsync(500); });
  await act(async () => { doDp.set('2026-10', [transmitidaNoDp('2026-10')]); ouvintes.forEach(f => f()); await vi.advanceTimersByTimeAsync(10000); await feito; });
  expect(desmarcados()).toEqual(['2026-10']);
  expect(aviso).toHaveBeenCalledTimes(1);
  expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ tom: 'erro', texto: expect.stringContaining('o DP de 11/2026 não carregou') }));
  expect(ouvintes.size).toBe(0);
  expect(r.current.gravando.size).toBe(0);
});

it('no último mês transmitido não pergunta', async () => {
  competencia = '2026-11';
  const r = await abrir();
  await act(() => r.current.desfazer(10));
  expect(modal).not.toHaveBeenCalled();
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-10');
});
