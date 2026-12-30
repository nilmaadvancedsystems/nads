import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comAsContasDeConsumo } from './consumo';
import { comODas } from './das';
import { modeloDaDefis } from './modelo';
import { preencherPlanilhaDaDefis } from './planilha';
import type { TotaisDoFiscal } from './totais';

const vazia = apurarDefis(2026, []);
// valores inventados
const notas: TotaisDoFiscal['entradas'] = [
  ['2025-12', '1253', 0, 999], ['2026-02', '1253', 0, 100.1], ['2026-02', '2252', 1, 50.2], ['2026-02', '1303', 0, 90], ['2026-03', '1556', 0, 70], ['2026-04', '1251', 0, 8000], ['2026-05', '1253', 0, 120],
];

describe('as contas de luz e de internet pelo CFOP (30/12/2026)', () => {
  it('sem contábil, cada uma vai para a coluna dela, no mês da nota e só no ano', () => {
    const a = comAsContasDeConsumo(vazia, notas);
    expect(a.meses.map(m => m.energia)).toEqual([0, 150.3, 0, 0, 120, 0, 0, 0, 0, 0, 0, 0]);
    expect(a.meses[1].internet).toBe(90);
    expect(a.mesesSemDados).toContain('2026-03');
    expect(a.mesesSemDados).not.toContain('2026-02');
  });
  it('no mês que tem contábil vale o contábil, mesmo que a folha ou o DAS já tenham mexido na lista de meses', () => {
    const comContabil = { ...vazia, meses: vazia.meses.map((m, i) => (i === 1 ? { ...m, energia: 140 } : m)), mesesSemDados: [], mesesSemLancamento: vazia.mesesSemLancamento.filter(m => m !== '2026-02') };
    const a = comAsContasDeConsumo(comContabil, notas);
    expect(a.meses.map(m => m.energia).slice(0, 5)).toEqual([0, 140, 0, 0, 120]);
    expect(a.meses[1].internet).toBe(0);
  });
  it('o balancete vazio vale como sem contábil, e a guia que vence depois do último mês lançado chega à planilha', async () => {
    const contas = [{ reduzida: 2, classificador: '1.1.1.02.001', descricao: 'Banco Exemplo', tipo: 1, saldoAnterior: 0, saldoAtual: 0 }];
    const vazio = (competencia: string) => ({ competencia, contas, lancamentos: [] });
    const a = comAsContasDeConsumo(apurarDefis(2026, ['01', '02', '05'].map(m => vazio('2026-' + m))), notas);
    expect(a.meses.map(m => m.energia).slice(0, 5)).toEqual([0, 150.3, 0, 0, 120]);

    const lado = (reduzida: number, classificador: string, descricao: string) => ({ reduzida, classificador, descricao });
    const janeiro = { ...vazio('2026-01'), lancamentos: [{ data: '2026-01-31', debito: lado(50, '3.1.1.01', 'Simples Nacional'), credito: lado(51, '2.1.3.01', 'Simples Nacional a Recolher'), valor: 80, lote: '1', documento: '' }] };
    const b = comODas(apurarDefis(2026, [janeiro]), [['2026-01', 81, null, 'I', 1000], ['2026-02', 82, null, 'I', 1000]]);
    expect(b.meses.map(m => m.das).slice(0, 4)).toEqual([0, 80, 82, 0]); // fevereiro é o do contábil; março, o do Fiscal
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apurarDefis(2026, [janeiro]), { empresa: 'X' })).buffer);
    expect(wb.getWorksheet('DRE')!.getCell('Q4').value).toBe(80);
  });
  it('sem nota dessas, devolve a mesma apuração', () => {
    expect(comAsContasDeConsumo(vazia, [['2026-01', '1556', 0, 10]])).toBe(vazia);
  });
});
