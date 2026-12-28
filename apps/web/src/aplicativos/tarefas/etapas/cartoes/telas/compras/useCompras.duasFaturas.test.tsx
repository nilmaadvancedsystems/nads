// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCompras } from './useCompras';

const h = vi.hoisted(() => ({ faturas: new Map<string, unknown>(), lendo: '' }));
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: '' }));
vi.mock('@nads/core', async original => {
  const m = await original<typeof import('@nads/core')>();
  return {
    ...m,
    extrator: { ...m.extrator, definirWorkerDoPdf: () => {}, ehPdf: () => true, itensDoPdf: async (b: Uint8Array) => new TextDecoder().decode(b), bancosDaEmpresaNa: () => ({ bancos: [], primeiro: '' }) },
    cartoes: { ...m.cartoes, lerFatura: (nome: string) => h.faturas.get(nome) },
  };
});
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso: () => {}, modal: async () => true }) }));
vi.mock('../../../../../../comum/guardado', () => ({ useGuardado: (_: string, v: unknown) => [v, () => {}] }));
vi.mock('../../../conferencia/importadosNaEtapa', () => ({ useContasDoBalancete: () => null, useNotasDaConferencia: () => null }));
vi.mock('../../../../telas/executor/etapas/ponte', () => ({ useParametrosDaEtapa: () => new URLSearchParams() }));
vi.mock('../../../dados/cadastro', () => ({ repoDoCadastro: () => ({ assinar: () => () => {}, versao: () => 0, plano: () => null }) }));
vi.mock('../../../extrator/dados/repo', () => ({ useCadastroDaEmpresa: () => ({ cadastro: null, salvar: () => {} }), useEmpresa: () => ({}) }));

const fatura = (contaCartao: string, portador: string, valor: number) => ({
  contaCartao, cliente: '', vencimento: '2026-09-03', total: valor, itens: [{ data: '2026-08-19', descricao: 'COMPRA', valor, portador }],
});
function pdf(nome: string, f: unknown) { h.faturas.set(nome, f); return { name: nome, arrayBuffer: async () => new TextEncoder().encode(nome).buffer } as unknown as File; }
const montar = () => renderHook(() => useCompras({ nome: 'EXEMPLO', codigo: 1 } as never));
const importar = (t: ReturnType<typeof montar>, f: File) => act(async () => { t.result.current.importar([f]); });

describe('duas faturas com o mesmo vencimento, no layout sem a conta do cartão (28/12/2026)', () => {
  it('as duas ficam; reimportar a mesma substitui; excluir tira só uma', async () => {
    const t = montar();
    await importar(t, pdf('a.pdf', fatura('', 'FULANO (1111)', 645.78)));
    await importar(t, pdf('b.pdf', fatura('', 'BELTRANA (2222)', 200)));
    expect(t.result.current.faturas.map(f => f.arquivo)).toEqual(['a.pdf', 'b.pdf']);
    await importar(t, pdf('a2.pdf', fatura('', 'FULANO (1111)', 645.78)));
    expect(t.result.current.faturas.map(f => f.arquivo)).toEqual(['b.pdf', 'a2.pdf']);
    await act(async () => { t.result.current.remover(t.result.current.faturas[0].id); });
    expect(t.result.current.faturas.map(f => f.arquivo)).toEqual(['a2.pdf']);
  });

  it('sem a conta nem os finais de cartão, o total distingue', async () => {
    const t = montar();
    await importar(t, pdf('c.pdf', fatura('', '', 10)));
    await importar(t, pdf('d.pdf', fatura('', '', 20)));
    await importar(t, pdf('c2.pdf', fatura('', '', 10)));
    expect(t.result.current.faturas.map(f => f.arquivo)).toEqual(['d.pdf', 'c2.pdf']);
  });
});
