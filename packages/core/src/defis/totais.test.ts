// Números inventados.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
import { comODas } from './das';
import { modeloDaDefis } from './modelo';
import { preencherPlanilhaDaDefis } from './planilha';
import { fiscalDosTotais, lerTotaisDoFiscal, type TotaisDoFiscal } from './totais';

const totais: TotaisDoFiscal = {
  entradas: [['2025-12', '1202', 0, 50], ['2026-01', '1102', 1, 900], ['2026-01', '1556', 0, 80], ['2026-02', '1202', 0, 10]],
  saidas: [['2025-12', '5102', 1050], ['2026-01', '5102', 2000], ['2026-02', '5353', 300]],
  duplicatas: [['2026-01', '1102', 0, 100], ['2026-03', '1102', 0, 450], ['2026-03', '1556', 1, 7]],
  servicos: [['2025-12', 40], ['2026-02', 600]],
  estoque: [['2025-12-31', 5000]],
};

describe('a DEFIS pelos totais do Fiscal que o robô guarda', () => {
  const { fiscal, dezembroAnterior, estoque } = fiscalDosTotais(2026, lerTotaisDoFiscal(JSON.stringify(totais)));

  it('o quadro é só do ano, e a duplicata não soma de novo nas compras', () => {
    expect(fiscal.entradas).toMatchObject({ compra: 900, usoConsumo: 80, devolucaoVenda: 10 });
    expect(fiscal.saidas).toMatchObject({ venda: 2000, servico: 900 });
  });
  it('com duplicata, vale o vencimento; sem, é à vista no mês da nota', () => {
    expect(fiscal.duplicatas[0]).toMatchObject({ dupComercioPrazo: 100, dupComercioVista: 0, dupUsoVista: 80 });
    expect(fiscal.duplicatas[2]).toMatchObject({ dupComercioPrazo: 450, dupUsoVista: 7 });
  });
  it('o transporte é serviço no quadro, mas entra nos 8% do lucro', () => {
    expect(fiscal.faturamento.comercio[1]).toBe(290); // 300 do frete − 10 de devolução
    expect(fiscal.faturamento.servico[1]).toBe(600);
  });
  it('dezembro do ano anterior e o inventário', () => {
    expect(dezembroAnterior).toEqual({ comercio: 1000, servico: 40 });
    expect(estoque).toEqual({ inicial: 5000, final: null });
  });
  it('o IRPJ do DAS e os sócios preenchem a distribuição de lucro', async () => {
    const t = lerTotaisDoFiscal(JSON.stringify({
      ...totais,
      das: [['2025-12', 1000, 55, 'II', 300000], ['2026-01', 2000, null, 'I', 300000], ['2026-02', 500, null, '', 0], ['2026-03', 100, 5.5, 'I', 1], ['2026-03', 100, 4, 'III', 1]],
      socios: [['FULANO INVENTADO', 66.67], ['BELTRANA INVENTADA', 33.33]],
    }));
    const r = fiscalDosTotais(2026, t);
    // dezembro reparte pelo faturamento (1000 e 40); janeiro é estimado pela faixa; fevereiro não dá para saber; março, por anexo
    expect(r.irpj!.meses.slice(0, 4)).toEqual([{ comercio: 52.88, servico: 2.12, estimado: false }, { comercio: 110, servico: 0, estimado: true }, null, { comercio: 5.5, servico: 4, estimado: false }]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), comODas(apurarDefis(2026, []), t.das!), { empresa: 'X', ...r })).buffer);
    const lucro = wb.getWorksheet('Distribuição de Lucro')!, dre = wb.getWorksheet('DRE')!;
    expect([lucro.getCell('H16').value, lucro.getCell('T16').value, dre.getCell('P3').value]).toEqual([52.88, 2.12, 55]);
    expect([lucro.getCell('B36').value, lucro.getCell('D36').value, lucro.getCell('N39').value]).toEqual(['FULANO INVENTADO', 0.6667, 'BELTRANA INVENTADA']);
    expect(dre.getCell('Q4').value).toBe(2000); // sem DAS no contábil, o apurado no mês seguinte
    expect(dre.getCell('P4').font.color?.argb).toBe('FFE26B0A');
  });
  it('sócios que não somam 100% são recusados', () => {
    expect(() => lerTotaisDoFiscal(JSON.stringify({ ...totais, socios: [['X', 50]] }))).toThrow('100%');
  });
  it('fora do formato combinado, recusa', () => {
    expect(() => lerTotaisDoFiscal(JSON.stringify({ ...totais, saidas: [['2026-01', 'venda', 1]] }))).toThrow('saidas');
    expect(() => lerTotaisDoFiscal(JSON.stringify({ ...totais, servicos: undefined }))).toThrow('servicos');
  });
  it('a planilha sai mesmo sem o contábil, com o inventário e dezembro', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await preencherPlanilhaDaDefis(await modeloDaDefis(2026), apurarDefis(2026, []), { empresa: 'X', fiscal, dezembroAnterior, estoque })).buffer);
    expect(wb.getWorksheet('DRE')!.getCell('C11').value).toBe(2000);
    expect(wb.getWorksheet('DEFIS')!.getCell('C21').value).toBe(5000);
    expect(wb.getWorksheet('Distribuição de Lucro')!.getCell('F16').value).toBe(1000);
  });
});
