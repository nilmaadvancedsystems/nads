// @vitest-environment jsdom
// O detalhe do faturamento (30/12/2026): a nota de multa e juros fica fora dos grupos, como já fica fora do total do mês.
import { cleanup, renderHook } from '@testing-library/react';
import type { tarefas as t } from '@nads/core';
import { afterEach, expect, it, vi } from 'vitest';

const nota = (numero: string, valor: number, mais: Partial<t.sieg.NotaDoSieg> = {}): t.sieg.NotaDoSieg => ({
  tipo: 'NF-e', chave: 'chave-' + numero, numero, serie: '1', data: '10/11/2026', emitente: { doc: '', nome: '' }, destinatario: { doc: '', nome: 'COMPRADOR FICTICIO' }, valor, cfop: '5102', ...mais,
});
const emitidas = [nota('1', 1000), nota('2', 300, { multaJuros: 'debito' })];
const saidas = new Map([['10', { codigo: '10', competencia: '2026-11', em: '', series: [], servicos: { notas: 1, valor: 1000 } }]]);
vi.mock('../../../dados/repo', () => ({
  useFgts: () => ({ pedidos: () => ({ porCnpj: new Map() }) }),
  useSieg: () => ({ doMes: () => ({ saidas }), pgdas: () => ({ empresas: new Map() }), notas: () => ({ carregadas: true, dados: { emitidas, recebidas: [] } }) }),
}));
vi.mock('../../../../../comum/contabilDaEmpresa', () => ({ useContabilDaEmpresa: () => ({ dinamico: null }) }));

const { useDetalheDoFaturamento } = await import('./useDetalheDoFaturamento');
afterEach(cleanup);

it('a multa e juros não entra nos grupos, que somam 100% do faturamento', () => {
  const { result } = renderHook(() => useDetalheDoFaturamento(10, 'EMPRESA FICTICIA LTDA', ['2026-11']));
  expect(result.current.resumo?.quantidade).toBe(1);
  expect(result.current.grupos.map(g => [g.valor, g.pct])).toEqual([[1000, 100]]);
});
