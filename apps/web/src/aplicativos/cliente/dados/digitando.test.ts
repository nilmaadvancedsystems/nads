import { describe, expect, it } from 'vitest';
import { celularDigitado, cepDigitado, cpfDigitado, cursorDepoisDe, pisDigitado } from './digitando';

describe('os números que se formatam ao digitar', () => {
  it('CPF: vai ganhando os pontos e o traço, e para nos 11 números', () => {
    expect(['222', '2222', '2222222', '2222222222', '222222222222'].map(cpfDigitado)).toEqual(['222', '222.2', '222.222.2', '222.222.222-2', '222.222.222-22']);
    expect(cpfDigitado('123.456.789-09')).toBe('123.456.789-09');
    expect(cpfDigitado('abc')).toBe('');
  });
  it('apagar não fica preso no ponto', () => expect(cpfDigitado('222.')).toBe('222'));
  it('PIS, CEP e celular', () => {
    expect(pisDigitado('12345678901')).toBe('123.45678.90-1');
    expect(cepDigitado('39550000')).toBe('39550-000');
    expect(celularDigitado('38999990000')).toBe('(38) 99999-0000');
    expect(celularDigitado('3838410000')).toBe('(38) 3841-0000');
    expect(celularDigitado('+55 38 99999-0000')).toBe('(38) 99999-0000');
  });
  it('o cursor fica depois do mesmo número', () => {
    expect(cursorDepoisDe('222.222.2', 4)).toBe(5);
    expect(cursorDepoisDe('222.222.2', 7)).toBe(9);
    expect(cursorDepoisDe('222', 0)).toBe(0);
  });
});
