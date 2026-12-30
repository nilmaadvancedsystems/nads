// @vitest-environment jsdom
// O Desfazer da configuração em bloco volta só o que o bloco mudou: o que foi marcado na empresa depois do Aplicar fica.
import { areaCliente as ac, empresas as em } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useEmBloco } from './useEmBloco';

vi.mock('@nads/ui', () => ({ useRetorno: () => ({ modal: async () => true, toast: () => {} }) }));

const cad = em.cadastro;
type Cadastro = em.cadastro.CadastroDaEmpresa;
const NOME = 'Empresa Inventada';
let banco: Cadastro;
const gravar = async (_nome: string, _codigo: number | null, f: (c: Cadastro) => Cadastro) => { banco = f(banco); };
const linhaDe = (c: Cadastro) => ({
  codigo: 999999, nome: NOME, ligado: cad.relacaoLigada(c), desmarcados: c.relacaoDesmarcados || [], extras: c.relacaoExtras || [], obrigatorios: c.relacaoObrigatorios || [],
  opcoes: ac.opcoesDaRelacao({ segmentos: ['comercio'], bancos: [], extras: c.relacaoExtras, obrigatorios: c.relacaoObrigatorios }, c.relacaoDesmarcados || [], '2026-11'),
});

beforeEach(() => { banco = { ...cad.cadastroVazio(NOME, 999999), relacaoDesmarcados: ['saidas'], relacaoExtras: ['agua'] }; });
afterEach(() => { cleanup(); });

/** aplica "pede energia e saídas, não pede entradas nem água" com a tela mostrando `naTela` */
async function aplicar(naTela = banco, passo?: 'nao') {
  const linhas = [linhaDe(naTela)];
  const { result } = renderHook(() => useEmBloco({ linhas, achadas: linhas, gravar, por: 'Fulano' }));
  act(() => {
    result.current.marcar(NOME); if (passo) result.current.mudarPassoAPasso(passo);
    result.current.escolher('energia', 'opcional'); result.current.escolher('saidas', 'opcional');
    result.current.escolher('entradas', 'nao'); result.current.escolher('agua', 'nao');
  });
  await act(() => result.current.aplicar());
  expect(banco).toMatchObject({ relacaoDesmarcados: ['entradas'], relacaoExtras: expect.arrayContaining(['energia']) });
  return result;
}

it('desfazer logo em seguida volta ao que era', async () => {
  const vm = await aplicar(banco, 'nao');
  expect(cad.relacaoLigada(banco)).toBe(false);
  await act(() => vm.current.voltarAtras());
  expect(banco).toMatchObject({ relacaoNaArea: true, relacaoDesmarcados: ['saidas'], relacaoExtras: ['agua'] });
  expect(vm.current.quantasDesfaz).toBe(0);
});

it('o que foi mudado na empresa depois do Aplicar fica', async () => {
  const vm = await aplicar();
  banco = cad.marcarExtraNaRelacao(banco, { id: 'proprio-Frete', rotulo: 'Frete' }, true, 'Beltrano', new Date());
  banco = cad.marcarNaRelacao(banco, { id: 'distribuicao', rotulo: 'Distribuição' }, false, 'Beltrano', new Date());
  banco = cad.ligarRelacaoNaArea(banco, false, [], 'Beltrano', new Date());
  await act(() => vm.current.voltarAtras());
  expect([...banco.relacaoExtras!].sort()).toEqual(['agua', 'proprio-Frete']);
  expect([...banco.relacaoDesmarcados!].sort()).toEqual(['distribuicao', 'saidas']);
  // o bloco não mexeu no passo a passo: o desligado depois continua desligado
  expect(cad.relacaoLigada(banco)).toBe(false);
});

it('o que o bloco mudou e já voltou à mão não se repete na lista', async () => {
  const vm = await aplicar();
  banco = cad.marcarExtraNaRelacao(banco, { id: 'agua', rotulo: 'Água' }, true, 'Beltrano', new Date());
  await act(() => vm.current.voltarAtras());
  expect(banco.relacaoExtras).toEqual(['agua']);
});

it('com a tela atrasada, o antes é o do cadastro na hora de gravar', async () => {
  const velha = banco;
  banco = cad.marcarExtraNaRelacao(banco, { id: 'proprio-Frete', rotulo: 'Frete' }, true, 'Beltrano', new Date());
  const vm = await aplicar(velha);
  await act(() => vm.current.voltarAtras());
  expect([...banco.relacaoExtras!].sort()).toEqual(['agua', 'proprio-Frete']);
});

// 30/12/2026: "se ja estiver ativado, da o feedback de ativado, nao somente a legenda embaixo"
it('os botões acendem como as marcadas estão, e clicar no que já vale desfaz a escolha', async () => {
  banco = { ...banco, relacaoObrigatorios: ['entradas'] };
  const outra = { ...linhaDe({ ...banco, relacaoObrigatorios: [], relacaoDesmarcados: [] }), nome: 'Outra' };
  const linhas = [linhaDe(banco), outra];
  const { result: r } = renderHook(() => useEmBloco({ linhas, achadas: linhas, gravar, por: 'Fulano' }));
  expect(r.current.documento('entradas').aceso).toBe('');
  act(() => r.current.marcar(NOME));
  expect(['entradas', 'saidas', 'agua', 'comprovantes'].map(d => r.current.documento(d).aceso)).toEqual(['obrigatorio', 'nao', 'opcional', 'opcional']);
  expect(r.current.passo).toMatchObject({ aceso: 'sim', nova: false });
  expect(r.current.documento('nfse').naoTem).toBe(true);
  act(() => r.current.escolher('entradas', 'nao'));
  expect(r.current.documento('entradas')).toMatchObject({ aceso: 'nao', nova: true });
  act(() => r.current.escolher('entradas', 'obrigatorio'));
  expect(r.current.documento('entradas')).toMatchObject({ aceso: 'obrigatorio', nova: false });
  // com as duas marcadas, cada uma de um jeito: nenhum aceso, e a conta em cada botão
  act(() => r.current.marcar('Outra'));
  expect(r.current.documento('entradas')).toMatchObject({ aceso: '', varia: true, quantas: { obrigatorio: 1, opcional: 1 } });
  act(() => { r.current.marcar('Outra'); r.current.escolher('agua', 'obrigatorio'); });
  await act(() => r.current.aplicar());
  expect(banco.relacaoObrigatorios).toEqual(['entradas', 'agua']);
  await act(() => r.current.voltarAtras());
  expect(banco.relacaoObrigatorios).toEqual(['entradas']);
});
