// @vitest-environment jsdom
// Importar certificados (30/12/2026): o velho não entra no cofre por cima do que vence depois. Dados inventados.
import { cofre as c, formatos } from '@nads/core';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ImportarCertificados } from './ImportarCertificados';
import type { VmCofre } from './useCofre';
import { useImportarCertificados } from './useImportarCertificados';

const m = vi.hoisted(() => ({ toast: vi.fn(), clientes: { lista: [] } }));
vi.mock('@nads/ui', () => ({
  useRetorno: () => ({ toast: m.toast }), useJanela: () => {}, Icone: () => null, BotaoFechar: () => null, MenuSuspenso: () => null, CampoArquivo: () => null,
  BotaoAcao: ({ children }: { children: unknown }) => <button>{children as string}</button>,
}));
vi.mock('../../dados/repo', () => ({ useGmailDoEntregas: () => ({ clientes: () => m.clientes }) }));
vi.mock('./SegredosDaEmpresa', () => ({ Senha: ({ valor, onMudar, rotulo }: { valor: string; onMudar: (v: string) => void; rotulo: string }) => <input aria-label={rotulo} value={valor} onChange={e => onMudar(e.target.value)} /> }));
// o "certificado" dos testes é o texto da validade
vi.mock('@nads/core', async original => {
  const core = await original<typeof import('@nads/core')>();
  return { ...core, cofre: { ...core.cofre, lerCertificado: async (arquivo: string) => ({ ok: true, validade: atob(arquivo), titular: 'TITULAR', documento: '' }) } };
});

const A = { nome: 'EMPRESA INVENTADA A', codigo: 9001 }, B = { nome: 'EMPRESA INVENTADA B', codigo: 9002 };
const certificado = (validade: string) => ({ nomeArquivo: validade + '.pfx', arquivo: btoa(validade), senha: 'x', validade });
let noCofre: Map<string, c.SegredosDaEmpresa>;
let fechado: boolean;
let cofre: VmCofre;
beforeEach(() => {
  m.toast.mockReset();
  noCofre = new Map();
  fechado = false;
  cofre = { mudar: async (e: string, _c: number | null, parte: (s: c.SegredosDaEmpresa) => c.SegredosDaEmpresa) => {
    if (fechado) return null;
    const k = formatos.slug(e), novo = parte(noCofre.get(k) || {});
    noCofre.set(k, novo);
    return novo;
  } } as unknown as VmCofre;
});
afterEach(cleanup);
const validadeDe = (e: { nome: string }) => noCofre.get(formatos.slug(e.nome))?.certificado?.validade;

async function comFila(itens: [string, { nome: string; codigo: number }][]) {
  const { result } = renderHook(() => useImportarCertificados(cofre));
  await act(async () => { await result.current.adicionar(itens.map(([v], i) => new File([v], i + '.pfx'))); });
  act(() => { itens.forEach(([, e], i) => result.current.escolherEmpresa(result.current.fila[i].id, e)); });
  for (const x of result.current.fila) act(() => { result.current.senha(x.id, 'x'); });
  await waitFor(() => expect(result.current.fila.every(x => x.validade)).toBe(true));
  return result;
}

it('o cofre com um mais novo não é trocado, e os seguintes entram', async () => {
  noCofre.set(formatos.slug(A.nome), { gov: { login: 'l', senha: 's' }, certificado: certificado('2027-05-10') });
  const vm = await comFila([['2026-05-10', A], ['2026-08-10', B]]);
  await act(() => vm.current.guardar());
  expect(validadeDe(A)).toBe('2027-05-10');
  expect(validadeDe(B)).toBe('2026-08-10');
  expect(vm.current.fila).toMatchObject([{ motivo: 'O cofre já tem um mais novo, até 10/05/2027' }]);
  expect(vm.current.prontos).toBe(0);
  expect(m.toast.mock.calls).toEqual([['1 certificado salvo no cofre.']]);
});

it('dois ou mais da mesma empresa: só o que vence por último, em qualquer ordem', async () => {
  const vm = await comFila([['2027-05-10', A], ['2025-05-10', A], ['2026-05-10', A]]);
  expect(vm.current.prontos).toBe(1);
  await act(() => vm.current.guardar());
  expect(validadeDe(A)).toBe('2027-05-10');
  expect(vm.current.fila.map(x => x.motivo)).toEqual(Array(2).fill('Fica o outro desta empresa, até 10/05/2027'));
  // e o segundo Salvar não põe os velhos
  await act(() => vm.current.guardar());
  expect(validadeDe(A)).toBe('2027-05-10');
});

it('com a mesma validade grava (para corrigir o arquivo ou a senha), e o vencido entra onde não há nenhum', async () => {
  noCofre.set(formatos.slug(A.nome), { certificado: { ...certificado('2027-05-10'), senha: 'errada' } });
  const vm = await comFila([['2027-05-10', A], ['2020-01-10', B]]);
  expect(vm.current.fila.map(x => x.vencido)).toEqual([false, true]);
  await act(() => vm.current.guardar());
  expect(noCofre.get(formatos.slug(A.nome))?.certificado?.senha).toBe('x');
  expect(validadeDe(B)).toBe('2020-01-10');
  expect(vm.current.fila).toEqual([]);
});

it('o cofre que não gravou: o item continua na fila e não conta como salvo', async () => {
  const vm = await comFila([['2027-05-10', A]]);
  fechado = true;
  await act(() => vm.current.guardar());
  expect(vm.current.fila).toHaveLength(1);
  expect(m.toast.mock.calls).toEqual([['Não salvou: o cofre está fechado.']]);
});

it('o vencido aparece em vermelho', async () => {
  const { container } = render(<ImportarCertificados cofre={cofre} fechar={() => {}} />);
  await act(async () => { fireEvent.drop(container.querySelector('.cert-soltar')!, { dataTransfer: { files: [new File(['2020-01-10'], 'a.pfx')] } }); });
  fireEvent.change(await screen.findByLabelText('Senha de a.pfx'), { target: { value: 'x' } });
  expect((await screen.findByText('Venceu em 10/01/2020')).className).toContain('badge-bad');
});
