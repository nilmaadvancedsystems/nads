// @vitest-environment jsdom
// O Relatório do Fiscal não grava por cima do que não leu (30/12/2026): o quadro de retificação antes de a folha chegar e as
// linhas quando a leitura falhou.
import type { tarefas as t } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarControleTributosMemoria, type ControleDoMes, type RepoControleTributos } from '../../../dados/controleTributos';

let mes: ControleDoMes;
let repo: RepoControleTributos;
const toast = vi.fn();
const linhas = [{ codigo: 10, nome: 'EMPRESA FICTICIA LTDA', regime: 'Simples' }];
vi.mock('../../../dados/repo', () => ({ useControleTributos: () => repo }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Fiscal', admin: false, departamento: 'fiscal' } }) }));
vi.mock('../../../casca/navegacao', () => ({ competenciasDaTela: () => ['2026-11'] }));
vi.mock('../../cadastro/escolher/useListaDoCadastro', () => ({ useListaDoCadastro: () => ({ linhas, carregando: false }) }));
vi.mock('../../dp/imprimirHtml', () => ({ imprimirHtml: vi.fn() }));
vi.mock('./usePorPagina', () => ({ usePorPagina: () => ({ porPagina: 0, porPaginaOpcoes: [], escolher: vi.fn() }) }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast }), logoNilmaParaImprimir: () => '' }));

const { useRelatorioGeral } = await import('./useRelatorioGeral');
const abrir = () => renderHook(() => useRelatorioGeral('sn'), { wrapper: ({ children }) => <MemoryRouter>{children}</MemoryRouter> }).result;
const ret: t.RetificacaoDoControle = { codigo: 10, referencia: '08/2026', valores: {}, marcas: {}, entregue: '' };

beforeEach(() => {
  toast.mockClear();
  mes = { carregada: true, linhas: new Map(), folhas: new Map() };
  repo = { ...criarControleTributosMemoria(), doMes: () => mes, salvarFolha: vi.fn(async () => undefined), salvarLinha: vi.fn(async () => undefined) };
});
afterEach(cleanup);

it('sem a folha lida, o quadro avisa e não grava; com ela, grava junto do que já havia', async () => {
  const r = abrir();
  expect(r.current.carregando).toBe(false);
  let entrou = true;
  await act(async () => { entrou = r.current.retificacao.adicionar('10', '07/2026'); });
  expect(entrou).toBe(false);
  expect(repo.salvarFolha).not.toHaveBeenCalled();
  expect(toast).toHaveBeenCalledTimes(1);

  mes = { ...mes, folhas: new Map([['sn', { observacoes: [], retificacoes: [ret] }]]) };
  const r2 = abrir();
  await act(async () => { entrou = r2.current.retificacao.adicionar('10', '07/2026'); });
  expect(entrou).toBe(true);
  expect(vi.mocked(repo.salvarFolha).mock.calls[0][2].retificacoes.map(x => x.referencia)).toEqual(['08/2026', '07/2026']);
});

it('com a leitura das linhas em erro, o valor não é gravado e o campo volta', async () => {
  mes = { ...mes, falhou: true };
  const r = abrir();
  let valeu: void | boolean = undefined;
  await act(async () => { valeu = r.current.mudarValor(10, 'das', '100,00'); });
  expect(valeu).toBe(false);
  expect(repo.salvarLinha).not.toHaveBeenCalled();
  expect(toast).toHaveBeenCalledTimes(1);
});

it('nos exemplos, o quadro já nasce lido', async () => {
  repo = criarControleTributosMemoria();
  const r = abrir();
  await act(async () => { r.current.retificacao.adicionar('10', '07/2026'); });
  expect(repo.doMes('2026-11').folhas.get('sn')?.retificacoes).toHaveLength(1);
});
