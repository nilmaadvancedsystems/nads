// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChequeEspecial } from './ChequeEspecial';

const h = vi.hoisted(() => ({ semAbertura: true }));
vi.mock('./useChequeEspecial', () => ({
  useChequeEspecial: () => ({
    carregado: true, link: '', copiarLink: () => {}, gravarConta: () => {}, baixar: () => {},
    bancos: [{ id: 'b', nome: 'Banco', marca: 'b', conta: '', contaBanco: '1', contaCheque: '2', origemDoCheque: '', noCadastro: true, negativos: 1,
      dias: [{ data: '02/03/2026', saldo: '-10,00' }], total: '10,00', pendencias: 0, semRazao: [], semAbertura: h.semAbertura, importacao: {} }],
  }),
}));
vi.mock('../../../../../../comum/BotaoImportarNoAlterdata', () => ({ BotaoImportarNoAlterdata: () => null }));

describe('o aviso do extrato sem o saldo anterior (28/12/2026)', () => {
  afterEach(cleanup);
  const aviso = () => screen.queryByText('Este extrato veio sem o saldo anterior: confira antes de baixar.');
  it('aparece junto do banco, sem travar o Baixar', () => {
    h.semAbertura = true;
    render(<ChequeEspecial />);
    expect(aviso()).not.toBeNull();
    expect((screen.getByRole('button', { name: /Baixar/ }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('com o saldo, não aparece', () => {
    h.semAbertura = false;
    render(<ChequeEspecial />);
    expect(aviso()).toBeNull();
  });
});
