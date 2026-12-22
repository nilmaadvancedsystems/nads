// @vitest-environment jsdom
// O nome do convidado: o Enter e a saída do campo salvam; o Esc descarta (22/12/2026, o teclado dos menus).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TrocaDeConvidado } from './TrocaDeConvidado';

const mudar = vi.hoisted(() => vi.fn());
vi.mock('./useTrocaDeConvidado', () => ({
  useTrocaDeConvidado: () => ({
    ligado: true, eu: 'Vitor', sendoEu: true, podeImitar: false, imitando: null, setores: [], niveis: [], mudar,
    convidados: [{ uid: 'c1', nome: 'Ana', departamento: 'fiscal', nivel: 'pleno', resumo: 'Fiscal', ativo: false }],
  }),
}));
afterEach(() => { cleanup(); mudar.mockClear(); });

function digitar(nome: string) {
  render(<TrocaDeConvidado />);
  const botao = screen.getByTitle('Setor e hierarquia de Ana');
  botao.focus();
  fireEvent.click(botao, { detail: 0 });
  const campo = screen.getByLabelText<HTMLInputElement>('Nome');
  expect(document.activeElement).toBe(campo);
  fireEvent.change(campo, { target: { value: nome } });
  return { botao, campo };
}

it('o Esc fecha sem salvar o nome e devolve o foco ao botão', () => {
  const { botao, campo } = digitar('Bia');
  fireEvent.keyDown(campo, { key: 'Escape' });
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(botao);
  expect(mudar).not.toHaveBeenCalled();
});

it('o Enter salva', () => {
  const { campo } = digitar(' Bia ');
  fireEvent.keyDown(campo, { key: 'Enter' });
  expect(mudar.mock.calls).toEqual([['c1', { nome: 'Bia' }]]);
});
