import { describe, expect, it } from 'vitest';
import { lerPlanilhaNoNavegador } from './planilhaNoNavegador';

const textos = async (csv: string) => {
  const p = await lerPlanilhaNoNavegador('a.csv', new TextEncoder().encode(csv));
  return p.abas[0].linhas.map(l => l.celulas.map(c => c.texto));
};

describe('o CSV aberto no navegador', () => {
  it('mostra a data e o valor como estão no arquivo, sem trocar dia e mês', async () => {
    expect(await textos('Data;Cliente;Valor\n05/10/2026;Fulano;1500,75\n01/02/2026;Ciclano;1.234,56\n'))
      .toEqual([['Data', 'Cliente', 'Valor'], ['05/10/2026', 'Fulano', '1500,75'], ['01/02/2026', 'Ciclano', '1.234,56']]);
  });
});
