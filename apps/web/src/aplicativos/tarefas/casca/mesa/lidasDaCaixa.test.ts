import { describe, expect, it } from 'vitest';
import { lidasDoTexto } from './lidasDaCaixa';

describe('as lidas da caixa de entrada', () => {
  it('a lida e a arquivada contam; a que voltou para não lida, não', () => {
    expect([...lidasDoTexto(JSON.stringify({ lidas: ['a1', 'a2'], naoLidas: ['a2'], arquivadas: ['m3r'] }))]).toEqual(['a1', 'm3r']);
  });
  it('sem nada guardado, ou texto estragado: nenhuma', () => {
    expect(lidasDoTexto(null).size).toBe(0);
    expect(lidasDoTexto('{').size).toBe(0);
  });
});
