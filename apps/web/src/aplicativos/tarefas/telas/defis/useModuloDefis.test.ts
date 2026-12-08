import { describe, expect, it } from 'vitest';
import { repetirParaBaixo } from './useJanelaDoDigitado';
import { entregaDefis } from './useModuloDefis';

describe('quais empresas a DEFIS mostra', () => {
  it('só as do Simples; sem regime no cadastro, também', () => {
    expect(['Simples', '', 'Presumido', 'Real', 'MEI', 'Física', 'Isentas'].filter(entregaDefis)).toEqual(['Simples', '']);
  });
});

describe('repetir o valor nos meses vazios', () => {
  it('desce o último digitado e não mexe no mês que vem do Alterdata', () => {
    expect(repetirParaBaixo(['', '800,00', '', '', '900,00', ''], [0, 0, 0, 750, 0, 0])).toEqual(['', '800,00', '800,00', '', '900,00', '900,00']);
  });
});
