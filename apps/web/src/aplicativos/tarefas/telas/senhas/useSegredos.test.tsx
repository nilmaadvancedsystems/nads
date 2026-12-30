// @vitest-environment jsdom
// Trocar o arquivo do certificado: a validade e o titular do anterior não ficam, e a senha que não abre não vai para o cofre.
import { cofre as c } from '@nads/core';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { VmCofre } from './useCofre';
import { useSegredos } from './useSegredos';

const m = vi.hoisted(() => ({ retorno: { toast: () => undefined, modal: async () => false } }));
vi.mock('@nads/ui', () => ({ useRetorno: () => m.retorno }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: null }) }));
// o "certificado" dos testes é o texto "senha|validade|titular"; "?" = a biblioteca não entende o arquivo
vi.mock('@nads/core', async original => {
  const core = await original<typeof import('@nads/core')>();
  return { ...core, cofre: { ...core.cofre, lerCertificado: async (arquivo: string, senha: string): Promise<c.LeituraDoCertificado> => {
    const [s, validade, titular] = atob(arquivo).split('|');
    if (s === '?') return { ok: false, erro: 'Não consegui ler este arquivo como certificado (.pfx).' };
    return s === senha ? { ok: true, validade, titular, documento: '' } : { ok: false, erro: 'A senha não abre o certificado.', senhaErrada: true };
  } } };
});

const VELHO = btoa('velha|2020-01-10|EMPRESA VELHA');
let gravado: c.SegredosDaEmpresa;
let mudar: ReturnType<typeof vi.fn>;
let cofre: VmCofre;
beforeEach(() => {
  gravado = { certificado: { nomeArquivo: 'velho.pfx', arquivo: VELHO, senha: 'velha', validade: '2020-01-10', titular: 'EMPRESA VELHA' } };
  mudar = vi.fn(async (_e: string, _c: number | null, parte: (s: c.SegredosDaEmpresa) => c.SegredosDaEmpresa) => (gravado = parte(gravado)));
  cofre = { estado: 'aberto', ocupado: false, itens: new Map(), ler: async () => gravado, mudar } as unknown as VmCofre;
});
afterEach(() => cleanup());

const abrir = async () => {
  const { result } = renderHook(() => useSegredos(cofre, 'EMPRESA INVENTADA', 9001));
  await waitFor(() => expect(result.current.cert.arquivo).toBe(VELHO));
  return result;
};
const trocar = (vm: Awaited<ReturnType<typeof abrir>>, texto: string) => act(async () => { await vm.current.escolherArquivo(new File([texto], 'novo.pfx')); });

it('o arquivo novo com a senha antiga: sem a validade do velho, e não salva', async () => {
  const vm = await abrir();
  await trocar(vm, 'nova|2027-05-20|EMPRESA NOVA');
  expect(vm.current.cert).toMatchObject({ validade: '', titular: '', senha: 'velha' });
  expect(vm.current.certSituacao.situacao).toBe('sem');
  // ainda lendo
  expect(vm.current.certTravado).toBe(true);
  await waitFor(() => expect(vm.current.leitura.erro).toBe('A senha não abre o certificado.'));
  expect(vm.current.certTravado).toBe(true);
  await act(async () => { await vm.current.salvarCert(); });
  expect(mudar).not.toHaveBeenCalled();
  // com a senha certa, salva com a validade do novo
  act(() => vm.current.setCert({ ...vm.current.cert, senha: 'nova' }));
  await waitFor(() => expect(vm.current.certTravado).toBe(false));
  await act(async () => { await vm.current.salvarCert(); });
  expect(gravado.certificado).toMatchObject({ senha: 'nova', validade: '2027-05-20', titular: 'EMPRESA NOVA' });
});

it('o arquivo que a biblioteca não entende pode ser guardado, sem a validade do anterior', async () => {
  const vm = await abrir();
  await trocar(vm, '?');
  await waitFor(() => expect(vm.current.certTravado).toBe(false));
  await act(async () => { await vm.current.salvarCert(); });
  expect(gravado.certificado).toMatchObject({ nomeArquivo: 'novo.pfx', validade: '' });
  expect(gravado.certificado?.titular).toBeUndefined();
});

it('só a observação salva na hora; e escolher de novo o arquivo do cofre volta com a validade dele', async () => {
  const vm = await abrir();
  act(() => vm.current.setCert({ ...vm.current.cert, obs: 'renovar' }));
  expect(vm.current.certTravado).toBe(false);
  await trocar(vm, '?');
  await trocar(vm, atob(VELHO));
  expect(vm.current.cert).toMatchObject({ validade: '10/01/2020', titular: 'EMPRESA VELHA', obs: 'renovar' });
});
