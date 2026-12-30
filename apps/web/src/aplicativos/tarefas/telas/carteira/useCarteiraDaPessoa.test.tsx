// @vitest-environment jsdom
// Os serviços comissionados antes de a lista chegar; e o dia do que foi pago ou enviado depois das 21h (o carimbo é UTC).
import { tarefas as tf, type carteira } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const cheia = <T,>(lista: T[]) => ({ carregada: true, erro: '', lista });
let servicos: { carregada: boolean; erro: string; lista: carteira.ServicoComissionado[] } = { carregada: false, erro: '', lista: [] };
const salvarServicos = vi.fn(async () => undefined);
const repo = {
  exemplos: false, servicos: () => servicos, salvarServicos,
  minhasComissoes: () => cheia([{ id: 'c', uid: 'u', nome: 'Ana', competencia: '2027-01', data: '2026-12-10', cliente: 'PADARIA EXEMPLO', descricao: 'Alvará', valor: 100, situacao: 'paga', criadoEm: '', pagoEm: '2027-01-01T00:30:00.000Z' }]),
  meusDocumentos: () => cheia([{ id: 'd', uid: 'u', nome: 'Ana', tipo: 'holerite', competencia: '2026-12', valor: 2000, arquivo: 'h.pdf', tamanho: 1, partes: 1, enviadoEm: '2027-01-01T00:30:00.000Z', enviadoPor: '' }]),
  minhasContas: () => cheia([]),
};
const insumos = { meusInsumos: () => cheia([]), tipos: () => cheia([]) };
vi.mock('../../dados/repo', () => ({ useCarteira: () => repo, useInsumos: () => insumos, useAcesso: () => ({}), useTesteDaCarteira: () => ({}), useTodosOsCadastros: () => ({}) }));
vi.mock('../../dados/fonte', () => ({ empresasNovas: () => [] }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: null }) }));
vi.mock('../../../../comum/novidades', () => ({ useNovidade: () => false }));
vi.mock('../../../../comum/modoDesenvolvedor', () => ({ useModoDesenvolvedor: () => [false] }));
vi.mock('../financeiro/useJanelaDaContaAPagar', () => ({ textoDoPdf: async () => '' }));
vi.mock('./comum', () => ({ useMes: () => ({ mes: '2026-12', meses: [], setMes: () => undefined }), mensagem: (e: Error) => e.message }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast: () => undefined, modal: async () => null }) }));
const { useJanelaDosServicos, useMinhasComissoes } = await import('./useCarteiraDaPessoa');
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('adicionar antes de a lista chegar não prende a tela só com a linha nova', async () => {
  const { result, rerender } = renderHook(() => useJanelaDosServicos(() => undefined));
  let id = 'x';
  act(() => { id = result.current.adicionar(); });
  expect(id).toBe('');
  servicos = cheia([{ id: 's1', nome: 'Alvará', percentual: 10 }, { id: 's2', nome: 'Abertura', percentual: 20 }]);
  rerender();
  expect(result.current.lista.map(s => s.id)).toEqual(['s1', 's2']);
  act(() => { id = result.current.adicionar(); });
  expect(result.current.lista.map(s => s.id)).toEqual(['s1', 's2', id]);
  act(() => result.current.tirar(id));
  await act(() => result.current.salvar());
  expect(salvarServicos.mock.calls).toEqual([[[{ id: 's1', nome: 'Alvará', percentual: 10 }, { id: 's2', nome: 'Abertura', percentual: 20 }]]]);
});

it('as duas planilhas saem com o dia daqui, não com o do carimbo em UTC', () => {
  const planilha = vi.spyOn(tf, 'planilhaXlsx').mockReturnValue(new Uint8Array());
  const { result } = renderHook(() => useMinhasComissoes());
  result.current.exportar();
  result.current.extratoDeComissoes();
  const [lancamentos, extrato] = planilha.mock.calls.map(x => x[2] as unknown[][]);
  expect(lancamentos.map(l => [l[0], l[5]])).toEqual([['10/12/2026', 'Paga em 31/12/2026'], ['31/12/2026', 'Anexo: h.pdf']]);
  expect(extrato[0][5]).toBe('Paga em 31/12/2026');
});
