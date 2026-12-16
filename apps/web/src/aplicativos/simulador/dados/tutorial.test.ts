import { describe, expect, it } from 'vitest';
import { passosDoSimulador } from './tutorial';

describe('os passos do tutorial do simulador', () => {
  it('o antes e depois só entra na semana: no mês inteiro ele não está na tela', () => {
    const ids = (modo: 'semana' | 'mes') => passosDoSimulador(modo).map(p => p.id);
    expect(ids('semana')).toContain('comparar');
    expect(ids('mes')).toEqual(ids('semana').filter(id => id !== 'comparar'));
  });
});
