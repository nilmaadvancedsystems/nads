// @vitest-environment jsdom
// A data sem o ano, em janeiro, nos Lançamentos do minimum (30/12/2026). Dados inventados.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useShadersCi } from './useShadersCi';

const h = vi.hoisted(() => {
  const nada = () => {};
  return {
    retorno: { toast: nada, aviso: nada, modal: async () => null },
    cadastros: { carregada: true, porId: new Map() },
    entrada: { empresa: { codigo: 9001, nome: 'EXEMPLO' }, doEndereco: () => '9001', mudarNoEndereco: nada, lista: [], todas: [] },
  };
});
vi.mock('@nads/ui', () => ({ useRetorno: () => h.retorno, useCarregando: () => {}, baixarBytes: () => {} }));
vi.mock('../../../../comum/modoDesenvolvedor', () => ({ useModoDesenvolvedor: () => [false] }));
vi.mock('../../casca/navegacao', () => ({ ehDiretor: () => false }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: null }) }));
vi.mock('../../dados/repo', () => ({ useDadosDaEmpresaNoEntregas: () => ({ dados: null }), useTodosOsCadastros: () => h.cadastros }));
vi.mock('../empresas/andamento', () => ({ useEmpresasDaPessoa: () => ({ carregada: true, minha: () => true }) }));
vi.mock('../lancatudo/useLancatudo', () => ({ useLancatudo: () => h.entrada }));
vi.mock('./loteDaPlanilha', () => ({ loteParaAPlanilha: async () => null }));

beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 8, 12) }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('digitada, colada e em lote, cai no dezembro que passou', () => {
  const { result: r } = renderHook(() => useShadersCi());
  const datas = () => r.current.linhas.map(l => l.data);
  act(() => { for (const [c, v] of Object.entries({ data: '15/12', debito: '5', credito: '7', valor: '150', historico: '1', complemento: 'Depósito', documento: '10' })) r.current.mudar(c as 'data', v); });
  expect(r.current.diaDaSemana).toBe('terça-feira');
  act(() => r.current.gravar());
  expect(datas()).toEqual(['2026-12-15']);
  act(() => r.current.colarTexto('16/12;5;7;150;1;Depósito;11\n05/01;5;7;150;1;Depósito;12'));
  expect(datas()).toEqual(['2026-12-15', '2026-12-16', '2027-01-05']);
  // os colados ficam marcados: o lote muda os dois
  act(() => { expect(r.current.alterarEmLote({ data: '17/12', debito: '', credito: '', valor: '', historico: '' })).toBe(''); });
  expect(datas()).toEqual(['2026-12-15', '2026-12-17', '2026-12-17']);
});
