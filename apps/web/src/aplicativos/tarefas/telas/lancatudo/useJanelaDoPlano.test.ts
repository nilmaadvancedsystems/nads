// A conta que o Enter escolhe na janela do plano (17/12/2026: o reduzido exato digitado ganha da primeira que começa igual).
import type { lancatudo as lt } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { contaDestacada } from './useJanelaDoPlano';

const l = (codigo: string, nome: string): lt.LinhaDoPlano => ({ codigo, nome, classificacao: '', nivel: 1, sintetica: false, pais: [], temFilhos: false });

describe('contaDestacada', () => {
  const lista = [l('105', 'Banco A'), l('10', 'Caixa'), l('1050', 'Banco B')];
  it('o código igual ao digitado ganha da primeira da lista', () => {
    expect(contaDestacada(lista, null, '10')).toBe('10');
    expect(contaDestacada(lista, null, ' 10 ')).toBe('10');
  });
  it('sem código igual, a primeira; com seta, a movida', () => {
    expect(contaDestacada(lista, null, '1')).toBe('105');
    expect(contaDestacada(lista, '1050', '10')).toBe('1050');
    expect(contaDestacada([], null, '10')).toBeNull();
  });
});
