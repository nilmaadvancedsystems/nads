// @vitest-environment jsdom
// A folha do Fator R na calculadora do Simples (30/12/2026): os mesmos meses da Projeção, com 2 meses de defasagem a partir do
// PA 01/2027; o RBT12 segue com os 12 meses antes.
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

const daFolha = vi.fn();
const daGuia = vi.fn();
const daSaida = vi.fn();
vi.mock('../../../dados/repo', () => ({
  useRepo: () => ({ listarEmpresas: () => [{ codigo: 10, nome: 'EMPRESA FICTICIA LTDA', regime: 'Simples' }] }),
  useSieg: () => ({ doMes: (c: string) => { daSaida(c); return { carregado: true, saidas: new Map() }; }, notas: () => null }),
  useFgts: () => ({ pedidos: (c: string) => { daGuia(c); return { porCnpj: new Map() }; } }),
  useExecucoes: () => ({ carregada: true, execucoes: [] }),
  useExecucoesDoPeriodo: (cs: string[]) => { daFolha(cs); return { carregada: true, porMes: cs.map(c => ({ competencia: c, carregada: true, execucoes: [{ codigo: 10, valores: { folha: c === '2025-12' ? 5000 : c === '2026-12' ? 9000 : 1000 } }] })) }; },
}));
vi.mock('../../empresas/andamento', () => ({ useEmpresasPermitidas: () => ({ filtrar: (l: unknown) => l }) }));
vi.mock('../../../casca/navegacao', () => ({ competenciasDaTela: () => ['2026-12'] }));

const { useCalculadoraDoSimples } = await import('./useCalculadoraDoSimples');
afterEach(cleanup);

it('de 2027 em diante a folha e as guias são de um mês antes; o RBT12 não muda', () => {
  const { result: r } = renderHook(() => useCalculadoraDoSimples(), { wrapper: ({ children }) => <MemoryRouter initialEntries={['/?empresa=10']}>{children}</MemoryRouter> });
  // em 2026 a defasagem é de 1 mês: os mesmos do RBT12
  expect(daFolha.mock.lastCall![0]).toEqual(expect.arrayContaining(['2025-12', '2026-11']));
  expect(r.current.rotuloDosMesesDaFolha).toBe(r.current.rotuloDosMeses);

  daGuia.mockClear(); daSaida.mockClear();
  act(() => r.current.setCompetencia('2027-01'));
  const meses = daFolha.mock.lastCall![0] as string[];
  expect([meses.length, meses[0], meses[11]]).toEqual([12, '2025-12', '2026-11']);
  expect([daGuia.mock.calls[0][0], daGuia.mock.lastCall![0]]).toEqual(['2025-12', '2026-11']);
  expect([daSaida.mock.calls[0][0], daSaida.mock.lastCall![0]]).toEqual(['2026-01', '2026-12']);
  expect(r.current.folha[0].valor).toBe(16000);
  expect(r.current.rotuloDosMesesDaFolha).not.toBe(r.current.rotuloDosMeses);
});
