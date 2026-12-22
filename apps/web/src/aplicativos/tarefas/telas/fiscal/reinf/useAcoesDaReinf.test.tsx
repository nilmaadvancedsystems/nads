// @vitest-environment jsdom
// As ações da REINF com o andamento no banco (22/12/2026): o DP só é marcado depois de gravar, o clique em dobro não grava duas
// vezes, o erro avisa, e o que estava no navegador sobe uma vez.
import { tarefas as t } from '@nads/core';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarReinfMemoria, type RepoReinf } from '../../../dados/reinf';

let repo: RepoReinf;
let operador = { nome: 'Heverton', admin: false, departamento: 'fiscal' };
const gravarNoDp = vi.fn();
const execucoes = { carregada: true, execucoes: [] };
vi.mock('../../../dados/repo', () => ({ useReinfDoFiscal: () => repo, useRepo: () => ({ gravar: gravarNoDp }), useExecucoes: () => execucoes }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador }) }));
vi.mock('../../dp/useClientesDoDp', () => ({ useClientesDoDp: () => ({ clientes: [{ codigo: 10, nomeNaTela: 'DORNAS HAVANA LTDA', responsavel: 'FABIANA' }] }) }));
const aviso = vi.fn();
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso }) }));

const abrir = async () => {
  // cada teste é uma abertura nova do nads (a tentativa de levar vale por abertura)
  vi.resetModules();
  const { useAcoesDaReinf } = await import('./useAcoesDaReinf');
  return renderHook(() => useAcoesDaReinf('2026-11')).result;
};

beforeEach(() => { repo = criarReinfMemoria(); operador = { nome: 'Heverton', admin: false, departamento: 'fiscal' }; gravarNoDp.mockClear(); aviso.mockClear(); localStorage.clear(); });
afterEach(cleanup);

it('transmitir grava, marca no DP e avisa', async () => {
  const r = await abrir();
  await act(() => r.current.transmitirSeries(10, ['2000', 'mit']));
  expect(t.seriesDaReinf(repo.andamento().estados[10], '2026-11')).toEqual(['2000', 'mit']);
  expect(gravarNoDp).toHaveBeenCalledTimes(1);
  expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ tom: 'ok', titulo: 'REINF transmitida · 2000 · MIT' }));
});

it('o banco recusou: avisa e não marca no DP', async () => {
  repo = { ...repo, mudar: () => Promise.reject(new Error('permission-denied')) };
  const r = await abrir();
  await act(() => r.current.transmitirSeries(10, ['2000']));
  expect(gravarNoDp).not.toHaveBeenCalled();
  expect(aviso).toHaveBeenCalledTimes(1);
  expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ tom: 'erro', titulo: 'A REINF não foi salva' }));
  expect(r.current.gravando.size).toBe(0);
});

it('o segundo clique enquanto grava não vale', async () => {
  const mudar = vi.spyOn(repo, 'mudar');
  const r = await abrir();
  await act(async () => { await Promise.all([r.current.retificar(10), r.current.retificar(10)]); });
  expect(mudar).toHaveBeenCalledTimes(1);
  expect(repo.andamento().estados[10].retificadas).toEqual(['2026-11']);
});

it('um colega já fez o mesmo: a retificada não é tirada e as séries dele ficam', async () => {
  const r = await abrir();
  const daTela = r.current;
  await act(async () => {
    await repo.mudar(10, e => t.alternarRetificada(t.transmitirSeriesReinf(e, '2026-11', ['4000'], 'Ana', new Date()), '2026-11', 'Ana', new Date()));
    // a tela ainda era a de antes
    await daTela.retificar(10);
    await daTela.transmitirSeries(10, ['2000']);
  });
  const e = repo.andamento().estados[10];
  expect(e.retificadas).toEqual(['2026-11']);
  expect(t.seriesDaReinf(e, '2026-11')).toEqual(['2000', '4000']);
});

const ANTIGO = JSON.stringify({ 10: { codigo: 10, transmitidoAte: '2026-10', retificadas: [] } });

it('o que estava no navegador sobe uma vez e fica uma cópia', async () => {
  repo = { ...repo, exemplos: false };
  localStorage.setItem('nads-reinf', ANTIGO);
  await abrir();
  await waitFor(() => expect(localStorage.getItem('nads-reinf')).toBeNull());
  expect(localStorage.getItem('nads-reinf-levado')).toBe(ANTIGO);
  expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-10');
});

it('não deu para levar (ou o modo desenvolvedor): o navegador fica como estava', async () => {
  localStorage.setItem('nads-reinf', ANTIGO);
  repo = { ...repo, exemplos: false, levarDoNavegador: () => Promise.reject(new Error('sem rede')) };
  await abrir();
  await waitFor(() => expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ tom: 'erro' })));
  expect(localStorage.getItem('nads-reinf')).toBe(ANTIGO);
  cleanup();
  repo = { ...repo, levarDoNavegador: () => Promise.resolve(null) };
  await abrir();
  await act(async () => { await Promise.resolve(); });
  expect(localStorage.getItem('nads-reinf')).toBe(ANTIGO);
});

it('nos exemplos, e para quem não grava a REINF, nada sai do navegador', async () => {
  localStorage.setItem('nads-reinf', ANTIGO);
  const levar = vi.spyOn(repo, 'levarDoNavegador');
  await abrir();
  cleanup();
  operador = { nome: 'Fabiana', admin: false, departamento: 'dp' };
  const levarDoBanco = vi.fn();
  repo = { ...repo, exemplos: false, levarDoNavegador: levarDoBanco };
  await abrir();
  expect(levar).not.toHaveBeenCalled();
  expect(levarDoBanco).not.toHaveBeenCalled();
  expect(localStorage.getItem('nads-reinf')).toBe(ANTIGO);
});
