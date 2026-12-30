// @vitest-environment jsdom
// O valor corrigido no Bipar notas (30/12/2026): a tela dizia que o lançamento ia com ele, e gravava o da nota. Dados inventados.
import { lcdpr } from '@nads/core';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBiparNotas, useNotaParaPagar } from './useBiparNotas';

const h = vi.hoisted(() => ({ pagar: vi.fn(), mes: { mes: {} as unknown, carregado: true, erro: '' }, config: {} as unknown }));
vi.mock('../../../../../comum/leitorDeCodigo', () => ({ leCodigoPelaCamera: () => false, useLeitorDeCodigo: () => ({ erro: '', aberta: false }) }));
vi.mock('../../../dados/repo', () => ({ useLcdpr: () => ({ mes: () => h.mes, pagar: h.pagar }) }));
vi.mock('./useFolhaDoLcdpr', () => ({ hojeIso: () => '2026-12-28' }));
vi.mock('./useRegrasDoLcdpr', () => ({ useRegrasDoLcdpr: () => ({ config: h.config, atual: () => h.config }) }));
vi.mock('./useSessaoDoLcdpr', () => ({ useSessaoDoLcdpr: () => ({ empresa: 900, meses: ['2026-12'] }), lembrarContasDe: async () => undefined }));

const nota: lcdpr.Lancamento = {
  id: lcdpr.baseDoMes('2026-12') + 1, origem: 'NF', data: '2026-12-03', documento: '9985', cnpj: '11222333000181', fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '875',
  contaCred: '35', codHist: '', historico: 'COMPRA NF 9985', valor: 3000, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM',
};
const abrir = () => {
  const r = renderHook(() => { const vm = useBiparNotas({ current: null }); return { vm, janela: useNotaParaPagar(vm, nota) }; });
  act(() => { r.result.current.vm.abrir(nota.id); });
  return r;
};

beforeEach(() => {
  h.config = lcdpr.configPadrao();
  h.mes.mes = { ...lcdpr.mesVazio(900, '2026-12'), lancamentos: [nota] };
  h.pagar.mockReset();
  h.pagar.mockResolvedValue(nota);
});
afterEach(cleanup);

describe('o valor que chega à gravação', () => {
  it('é o corrigido na janela', async () => {
    const { result } = abrir();
    act(() => { result.current.janela.setConta('40'); result.current.janela.setTexto('05/12/2026'); result.current.janela.setValorTexto('2.900,00'); });
    await act(() => result.current.janela.gravar());
    expect(h.pagar.mock.calls).toEqual([[900, nota.id, { data: '2026-12-05', conta: '40', valor: 2900 }]]);
  });
  it('sem mexer, é o da nota', async () => {
    const { result } = abrir();
    act(() => { result.current.janela.setConta('40'); result.current.janela.setTexto('05/12/2026'); });
    await act(() => result.current.janela.gravar());
    expect(h.pagar.mock.calls[0][2]).toEqual({ data: '2026-12-05', conta: '40', valor: 3000 });
  });
  it('a pilha não manda valor (nem a contagem dela)', async () => {
    const { result } = renderHook(() => useBiparNotas({ current: null }));
    act(() => { result.current.comecarPilha({ data: '2026-12-05', conta: '40' }); result.current.abrir(nota.id); });
    await waitFor(() => expect(h.pagar).toHaveBeenCalled());
    expect(h.pagar.mock.calls[0][2]).toEqual({ data: '2026-12-05', conta: '40' });
    await waitFor(() => expect(result.current.pilha?.quantas).toBe(1));
  });
});
