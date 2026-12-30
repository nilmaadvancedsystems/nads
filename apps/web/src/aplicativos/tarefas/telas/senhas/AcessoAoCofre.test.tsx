// @vitest-environment jsdom
// Senhas › Acesso mostra de quem o acesso foi tirado, e a tela de quem foi tirado não oferece o código (30/12/2026). Tudo inventado.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ vm: {} as Record<string, unknown> }));
vi.mock('./useCofre', () => ({ useCofre: () => m.vm }));
vi.mock('../cadastro/responsaveis/FotoDaPessoa', () => ({ FotoDaPessoa: () => null }));
const { AcessoAoCofre } = await import('./AcessoAoCofre');

const login = (id: string, nome: string) => ({ id, nome, liberadoEm: '2026-12-01T12:00:00Z', liberadoPor: 'Teste' });
const tirado = { alvo: 'caio', tirado: 'pessoa', nome: 'Caio Teste', tiradoPor: 'Ana Teste', tiradoEm: '2026-12-30T12:00:00Z' };
const base = () => ({ estado: 'aberto', meuId: 'ana-ap', ocupado: false, pedidos: [], tirados: [tirado], podeUsarCodigo: true, fotoDe: () => ({ foto: null, iniciais: 'XX' }),
  comAcesso: [login('ana-ap', 'Ana Teste'), login('bia-1', 'Bia Teste'), login('bia-2', 'Bia Teste'), login('outra-1', 'Bia Teste')], tirarAcesso: vi.fn(), devolver: vi.fn() });
afterEach(() => cleanup());

it('mostra quem foi tirado com o Liberar de novo; o Tirar o acesso é um só por pessoa, e o nome igual não junta duas contas', () => {
  const vm = m.vm = base();
  render(<AcessoAoCofre />);
  expect(screen.getByText('Caio Teste')).toBeTruthy();
  fireEvent.click(screen.getByText('Liberar de novo'));
  expect(vm.devolver).toHaveBeenCalledWith(tirado);
  expect(screen.getAllByText('Bia Teste')).toHaveLength(2);
  fireEvent.click(screen.getAllByText('Bia Teste')[0]);
  fireEvent.click(screen.getByText('Tirar o acesso'));
  expect(vm.tirarAcesso).toHaveBeenCalledWith(expect.objectContaining({ id: 'bia-1' }));
});

it('para quem foi tirado: diz que foi tirado, sem o código de recuperação', () => {
  m.vm = { ...base(), estado: 'tirado', podeUsarCodigo: false };
  render(<AcessoAoCofre />);
  expect(screen.getByText('O seu acesso foi tirado')).toBeTruthy();
  expect(screen.queryByLabelText('Código de recuperação')).toBeNull();
});
