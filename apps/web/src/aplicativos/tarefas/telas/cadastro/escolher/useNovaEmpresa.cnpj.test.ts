// @vitest-environment jsdom
// Empresa nova (28/12/2026): o CNPJ digitado não pode sumir calado quando a Receita não responde ou não se clica em Buscar.
import { empresas } from '@nads/core';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { repoDoCadastro } from '../../../dados/fonte';
import { useNovaEmpresa } from './useNovaEmpresa';

vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Teste' } }) }));
vi.mock('../../../dados/receita', () => ({ consultarCnpj: () => Promise.reject(new Error('A Receita não respondeu')) }));

const envolver = ({ children }: { children: ReactNode }) => createElement(MemoryRouter, null, children);

async function cadastrar(nome: string, cnpj: string) {
  const h = renderHook(() => useNovaEmpresa(() => {}), { wrapper: envolver });
  act(() => h.result.current.setCnpj(cnpj));
  await act(async () => { await h.result.current.buscar(); });
  act(() => { h.result.current.setNome(nome); h.result.current.setRegime('Simples'); });
  await act(async () => { await h.result.current.cadastrar(); });
  return { erros: h.result.current.erros, cadastro: await repoDoCadastro().obter(nome, null) };
}

describe('Empresa nova: o CNPJ digitado', () => {
  it('grava o CNPJ válido mesmo sem a resposta da Receita', async () => {
    const r = await cadastrar('INVENTADA UM LTDA', '11.222.333/0001-81');
    expect(r.erros).toEqual([]);
    expect(r.cadastro.cnpj).toBe('11222333000181');
    expect(empresas.cadastro.cnpjValido(r.cadastro.cnpj || '')).toBe(true);
  });

  it('avisa e não cadastra quando o CNPJ digitado não confere', async () => {
    const r = await cadastrar('INVENTADA DOIS LTDA', '11.222.333/0001-82');
    expect(r.erros.join(' ')).toContain('CNPJ');
    expect(r.cadastro.nova).toBeUndefined();
  });
});
