// @vitest-environment jsdom
// O valor e o vencimento lidos do boleto, ainda não salvos, valem no pagamento: nos juros, no desconto e na conta gravada.
import { act, cleanup, renderHook } from '@testing-library/react';
import type { financeiro } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useJanelaDaContaAPagar } from './useJanelaDaContaAPagar';

// banco 001, R$ 150,75 (a mesma linha inventada dos testes de ler o boleto)
const LINHA = '00190000090123456789701234567897512340000015075';
const { repo, caixa } = vi.hoisted(() => ({
  repo: { lista: [] as unknown[], alterarConta: vi.fn(), definirPagamento: vi.fn(), contas: () => ({ lista: repo.lista }), fornecedores: () => ({ lista: [] }) } as Record<string, unknown> & { lista: unknown[]; alterarConta: ReturnType<typeof vi.fn>; definirPagamento: ReturnType<typeof vi.fn> },
  caixa: { plano: () => ({ lista: [] }), salvarLancamento: vi.fn(), excluirLancamento: vi.fn() },
}));
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: '' }));
vi.mock('@nads/ui', () => ({ baixarBytes: vi.fn(), useRetorno: () => ({ toast: vi.fn(), modal: vi.fn() }) }));
vi.mock('../../../../comum/novidades', () => ({ useNovidade: () => true }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana' } }) }));
vi.mock('../../dados/repo', () => ({ useContasPagar: () => repo, useCaixa: () => caixa, useAcesso: () => ({ equipe: () => ({ lista: [] }) }) }));

const conta = (mais: Partial<financeiro.ContaAPagar> = {}): financeiro.ContaAPagar =>
  ({ id: 'c1', numero: 1, fornecedorId: 'f1', documento: '10', emissao: '2026-11-01', vencimento: '2026-12-10', valor: 100, anexos: [], lancadoEm: '', lancadoPor: '', ...mais });
const abrir = () => renderHook(() => useJanelaDaContaAPagar('c1', undefined, vi.fn()));
const lerLinha = (r: { current: ReturnType<typeof useJanelaDaContaAPagar> }) => { act(() => r.current.setLinha(LINHA)); act(() => r.current.lerLinhaDigitada()); };

beforeEach(() => { repo.lista = [conta()]; repo.alterarConta.mockReset(); repo.definirPagamento.mockReset(); caixa.salvarLancamento.mockReset(); caixa.salvarLancamento.mockResolvedValue('l1'); });
afterEach(() => { cleanup(); });

it('os juros e o desconto partem do valor lido do boleto, o mesmo que a tela mostra', () => {
  const { result } = abrir();
  lerLinha(result);
  expect(result.current).toMatchObject({ valorDaConta: 150.75, valorPago: '150,75' });
  act(() => result.current.setJuros('5,00'));
  expect(result.current.valorPago).toBe('155,75');
  act(() => result.current.setDesconto('0,75'));
  expect(result.current.valorPago).toBe('155,00');
});

it('o valor digitado leva o valor pago junto, menos o que a pessoa trocou à mão; vazio, vale o gravado', () => {
  const { result } = abrir();
  act(() => result.current.setValor('120,00'));
  expect(result.current).toMatchObject({ valorDaConta: 120, valorPago: '120,00' });
  act(() => result.current.setValorPago('90,00'));
  act(() => result.current.setValor(''));
  expect(result.current).toMatchObject({ valorDaConta: 100, valorPago: '90,00' });
});

it('Pagar conta grava antes a alteração não salva', async () => {
  const { result } = abrir();
  lerLinha(result);
  await act(() => result.current.pagar());
  expect(repo.alterarConta).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', fornecedorId: 'f1', valor: 150.75, linhaDigitavel: LINHA }), 'Ana');
  expect(repo.alterarConta.mock.calls[0][0].vencimento).not.toBe('2026-12-10');
  expect(repo.definirPagamento).toHaveBeenCalledWith('c1', expect.objectContaining({ valorPago: 150.75 }));
  expect(repo.alterarConta.mock.invocationCallOrder[0]).toBeLessThan(repo.definirPagamento.mock.invocationCallOrder[0]);
});

it('a alteração que não passa na conferência, ou não grava, não paga nem lança no Caixa', async () => {
  const { result } = abrir();
  act(() => result.current.setPeloCaixa(true));
  act(() => result.current.setVencimento('31/02/2027'));
  await act(() => result.current.pagar());
  expect(result.current.erros).toEqual(['Informe um vencimento válido.']);
  expect(result.current.topico).toBe('conta');
  act(() => result.current.setVencimento('20/12/2026'));
  repo.alterarConta.mockRejectedValue(new Error('sem rede'));
  await act(() => result.current.pagar());
  expect(result.current).toMatchObject({ erros: ['sem rede'], fazendo: '' });
  expect(repo.definirPagamento).not.toHaveBeenCalled();
  expect(caixa.salvarLancamento).not.toHaveBeenCalled();
});

it('sem mudança nesta janela, só o pagamento: o que outra pessoa mudou no banco não volta atrás', async () => {
  const { result, rerender } = abrir();
  repo.lista = [conta({ valor: 130, vencimento: '2026-12-15' })];
  rerender();
  expect(result.current.valorDaConta).toBe(130);
  await act(() => result.current.pagar());
  expect(repo.alterarConta).not.toHaveBeenCalled();
  expect(repo.definirPagamento).toHaveBeenCalledTimes(1);
});
