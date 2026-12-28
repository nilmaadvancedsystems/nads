import { describe, expect, it } from 'vitest';
import { documentoCombina } from './documentoNaBusca';

describe('documentoCombina', () => {
  it('no de números, só os números da busca, como antes', () => {
    expect(documentoCombina('12345678000190', '12.345', 3)).toBe(true);
    expect(documentoCombina('12345678000190', 'loja 345', 3)).toBe(true);
    expect(documentoCombina('12345678000190', '34', 3)).toBe(false);
    expect(documentoCombina(undefined, '345', 3)).toBe(false);
  });
  it('no de letras, o pedaço leva as letras', () => {
    expect(documentoCombina('12ABC34501DE35', '12.abc', 3)).toBe(true);
    expect(documentoCombina('12ABC34501DE35', '01DE-35', 3)).toBe(true);
    expect(documentoCombina('12ABC34501DE35', 'abc', 3)).toBe(false);
    expect(documentoCombina('12ABC34501DE35', '12345', 3)).toBe(false);
  });
});
