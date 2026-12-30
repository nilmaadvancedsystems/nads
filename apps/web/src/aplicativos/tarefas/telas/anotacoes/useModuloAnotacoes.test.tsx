// @vitest-environment jsdom
// A anotação que o banco recusou (22/12/2026): continua na fila, volta como a pessoa a deixou e é tentada de novo.
import { anotacoes as an } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RepoAnotacoes } from '../../dados/anotacoes';
import { janelaDasAnotacoes } from './estadoDaJanela';
import { ESPERA_PARA_SALVAR, useModuloAnotacoes } from './useModuloAnotacoes';

const pagina = (id: string, titulo: string, atualizadoEm: string): an.PaginaDeRascunho => ({ id, titulo, criadoEm: atualizadoEm, atualizadoEm, blocos: [an.novoBloco()] });
const doComeco = { carregadas: true, erro: '', lista: [pagina('a', 'A', '2026-12-02T00:00:00.000Z'), pagina('b', 'B', '2026-12-01T00:00:00.000Z')] };
let noBanco = doComeco;
const salvar = vi.fn<RepoAnotacoes['salvar']>();
const apagar = vi.fn<RepoAnotacoes['apagar']>();
const repo: RepoAnotacoes = { exemplos: true, paginas: () => noBanco, salvar, apagar, assinar: () => () => {}, versao: () => 0 };
vi.mock('../../dados/repo', () => ({ useAnotacoes: () => repo }));
const toast = vi.fn();
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast }) }));

const esperar = () => act(async () => { await vi.advanceTimersByTimeAsync(ESPERA_PARA_SALVAR); });

beforeEach(() => { vi.useFakeTimers(); noBanco = doComeco; janelaDasAnotacoes.guardarUltima('a'); salvar.mockReset().mockResolvedValue(); apagar.mockReset().mockResolvedValue(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('a edição recusada não se perde ao trocar de página, nem fica tentando sozinha', async () => {
  salvar.mockRejectedValue(new Error('sem permissão'));
  const { result } = renderHook(() => useModuloAnotacoes());
  act(() => result.current.mudarTitulo('A mudada'));
  await esperar();
  expect(result.current.salvamento).toBe('erro');
  await esperar();
  await esperar();
  expect(salvar).toHaveBeenCalledTimes(1);
  await act(async () => { result.current.abrir('b'); await Promise.resolve(); });
  act(() => result.current.mudarTitulo('B mudada'));
  await act(async () => { result.current.abrir('a'); await Promise.resolve(); });
  expect(result.current.aberta?.titulo).toBe('A mudada');
  expect(result.current.salvamento).toBe('erro');
  salvar.mockReset().mockResolvedValue();
  await act(async () => { result.current.abrir('b'); await Promise.resolve(); });
  expect(salvar.mock.calls.map(([p]) => p.titulo).sort()).toEqual(['A mudada', 'B mudada']);
  expect(result.current.salvamento).toBe('salvo');
});

it('fechar a janela tenta de novo o que o banco recusou', async () => {
  salvar.mockRejectedValueOnce(new Error('sem rede'));
  const { result, unmount } = renderHook(() => useModuloAnotacoes());
  act(() => result.current.mudarTitulo('A mudada'));
  await esperar();
  unmount();
  expect(salvar).toHaveBeenCalledTimes(2);
  expect(salvar.mock.calls[1][0].titulo).toBe('A mudada');
});

it('a página que não deu para apagar volta para a lista, com o aviso', async () => {
  apagar.mockRejectedValueOnce(new Error('sem permissão'));
  const { result } = renderHook(() => useModuloAnotacoes());
  await act(async () => { await result.current.apagarPagina('b'); });
  expect(result.current.paginas.map(p => p.id)).toContain('b');
  expect(toast).toHaveBeenCalledWith('Não deu para excluir a página: sem permissão');
});

it('a página apagada no meio da gravação não volta', async () => {
  let recusar = (_: Error) => {};
  salvar.mockImplementationOnce(() => new Promise((_, nao) => { recusar = nao; }));
  const { result, unmount } = renderHook(() => useModuloAnotacoes());
  act(() => result.current.mudarTitulo('A mudada'));
  await esperar();
  await act(async () => { await result.current.apagarPagina('a'); recusar(new Error('x')); });
  expect(result.current.salvamento).toBe('salvo');
  unmount();
  expect(salvar).toHaveBeenCalledTimes(1);
});

/** a página "a" que o banco passa a ter (outro aparelho gravou) */
const outroAparelho = (titulo: string, atualizadoEm: string) => { noBanco = { ...doComeco, lista: [pagina('a', titulo, atualizadoEm), doComeco.lista[1]] }; };

it('o que outro aparelho gravou entra na página aberta, e o desfazer não traz a de antes', async () => {
  const { result, rerender } = renderHook(() => useModuloAnotacoes());
  act(() => result.current.mudarTitulo('Daqui'));
  await esperar();
  const bloco = result.current.aberta!.blocos[0].id;
  act(() => result.current.digitar(bloco, '/'));
  await esperar();
  expect(result.current.barra).toBeTruthy();
  outroAparelho('Do celular', '2099-01-01T00:00:00.000Z');
  rerender();
  expect(result.current.aberta?.titulo).toBe('Do celular');
  expect(result.current.barra).toBeNull();
  let desfez = true;
  act(() => { desfez = result.current.desfazer(); });
  expect(desfez).toBe(false);
  act(() => result.current.mudarIcone(''));
  await esperar();
  expect(salvar.mock.lastCall![0].titulo).toBe('Do celular');
});

it('com mudança daqui ainda não gravada, ou com a do banco mais velha, a página aberta fica como está', async () => {
  const { result, rerender } = renderHook(() => useModuloAnotacoes());
  act(() => result.current.mudarTitulo('Daqui'));
  outroAparelho('Do celular', '2099-01-01T00:00:00.000Z');
  rerender();
  expect(result.current.aberta?.titulo).toBe('Daqui');
  await esperar();
  outroAparelho('Velha', '2026-12-02T00:00:00.000Z');
  rerender();
  expect(result.current.aberta?.titulo).toBe('Daqui');
});
