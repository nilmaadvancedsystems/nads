// @vitest-environment jsdom
// A ordem da rota enquanto a gravação não volta: nenhuma parada some, e um toque não desfaz o outro.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarEntregasDeDocumentosMemoria, type RepoEntregasDeDocumentos } from '../../dados/entregasDeDocumentos';
import { useRotaDeEntregas } from './useRotaDeEntregas';

const m = vi.hoisted(() => ({ repo: null as unknown, retorno: { aviso: () => undefined, modal: async () => false } }));
vi.mock('../../dados/repo', () => ({ useEntregasDeDocumentos: () => m.repo }));
vi.mock('@nads/ui', () => ({ useRetorno: () => m.retorno }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { admin: true } }) }));
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }));
vi.mock('../../casca/navegacao', () => ({ caminhoDaPagina: () => '/' }));
vi.mock('./contextoDasJanelas', () => ({ useJanelasDasEntregas: () => ({ abrir: () => undefined }) }));
vi.mock('./useJanelaDaParada', () => ({ textoDoErro: (_e: unknown, t: string) => t }));
vi.mock('./useJanelasPequenas', () => ({ sabeLerGuia: () => false }));
vi.mock('./papeisParaImprimir', () => ({}));

let soltar: (() => void)[] = [];
beforeEach(() => {
  soltar = [];
  localStorage.setItem('nads_rota_aglutinar', 'nao');
  const memoria = criarEntregasDeDocumentosMemoria();
  const naRota = memoria.naRota(), clientes = memoria.clientes();
  m.repo = { ...memoria, naRota: () => naRota, clientes: () => clientes, reordenar: () => new Promise<{ soAsMinhas: boolean }>(ok => { soltar.push(() => ok({ soAsMinhas: false })); }) } as RepoEntregasDeDocumentos;
});
afterEach(cleanup);
const ids = (r: { current: ReturnType<typeof useRotaDeEntregas> }) => r.current.linhas.map(l => l.e.id);

it('tirar o filtro com a gravação pendente traz as outras regiões, no fim', () => {
  const { result } = renderHook(() => useRotaDeEntregas());
  const todas = ids(result);
  act(() => result.current.alternarZona('superior'));
  const antes = ids(result);
  expect(antes.length).toBeGreaterThan(1);
  expect(antes.length).toBeLessThan(todas.length);
  act(() => result.current.moverComTeclado(antes[0], 1));
  act(() => result.current.alternarZona('superior'));
  expect(ids(result).slice(0, 2)).toEqual([antes[1], antes[0]]);
  expect([...ids(result)].sort()).toEqual([...todas].sort());
});

it('dois toques seguidos: a volta do primeiro não apaga a ordem do segundo', async () => {
  const { result } = renderHook(() => useRotaDeEntregas());
  const antes = ids(result);
  act(() => result.current.moverComTeclado(antes[0], 1));
  act(() => result.current.moverComTeclado(antes[0], 1));
  const segunda = ids(result);
  expect(segunda.indexOf(antes[0])).toBe(2);
  await act(async () => { soltar[0](); });
  expect(ids(result)).toEqual(segunda);
  await act(async () => { soltar[1](); });
  expect(ids(result)).toEqual(antes);
});

it('soltar antes de a tela redesenhar grava a última ordem, e a tela volta a seguir o banco', async () => {
  const gravadas: string[][] = [];
  const repo = m.repo as RepoEntregasDeDocumentos;
  m.repo = { ...repo, reordenar: async (o: string[]) => { gravadas.push(o); return { soAsMinhas: false }; } };
  const { result } = renderHook(() => useRotaDeEntregas());
  const antes = ids(result);
  act(() => result.current.arrastarPara(antes[0], 1));
  // o último movimento e o soltar no mesmo desenho
  await act(async () => { const vm = result.current; vm.arrastarPara(antes[0], 2); vm.soltar(); });
  expect(gravadas).toHaveLength(1);
  expect(gravadas[0].indexOf(antes[0])).toBe(2);
  expect(ids(result)).toEqual(antes);
  // soltar sem ter arrastado não grava
  await act(async () => { result.current.soltar(); });
  expect(gravadas).toHaveLength(1);
});
