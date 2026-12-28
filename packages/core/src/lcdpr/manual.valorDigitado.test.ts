// O valor digitado na janela do lançamento e nas parcelas (28/12/2026): o ponto é de milhar.
import { describe, expect, it } from 'vitest';
import { configPadrao, lancamentoDoRascunho, numeroDaCelula, problemasDoRascunho, rascunhoNovo, valorDigitado } from '.';

const c = configPadrao();
const rascunho = (valor: string) => ({ ...rascunhoNovo(c), data: '05/10/2026', valor, contaDeved: '924', contaCred: '35', historico: 'x' });
const gravado = (valor: string) => lancamentoDoRascunho(rascunho(valor), c, { id: 1 }).valor;

describe('o valor digitado', () => {
  it('sem os centavos, o ponto é o de milhar', () => {
    expect(['1.500', '12.345', '1.234.567', 'R$ 1.500'].map(gravado)).toEqual([1500, 12345, 1234567, 1500]);
  });
  it('com a vírgula ou com os centavos depois do ponto, como antes', () => {
    expect(['1.500,50', '1500,5', '1500.50', '1500', '0.500'].map(gravado)).toEqual([1500.5, 1500.5, 1500.5, 1500, 0.5]);
  });
  it('o que não é valor continua faltando', () => {
    expect(problemasDoRascunho(rascunho('abc'), '2026-10')).toEqual(['o valor']);
    expect(valorDigitado('')).toBe(0);
  });
  it('a célula da planilha não muda', () => {
    expect([numeroDaCelula('12.345'), numeroDaCelula(12.345)]).toEqual([12.345, 12.345]);
  });
});
