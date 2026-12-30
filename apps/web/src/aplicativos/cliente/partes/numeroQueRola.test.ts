// Os números que rolam (29/12/2026): só o que é número mesmo, escrito do mesmo jeito, e quem pediu menos movimento vê o valor direto.
import { expect, it } from 'vitest';
import { lerNumero } from './numeroQueRola';

it('lê os reais, a contagem e a porcentagem, e escreve de volta igual', () => {
  for (const v of ['R$ 1.284,37', 'R$ 0,00', '12', '24%']) {
    const lido = lerNumero(v)!;
    expect(String(lido.escrever(lido.n)).replace(/\s/g, ' ')).toBe(v);
  }
  expect(lerNumero(1284.37)!.escrever(1284.3749)).toBe(1284.37);
});

it('deixa em paz o que não é número', () => {
  for (const v of ['Sem notas', 'Nada a pagar', '', '3 de 7']) expect(lerNumero(v)).toBeNull();
});
