import { describe, expect, it } from 'vitest';
import { NATAL_ATE, NATAL_DE, natalLigado } from './natal';

describe('o período do tema de Natal', () => {
  it('liga no primeiro dia e vai até o fim do Dia de Reis', () => {
    expect([NATAL_DE, NATAL_ATE]).toEqual(['2026-12-01', '2027-01-06']);
    expect(natalLigado(new Date(2026, 11, 1, 0, 0))).toBe(true);
    expect(natalLigado(new Date(2026, 11, 25, 12, 0))).toBe(true);
    expect(natalLigado(new Date(2027, 0, 6, 23, 59))).toBe(true);
  });
  it('fora do período, o nads de sempre', () => {
    expect(natalLigado(new Date(2026, 10, 30, 23, 59))).toBe(false);
    expect(natalLigado(new Date(2027, 0, 7, 0, 0))).toBe(false);
    expect(natalLigado(new Date(2027, 5, 1))).toBe(false);
  });
});
