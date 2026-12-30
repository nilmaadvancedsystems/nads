// O dinâmico da 49 de 10/12/2026 veio com o sinal de cada conta pela natureza cadastrada nela (a Energia Elétrica −6.994,85, o
// Estoque e o Imobilizado negativos, os fornecedores positivos); o do dia anterior veio no de sempre. O mesmo jeito num plano
// inventado (os números da 49 não vão para o repositório): a de cima não é mais a soma das de baixo com o sinal que veio.
import { describe, expect, it } from 'vitest';
import { credoresNoPeriodo, lerBalanceteDinamico } from '../extratudo/clientes';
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

describe('os clientes com a mesma classificação e o sinal contrário ao dos grupos (16/12/2026)', () => {
  // os grupos com o devedor negativo; as contas dos clientes, todas na mesma classificação, com o devedor positivo
  const d = () => lerBalanceteDinamico([
    ['Código', 'Classificação', 'Descrição', 'Saldo Anterior', '01/2026', '02/2026'],
    ['1', '1', 'ATIVO', -100, -600, -900],
    ['2', '1.1', 'ATIVO CIRCULANTE', -100, -600, -900],
    ['101', '1.1.1', 'CAIXA', -100, -100, -100],
    ['90000', '1.1.2', 'CLIENTES', 0, -500, -800],
    ['5001', '1.1.2.001', 'CLIENTE A', 0, 197, 0],
    ['5002', '1.1.2.001', 'CLIENTE B', 0, 303, 830],
    ['5003', '1.1.2.001', 'CLIENTE C', 0, 0, -30],
    ['30', '2', 'PASSIVO', 100, 600, 900],
    ['31', '2.1', 'CAPITAL', 100, 600, 900],
  ]);
  const saldos = (codigo: string) => Object.values(d().linhas.find(l => l.codigo === codigo)!.saldos);

  it('o cliente devedor fica positivo e o credor, negativo, como os grupos', () => {
    expect(saldos('90000')).toEqual([500, 800]);
    expect(saldos('5001')).toEqual([197, 0]);
    expect(saldos('5002')).toEqual([303, 830]);
    expect(saldos('5003')).toEqual([0, -30]);
    expect(saldos('30')).toEqual([-600, -900]);
  });
});

describe('muitos clientes na mesma classificação, com os dois sinais entre eles (a 450, 16/12/2026)', () => {
  // 25 clientes devedores: 24 vêm positivos e um negativo, como o grupo
  const clientes = Array.from({ length: 24 }, (_, i) => [String(5001 + i), '1.1.2.001', 'CLIENTE ' + i, 0, 100 + i, 200 + i]);
  const total = (col: number) => clientes.reduce((t, c) => t + Number(c[col]), 0);
  const d = lerBalanceteDinamico([
    ['Código', 'Classificação', 'Descrição', 'Saldo Anterior', '01/2026', '02/2026'],
    ['1', '1', 'ATIVO', 0, -(total(4) + 465), -total(5)],
    ['90000', '1.1', 'CLIENTES', 0, -(total(4) + 465), -total(5)],
    ...clientes.map(c => [c[0], '1.1.001', c[2], c[3], c[4], c[5]]),
    ['6000', '1.1.001', 'CLIENTE DO OUTRO SINAL', 0, -465, 0],
    ['30', '2', 'PASSIVO', 0, total(4) + 465, total(5)],
  ]);
  const saldos = (codigo: string) => Object.values(d.linhas.find(l => l.codigo === codigo)!.saldos);

  it('todos devedores: positivos', () => {
    expect(saldos('5001')).toEqual([100, 200]);
    expect(saldos('5024')).toEqual([123, 223]);
    expect(saldos('6000')).toEqual([465, 0]);
    expect(saldos('30')[0]).toBeLessThan(0);
  });
});

// a 55 (22/12/2026): 20 clientes devedores com saldo, a planilha com o devedor negativo e 7 deles positivos, com valor em
// todos os meses; passava do limite de contas e os 7 apareciam credores (aqui, clientes e valores inventados)
const CAB_CLIENTES = ['Código', 'Classificação', 'Descrição', 'Saldo Anterior', '01/2026', '02/2026'];
/** O dinâmico com o devedor negativo; cada cliente: o saldo certo (devedor +) e o sinal com que a planilha traz. */
function comClientes(clientes: { certo: number[]; contrario: boolean }[], diferencaNoFornecedor = 0) {
  const total = [0, 1, 2].map(c => clientes.reduce((t, k) => t + k.certo[c], 0));
  return lerBalanceteDinamico([
    CAB_CLIENTES,
    ['1', '1', 'ATIVO', ...total.map(x => -x)],
    ['90000', '1.1', 'CLIENTES', ...total.map(x => -x)],
    ...clientes.map((k, i) => [String(5001 + i), '1.1.' + String(i + 1).padStart(3, '0'), 'CLIENTE ' + (i + 1), ...k.certo.map(x => (k.contrario ? x : -x))]),
    ['30', '2', 'PASSIVO', ...total],
    ['31', '2.1', 'FORNECEDORES', ...total],
    ['311', '2.1.001', 'FORNECEDOR A', total[0], total[1], total[2] + diferencaNoFornecedor],
  ]);
}
const osClientes = (d: ReturnType<typeof lerBalanceteDinamico>) => d.linhas.filter(l => l.codigo.startsWith('50')).map(saldos);
const vinte = Array.from({ length: 20 }, (_, i) => ({ certo: [1000 + i * 37.11, 1200 + i * i * 13.07, 900 + i * 71.93], contrario: i >= 13 }));

describe('muitos clientes, uns com o sinal contrário em todos os meses (a 55, 22/12/2026)', () => {
  it('todos devedores: nenhum credor', () => {
    const d = comClientes(vinte);
    expect(osClientes(d)).toEqual(vinte.map(k => k.certo.map(x => expect.closeTo(x, 1))));
    expect(credoresNoPeriodo(d, '2026-02')).toEqual([]);
  });

  it('o credor de verdade continua aparecendo, venha com que sinal vier', () => {
    for (const contrario of [false, true]) {
      const comCredor = vinte.map((k, i) => (i === 4 ? { certo: [0, -310.45, -95.2], contrario } : k));
      expect(credoresNoPeriodo(comClientes(comCredor), '2026-02').map(k => k.codigo)).toEqual(['5005']);
    }
  });

  it('centenas de clientes devedores com os dois sinais', () => {
    const muitos = Array.from({ length: 400 }, (_, i) => ({ certo: [10 + i, 20 + i * 1.5, 30 + i * 2], contrario: i % 3 === 0 }));
    expect(credoresNoPeriodo(comClientes(muitos), '2026-02')).toEqual([]);
  });
});

// a 292 (30/12/2026): 50 clientes sem saldo anterior, com a primeira nota no último mês, uns com cada sinal, e um só credor;
// passava de 30 contas em dúvida e os devedores apareciam credores (aqui, clientes e valores inventados)
const cinquenta = Array.from({ length: 50 }, (_, i) => ({
  certo: [0, i % 3 === 0 ? 0 : 310.07 + i * 41.13, i % 5 === 1 ? 0 : 95.41 + i * i * 7.19], contrario: i >= 16,
}));

describe('muitos clientes novos, com a primeira nota no último mês (a 292, 30/12/2026)', () => {
  it('todos devedores: nenhum credor', () => {
    const d = comClientes([...vinte, ...cinquenta]);
    expect(credoresNoPeriodo(d, '2026-02')).toEqual([]);
    expect(osClientes(d)).toEqual([...vinte, ...cinquenta].map(k => k.certo.map(x => expect.closeTo(x, 1))));
  });

  it('de 1 a 4 credores de verdade: só eles aparecem, venham com que sinal vierem', () => {
    const quais = [15, 22, 31, 44];
    for (const quantos of [1, 2, 3, 4]) for (const contrario of [false, true]) {
      const lista = cinquenta.map((k, i) => (quais.slice(0, quantos).includes(i) ? { certo: [0, -(1688.58 + i * 3.7), -(630.16 + i * 1.9)], contrario } : k));
      expect(credoresNoPeriodo(comClientes([...vinte, ...lista]), '2026-02').map(k => k.codigo)).toEqual(quais.slice(0, quantos).map(i => String(5021 + i)));
    }
  });
});

describe('um grupo que não fecha não troca o sinal dos outros (22/12/2026)', () => {
  it('a diferença num fornecedor: os clientes devedores continuam devedores e o fornecedor, credor', () => {
    const d = comClientes([{ certo: [100, 197, 210], contrario: true }, { certo: [50, 303, 800], contrario: true }], 7);
    expect(credoresNoPeriodo(d, '2026-02')).toEqual([]);
    expect(credoresNoPeriodo(d, '2026-02', 'fornecedores')).toEqual([]);
  });

  it('o grupo dos clientes que não fecha: ficam como vieram e o credor aparece', () => {
    const rows = [
      CAB_CLIENTES,
      ['1', '1', 'ATIVO', 0, -900, -900],
      ['90000', '1.1', 'CLIENTES', 0, -900, -900],
      ['5001', '1.1.001', 'CLIENTE A', 0, -700, -700],
      ['5002', '1.1.002', 'CLIENTE B', 0, -400, -400],
      ['5003', '1.1.003', 'CLIENTE C', 0, 170, 170],
      ['30', '2', 'PASSIVO', 0, 900, 900],
      ['31', '2.1', 'CAPITAL', 0, 900, 900],
    ];
    expect(credoresNoPeriodo(lerBalanceteDinamico(rows), '2026-02').map(k => k.codigo)).toEqual(['5003']);
  });
});
