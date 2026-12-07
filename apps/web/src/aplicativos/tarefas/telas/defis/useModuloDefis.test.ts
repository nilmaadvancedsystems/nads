// Números inventados.
import { defis } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { balanceteDeExemplo } from '../../dados/alterdataBalancete';

describe('a planilha da DEFIS na tela, com o balancete no formato do robô', () => {
  const q = defis.quadroDaDefis(defis.apurarDefis(2026, [balanceteDeExemplo(1)]));

  it('as colunas com valor, no mês certo e com o total', () => {
    const salario = q.linhas.find(l => l.id === 'salario')!;
    expect(salario).toMatchObject({ total: 900, estimativa: false });
    expect(salario.meses[8]).toBe(900);
    expect(q.linhas.find(l => l.id === 'aluguel')?.total).toBe(200);
    expect(q.linhas.find(l => l.id === 'energia')?.total).toBe(0);
  });

  it('os meses dos lucros vão de janeiro a novembro', () => {
    expect(q.lucros).toHaveLength(11);
    expect(q.lucros[8].comercio).toBe(1800);
  });
});
