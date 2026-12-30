// @vitest-environment jsdom
// Os comprovantes ao trocar a competência para outro ano com a faixa aberta (30/12/2026). Dados inventados.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useComprovantes } from './useComprovantes';

const { drive } = vi.hoisted(() => ({ drive: { exemplos: false, pastaDoCliente: vi.fn(), atualizarMapaDoCliente: vi.fn(), enviarAoDrive: vi.fn(), situacaoDosEnvios: vi.fn(), acesso: () => ({ entrou: true }) } }));
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: '' }));
vi.mock('../../casca/sessao', () => ({ useSessao: () => ({ codigo: 9001, nome: 'TESTE LTDA' }) }));
vi.mock('../../dados/repo', () => ({ useDrive: () => ({ drive, acesso: { entrou: true } }) }));
vi.mock('./JanelaBuscarNoEmail', () => ({ useBuscarNoEmail: () => ({ existe: false, abrir: () => {} }) }));

const BANCO = { id: 'sicoob', nome: 'SICOOB', marca: 'sicoob' };
/** a pasta com um comprovante do SICOOB no mês */
function pasta(ano: string, mes: string) {
  const itens: { i: string; n: string; p: string; t: string }[] = [];
  let p = 'r' + ano;
  for (const n of ['CONTÁBIL', 'EXTRATOS', ano, mes, 'COMPROVANTES', 'SICOOB', 'COMPROVANTE.pdf']) { itens.push({ i: p + '/' + n, n, p, t: n.endsWith('.pdf') ? 'f' : 'd' }); p += '/' + n; }
  return { raiz: 'r' + ano, nome: '9001 - TESTE', itens };
}
const nada = () => {};
/** deixa as leituras terminarem (com o relógio de mentira, o waitFor não anda) */
const assentar = () => act(async () => { await vi.advanceTimersByTimeAsync(1); });
function abrir(mes: string) {
  const t = renderHook(({ m }) => useComprovantes([m], [BANCO], nada, nada, nada), { initialProps: { m: mes } });
  return { ...t, arquivos: () => t.result.current.bancos[0].meses[0].arquivos.length };
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date(2027, 2, 15) });
  for (const f of [drive.pastaDoCliente, drive.atualizarMapaDoCliente, drive.enviarAoDrive, drive.situacaoDosEnvios]) f.mockReset();
  drive.pastaDoCliente.mockImplementation(async (_: number, meses: string[]) => (meses[0] === '2027-03' ? pasta('2027', '03') : pasta('2026', meses[0].slice(5))));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('mudou o ano com a faixa aberta: lê a pasta do outro ano; o mês do mesmo ano não lê de novo', async () => {
  const t = abrir('2027-03');
  expect(drive.pastaDoCliente).not.toHaveBeenCalled();
  act(() => t.result.current.abrir());
  await assentar();
  expect(t.arquivos()).toBe(1);
  t.rerender({ m: '2027-03' });
  expect(drive.pastaDoCliente).toHaveBeenCalledTimes(1);
  t.rerender({ m: '2026-10' });
  expect(t.result.current.lido).toBe(false);
  await assentar();
  expect(t.arquivos()).toBe(1);
  t.rerender({ m: '2026-09' });
  await act(async () => {});
  expect(drive.pastaDoCliente).toHaveBeenCalledTimes(2);
});

it('sem abrir a faixa, trocar o ano não lê o Drive', async () => {
  const t = abrir('2027-03');
  t.rerender({ m: '2026-10' });
  await act(async () => {});
  expect(drive.pastaDoCliente).not.toHaveBeenCalled();
});

it('a resposta do ano antigo que chega depois é descartada, com o erro dela também', async () => {
  let falhar: (e: Error) => void = () => {};
  drive.pastaDoCliente.mockImplementationOnce(() => new Promise((_, nao) => { falhar = nao; }));
  const t = abrir('2027-03');
  act(() => t.result.current.abrir());
  t.rerender({ m: '2026-10' });
  await assentar();
  expect(t.arquivos()).toBe(1);
  await act(async () => { falhar(new Error('sem internet')); });
  expect([t.arquivos(), t.result.current.erro, t.result.current.lendo]).toEqual([1, '', false]);
});

it('Buscar no Drive com a faixa fechada: vale a leitura que atualiza o mapa', async () => {
  let atualizou = false;
  drive.atualizarMapaDoCliente.mockImplementation(async () => { atualizou = true; });
  drive.pastaDoCliente.mockImplementation(async () => (atualizou ? pasta('2027', '03') : { ...pasta('2027', '03'), itens: [] }));
  const t = abrir('2027-03');
  await act(async () => { t.result.current.buscarNoDrive(); });
  await assentar();
  expect(t.arquivos()).toBe(1);
  expect([t.result.current.lendo, drive.pastaDoCliente.mock.calls.length]).toEqual([false, 2]);
});

it('o robô gravou depois da troca de ano: a releitura usa os meses de agora', async () => {
  drive.enviarAoDrive.mockResolvedValue('envio1');
  drive.situacaoDosEnvios.mockResolvedValue({ envio1: { status: 'pronto' } });
  const t = abrir('2027-03');
  act(() => t.result.current.abrir());
  await assentar();
  expect(t.arquivos()).toBe(1);
  const f = Object.assign(new File(['a'], 'c.pdf'), { arrayBuffer: async () => new ArrayBuffer(1) });
  await act(async () => { t.result.current.doComputador(t.result.current.bancos[0], [f], '2027-03'); });
  expect(drive.enviarAoDrive).toHaveBeenCalledTimes(1);
  t.rerender({ m: '2026-10' });
  await assentar();
  expect(t.arquivos()).toBe(1);
  drive.pastaDoCliente.mockClear();
  await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
  expect(drive.pastaDoCliente.mock.calls.map(c => c[1])).toEqual([['2026-10'], ['2026-10']]);
  expect(t.arquivos()).toBe(1);
});
