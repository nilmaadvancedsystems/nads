// O extrato com a data sem o ano, importado no ano seguinte (30/12/2026): o dezembro ia para dezembro do ano que vem. Dados inventados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';
import { lancamentosDaPlanilha } from './planilha';

const em = (ano: number, mes: number) => vi.setSystemTime(new Date(ano, mes - 1, 8, 10));
beforeEach(() => { vi.useFakeTimers(); em(2027, 1); });
afterEach(() => { vi.useRealTimers(); });

const daPlanilha = (datas: unknown[], ano?: number) =>
  lancamentosDaPlanilha([['Data', 'Histórico', 'Valor'], ...datas.map(d => [d, 'PIX FICTICIO', '10,50'])], 'banco', ano).lancamentos.map(l => l.data);

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 5 });
const doPdf = (datas: string[], cabecalho = 'BANCO FICTICIO', ano?: number) =>
  lancamentosDoPdf([[t(cabecalho, 30, 800), t('Data', 30, 760), t('Histórico', 100, 760), t('Valor', 400, 760),
    ...datas.flatMap((d, i) => [t(d, 30, 740 - i * 20), t('PIX FICTICIO', 100, 740 - i * 20), t('10,50', 400, 740 - i * 20)])]], 'banco', ano).map(l => l.data);

describe('a planilha com a data sem o ano, em janeiro', () => {
  it('o dezembro é do ano passado, e o janeiro que vem junto é deste', () => {
    expect(daPlanilha(['15/12', '20/dez'])).toEqual(['2026-12-15', '2026-12-20']);
    expect(daPlanilha(['30/12', '04/01', '28/01'])).toEqual(['2026-12-30', '2027-01-04', '2027-01-28']);
  });
  it('sem o cabeçalho, as colunas adivinhadas são as mesmas', () => {
    expect(lancamentosDaPlanilha([['15/12', 'PIX FICTICIO', '10,50'], ['16/12', 'PIX FICTICIO', '20,50']], 'banco').lancamentos)
      .toEqual([{ data: '2026-12-15', valor: 1050, historico: 'PIX FICTICIO' }, { data: '2026-12-16', valor: 2050, historico: 'PIX FICTICIO' }]);
  });
  it('o ano escrito, o número de série do Excel e o ano passado de propósito valem como estão', () => {
    // 46736 = 15/12/2027
    expect(daPlanilha(['15/12/2027', '15/12/27', 46736])).toEqual(['2027-12-15', '2027-12-15', '2027-12-15']);
    expect(daPlanilha(['15/12'], 2025)).toEqual(['2025-12-15']);
  });
  it('o mês até o de hoje continua no ano de hoje', () => {
    em(2026, 12);
    expect(daPlanilha(['15/12', '30/12', '02/03'])).toEqual(['2026-12-15', '2026-12-30', '2026-03-02']);
  });
});

describe('o PDF sem ano nenhum, em janeiro', () => {
  it('o dezembro é do ano passado', () => {
    expect(doPdf(['15/12', '20/12'])).toEqual(['2026-12-15', '2026-12-20']);
    expect(doPdf(['15/dez', '20/dez'])).toEqual(['2026-12-15', '2026-12-20']);
  });
  it('com dezembro e janeiro juntos, cada um no seu ano', () => {
    expect(doPdf(['30/12', '04/01'])).toEqual(['2026-12-30', '2027-01-04']);
  });
  it('com o ano escrito no texto, ou passado de propósito, vale ele', () => {
    expect(doPdf(['15/12'], 'Período: 01/12/2027 a 31/12/2027')).toEqual(['2027-12-15']);
    expect(doPdf(['15/12/27'])).toEqual(['2027-12-15']);
    expect(doPdf(['15/12'], 'BANCO FICTICIO', 2025)).toEqual(['2025-12-15']);
  });
});
