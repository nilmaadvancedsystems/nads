// A planilha da DEFIS para a TELA: os mesmos números que vão para o Excel e as mesmas contas das fórmulas dele, para a
// pessoa ver no nads antes de baixar.
import { COLUNAS_DA_DRE, type ApuracaoDaDefis, type ColunaDaDre } from './apurar';
import { COLUNAS_DE_DUPLICATA, type ApuracaoDoFiscal, type ColunaDeDuplicata, type Entrada, type Saida } from './fiscal';

export interface LinhaDaDre { id: ColunaDaDre; rotulo: string; meses: number[]; total: number; estimativa: boolean }
export interface MesDoLucro { competencia: number; comercio: number; lucroComercio: number; servico: number; lucroServico: number }

export interface QuadroDaDefis {
  entradas: Record<Entrada, number>;
  saidas: Record<Saida, number>;
  /** todas as colunas da aba DRE, na ordem da planilha */
  linhas: LinhaDaDre[];
  /** janeiro a novembro: os meses que a aba de lucros alcança */
  lucros: MesDoLucro[];
  estoqueInicial: number;
  estoqueFinal: number;
  cmv: number;
  lucroBruto: number;
  totalDeDespesas: number;
  totalGeral: number;
  caixaInicial: number;
  bancoInicial: number;
  capital: number;
  emprestimos: number;
  lucroDistribuido8: number;
  lucroDistribuido32: number;
  caixa: number;
  /** o que o balancete diz haver em caixa e bancos no último mês (null sem balancete) */
  noBalancete: number | null;
}

const c = (n: number) => Math.round(n * 100);
const somar = (v: readonly number[]) => v.reduce((s, x) => s + c(x), 0) / 100;

export function quadroDaDefis(a: ApuracaoDaDefis, fiscal?: ApuracaoDoFiscal): QuadroDaDefis {
  const base = fiscal ? { entradas: { ...fiscal.entradas, servico: fiscal.entradas.servico || a.contabil.entradas.servico }, saidas: fiscal.saidas } : a.contabil;
  const { entradas, saidas } = base;
  const duplicatas = fiscal?.temColunas ? fiscal.duplicatas : null;
  const linhas: LinhaDaDre[] = COLUNAS_DA_DRE.map(col => {
    const ehDuplicata = (COLUNAS_DE_DUPLICATA as string[]).includes(col.id);
    const id = col.id as ColunaDeDuplicata;
    let estimativa = false;
    const meses = a.meses.map((m, i) => {
      if (duplicatas && ehDuplicata) return duplicatas[i][id];
      if (ehDuplicata && a.contabil.duplicatas[i][id]) { estimativa = true; return a.contabil.duplicatas[i][id]; }
      return m[col.id];
    });
    return { id: col.id, rotulo: col.rotulo, meses, total: somar(meses), estimativa };
  });
  const total = (id: ColunaDaDre) => linhas.find(l => l.id === id)!.total;
  const fora: ColunaDaDre[] = ['irpj', 'dupComercioPrazo', 'dupComercioVista', 'dupAtivoPrazo', 'dupAtivoVista'];
  const totalDeDespesas = somar(linhas.filter(l => !fora.includes(l.id)).map(l => l.total));
  const totalGeral = somar([totalDeDespesas, total('dupComercioPrazo'), total('dupComercioVista'), total('dupAtivoPrazo'), total('dupAtivoVista')]);

  const faturamento = fiscal?.faturamento ?? a.contabil.faturamento;
  const lucros: MesDoLucro[] = Array.from({ length: 11 }, (_, i) => ({
    competencia: i,
    comercio: faturamento.comercio[i], lucroComercio: Math.round(faturamento.comercio[i] * 8) / 100,
    servico: faturamento.servico[i], lucroServico: Math.round(faturamento.servico[i] * 32) / 100,
  }));
  const lucroDistribuido8 = Math.round(somar(lucros.map(l => l.comercio)) * 8) / 100;
  const lucroDistribuido32 = Math.round(somar(lucros.map(l => l.servico)) * 32) / 100;

  const estoqueInicial = a.estoqueInicial ?? 0, estoqueFinal = a.estoqueFinal ?? 0;
  const cmv = somar([entradas.compra, estoqueInicial, -saidas.devolucaoCompra, -estoqueFinal]);
  const caixaInicial = a.caixaInicial ?? 0, bancoInicial = a.bancoInicial ?? 0;
  return {
    entradas, saidas, linhas, lucros, estoqueInicial, estoqueFinal, cmv,
    lucroBruto: somar([saidas.venda, saidas.servico, -entradas.devolucaoVenda, -cmv]),
    totalDeDespesas, totalGeral, caixaInicial, bancoInicial, capital: a.capitalRecebido, emprestimos: a.emprestimosRecebidos,
    lucroDistribuido8, lucroDistribuido32,
    noBalancete: a.saldoNoBalancete && somar([a.saldoNoBalancete.caixa, a.saldoNoBalancete.banco]),
    caixa: somar([saidas.venda, saidas.servico, caixaInicial, a.capitalRecebido, a.emprestimosRecebidos, bancoInicial, -entradas.devolucaoVenda, -totalGeral, -lucroDistribuido8, -lucroDistribuido32]),
  };
}
