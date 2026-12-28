import { describe, expect, it } from 'vitest';
import type { Titulo } from '../tipos';
import { casarComExtrato } from './extrato';

const t = (id: number, valor: number): Titulo => ({ id, sacado: 'C' + id, nossoNumero: '', nf: String(id), valor, mora: 0, desconto: 0, outros: 0, liquidacao: '10/02/2026', cobrado: null });
const casar = (titulos: Titulo[], valor: number) => casarComExtrato(titulos, [{ data: '11/02/2026', valor, historico: '' }], ['2026-02']);

describe('parte dos títulos num crédito acima de R$ 50.000,00 (28/12/2026)', () => {
  it('deixa fora só o que não foi creditado', () => {
    expect(casar([t(1, 20000), t(2, 35000), t(3, 900)], 55000).semCredito.map(x => x.id)).toEqual([3]);
  });
  it('a parte e o resto, os dois acima de 50 mil', () => {
    expect(casar([t(1, 60000), t(2, 70000), t(3, 65000)], 130000).semCredito.map(x => x.id)).toEqual([3]);
  });
  it('nenhuma combinação: não casa', () => {
    expect(casar([t(1, 60000), t(2, 70000)], 100000).semCredito).toHaveLength(2);
  });
  it('muitos títulos e valores altos não travam', () => {
    const muitos = Array.from({ length: 400 }, (_, i) => t(i + 1, 1000 + i * 7.13));
    const total = muitos.reduce((s, x) => s + Math.round(x.valor * 100), 0) / 100;
    const inicio = Date.now();
    expect(casar(muitos, Math.round((total - muitos[5].valor) * 100) / 100).semCredito).toHaveLength(1);
    casar(muitos, Math.round(total / 2 * 100) / 100 + 0.001);
    casar(muitos, 123456.79);
    expect(Date.now() - inicio).toBeLessThan(30000);
  });
});
