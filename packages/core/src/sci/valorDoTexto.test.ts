// O valor colado ou digitado no formato americano (28/12/2026): o separador que vem por último é o decimal.
import { describe, expect, it } from 'vitest';
import { lancamentosDoTexto, valorDoTexto } from './index';

describe('o valor digitado', () => {
  it('com vírgula e ponto, o último é o decimal, mantendo o sinal', () => {
    expect(valorDoTexto('2,700.00')).toBe(270000);
    expect(valorDoTexto('1,234.56')).toBe(123456);
    expect(valorDoTexto('-1,234,567.89')).toBe(-123456789);
    expect(valorDoTexto('-2.700,00')).toBe(-270000);
    expect(lancamentosDoTexto('05/10/2026\t7\t5\t2,700.00\t367\tx\t1', 2026)[0].valor).toBe(270000);
  });

  it('o brasileiro continua', () => {
    expect([valorDoTexto('1.234'), valorDoTexto('2.700,00'), valorDoTexto('1234.56'), valorDoTexto('2,70'), valorDoTexto('1,5')])
      .toEqual([123400, 270000, 123456, 270, 150]);
  });

  it('o milhar americano mal formado não é valor', () => {
    expect(valorDoTexto('1,23.45')).toBeNaN();
  });
});
