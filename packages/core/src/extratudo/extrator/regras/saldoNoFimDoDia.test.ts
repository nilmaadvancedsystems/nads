import { describe, expect, it } from 'vitest';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';

// os achados da procura geral de 28/12/2026
const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4 });
const linhas = (...ls: [string, number][][]) => ls.flatMap((l, i) => l.map(([s, x]) => t(s, x, 700 - i * 14)));

describe('BB "Consultas": o saldo só na última linha do dia', () => {
  const ler = (saida: string, saldo: string) => lancamentosDoPdf([linhas(
    [['Consultas - Extrato de conta corrente', 120]], [['Período do', 45], ['04 / 2026', 120]],
    [['Dt.', 65], ['Dt.', 110], ['Histórico', 224], ['Valor R$', 464], ['Saldo', 523]], [['balancete', 65], ['movimento', 110]],
    [['31/03/2026', 65], ['0000', 191], ['000 Saldo Anterior', 224], ['10.000,00 C', 523]],
    [['01/04/2026', 65], ['821 Pix - Recebido', 224], ['2.000,00 C', 464]],
    [['01/04/2026', 65], ['144 Pix - Enviado', 224], [saida, 464], [saldo, 523]],
    [['30/04/2026', 65], ['999 S A L D O', 224], [saldo, 523]],
  )], 'banco', 2026).map(l => l.valor);

  it('a saída não vira entrada quando o dia dá o mesmo valor', () => expect(ler('1.000,00 D', '11.000,00 C')).toEqual([200000, -100000]));
  it('nem perde o primeiro algarismo', () => expect(ler('1.500,00 D', '10.500,00 C')).toEqual([200000, -150000]));
});

it('Santander: o quadro "A – Saldo de Conta Corrente" do fim não vira lançamento', () => {
  const p = linhas(
    [['Santander Extrato Consolidado', 34]], [['Data', 34], ['Descrição', 90], ['Créditos', 400], ['Débitos', 460], ['Saldo', 540]],
    [['02/03', 34], ['PIX RECEBIDO', 90], ['500,00', 400]],
    [['A – Saldo de Conta Corrente', 34], ['25.700,54', 500]], [['C – Provisão de Encargos', 34], ['4.462,05', 500]],
    [['Juros acumulados até a data', 34], ['4.452,70', 500]], [['H – Limite Cheque Empresa', 34], ['27.000,00', 500]],
  );
  expect(lancamentosDoPdf([p], 'banco', 2026).map(l => l.valor)).toEqual([50000]);
});
