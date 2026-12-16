// O dinâmico da 49 de 10/12/2026 veio com o sinal de cada conta pela natureza cadastrada nela (a Energia Elétrica −6.994,85, o
// Estoque e o Imobilizado negativos, os fornecedores positivos); o do dia anterior veio no de sempre. O mesmo jeito num plano
// inventado (os números da 49 não vão para o repositório): a de cima não é mais a soma das de baixo com o sinal que veio.
import { describe, expect, it } from 'vitest';
import { lerBalanceteDinamico } from '../extratudo/clientes';
import { sinalPorConta } from './sinalDoDinamico';

const CAB = ['Código', 'Classificação', 'Descrição', 'Saldo Anterior', '01/2026', '02/2026', '03/2026'];
// o de sempre (devedor +, credor −) e o sinal que a natureza cadastrada de cada conta dá no Alterdata (−1 = trocado)
const PLANO: [string, string, string, number[], 1 | -1][] = [
  ['1', '1', 'ATIVO', [1000, 1100, 1150, 1200], 1],
  ['2', '1.1', 'CIRCULANTE', [800, 900, 950, 1000], 1],
  ['101', '1.1.1.01.001', 'Caixa', [300, 350, -50, 150], 1],
  ['105', '1.1.1.05.005', 'Banco aplicação', [200, 250, 700, 550], -1],
  ['131', '1.1.3.01.001', 'Mercadorias', [300, 300, 300, 300], -1],
  ['20', '1.3', 'IMOBILIZADO', [200, 200, 200, 200], -1],
  ['166', '1.3.1.01.001', 'Edificações', [260, 260, 260, 260], 1],
  ['167', '1.3.1.01.002', '(-) Depreciação', [-60, -60, -60, -60], -1],
  ['30', '2', 'PASSIVO', [-1000, -1050, -1000, -1020], -1],
  ['31', '2.1', 'PASSIVO CIRCULANTE', [-400, -450, -400, -420], -1],
  ['210', '2.1.3.01.010', 'Fornecedor A', [-150, -200, -120, -100], -1],
  ['211', '2.1.3.01.011', 'Fornecedor B', [0, 0, 30, 0], -1],
  ['213', '2.1.3.03.009', 'INSS a recolher', [-250, -250, -310, -320], -1],
  ['45', '2.4', 'PATRIMONIO LIQUIDO', [-600, -600, -600, -600], -1],
  ['241', '2.4.1.01.002', 'Capital', [-600, -600, -600, -600], -1],
  ['60', '3', 'DESPESAS/CUSTOS', [0, 250, 400, 600], 1],
  ['61', '3.1', 'DESPESAS OPERACIONAIS', [0, 50, 100, 150], -1],
  ['311', '3.1.1.03.005', 'Energia Elétrica', [0, 20, 40, 60], -1],
  ['312', '3.1.1.03.006', 'Aluguel', [0, 30, 60, 90], -1],
  ['65', '3.3', 'CUSTOS', [0, 200, 300, 450], -1],
  ['650', '3.3.1.01.003', 'Compras', [0, 200, 300, 450], -1],
  ['70', '4', 'RECEITAS', [0, -300, -550, -780], -1],
  ['401', '4.1.1.01.001', 'Receita de vendas', [0, -310, -565, -800], -1],
  ['402', '4.1.2.03.003', 'Cofins s/ vendas', [0, 10, 15, 20], -1],
];
const comSinal = (natureza: boolean) => [CAB, ...PLANO.map(([cod, cla, nome, v, s]) => [cod, cla, nome, ...v.map(x => (natureza ? s * x : x))])];
const saldos = (l: { saldoAnterior: number; saldos: Record<string, number> }) => [l.saldoAnterior, ...Object.values(l.saldos)];

describe('o dinâmico com o sinal pela natureza de cada conta (a 49, 10/12/2026)', () => {
  it('o de sempre não é este caso: as somas já batem', () => {
    const d = lerBalanceteDinamico(comSinal(false));
    expect(sinalPorConta(d.linhas.map(l => ({ classificacao: l.classificacao, valores: saldos(l) })))).toBeNull();
    expect(d.linhas.map(saldos)).toEqual(PLANO.map(p => p[3]));
  });

  it('pela natureza de cada conta volta ao de sempre: devedor +, credor −', () => {
    const d = lerBalanceteDinamico(comSinal(true));
    expect(d.linhas.map(l => [l.classificacao, saldos(l).map(x => x || 0)])).toEqual(PLANO.map(p => [p[1], p[3]]));
  });
});
