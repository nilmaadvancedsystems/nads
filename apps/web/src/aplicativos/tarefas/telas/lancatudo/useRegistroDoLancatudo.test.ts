import { describe, expect, it } from 'vitest';
import { textoDaFaixa, textoDoLote } from './useRegistroDoLancatudo';

describe('textoDaFaixa (279-S4)', () => {
  it('avisa quando há comprovantes fora da faixa do extrato', () => {
    const t = textoDaFaixa('Abril de 2026', { de: '2026-04-01', ate: '2026-04-01', fora: { quantos: 3, de: '2026-04-10', ate: '2026-04-30' } });
    expect(t).toBe('O extrato de abril de 2026 vai de 01/04 a 01/04 e há 3 comprovantes de 10/04 a 30/04 fora dele: importe o extrato do mês inteiro no Extrator.');
  });
  it('no singular e sem aviso quando nada fica fora', () => {
    expect(textoDaFaixa('Abril de 2026', { de: '2026-04-01', ate: '2026-04-05', fora: { quantos: 1, de: '2026-04-30', ate: '2026-04-30' } })).toContain('há 1 comprovante de 30/04 a 30/04');
    expect(textoDaFaixa('Abril de 2026', { de: '2026-04-01', ate: '2026-04-30', fora: null })).toBe('');
    expect(textoDaFaixa('Abril de 2026', null)).toBe('');
  });
});

describe('textoDoLote (a folha em lote, 17/12/2026)', () => {
  const c = (id: string, valor: number) => ({ id, nome: id + '.pdf', favorecido: '', documento: '', tipo: 'transferencia' as const, valor });
  it('diz quantos e se a soma confere, falta ou passa', () => {
    expect(textoDoLote({ valor: -600000, lote: [c('a', 200000), c('b', 400000)] })).toBe('2 comprovantes · soma confere');
    expect(textoDoLote({ valor: -600000, lote: [c('a', 200000), c('b', 300000)] })).toMatch(/^2 comprovantes · faltam R\$ 1\.000,00$/);
    expect(textoDoLote({ valor: -600000, lote: [c('a', 200000), c('b', 500000)] })).toMatch(/^2 comprovantes · passam R\$ 1\.000,00$/);
    expect(textoDoLote({ valor: -600000 })).toBe('');
    // o lote em andamento, com um só (17/12/2026)
    expect(textoDoLote({ valor: -600000, lote: [c('a', 200000)] })).toMatch(/^1 comprovante · faltam R\$ 4\.000,00$/);
  });
});
