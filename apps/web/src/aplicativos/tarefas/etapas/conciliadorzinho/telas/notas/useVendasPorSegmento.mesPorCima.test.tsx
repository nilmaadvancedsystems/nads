// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useVendasPorSegmento } from './useVendasPorSegmento';

const venda = (chaveData: string, valor: number) => ({ chaveData, valor, data: new Date(+chaveData.slice(6), +chaveData.slice(3, 5) - 1, +chaveData.slice(0, 2)) });
const h = vi.hoisted(() => ({ sessao: null as unknown as { estado: { segmentos?: { id: string }[]; planilhas: { segmento: string; vendas: { chaveData: string; valor: number }[] }[] } } & Record<string, unknown>, arquivos: new Map<string, unknown[]>() }));
vi.mock('../../casca/sessao', () => ({ useSessao: () => h.sessao, semConciliacao: (e: unknown) => e, todasTransacoes: () => [] }));
vi.mock('../../casca/leitorForaDaTela', () => ({ lerVendasForaDaTela: async (f: File) => ({ vendas: h.arquivos.get(f.name) }) }));
vi.mock('../../casca/lerExtratos', () => ({ mesDaChave: (c: string) => c.slice(6, 10) + '-' + c.slice(3, 5), rotuloDoMes: (m: string) => m }));
vi.mock('../../casca/dadosDeTeste', () => ({ comExtratosDeTeste: (e: unknown) => e, notasDeTeste: () => null }));
vi.mock('../../casca/useConcluirConciliacao', () => ({ useConcluirConciliacao: () => ({ pode: true, conciliando: false, concluir: () => {} }) }));
vi.mock('../../casca/useTesteDaTela', () => ({ useTesteDaTela: () => {}, useTudoDeTeste: () => ({}) }));

function montar() {
  h.sessao = {
    estado: { planilhas: [], segmentos: [{ id: 'comercio' }, { id: 'prestacao' }] },
    meses: ['2026-09', '2026-10'], lista: [], proxima: () => {},
    mudar: (f: (e: unknown) => typeof h.sessao.estado) => { h.sessao.estado = f(h.sessao.estado); },
    acompanhar: () => ({ desistir: () => {}, terminar: () => {} }),
  };
  return renderHook(() => useVendasPorSegmento());
}
const arquivo = (nome: string, vendas: unknown[]) => { h.arquivos.set(nome, vendas); return new File(['x'], nome + ''); };
const doSegmento = (seg: string) => h.sessao.estado.planilhas.filter(p => p.segmento === seg).flatMap(p => p.vendas.map(v => v.chaveData + ' ' + v.valor));

describe('a planilha do mês por cima da que veio com o período todo (28/12/2026)', () => {
  it('substitui as vendas daquele mês, sem contar em dobro; os outros meses e segmentos ficam', async () => {
    const t = montar();
    await act(async () => { t.result.current.subir('comercio', null, [arquivo('robo.xlsx', [venda('10/09/2026', 100), venda('10/10/2026', 200)])]); });
    t.rerender();
    await act(async () => { t.result.current.subir('prestacao', null, [arquivo('servicos.xlsx', [venda('11/09/2026', 70)])]); });
    t.rerender();
    await act(async () => { t.result.current.subir('comercio', '2026-09', [arquivo('set.xlsx', [venda('10/09/2026', 100), venda('10/09/2026', 100)])]); });
    expect(doSegmento('comercio').sort()).toEqual(['10/09/2026 100', '10/09/2026 100', '10/10/2026 200']);
    expect(doSegmento('prestacao')).toEqual(['11/09/2026 70']);
  });

  it('a planilha sem nenhuma venda do mês não tira nada', async () => {
    const t = montar();
    await act(async () => { t.result.current.subir('comercio', null, [arquivo('robo.xlsx', [venda('10/09/2026', 100)])]); });
    t.rerender();
    await act(async () => { t.result.current.subir('comercio', '2026-09', [arquivo('out.xlsx', [venda('10/10/2026', 50)])]); });
    expect(doSegmento('comercio')).toEqual(['10/09/2026 100']);
  });
});
