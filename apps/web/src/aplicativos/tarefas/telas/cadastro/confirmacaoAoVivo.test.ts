// @vitest-environment jsdom
// Confirmação aberta no Cadastro (28/12/2026): o que outra pessoa grava enquanto a pergunta está na tela continua gravado.
import { empresas } from '@nads/core';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { repoDoCadastro } from '../../dados/fonte';
import { useContasBancarias } from './bancos/useContasBancarias';
import { useDocumentosDoFiscal } from './fiscal/useDocumentosDoFiscal';
import { usePlanoDeContas } from './plano/usePlanoDeContas';

const cena = vi.hoisted(() => ({ durante: async () => {}, nivel: 'pleno' }));
vi.mock('@nads/ui', async original => ({
  ...(await original<typeof import('@nads/ui')>()),
  useRetorno: () => ({ toast: () => {}, aviso: () => {}, modal: async () => { await cena.durante(); return true; } }),
}));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Teste', departamento: 'contabil', nivel: cena.nivel } }) }));

const cad = empresas.cadastro;
const [A, B, C, D, E] = empresas.EMPRESAS_COM_DP;
const AGORA = new Date('2026-12-28T12:00:00Z');
const repo = () => repoDoCadastro();
const ler = (e: empresas.EmpresaDoEscritorio) => repo().obter(e.nome, e.codigo);
/** outra pessoa grava a razão social enquanto a pergunta está aberta */
const outraPessoa = (e: empresas.EmpresaDoEscritorio) => async () => {
  await repo().salvar(e.nome, { ...(await ler(e)), cnpj: '11222333000181' });
};

async function abrir<T>(e: empresas.EmpresaDoEscritorio, usar: (rota: string) => T) {
  await ler(e);
  const h = renderHook(() => usar(empresas.rotaDaEmpresa(e)));
  await act(async () => {});
  return h;
}

describe('o que outra pessoa grava com a pergunta aberta', () => {
  it('fica depois de trocar o plano de contas', async () => {
    const h = await abrir(A, usePlanoDeContas);
    cena.durante = outraPessoa(A);
    const texto = 'Código;Classificação;Nome\n1;1.1.1;Caixa inventado\n2;1.1.2;Banco inventado';
    const arquivo = { name: 'plano.csv', arrayBuffer: async () => new TextEncoder().encode(texto).buffer } as unknown as File;
    await act(async () => { await h.result.current.importarArquivo(arquivo); });
    expect((await ler(A)).plano?.contas).toBe(2);
    expect((await ler(A)).cnpj).toBe('11222333000181');
  });

  it('fica depois de excluir uma conta', async () => {
    const r = cad.salvarConta(await ler(B), null, { marca: 'sicoob', agencia: '1234', conta: '99999-9', tipo: 'corrente' }, [], 'Teste', AGORA);
    await repo().salvar(B.nome, r.cadastro);
    const h = await abrir(B, useContasBancarias);
    cena.durante = outraPessoa(B);
    await act(async () => { await h.result.current.excluir(h.result.current.linhas[0]); });
    expect((await ler(B)).bancos).toEqual([]);
    expect((await ler(B)).cnpj).toBe('11222333000181');
  });

  it('o júnior vê a conta e não exclui (30/12/2026)', async () => {
    const r = cad.salvarConta(await ler(B), null, { marca: 'sicoob', agencia: '1234', conta: '88888-8', tipo: 'corrente' }, [], 'Teste', AGORA);
    await repo().salvar(B.nome, r.cadastro);
    cena.nivel = 'junior';
    try {
      const h = await abrir(B, useContasBancarias);
      cena.durante = async () => {};
      expect(h.result.current.podeMexer).toBe(false);
      expect(h.result.current.linhas).toHaveLength(1);
      await act(async () => { await h.result.current.excluir(h.result.current.linhas[0]); });
      expect((await ler(B)).bancos).toHaveLength(1);
    } finally { cena.nivel = 'pleno'; }
  });

  it('fica depois de tirar o link de uma planilha', async () => {
    const id = cad.PLANILHAS_DO_FISCAL[0].id;
    const r = cad.definirPlanilhaDoFiscal(await ler(C), id, 'https://drive.google.com/inventado', 'Teste', AGORA);
    await repo().salvar(C.nome, r as empresas.cadastro.CadastroDaEmpresa);
    const h = await abrir(C, useDocumentosDoFiscal);
    cena.durante = outraPessoa(C);
    await act(async () => { await h.result.current.tirarPlanilha(id); });
    expect((await ler(C)).documentosFiscais?.planilhas?.[id]).toBeUndefined();
    expect((await ler(C)).cnpj).toBe('11222333000181');
  });

  async function comDocumentos(e: empresas.EmpresaDoEscritorio) {
    let c = await ler(e);
    for (const nome of ['Primeiro', 'Segundo']) c = cad.acrescentarDocumentoDoFiscal(c, nome, 'https://drive.google.com/' + nome, 'Teste', AGORA) as empresas.cadastro.CadastroDaEmpresa;
    await repo().salvar(e.nome, c);
  }
  const nomes = async (e: empresas.EmpresaDoEscritorio) => ((await ler(e)).documentosFiscais?.outros || []).map(a => a.nome);

  it('tira o documento escolhido, mesmo que a lista tenha mudado de posição', async () => {
    await comDocumentos(D);
    const h = await abrir(D, useDocumentosDoFiscal);
    cena.durante = async () => { await repo().salvar(D.nome, cad.tirarDocumentoDoFiscal(await ler(D), 0, 'Outra', AGORA)); };
    await act(async () => { await h.result.current.tirar(1); });
    expect(await nomes(D)).toEqual([]);
  });

  it('não tira outro documento quando o escolhido já saiu', async () => {
    await comDocumentos(E);
    const h = await abrir(E, useDocumentosDoFiscal);
    cena.durante = async () => { await repo().salvar(E.nome, cad.tirarDocumentoDoFiscal(await ler(E), 0, 'Outra', AGORA)); };
    await act(async () => { await h.result.current.tirar(0); });
    expect(await nomes(E)).toEqual(['Segundo']);
  });
});
