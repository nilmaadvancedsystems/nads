import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../tipos';
import { pareceDeOutraConta } from './importacao';

const conta = (passo: number, n = 20): Lancamento[] => Array.from({ length: n }, (_, i) => ({ data: '2026-09-' + String(i + 1).padStart(2, '0'), valor: 1000 + i * passo, historico: 'x' }));
const lido = (lancamentos: Lancamento[]) => ({ nome: '09-2026.pdf', lancamentos, erro: null });

describe('o PDF do Drive que é de outra conta do mesmo banco (28/12/2026, na 174)', () => {
  it('o do mesmo movimento serve, mesmo com o sinal lido ao contrário ou com lançamentos a menos', () => {
    expect(pareceDeOutraConta(conta(7), undefined, lido(conta(7)))).toBe(false);
    expect(pareceDeOutraConta(conta(7), undefined, lido(conta(7).slice(0, 12).map(l => ({ ...l, valor: -l.valor }))))).toBe(false);
  });
  it('o de outro movimento no mesmo mês, não', () => expect(pareceDeOutraConta(conta(7), undefined, lido(conta(13)))).toBe(true));
  it('o de poucos lançamentos, nenhum igual, também é de outra conta', () => {
    expect(pareceDeOutraConta(conta(7), undefined, lido(conta(7, 5).map(l => ({ ...l, valor: l.valor + 3 }))))).toBe(true);
    expect(pareceDeOutraConta(conta(7), undefined, lido(conta(7, 5)))).toBe(false);
  });
  it('com poucos lançamentos ou de outro mês, não dá para dizer', () => {
    expect(pareceDeOutraConta(conta(7, 5), undefined, lido(conta(13)))).toBe(false);
    expect(pareceDeOutraConta(conta(7), undefined, lido(conta(13).map(l => ({ ...l, data: l.data.replace('-09-', '-08-') }))))).toBe(false);
  });
});
