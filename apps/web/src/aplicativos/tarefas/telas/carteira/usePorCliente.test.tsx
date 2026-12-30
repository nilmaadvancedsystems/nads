// @vitest-environment jsdom
// Por cliente: o serviço entra no mês da data dele, mesmo registrado bem depois (a competência é a do pagamento).
import type { carteira } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const c = (id: string, competencia: string, data: string, extra: Partial<carteira.Comissao> = {}): carteira.Comissao => ({
  id, uid: 'u', nome: 'Ana', competencia, data, cliente: 'PADARIA EXEMPLO', descricao: 'Alvará', valor: 100, situacao: 'lancada', criadoEm: '', valorServico: 1000, clienteCodigo: 1, ...extra,
} as carteira.Comissao);
let vivas: carteira.Comissao[] = [];
let lidas: () => Promise<carteira.Comissao[]>;
const repo = {
  exemplos: false,
  comissoesDoMes: (m: string) => ({ carregada: true, erro: '', lista: vivas.filter(x => x.competencia === m) }),
  comissoesFeitasEm: vi.fn((_mes: string) => lidas()),
};
const vazio = { carregada: true, erro: '', lista: [] };
const insumos = { exemplos: false, insumosDoMes: () => vazio, tipos: () => vazio };
vi.mock('../../dados/repo', () => ({ useCarteira: () => repo, useInsumos: () => insumos }));
vi.mock('./comum', () => ({ useMes: () => ({ mes: '2026-11', setMes: () => undefined, meses: ['2026-11'] }), mensagem: (e: Error) => e.message }));
const { usePorCliente } = await import('./usePorCliente');

beforeEach(() => { vivas = [c('a', '2026-12', '2026-11-10')]; repo.comissoesFeitasEm.mockClear(); });
afterEach(cleanup);
const abrir = async () => { const r = renderHook(() => usePorCliente()); await act(async () => { await Promise.resolve(); }); return r.result; };

it('o serviço de novembro pago em fevereiro entra em novembro, uma vez só', async () => {
  lidas = async () => [
    ...vivas, c('b', '2027-02', '2026-11-10'), c('r', '2027-02', '2026-11-11', { situacao: 'recusada' }), c('o', '2027-02', '2026-11-12', { oculta: true }),
    // já excluída: a competência ouvida ao vivo não a tem mais
    c('x', '2026-12', '2026-11-13'),
  ];
  const r = await abrir();
  expect(repo.comissoesFeitasEm.mock.calls).toEqual([['2026-11']]);
  expect(r.current.lista[0].servicos.map(s => [s.id, s.valor])).toEqual([['a', 1000], ['b', 1000], ['o', 0]]);
  expect(r.current.totais.servicos).toBe(2000);
  expect(r.current.carregada).toBe(true);
});

it('a leitura que falhou avisa e mostra o que veio ao vivo', async () => {
  lidas = async () => { throw new Error('sem rede'); };
  const r = await abrir();
  expect(r.current.erro).toBe('sem rede');
  expect(r.current.totais.servicos).toBe(1000);
});
