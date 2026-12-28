import { describe, expect, it } from 'vitest';
import { fraseDoPainel, ladoDoCte, painelDoSieg, type NotaDoSieg, type NotasSieg } from '.';

const EU = '11222333000181', OUTRO = '12345678000195', TRANSP = '11444777000161';
const chave = (doc: string) => '312612' + doc + '55001' + '0'.repeat(19);
const cte = (emit: string, dest: string, valor: number, nfes?: string[]): NotaDoSieg => ({ tipo: 'CT-e', chave: 'c' + valor, numero: String(valor), serie: '1', data: '05/12/2026', emitente: { doc: emit, nome: 'T' }, destinatario: { doc: dest, nome: 'D' }, valor, ...(nfes ? { nfes } : {}) });

describe('CT-e de entrada e de saída (28/12/2026)', () => {
  const venda = cte(TRANSP, OUTRO, 10, [chave(EU)]), complemento = cte(TRANSP, OUTRO, 1), compra = cte(TRANSP, EU, 200, [chave(OUTRO)]), terceiro = cte(TRANSP, OUTRO, 30, [chave(OUTRO)]), meu = cte(EU, OUTRO, 4);
  it('pela mercadoria: a que sai e a que chega', () => {
    expect([venda, complemento, compra, terceiro, meu].map(n => ladoDoCte(n, EU))).toEqual(['saida', 'saida', 'entrada', 'entrada', 'saida']);
  });
  it('o painel não soma um com o outro', () => {
    const p = painelDoSieg({ emitidas: [], recebidas: [venda, complemento, compra] } as unknown as NotasSieg, true, EU);
    expect([p.abas.ctesSaida.valor, p.abas.ctesEntrada.valor, p.total]).toEqual([11, 200, 3]);
    expect(fraseDoPainel(p)).toBe('2 CT-e de saída · 1 CT-e de entrada');
  });
});
