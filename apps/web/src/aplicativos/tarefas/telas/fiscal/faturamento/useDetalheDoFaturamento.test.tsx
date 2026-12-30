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
let totais: { carregado: boolean; versao: string; dados: unknown; erro?: string } = { carregado: true, versao: '', dados: null };
vi.mock('../../../dados/repo', () => ({
  useAlterdata: () => ({ totaisDoFiscal: () => totais }),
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

it('o mês escriturado no Alterdata vale mais que o SIEG; as notas continuam do SIEG (30/12/2026)', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30), toFake: ['Date'] });
  totais = { carregado: true, versao: '1', dados: { entradas: [], saidas: [['2026-11', '5102', 5000]], duplicatas: [], servicos: [], estoque: [] } };
  const { result } = renderHook(() => useDetalheDoFaturamento(10, 'EMPRESA FICTICIA LTDA', ['2026-11']));
  expect(result.current.numeros.total).toBe(5000);
  expect(result.current.numeros.ultimo).toMatchObject({ valor: 5000, fonte: 'Alterdata' });
  expect(result.current.numeros.notas).toBe(1);
  expect(result.current.fontes).toBe('Alterdata (notas escrituradas)');
  vi.useRealTimers();
});
it('enquanto o backup não chega, avisa que está carregando; se falhar, diz e segue com o SIEG', () => {
  totais = { carregado: false, versao: '', dados: null };
  expect(renderHook(() => useDetalheDoFaturamento(10, 'EMPRESA FICTICIA LTDA', ['2026-11'])).result.current.carregando).toBe(true);
  totais = { carregado: true, versao: '', dados: null, erro: 'sem internet' };
  const { result } = renderHook(() => useDetalheDoFaturamento(10, 'EMPRESA FICTICIA LTDA', ['2026-11']));
  expect([result.current.semBackup, result.current.numeros.total]).toEqual([true, 1000]);
});
