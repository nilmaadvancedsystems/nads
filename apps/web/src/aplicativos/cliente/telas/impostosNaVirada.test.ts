// @vitest-environment jsdom
// Em janeiro o ano novo ainda não tem guia: o Início e a tela Impostos mostram o ano anterior (30/12/2026).
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useImpostos } from './useImpostos';
import { useInicio } from './useInicio';

const { ocultos } = vi.hoisted(() => ({ ocultos: new Set<string>() }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast: vi.fn() }) }));
vi.mock('../dados/ocultos', () => ({ oculto: (id: string) => ocultos.has(id) }));
vi.mock('./useDp', () => ({ useDp: () => ({ resumo: [], equipeDasFerias: [] }) }));
afterEach(() => { cleanup(); ocultos.clear(); });

const guia = (competencia: string, valor = 1000) => ({ tipo: 'DAS', competencia, valor });
const DE_2026 = Array.from({ length: 12 }, (_, i) => guia('2026-' + String(i + 1).padStart(2, '0')));
const casca = (emitidas: ReturnType<typeof guia>[], hoje = new Date(2027, 0, 20)) => ({
  token: 'T', hoje, irPara: vi.fn(), naoVistos: [],
  area: { emitidas, faturamento: null, pessoal: null, resumo: null, secoes: {}, documentosDp: [], danfes: [], documentos: [], chamados: [], atendimentosDoWhatsapp: [] },
}) as unknown as Parameters<typeof useInicio>[0];

it('o Início mostra os impostos do ano anterior até sair a primeira guia do ano', () => {
  const cartao = (c: ReturnType<typeof casca>) => renderHook(() => useInicio(c)).result.current.impostos;
  expect(cartao(casca(DE_2026))).toMatchObject({ titulo: 'Impostos em 2026', valor: 12000, itens: [{ nome: 'DAS', valor: 12000 }] });
  expect(cartao(casca([...DE_2026, guia('2027-01', 500)]))).toMatchObject({ titulo: 'Impostos em 2027', valor: 500 });
  expect(cartao(casca([]))).toBeNull();
  ocultos.add('inicio.impostos');
  expect(cartao(casca(DE_2026))).toBeNull();
});

it('a tela Impostos abre no ano com guia, mesmo com as guias chegando depois, e respeita a escolha', () => {
  const { result, rerender } = renderHook(c => useImpostos(c), { initialProps: casca([]) });
  expect(result.current.ano).toBe(2027);
  rerender(casca(DE_2026));
  expect([result.current.ano, result.current.numeros.impostos]).toEqual([2026, 12000]);
  act(() => result.current.setAno(2027));
  expect([result.current.ano, result.current.linhas]).toEqual([2027, []]);
  act(() => result.current.setAno(2026));
  rerender(casca([...DE_2026, guia('2027-01')]));
  expect(result.current.ano).toBe(2026);
});
