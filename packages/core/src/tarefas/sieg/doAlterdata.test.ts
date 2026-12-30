import { describe, expect, it } from 'vitest';
import { anosDosMeses, juntarAnosDoAlterdata, linhasDoFaturamento, mesesComAReceita, mesesDoDetalhe, receitaDoAlterdata, receitaDoMes, type SaidasSieg } from '.';
import { faturamentoDoCliente } from '../../areaCliente/faturamento';
import type { TotaisDoFiscal } from '../../defis/totais';

const totais = (x: Partial<TotaisDoFiscal>): TotaisDoFiscal => ({ entradas: [], saidas: [], duplicatas: [], servicos: [], estoque: [], ...x });
const nota = (codigo: string, competencia: string, valor: number): SaidasSieg => ({ codigo, competencia, em: '', series: [{ modelo: '55', serie: '1', numeros: [1], canceladas: [], valor }] });
const HOJE = new Date(2026, 11, 30);

describe('o faturamento pelo backup do Alterdata (30/12/2026)', () => {
  it('a venda e o serviço escriturados, menos a devolução; o mês sem venda não aparece', () => {
    const r = receitaDoAlterdata(2026, totais({ saidas: [['2025-12', '5102', 50], ['2026-01', '5102', 1000], ['2026-02', '5915', 700]], servicos: [['2026-01', 200], ['2026-03', 90]], entradas: [['2026-01', '1202', 0, 100]] }));
    expect(r).toEqual({ '2025-12': 50, '2026-01': 1100, '2026-03': 90 });
  });
  it('a devolução maior que a venda não vira faturamento negativo', () => {
    expect(receitaDoAlterdata(2026, totais({ saidas: [['2026-01', '5102', 100]], entradas: [['2026-01', '1202', 0, 300]] }))).toEqual({ '2026-01': 0 });
  });
  it('dezembro vale o do documento do próprio ano; só dezembro não pede o ano anterior', () => {
    const doAno = { ano: 2025, totais: totais({ saidas: [['2025-12', '5102', 80]] }) }, seguinte = { ano: 2026, totais: totais({ saidas: [['2025-12', '5102', 50], ['2026-01', '5102', 10]] }) };
    expect(juntarAnosDoAlterdata([doAno, seguinte])).toEqual({ '2025-12': 80, '2026-01': 10 });
    expect(juntarAnosDoAlterdata([seguinte])['2025-12']).toBe(50);
    expect(anosDosMeses(['2025-12', '2026-01'])).toEqual([2026]);
    expect(anosDosMeses(['2025-11', '2025-12', '2026-01'])).toEqual([2025, 2026]);
    expect(anosDosMeses(['2026-12'])).toEqual([2026]);
  });
  it('a ordem: a Receita, o Alterdata, o SIEG', () => {
    const c = '2026-10';
    expect(receitaDoMes({ competencia: c, hoje: HOJE, declarada: 0, alterdata: 5, sieg: 9 })).toEqual({ valor: 0, fonte: 'Receita' });
    expect(receitaDoMes({ competencia: c, hoje: HOJE, alterdata: 5, sieg: 9 })).toEqual({ valor: 5, fonte: 'Alterdata' });
    expect(receitaDoMes({ competencia: c, hoje: HOJE, sieg: 9 })).toEqual({ valor: 9, fonte: 'SIEG' });
    expect(receitaDoMes({ competencia: c, hoje: HOJE, semSieg: true, sieg: 9 })).toBeNull();
  });
  it('até o dia 20 do mês seguinte, vale o maior entre o Alterdata e o SIEG', () => {
    const m = { competencia: '2026-12', alterdata: 5, sieg: 9 };
    expect(receitaDoMes({ ...m, hoje: new Date(2027, 0, 20, 18) })?.fonte).toBe('SIEG');
    expect(receitaDoMes({ ...m, hoje: new Date(2027, 0, 21) })?.fonte).toBe('Alterdata');
    expect(receitaDoMes({ ...m, sieg: 3, hoje: HOJE })?.fonte).toBe('Alterdata');
  });
  it('a relação, o detalhe e a Área do Cliente dão o mesmo número, com a variação refeita', () => {
    const cs = ['2026-10', '2026-11'], esc = { '2026-10': 1000, '2026-11': 1500 };
    const doMes = (c: string) => new Map([['10', nota('10', c, 30)]]);
    const l = linhasDoFaturamento([{ codigo: 10, nome: 'A', regime: 'Real' }], cs, doMes, false, undefined, () => esc, HOJE)[0];
    expect(l).toMatchObject({ total: 2500, variacao: 50, fontes: ['Alterdata (as notas escrituradas)'] });
    const d = mesesComAReceita(mesesDoDetalhe(cs, c => doMes(c).get('10')), { alterdata: esc, hoje: HOJE });
    expect(d.map(m => [m.total, m.nfe, m.variacao, m.fonte])).toEqual([[1000, 30, null, 'Alterdata'], [1500, 30, 50, 'Alterdata']]);
    const area = faturamentoDoCliente([{ codigo: 10, nome: 'A', regime: 'Real' }], cs, (_, c) => doMes(c).get('10'), HOJE, undefined, undefined, () => esc)!;
    expect(area.empresas[0].meses.map(m => [m.total, m.nfe, m.variacao, m.escriturado])).toEqual([[1000, 30, null, true], [1500, 30, 50, true]]);
    expect(area.fonte).toBe('notas escrituradas');
  });
});
