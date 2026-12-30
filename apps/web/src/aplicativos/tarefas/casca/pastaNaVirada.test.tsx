// @vitest-environment jsdom
// A empresa que só tem pasta no outro ano (a nova, em janeiro de 2027): Empresa › Drive e Cadastro › Fiscal › Documentos abrem a
// pasta dela no ano certo (30/12/2026). Dados inventados.
import { empresas, entregas } from '@nads/core';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const EMPRESA = empresas.EMPRESAS_COM_DP[0];
const m = vi.hoisted(() => ({ drive: null as unknown }));
vi.mock('../dados/repo', () => ({ useDriveDoEntregas: () => m.drive, useRepo: () => ({ listarEmpresas: () => [EMPRESA] }) }));
vi.mock('./departamento', () => ({ useDepartamentoDaTela: () => ({ dep: 'contabil' }) }));
vi.mock('../telas/empresas/andamento', () => ({ useEmpresasPermitidas: () => ({ carregada: true, pode: () => true }) }));
vi.mock('../telas/cadastro/useCadastroAberto', () => ({ useCadastroAberto: () => ({ cadastro: {}, empresa: EMPRESA, carregando: false }) }));
vi.mock('@nads/ui', async original => ({ ...(await original<typeof import('@nads/ui')>()), useRetorno: () => ({ toast: () => {}, modal: async () => null }) }));
const { useEmpresaAberta } = await import('./useEmpresaAberta');
const { useDocumentosDoFiscal } = await import('../telas/cadastro/fiscal/useDocumentosDoFiscal');

const mapa = (ano: string, codigo: string, anos: string[] = []) => entregas.mapaDaRaiz({ pastaNome: ano, pastaId: 'p' + ano, anos: anos.map(nome => ({ nome, id: 'p' + nome })), clientes: [{ id: 'r' + ano, codigo, nome: 'TESTE', nomePasta: codigo + ' - TESTE' }] });
const por = (raiz: entregas.MapaDoDrive, novo: entregas.MapaDoDrive) => { m.drive = { mapa: (ano?: string) => (ano === '2027' ? novo : raiz) }; };
const rota = empresas.rotaDaEmpresa(EMPRESA);
const codigo = String(EMPRESA.codigo);
const abrirDrive = () => {
  const r = renderHook(() => { useEmpresaAberta(rota, 'drive'); return useLocation().search; }, { wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter> });
  return r.result.current;
};
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 5, 12) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('Empresa › Drive: a pasta do outro ano vai com o ?a=; a da raiz, sem', () => {
  por(mapa('2026', '0', ['2027']), mapa('2027', codigo));
  expect(Object.fromEntries(new URLSearchParams(abrirDrive()))).toEqual({ c: 'r2027', a: '2027' });
  por(mapa('2026', codigo, ['2027']), mapa('2027', codigo));
  expect(abrirDrive()).toBe('?c=r2026');
});

it('Cadastro › Fiscal › Documentos: acha a pasta do outro ano, e espera o mapa dele', () => {
  const ver = () => { const v = renderHook(() => useDocumentosDoFiscal(rota)).result.current; return [v.pasta?.noNads, v.mapaCarregado]; };
  por(mapa('2026', '0', ['2027']), mapa('2027', codigo));
  expect(ver()).toEqual(['/tarefas/drive/pastas?a=2027&c=r2027', true]);
  por(mapa('2026', '0', ['2027']), entregas.MAPA_VAZIO);
  expect(ver()).toEqual([undefined, false]);
  por(mapa('2026', codigo, ['2027']), entregas.MAPA_VAZIO);
  expect(ver()).toEqual(['/tarefas/drive/pastas?c=r2026', true]);
});
