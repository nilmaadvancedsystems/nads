// 17/12/2026: o mesmo pagamento em dois comprovantes (o "entre contas" e o "Pix efetivação"; o digital e o escaneado).
// Dados inventados, na mesma forma dos reais.
import { describe, expect, it } from 'vitest';
import { comprovantesRepetidos, mesmoPagamento } from './regras/repetidos';

const c = (id: string, o: { data?: string; valor?: number; favorecido?: string; documento?: string; recebido?: boolean } = {}) =>
  ({ id, data: '2026-08-10', valor: 15000, favorecido: '', documento: '', ...o });
const nenhum = () => false;

describe('mesmoPagamento', () => {
  it('mesmo valor e dia, um sem nome: é o mesmo', () => {
    expect(mesmoPagamento(c('a', { favorecido: 'MADEIRAS EXEMPLO LTDA', documento: '11222333000181' }), c('b'))).toBe(true);
  });
  it('a 1 dia é o mesmo; a 2 dias, não', () => {
    expect(mesmoPagamento(c('a'), c('b', { data: '2026-08-11' }))).toBe(true);
    expect(mesmoPagamento(c('a'), c('b', { data: '2026-08-12' }))).toBe(false);
  });
  it('valor diferente, sentido diferente ou sem data: não', () => {
    expect(mesmoPagamento(c('a'), c('b', { valor: 15001 }))).toBe(false);
    expect(mesmoPagamento(c('a'), c('b', { recebido: true }))).toBe(false);
    expect(mesmoPagamento(c('a'), c('b', { data: '' }))).toBe(false);
  });
  it('o nome cortado é o mesmo; outra pessoa, não', () => {
    expect(mesmoPagamento(c('a', { favorecido: 'JOAO DA SILVA FICTICIO' }), c('b', { favorecido: 'JOAO SILVA FICT' }))).toBe(true);
    expect(mesmoPagamento(c('a', { favorecido: 'JOAO DA SILVA FICTICIO' }), c('b', { favorecido: 'MARIA SOUZA' }))).toBe(false);
  });
  it('o documento manda: igual é o mesmo, diferente não', () => {
    expect(mesmoPagamento(c('a', { documento: '12345678909', favorecido: 'JOAO' }), c('b', { documento: '12345678909', favorecido: 'J SILVA' }))).toBe(true);
    expect(mesmoPagamento(c('a', { documento: '12345678909' }), c('b', { documento: '98765432100' }))).toBe(false);
  });
});

describe('comprovantesRepetidos', () => {
  it('o principal é o com mais dados, mesmo que o outro tenha casado (o "entre contas" × o Pix)', () => {
    const entreContas = c('ec', { favorecido: 'MADEIRAS EXEMPLO COMERCIO LTDA', documento: '11222333000181' });
    const pix = c('pix', { favorecido: 'MADEIRAS EXEMPLO' });
    const r = comprovantesRepetidos([pix, entreContas], id => id === 'pix');
    expect([...r]).toEqual([['pix', 'ec']]);
  });
  it('no empate de dados, o principal é o que casou (o digital × o escaneado)', () => {
    const digital = c('dig', { favorecido: 'FORNECEDOR FICTICIO', documento: '11222333000181' });
    const escaneado = c('esc', { favorecido: 'FORNECEDOR FICTICIO', documento: '11222333000181' });
    expect([...comprovantesRepetidos([digital, escaneado], id => id === 'esc')]).toEqual([['dig', 'esc']]);
    expect([...comprovantesRepetidos([digital, escaneado], nenhum)]).toEqual([['esc', 'dig']]);
  });
  it('dois que casaram com linhas diferentes não são repetidos (dois Pix iguais no dia)', () => {
    const a = c('a', { favorecido: 'JOAO FICTICIO' }), b = c('b', { favorecido: 'JOAO FICTICIO' });
    expect(comprovantesRepetidos([a, b], () => true).size).toBe(0);
  });
  it('o terceiro sem linha vira repetido de um dos que casaram', () => {
    const a = c('a', { favorecido: 'JOAO FICTICIO' }), b = c('b', { favorecido: 'JOAO FICTICIO' }), x = c('x');
    const r = comprovantesRepetidos([a, b, x], id => id !== 'x');
    expect(r.size).toBe(1);
    expect(['a', 'b']).toContain(r.get('x'));
  });
  it('pagamentos diferentes ficam de fora', () => {
    expect(comprovantesRepetidos([c('a', { favorecido: 'JOAO' }), c('b', { favorecido: 'MARIA' }), c('d', { valor: 999 })], nenhum).size).toBe(0);
  });
});
