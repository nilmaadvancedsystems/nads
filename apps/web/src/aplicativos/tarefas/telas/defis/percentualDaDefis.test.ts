import { describe, expect, it } from 'vitest';
import { valorDaCelula } from './useModuloDefis';

describe('a parte do sócio digitada com o sinal %', () => {
  const D36 = 'Distribuição de Lucro!D36';
  it('com %, sempre divide por 100, mesmo até 1%', () => {
    expect(valorDaCelula(D36, '1%')).toBe(0.01);
    expect(valorDaCelula(D36, '0,5%')).toBe(0.005);
    expect(valorDaCelula(D36, '99%')).toBe(0.99);
  });
  it('sem %, segue a regra de antes', () => {
    expect(valorDaCelula(D36, '0,5')).toBe(0.5);
    expect(valorDaCelula(D36, '50')).toBe(0.5);
  });
});
