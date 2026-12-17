// A nota fora do comum não associa sem confirmar (17/12/2026: o window.confirm virou a confirmação dentro da janela).
import { describe, expect, it } from 'vitest';
import { aoEscolherNota } from './confirmacaoDaNota';

describe('a escolha da nota', () => {
  it('sem problema, grava direto e não pede confirmação', () => {
    expect(aoEscolherNota('NF 1', [])).toEqual({ gravar: 'NF 1', confirmar: null });
  });
  it('com problema, não grava: pede a confirmação com os problemas', () => {
    const r = aoEscolherNota('NF 2', ['O valor é diferente.', 'A nota é de venda e o dinheiro saiu.']);
    expect(r.gravar).toBeNull();
    expect(r.confirmar).toEqual({ escolha: 'NF 2', problemas: ['O valor é diferente.', 'A nota é de venda e o dinheiro saiu.'] });
  });
});
