// CNPJ com letras (desde 31/07/2026) no histórico da venda. Dados inventados.
import { describe, expect, it } from 'vitest';
import { limparHistorico, notaDoHistorico } from './regras/formatos';

describe('CNPJ com letras no histórico da venda', () => {
  it('o texto padrão da frente sai e a nota é a certa; o de número continua igual', () => {
    const h = limparHistorico('Pelas vendas conf. NF-e nº 200294 - 12ABC34501DE35 - CLIENTE FICTICIO');
    expect(h).toBe('200294 - 12ABC34501DE35 - CLIENTE FICTICIO'.replace(/ - /g, '-'));
    expect(notaDoHistorico(h)).toBe('200294');
    expect(limparHistorico('Pelas vendas conf. NF-e nº 200294-0-CONSUMIDOR FINAL')).toBe('200294-0-CONSUMIDOR FINAL');
  });
});
