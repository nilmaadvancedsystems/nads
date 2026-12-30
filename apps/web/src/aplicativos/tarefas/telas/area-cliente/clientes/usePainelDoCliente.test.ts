// @vitest-environment jsdom
// Os documentos do escritório na virada do ano (30/12/2026): os da pasta do ano novo e os da do anterior. Dados inventados.
import { entregas } from '@nads/core';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ drive: null as unknown }));
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }));
vi.mock('../../../../../comum/modoDesenvolvedor', () => ({ useModoDesenvolvedor: () => [false] }));
vi.mock('../../../dados/repo', () => ({ useDriveDoEntregas: () => m.drive }));
vi.mock('../useLinkDaEmpresa', () => ({ useLinkDaEmpresa: () => ({ acoes: { pode: false, telefoneDe: () => '' }, link: null, carregando: false }) }));
vi.mock('../usePessoasComSenha', () => ({ usePessoasComSenha: () => ({}) }));
const { usePainelDoCliente } = await import('./usePainelDoCliente');

const mapa = (ano: string, anos: string[], codigo = '9001') => entregas.mapaDaRaiz({ pastaNome: ano, pastaId: 'p' + ano, anos: anos.map(nome => ({ nome, id: 'p' + nome })), clientes: [{ id: 'r' + ano, codigo, nome: 'TESTE', nomePasta: codigo + ' - TESTE' }] });
const itens = (id: string) => [
  { i: id + 'a', n: 'ÁREA DO CLIENTE', p: id, t: 'd' }, { i: id + 'e', n: 'DO ESCRITÓRIO', p: id + 'a', t: 'd' },
  { i: id + 'f', n: id + '.pdf', p: id + 'e', t: 'f', m: id.slice(1) + '-01-04' },
];
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 5, 12) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });
const nomes = (raiz: entregas.MapaDoDrive, outro: entregas.MapaDoDrive) => {
  m.drive = { mapa: (ano?: string) => (ano && ano !== raiz.pastaAno?.nome ? outro : raiz), itens: (id: string) => ({ carregados: true, itens: itens(id) }) };
  const d = renderHook(() => usePainelDoCliente(9001, 'TESTE')).result.current.documentos;
  return [d.semPasta, d.carregando, d.lista.map(x => x.nome)];
};

it('em janeiro, junta os dois anos, o mais novo primeiro', () => {
  expect(nomes(mapa('2026', ['2027']), mapa('2027', []))).toEqual([false, false, ['r2027.pdf', 'r2026.pdf']]);
});
it('a empresa só com pasta num dos anos, e em nenhum', () => {
  expect(nomes(mapa('2026', ['2027'], '1'), mapa('2027', []))).toEqual([false, false, ['r2027.pdf']]);
  expect(nomes(mapa('2026', []), mapa('2027', []))).toEqual([false, false, ['r2026.pdf']]);
  expect(nomes(mapa('2026', ['2027'], '1'), mapa('2027', [], '1'))).toEqual([true, false, []]);
});
it('em abril, com a raiz em 2027, os documentos de 2026 continuam', () => {
  vi.setSystemTime(new Date(2027, 3, 2, 12));
  const vivo = { ...mapa('2026', []), aoVivo: true };
  expect(nomes(mapa('2027', ['2026']), vivo)).toEqual([false, false, ['r2027.pdf', 'r2026.pdf']]);
  expect(nomes(mapa('2027', ['2026'], '1'), vivo)).toEqual([false, false, ['r2026.pdf']]);
});
it('o outro ano ainda chegando: carregando, não "sem pasta"', () => {
  expect(nomes(mapa('2026', ['2027'], '1'), entregas.MAPA_VAZIO)).toEqual([false, true, []]);
});
