// 18/12/2026: a dica do saldo entre os meses na página Extrato bancário (valores inventados).
import type { lancatudo as lt } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { textoDoSaldoCerto, textoDoSaldoEntreMeses } from './saidaDoLancatudo';

const s = (extra: Partial<lt.SaldoEntreMeses>): lt.SaldoEntreMeses => ({
  mesAnterior: '2026-10', diaAnterior: '2026-10-31', comeco: '2026-11-03', inicial: 125000, finalAnterior: 130000, diferenca: -5000,
  arquivoDoMes: 'nov.pdf', arquivoAnterior: 'out.pdf', ...extra,
});

describe('textoDoSaldoEntreMeses', () => {
  it('sem diferença, nada', () => {
    expect(textoDoSaldoEntreMeses('2026-11', null)).toBe('');
  });
  it('o mês logo antes', () => {
    expect(textoDoSaldoEntreMeses('2026-11', s({}))).toBe('O saldo inicial de novembro (R$ 1.250,00) não bate com o saldo final de outubro (R$ 1.300,00): diferença de R$ 50,00. Pode faltar extrato ou linha de outubro, ou um dos extratos ser de outra conta.');
  });
  it('o elo dentro do mês', () => {
    expect(textoDoSaldoEntreMeses('2026-11', s({ mesAnterior: '2026-11', diaAnterior: '2026-11-03', comeco: '2026-11-04' })))
      .toBe('O extrato que começa em 04/11 não continua o saldo do anterior (até 03/11): diferença de R$ 50,00. Pode faltar linha, ou um dos extratos ser de outra conta.');
  });
  it('o mês de antes sem movimento, o saldo negativo e a virada do ano', () => {
    const t = textoDoSaldoEntreMeses('2026-01', s({ mesAnterior: '2025-11', inicial: -1000, finalAnterior: 2000, diferenca: -3000 }));
    expect(t).toContain('o saldo final do último extrato antes (novembro de 2025)');
    expect(t).toContain('(R$ \u221210,00)');
    expect(t).toContain('diferença de R$ 30,00');
    expect(textoDoSaldoEntreMeses('2026-01', s({ mesAnterior: '2025-12' }))).toContain('o saldo final de dezembro de 2025 (');
  });
  it('a linha do Está certo', () => {
    expect(textoDoSaldoCerto({ diferenca: -5000, comeco: '2026-11-03', em: '2026-12-18T15:00:00.000Z', por: 'Pessoa' }))
      .toBe('Diferença de R$ 50,00 no saldo entre os extratos marcada como certa por Pessoa em 18/12.');
  });
});
