// @vitest-environment jsdom
// A linha repetida no arquivo (o mesmo cliente no mesmo mês) vem desmarcada, para não sair a nota em dobro.
import { act, cleanup, renderHook } from '@testing-library/react';
import { nfse } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useImportarPlanilha } from './useImportarPlanilha';

const { repo, cpf } = vi.hoisted(() => ({
  cpf: { 9000001: '11144477735', 9000002: '' } as Record<number, string>,
  repo: { exemplos: false, pedir: vi.fn(), notas: () => ({ lista: [] }), config: () => ({ carregada: false, config: null as unknown, tokenGravadoEm: 'x' }) },
}));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast: vi.fn(), modal: async () => true }) }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana' } }) }));
vi.mock('../../dados/repo', () => ({ useNfse: () => repo }));
vi.mock('../../dados/receita', () => ({ consultarCnpj: vi.fn() }));
vi.mock('../../dados/fonte', () => ({
  contatosDoEntregas: async () => new Map(), dadosDaEmpresaNoEntregas: async () => new Map(),
  empresasNovas: () => [{ codigo: 9000001, nome: 'CLIENTE INVENTADO' }, { codigo: 9000002, nome: 'SEM DOCUMENTO' }],
  repoDoCadastro: () => ({ obter: async (_n: string, c: number) => ({ cnpj: cpf[c] }) }),
}));

const rec = (codigo: number, data: string, valor = 100): nfse.Recebimento => ({ codigo, nome: 'x', data, valor });
async function importar(recebimentos: nfse.Recebimento[]) {
  vi.spyOn(nfse, 'lerArquivoDeRecebimentos').mockReturnValue({ recebimentos, avisos: [] });
  const h = renderHook(() => useImportarPlanilha());
  await act(() => h.result.current.lerArquivo({ name: 'p.xlsx', arrayBuffer: async () => new ArrayBuffer(0) } as unknown as File));
  return h.result;
}
const marcadas = (vm: { current: ReturnType<typeof useImportarPlanilha> }) => vm.current.linhas.map(l => l.marcada);

beforeEach(() => { repo.pedir.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('a segunda do mesmo cliente e mês vem desmarcada, com o aviso; a de outro mês, marcada', async () => {
  const vm = await importar([rec(9000001, '2026-11-05'), rec(9000001, '2026-11-20', 80), rec(9000001, '2026-12-05')]);
  expect(marcadas(vm)).toEqual([true, false, true]);
  expect(vm.current.linhas[1]).toMatchObject({ situacao: 'Repetida neste arquivo', tom: 'warn', pronta: true });
  expect(vm.current).toMatchObject({ todasMarcadas: true, marcadas: 2, totalMarcado: 200 });
});

it('a pessoa marca a repetida se quiser; o Marcar todas não a leva nem a tira', async () => {
  const vm = await importar([rec(9000001, '2026-11-05'), rec(9000001, '2026-11-20')]);
  act(() => vm.current.marcarTodas());
  expect(marcadas(vm)).toEqual([false, false]);
  act(() => vm.current.marcarTodas());
  expect(marcadas(vm)).toEqual([true, false]);
  act(() => vm.current.marcar(1));
  expect(marcadas(vm)).toEqual([true, true]);
  act(() => vm.current.marcar(0));
  act(() => vm.current.marcarTodas());
  expect(marcadas(vm)).toEqual([true, true]);
});

it('a repetição de uma linha com problema não conta', async () => {
  const vm = await importar([rec(9000002, '2026-11-05'), rec(9000001, '2026-11-05')]);
  expect(vm.current.linhas.map(l => l.situacao)).toEqual(['Sem CPF/CNPJ', 'Pronta']);
});

it('pedida a primeira, a repetida continua desmarcada', async () => {
  repo.config = () => ({ carregada: true, config: nfse.CONFIG_PADRAO, tokenGravadoEm: 'x' });
  vi.spyOn(nfse, 'faltasNaConfig').mockReturnValue([]);
  const vm = await importar([rec(9000001, '2026-11-05'), rec(9000001, '2026-11-20')]);
  await act(() => vm.current.emitir());
  expect(repo.pedir).toHaveBeenCalledTimes(1);
  expect(vm.current.linhas.map(l => l.situacao)).toEqual(['Pedida', 'Repetida neste arquivo']);
  expect(marcadas(vm)).toEqual([false, false]);
});
