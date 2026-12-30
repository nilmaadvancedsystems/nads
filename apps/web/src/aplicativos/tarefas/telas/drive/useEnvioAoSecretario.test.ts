// @vitest-environment jsdom
// O Enviar para o Claudio Secretário na virada do ano (30/12/2026): a pasta aberta é de um ano, e a lista traz a do outro. Dados inventados.
import { entregas as e } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useEnvioAoSecretario } from './useEnvioAoSecretario';

const { repo } = vi.hoisted(() => ({ repo: { mapa: vi.fn(), enviarArquivo: vi.fn(), exemplos: false, meusEnvios: () => ({ carregados: true, lista: [] }) } }));
vi.mock('../../dados/repo', () => ({ useDriveDoEntregas: () => repo }));
vi.mock('@nads/ui', () => ({ ocupadoAte: (_: string, p: Promise<unknown>) => p, useRetorno: () => ({ toast: () => {} }) }));
vi.mock('../ferramentas/pdfParaArquivos', () => ({ textoDoPdf: async () => '' }));

const cliente = (codigo: string, ano: string) => ({ id: codigo + '-' + ano, codigo, nome: 'TESTE ' + codigo, nomePasta: codigo + ' - TESTE ' + codigo });
const raiz = e.mapaDaRaiz({ pastaNome: '2026', pastaId: 'p26', anos: [{ nome: '2027', id: 'p27' }, { nome: '2025', id: 'p25' }], clientes: [cliente('9001', '2026')] });
const novo = e.mapaDaRaiz({ pastaNome: '2027', pastaId: 'p27', clientes: [cliente('9001', '2027'), cliente('9002', '2027')] });
const velho = e.mapaDaRaiz({ pastaNome: '2025', pastaId: 'p25', clientes: [cliente('9003', '2025')] });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 15) });
  repo.mapa.mockImplementation((ano?: string) => (ano === '2027' ? novo : ano === '2025' ? velho : raiz));
  repo.enviarArquivo.mockReset().mockImplementation((_f: File, _d: unknown, ao: (a: { status: string }) => void) => { queueMicrotask(() => ao({ status: 'pronto' })); return () => {}; });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const abrir = (pasta: e.PastaDeCliente) => {
  const t = renderHook(() => useEnvioAoSecretario(pasta));
  act(() => t.result.current.abrir([new File(['a'], 'nota.txt')]));
  return t.result;
};
const destinoDe = async (r: ReturnType<typeof abrir>) => { await act(async () => { await r.current.enviar(); }); return repo.enviarArquivo.mock.calls[0][1]; };

it('na pasta de 2027 da empresa que também tem a de 2026, a janela abre com a empresa e o arquivo vai para ela', async () => {
  const r = abrir(novo.clientes[0]);
  expect(r.current.clientesEscolhidos.map(c => c.rotulo)).toEqual(['9001 - TESTE 9001']);
  expect(r.current.automatico).toBe(false);
  // já escolhida: não aparece de novo na busca
  expect(r.current.achadasPara('9001')).toEqual([]);
  expect(await destinoDe(r)).toMatchObject({ cliente: '9001 - TESTE 9001', codigo: '9001' });
});

it('a da raiz e a que só tem pasta no ano novo continuam certas', () => {
  expect(abrir(raiz.clientes[0]).current.clientesEscolhidos.map(c => c.id)).toEqual(['9001-2026']);
  expect(abrir(novo.clientes[1]).current.clientesEscolhidos.map(c => c.id)).toEqual(['9002-2027']);
});

it('a empresa que só tem pasta num ano antigo também vai com o código dela, e dá para tirar', async () => {
  const r = abrir(velho.clientes[0]);
  expect(r.current.clientesEscolhidos.map(c => c.id)).toEqual(['9003-2025']);
  act(() => r.current.tirarCliente('9003-2025'));
  expect(r.current.automatico).toBe(true);
  act(() => r.current.abrir([new File(['a'], 'nota.txt')]));
  expect(await destinoDe(r)).toMatchObject({ codigo: '9003' });
});
