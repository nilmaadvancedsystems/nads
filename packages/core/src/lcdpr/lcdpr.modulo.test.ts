// O módulo LCDPR no menu (03/12/2026: "deixa apenas para gustavo.s um modulo do lcdpr"): só quem está na lista vê.
import { describe, expect, it } from 'vitest';
import { veOModuloLcdpr } from '.';

describe('quem vê o módulo LCDPR', () => {
  it('o Gustavo.S, escrito de qualquer jeito', () => {
    for (const n of ['Gustavo.S', 'gustavo.s', 'GUSTAVO.S', ' Gustavo.S ']) expect(veOModuloLcdpr(n)).toBe(true);
  });
  it('mais ninguém (nem o outro Gustavo)', () => {
    for (const n of ['Gustavo', 'Gustavo.P', 'Nilma', 'Vitor', '', null, undefined]) expect(veOModuloLcdpr(n)).toBe(false);
  });
});
