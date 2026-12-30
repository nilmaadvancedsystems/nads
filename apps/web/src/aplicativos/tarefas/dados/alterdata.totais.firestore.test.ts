// Os totais da DEFIS com o NADS aberto de um dia para o outro (30/12/2026): relidos uma vez por dia, sem piscar a planilha.
import { defis } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let versao = '1', falhar = false, doCache = false, leituras = 0;
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...p: string[]) => p.join('/'), collection: () => '', query: () => '', where: () => '', onSnapshot: () => () => {},
  getDocs: () => Promise.resolve({ docs: [] }), addDoc: () => Promise.resolve(), setDoc: () => Promise.resolve(), updateDoc: () => Promise.resolve(),
  getDoc: () => {
    leituras++;
    return falhar ? Promise.reject(Object.assign(new Error('sem internet'), { code: 'unavailable' })) : Promise.resolve({ metadata: { fromCache: doCache }, data: () => ({ formato: defis.FORMATO_DOS_TOTAIS, versao, json: JSON.stringify({ entradas: [], saidas: [], duplicatas: [], servicos: [], estoque: [] }) }) });
  },
}));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: <F>(f: F) => f }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
const { criarAlterdataFirestore } = await import('./alterdata.firestore');

beforeEach(() => { versao = '1'; falhar = false; doCache = false; leituras = 0; vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 11, 15)); });
afterEach(() => { vi.useRealTimers(); });

const abrir = async () => {
  const repo = criarAlterdataFirestore(() => null);
  const ler = () => repo.totaisDoFiscal(1, 2026);
  expect(ler().carregado).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(ler()).toMatchObject({ carregado: true, versao: '1' });
  return ler;
};

it('no mesmo dia, lê uma vez só; de madrugada ainda não relê, porque o robô está gravando', async () => {
  const ler = await abrir();
  vi.setSystemTime(new Date(2027, 0, 12, 2));
  ler(); ler();
  expect(leituras).toBe(1);
});

it('no outro dia relê uma vez, com os números antigos na tela até chegarem os novos', async () => {
  const ler = await abrir();
  versao = '2';
  vi.setSystemTime(new Date(2027, 0, 12, 8));
  expect([ler(), ler()].map(t => [t.carregado, t.versao])).toEqual([[true, '1'], [true, '1']]);
  await vi.advanceTimersByTimeAsync(1);
  expect(ler().versao).toBe('2');
  expect(leituras).toBe(2);
});

it('a releitura que falha mantém os números, não insiste a cada desenho e tenta de novo depois de 1 minuto', async () => {
  const ler = await abrir();
  falhar = true;
  vi.setSystemTime(new Date(2027, 0, 12, 8));
  ler();
  await vi.advanceTimersByTimeAsync(6000);
  expect(ler()).toMatchObject({ carregado: true, versao: '1' });
  expect(ler().erro).toBeFalsy();
  expect(leituras).toBe(2);
  falhar = false; versao = '2';
  await vi.advanceTimersByTimeAsync(60_000);
  ler(); ler();
  await vi.advanceTimersByTimeAsync(1);
  expect([ler().versao, leituras]).toEqual(['2', 3]);
});

it('a resposta guardada no navegador, antes de a rede voltar, não vale como a leitura do dia', async () => {
  const ler = await abrir();
  doCache = true;
  vi.setSystemTime(new Date(2027, 0, 12, 8));
  ler();
  await vi.advanceTimersByTimeAsync(1000);
  ler();
  expect([ler().versao, leituras]).toEqual(['1', 2]);
  doCache = false; versao = '2';
  await vi.advanceTimersByTimeAsync(60_000);
  ler();
  await vi.advanceTimersByTimeAsync(1);
  expect(ler().versao).toBe('2');
  await vi.advanceTimersByTimeAsync(120_000);
  ler();
  expect(leituras).toBe(3);
});

it('a primeira leitura também: mostra o que havia guardado e relê do servidor depois', async () => {
  doCache = true;
  const ler = await abrir();
  doCache = false; versao = '2';
  await vi.advanceTimersByTimeAsync(61_000);
  expect(ler().versao).toBe('1');
  await vi.advanceTimersByTimeAsync(1);
  expect([ler().versao, leituras]).toEqual(['2', 2]);
});
