// Notas inventadas.
import { describe, expect, it } from 'vitest';
import { apurarFiscal, tipoDoCfop, type NotaDoFiscal } from './fiscal';

const nota = (data: string, cfop: number, valor: number, duplicatas: NotaDoFiscal['duplicatas'] = []): NotaDoFiscal => ({ data, itens: [{ cfop, valor }], duplicatas });
const prazo = (vencimento: string, valor: number) => ({ vencimento, valor, aVista: false });
const vista = (vencimento: string, valor: number) => ({ vencimento, valor, aVista: true });

describe('apuração da DEFIS pelas notas do Fiscal', () => {
  it('o CFOP diz o tipo, e o primeiro dígito se é entrada ou saída', () => {
    expect(tipoDoCfop(1102)).toEqual({ sentido: 'entrada', tipo: 'compra' });
    expect(tipoDoCfop('2.556')).toEqual({ sentido: 'entrada', tipo: 'usoConsumo' });
    expect(tipoDoCfop(1353)).toEqual({ sentido: 'entrada', tipo: 'cte' });
    expect(tipoDoCfop(2406)).toEqual({ sentido: 'entrada', tipo: 'ativo' });
    expect(tipoDoCfop(5405)).toEqual({ sentido: 'saida', tipo: 'venda' });
    expect(tipoDoCfop(5556)).toEqual({ sentido: 'saida', tipo: 'devolucaoCompra' });
    expect(tipoDoCfop(5915)).toEqual({ sentido: 'saida', tipo: null });
  });

  const a = apurarFiscal(2026, [
    nota('2026-01-10', 1102, 900, [prazo('2026-02-10', 450), prazo('2026-03-10', 450)]),
    nota('2026-03-05', 1556, 80, [vista('2026-03-05', 80)]),
    nota('2026-04-02', 2551, 1000), // sem duplicata
    nota('2025-12-20', 1102, 300, [prazo('2026-01-20', 300)]), // nota do ano anterior que vence neste
    nota('2026-12-20', 1102, 500, [prazo('2027-01-20', 500)]), // vence no ano que vem
    nota('2026-05-01', 5102, 5000),
    nota('2026-05-02', 5933, 700),
    nota('2026-05-03', 1202, 60),
    nota('2026-05-04', 5915, 40),
  ]);

  it('a duplicata entra no mês do vencimento', () => {
    expect(a.duplicatas[0].dupComercioPrazo).toBe(300);
    expect(a.duplicatas[1].dupComercioPrazo).toBe(450);
    expect(a.duplicatas[2]).toMatchObject({ dupComercioPrazo: 450, dupUsoVista: 80 });
    expect(a.duplicatas[11].dupComercioPrazo).toBe(0);
  });

  it('o quadro soma as notas do ano, e não as do ano anterior', () => {
    expect(a.entradas).toMatchObject({ compra: 1400, usoConsumo: 80, ativo: 1000, devolucaoVenda: 60 });
    expect(a.saidas).toMatchObject({ venda: 5000, servico: 700 });
    expect(a.foraDoQuadro).toEqual([{ cfop: '5915', valor: 40 }]);
  });

  it('compra sem duplicata é à vista no mês da nota, e o total aparece à parte', () => {
    expect(a.duplicatas[3].dupAtivoVista).toBe(1000);
    expect(a.comprasSemDuplicata).toBe(1000);
    expect(apurarFiscal(2026, [nota('2026-05-02', 5102, 10)]).temColunas).toBe(false);
  });

  it('o faturamento é a venda menos a devolução; a entrega futura conta uma vez só', () => {
    expect(a.faturamento.comercio[4]).toBe(4940);
    expect(a.faturamento.servico[4]).toBe(700);
    const r = apurarFiscal(2026, [nota('2026-02-01', 6922, 800), nota('2026-04-01', 6116, 800)]);
    expect(r.saidas.venda).toBe(800);
    expect(tipoDoCfop(1128).tipo).toBe('usoConsumo');
  });

  it('nota com dois tipos reparte a duplicata, sem perder centavo', () => {
    const r = apurarFiscal(2026, [{ data: '2026-06-01', itens: [{ cfop: 1102, valor: 200 }, { cfop: 1556, valor: 100 }], duplicatas: [prazo('2026-07-01', 100)] }]);
    expect(r.duplicatas[6]).toMatchObject({ dupComercioPrazo: 66.67, dupUsoPrazo: 33.33 });
  });
});
