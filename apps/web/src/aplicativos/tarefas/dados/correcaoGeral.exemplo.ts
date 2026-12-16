// O exemplo da Correção geral (rodando local): empresa, contas e valores inventados. Os quatro meses até o mês passado, com um
// erro de cada tipo em novembro (o mês aberto) e o aluguel que faltou.
import type { ContaDoBalancete, DadosDoBalancete, LancamentoDoRazao } from './alterdataBalancete';
import { empresaConferida, type EmpresaConferida } from './errosDoBalancete';

const centavos = (n: number) => Math.round(n * 100) / 100;
const somarMes = (c: string, n: number) => { const t = Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7)) - 1 + n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
export const mesPassado = (hoje = new Date()) => somarMes(hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0'), -1);

const GRUPOS: [string, string][] = [
  ['1', 'ATIVO'], ['1.1', 'CIRCULANTE'], ['1.1.1', 'CAIXA'], ['1.1.2', 'BANCOS CONTA MOVIMENTO'], ['1.1.3', 'CLIENTES'], ['1.1.4', 'ADIANTAMENTOS'], ['1.2', 'NAO CIRCULANTE'], ['1.2.1', 'IMOBILIZADO'],
  ['2', 'PASSIVO'], ['2.1', 'CIRCULANTE'], ['2.1.1', 'FORNECEDORES'], ['2.1.2', 'OBRIGACOES TRABALHISTAS'], ['2.1.3', 'OBRIGACOES TRIBUTARIAS'], ['2.3', 'PATRIMONIO LIQUIDO'],
  ['3', 'RECEITAS'], ['3.1', 'RECEITA BRUTA'], ['4', 'DESPESAS'], ['4.1', 'DESPESAS GERAIS'],
];
type Movimento = [dia: number, valor: number, contra: string];
/** reduzida, classificador, nome, e os saldos de cinco meses (o primeiro é o de antes dos quatro); no resultado, o movimento */
const CONTAS: [number, string, string, number[], Movimento[]?][] = [
  [101, '1.1.1.01', 'CAIXA GERAL', [-1500, -1820, -2410, -2150, 1250], [[4, 900, 'ENERGIA ELÉTRICA'], [9, -1200, 'VENDAS À VISTA'], [14, 3700, 'FORNECEDOR DE EXEMPLO ME'], [23, -450, 'VENDAS À VISTA'], [28, 450, 'MATERIAL DE LIMPEZA']]],
  [112, '1.1.2.01', 'BANCO DE EXEMPLO', [-7400, -8114.2, -6903.55, -9270.18, -7648.02]],
  [118, '1.1.2.02', 'APLICAÇÃO FINANCEIRA', [-14880, -15000, -15121.4, -15243.9, -15367.1]],
  [1201, '1.1.3.01', 'CLIENTE DE EXEMPLO LTDA', [-3100, -2800, -3350, -2900, -3120]],
  [1202, '1.1.3.02', 'MERCADO DE EXEMPLO', [0, -640, -640, 0, -815.3]],
  [1161, '1.1.4.01', 'ADIANTAMENTO A FORNECEDORES', [-1480, -1480, -1480, -1480, -1480]],
  [1301, '1.2.1.01', 'MÁQUINAS E EQUIPAMENTOS', [-42000, -42000, -42000, -42000, -42000]],
  [20418, '2.1.1.01', 'DISTRIBUIDORA DE EXEMPLO LTDA', [0, -840, -840, -840, -840]],
  [20420, '2.1.1.02', 'FORNECEDOR DE EXEMPLO ME', [2100, 2350, 1980, 2240, 2415.6]],
  [2101, '2.1.2.01', 'SALÁRIOS A PAGAR', [6400, 6400, 6400, 6550, 6550], [[5, -6550, 'BANCO DE EXEMPLO'], [30, 6550, 'SALÁRIOS']]],
  [2107, '2.1.2.02', 'INSS A RECOLHER', [3150, 3150, 3150, 3218.4, -175.82], [[20, -3394.22, 'BANCO DE EXEMPLO']]],
  [2130, '2.1.3.01', 'SIMPLES NACIONAL A RECOLHER', [2210, 2388.1, 2290.4, 2455.75, 2502.3], [[20, -2455.75, 'BANCO DE EXEMPLO'], [30, 2502.3, 'SIMPLES NACIONAL']]],
  [2301, '2.3.01', 'CAPITAL SOCIAL', [50000, 50000, 50000, 50000, 50000]],
  [3101, '3.1.01', 'VENDAS DE MERCADORIAS', [0, 38200, 36650, 39290, 40035.2]],
  [31210, '4.1.01', 'ENERGIA ELÉTRICA', [0, -870, -910, -885, -900]],
  [31220, '4.1.02', 'ALUGUEL', [0, -2800, -2800, -2800, 0]],
  [31230, '4.1.03', 'SALÁRIOS', [0, -6400, -6400, -6550, -6550]],
];
const ERROS: { tipo: string; titulo: string; conta: number; desde: number }[] = [
  { tipo: 'caixa', titulo: 'Caixa credor', conta: 101, desde: 0 },
  { tipo: 'fornecedores', titulo: 'Fornecedor devedor', conta: 20418, desde: 3 },
  { tipo: 'passivo', titulo: 'Obrigação com saldo devedor', conta: 2107, desde: 0 },
];
const NAO_FECHA = [
  { tipo: 'nao-fecha', titulo: 'Débito e crédito não batem', saldo: -415.15, dia: '' },
  { tipo: 'sem-contrapartida', titulo: 'Débito sem crédito', conta: 40231, nome: 'FORNECEDOR DE EXEMPLO ME', saldo: -320.15, dia: '12', lote: '00017' },
  { tipo: 'sem-contrapartida', titulo: 'Débito sem crédito', conta: 31410, nome: 'FRETES E CARRETOS', saldo: -95, dia: '26', lote: '00031' },
];
const ehResultado = (classificador: string) => /^[34]/.test(classificador);

/** null: fora dos quatro meses do exemplo. */
export function balanceteDaCorrecaoDeExemplo(codigo: number, competencia: string, ultimo = mesPassado()): DadosDoBalancete | null {
  const i = [4, 3, 2, 1].find(n => somarMes(ultimo, n - 4) === competencia);
  if (!i) return null;
  const lancamentos: LancamentoDoRazao[] = [];
  const contas = CONTAS.map(([reduzida, classificador, descricao, saldos, doUltimo]): ContaDoBalancete => {
    const eu = { reduzida, classificador, descricao }, resultado = ehResultado(classificador);
    const saldoAnterior = resultado ? centavos(saldos.slice(0, i).reduce((t, v) => t + v, 0)) : saldos[i - 1];
    const delta = centavos(resultado ? saldos[i] : saldos[i] - saldoAnterior);
    const movimento: Movimento[] = i === 4 && doUltimo ? doUltimo : /^2\.1\.[23]/.test(classificador) ? [[20, -saldoAnterior, 'BANCO DE EXEMPLO'], [30, saldos[i], 'DESPESA DO MÊS']] : delta ? [[5, delta, 'BANCO DE EXEMPLO']] : [];
    movimento.forEach(([dia, v, contra], n) => {
      const outra = { reduzida: 90000 + n, classificador: '9.' + n, descricao: contra };
      lancamentos.push({ chave: reduzida + '-' + n, data: competencia + '-' + String(dia === 30 && competencia.endsWith('-02') ? 28 : dia).padStart(2, '0'), debito: v < 0 ? eu : outra, credito: v < 0 ? outra : eu, valor: Math.abs(v), lote: String(10 + dia).padStart(5, '0'), documento: '', historico: 0 });
    });
    const soma = (sinal: number) => centavos(movimento.reduce((t, m) => t + (m[1] * sinal > 0 ? m[1] : 0), 0));
    return { ...eu, tipo: 1, nivel: classificador.split('.').length, inverteSinal: 0, saldoAnterior, debito: soma(-1), credito: soma(1), saldoAtual: centavos(saldoAnterior + soma(-1) + soma(1)) };
  });
  const grupos = GRUPOS.map(([classificador, descricao], n): ContaDoBalancete => ({ reduzida: n + 1, classificador, descricao, tipo: 0, nivel: classificador.split('.').length, inverteSinal: 0, saldoAnterior: 0, debito: 0, credito: 0, saldoAtual: 0 }));
  return { codigo, empresa: 'EMPRESA DE EXEMPLO', competencia, geradoEm: '2026-12-07T07:40:00.000Z', origem: 'exemplo', contas: [...grupos, ...contas], lancamentos };
}

export function historicoDaCorrecaoDeExemplo(codigo: number, ultimo = mesPassado()): EmpresaConferida[] {
  return [0, 1, 2, 3, 4, 5].map(atras => {
    const erros: Record<string, unknown>[] = ERROS.filter(e => e.desde >= atras).map(({ tipo, titulo, conta }) => {
      const c = CONTAS.find(x => x[0] === conta)!;
      return { tipo, titulo, conta, nome: c[2], saldo: c[3][4 - atras] };
    });
    if (!atras) erros.unshift(...NAO_FECHA.map(x => ({ ...x, data: x.dia ? ultimo + '-' + x.dia : '' })));
    return empresaConferida({ codigo, empresa: 'EMPRESA DE EXEMPLO', competencia: somarMes(ultimo, -atras), geradoEm: '2026-12-07T07:40:00.000Z', erros, resumo: { erros: erros.length } });
  });
}
