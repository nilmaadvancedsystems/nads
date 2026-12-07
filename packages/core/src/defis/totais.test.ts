// Números inventados.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { apurarDefis } from './apurar';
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
