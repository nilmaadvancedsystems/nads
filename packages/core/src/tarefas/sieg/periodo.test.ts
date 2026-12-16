import { describe, expect, it } from 'vitest';
import { dataIsoDoSieg, mesesDoPeriodo, notasDoPeriodo, problemaDoPeriodo, type NotaDoSieg, type NotasSieg } from '.';

const eu = { doc: '1', nome: 'EU' };
const nota = (numero: string, data: string): NotaDoSieg => ({ tipo: 'NF-e', chave: numero, numero, serie: '1', data, emitente: eu, destinatario: eu, valor: 10 });
const mes = (competencia: string, emitidas: NotaDoSieg[], recebidas: NotaDoSieg[] = [], resumo = 6): NotasSieg =>
  ({ codigo: '7', competencia, em: competencia + '-28T10:00:00Z', pasta: '', arquivos: emitidas.length + recebidas.length, novos: 0, emitidas, recebidas, resumo });

describe('SIEG por período', () => {
  it('lê a data dd/mm/aaaa e recusa a que não existe', () => {
    expect(dataIsoDoSieg('05/11/2026')).toBe('2026-11-05');
    expect(dataIsoDoSieg('31/02/2026')).toBeNull();
    expect(dataIsoDoSieg('5/11/2026')).toBeNull();
  });

  it('os meses do período, virando o ano', () => {
    expect(mesesDoPeriodo('2026-11-15', '2027-02-03')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(mesesDoPeriodo('2026-11-15', '2026-11-20')).toEqual(['2026-11']);
    expect(mesesDoPeriodo('2026-11-15', '2026-11-01')).toEqual([]);
  });

  it('o que falta para consultar', () => {
    expect(problemaDoPeriodo('01/11/2026', '30/11/2026')).toBe('');
    expect(problemaDoPeriodo('01/11/2026', '')).toMatch(/duas datas/);
    expect(problemaDoPeriodo('10/11/2026', '01/11/2026')).toMatch(/antes/);
    expect(problemaDoPeriodo('01/01/2026', '01/01/2027')).toMatch(/12 meses/);
  });

  it('junta os meses e fica só com as notas das datas exatas', () => {
    const out = notasDoPeriodo([
      mes('2026-10', [nota('1', '14/10/2026'), nota('2', '15/10/2026')], [nota('9', '31/10/2026')], 5),
      mes('2026-11', [nota('3', '03/11/2026'), nota('4', '04/11/2026'), nota('5', 'sem data')]),
    ], '2026-10-15', '2026-11-03', '7');
    expect(out.emitidas.map(n => n.numero)).toEqual(['2', '3']);
    expect(out.recebidas.map(n => n.numero)).toEqual(['9']);
    expect(out.resumo).toBe(5);
    expect(out.em).toBe('2026-11-28T10:00:00Z');
  });
});
