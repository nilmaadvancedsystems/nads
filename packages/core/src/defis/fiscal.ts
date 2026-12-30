// A parte da DEFIS que vem das notas do Fiscal (07/12/2026): o quadro de entradas e saídas da aba DRE, pelo CFOP, e as
// oito colunas de duplicatas (comércio, uso e consumo, frete e ativo; a prazo e à vista).
//
// A duplicata entra no mês do VENCIMENTO (07/12/2026: "Vencimento"), mesmo que a nota seja de outro ano: quem lê as notas
// deve mandar também as do ano anterior que vencem neste. A compra SEM duplicata lançada é à vista, no mês da nota (é como
// o escritório preenche; o total delas também aparece à parte, para conferir).
// A venda para entrega futura conta no faturamento (5922/6922), e não de novo na entrega (5116/5117). CFOP que não é de compra, venda, serviço, devolução ou transferência
// (remessa, bonificação, retorno…) fica de fora do quadro e é listado.
// 30/12/2026: a industrialização por encomenda (124 e 125) é venda para quem faz e compra para quem manda fazer; a devolução
// de transferência (208 e 209) não mexe no faturamento.

export interface NotaDoFiscal {
  /** AAAA-MM-DD: a entrada (ou a emissão, na saída) */
  data: string;
  /** o valor contábil por CFOP (a nota pode ter mais de um) */
  itens: readonly { cfop: number | string; valor: number }[];
  duplicatas: readonly { vencimento: string; valor: number; aVista: boolean }[];
}

export type Entrada = 'compra' | 'usoConsumo' | 'cte' | 'servico' | 'ativo' | 'devolucaoVenda' | 'transferencia';
export type Saida = 'venda' | 'servico' | 'devolucaoCompra' | 'transferencia';
/** as linhas do quadro na aba DRE (a coluna C) */
export const LINHAS_DAS_ENTRADAS: Record<Entrada, number> = { compra: 2, usoConsumo: 3, cte: 4, servico: 5, ativo: 6, devolucaoVenda: 7, transferencia: 8 };
export const LINHAS_DAS_SAIDAS: Record<Saida, number> = { venda: 11, servico: 12, devolucaoCompra: 13, transferencia: 14 };

export type ColunaDeDuplicata = 'dupComercioPrazo' | 'dupComercioVista' | 'dupUsoPrazo' | 'dupUsoVista' | 'dupFretePrazo' | 'dupFreteVista' | 'dupAtivoPrazo' | 'dupAtivoVista';
const DUPLICATA: Partial<Record<Entrada, [aPrazo: ColunaDeDuplicata, aVista: ColunaDeDuplicata]>> = {
  compra: ['dupComercioPrazo', 'dupComercioVista'],
  usoConsumo: ['dupUsoPrazo', 'dupUsoVista'],
  cte: ['dupFretePrazo', 'dupFreteVista'],
  ativo: ['dupAtivoPrazo', 'dupAtivoVista'],
};
export const COLUNAS_DE_DUPLICATA = Object.values(DUPLICATA).flat() as ColunaDeDuplicata[];

// pelos três últimos dígitos do CFOP (o primeiro diz se é entrada, 1 a 3, ou saída, 5 a 7)
const POR_FINAL = <T extends string>(mapa: Record<T, number[]>) => new Map((Object.entries(mapa) as [T, number[]][]).flatMap(([tipo, finais]) => finais.map(f => [f, tipo] as const)));
const ENTRADAS = POR_FINAL<Entrada>({
  compra: [101, 102, 111, 113, 116, 117, 118, 120, 121, 122, 124, 125, 401, 403, 651, 652],
  usoConsumo: [126, 128, 407, 556, 653],
  cte: [351, 352, 353, 354, 355, 356, 932],
  servico: [933],
  ativo: [406, 551],
  devolucaoVenda: [201, 202, 203, 204, 410, 411, 660, 661, 662],
  transferencia: [151, 152, 153, 154, 208, 209, 408, 409, 552, 557, 658, 659],
});
const SAIDAS = POR_FINAL<Saida>({
  venda: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 118, 119, 120, 122, 123, 124, 125, 922, 401, 402, 403, 404, 405, 651, 652, 653, 654, 655, 656, 667],
  servico: [301, 302, 303, 304, 305, 306, 307, 351, 352, 353, 354, 355, 356, 357, 359, 360, 932, 933],
  devolucaoCompra: [201, 202, 210, 410, 411, 412, 413, 553, 556, 660, 661, 662],
  transferencia: [151, 152, 153, 155, 156, 208, 209, 408, 409, 552, 557, 658, 659],
});

/** o frete cobrado (CT-e): serviço no quadro, e 8% no lucro presumido, como o comércio (07/12/2026: "Sim, 8%") */
const TRANSPORTE = new Set([351, 352, 353, 354, 355, 356, 357, 359, 360, 932]);

export function tipoDoCfop(cfop: number | string): { sentido: 'entrada'; tipo: Entrada | null } | { sentido: 'saida'; tipo: Saida | null } {
  const n = String(cfop).replace(/\D/g, '');
  const final = Number(n.slice(1));
  return '123'.includes(n[0] ?? '') ? { sentido: 'entrada', tipo: ENTRADAS.get(final) ?? null } : { sentido: 'saida', tipo: SAIDAS.get(final) ?? null };
}

export interface ApuracaoDoFiscal {
  ano: number;
  entradas: Record<Entrada, number>;
  saidas: Record<Saida, number>;
  /** jan a dez, pelo vencimento */
  duplicatas: Record<ColunaDeDuplicata, number>[];
  /** há compra ou duplicata no ano: as oito colunas são preenchidas (sem isso, ficam como o contábil as deixou) */
  temColunas: boolean;
  /** por mês da nota: as vendas menos as devoluções de venda, e os serviços */
  faturamento: { comercio: number[]; servico: number[] };
  /** compras do ano (comércio, uso, frete, ativo) sem duplicata: entraram como à vista */
  comprasSemDuplicata: number;
  /** os CFOP que ficaram fora do quadro */
  foraDoQuadro: { cfop: string; valor: number }[];
}

const emCentavos = (n: number) => Math.round(n * 100);

export function apurarFiscal(ano: number, notas: readonly NotaDoFiscal[]): ApuracaoDoFiscal {
  const doAno = (data: string) => data.slice(0, 4) === String(ano);
  const zerado = <T extends string>(chaves: readonly T[]) => Object.fromEntries(chaves.map(c => [c, 0])) as Record<T, number>;
  const entradas = zerado(Object.keys(LINHAS_DAS_ENTRADAS) as Entrada[]);
  const saidas = zerado(Object.keys(LINHAS_DAS_SAIDAS) as Saida[]);
  const duplicatas = Array.from({ length: 12 }, () => zerado(COLUNAS_DE_DUPLICATA));
  const fora = new Map<string, number>();
  let semDuplicata = 0, temColunas = false;
  const comercio = Array<number>(12).fill(0), servico = Array<number>(12).fill(0);

  for (const nota of notas) {
    /** o que desta nota é compra de cada tipo, para repartir as duplicatas */
    const compras = new Map<Entrada, number>();
    let total = 0;
    for (const item of nota.itens) {
      const valor = emCentavos(item.valor);
      total += valor;
      const c = tipoDoCfop(item.cfop);
      if (c.sentido === 'entrada' && c.tipo && DUPLICATA[c.tipo]) compras.set(c.tipo, (compras.get(c.tipo) ?? 0) + valor);
      if (!doAno(nota.data)) continue;
      if (!c.tipo) fora.set(String(item.cfop), (fora.get(String(item.cfop)) ?? 0) + valor);
      else if (c.sentido === 'entrada') entradas[c.tipo] += valor;
      else saidas[c.tipo] += valor;
      const m = Number(nota.data.slice(5, 7)) - 1;
      if (c.sentido === 'saida' && c.tipo === 'venda') comercio[m] += valor;
      if (c.sentido === 'entrada' && c.tipo === 'devolucaoVenda') comercio[m] -= valor;
      if (c.sentido === 'saida' && c.tipo === 'servico') (TRANSPORTE.has(Number(String(item.cfop).replace(/\D/g, '').slice(1))) ? comercio : servico)[m] += valor;
    }
    if (!compras.size) continue;
    // mesmo que as duplicatas só vençam no ano seguinte
    if (doAno(nota.data)) temColunas = true;
    if (!nota.duplicatas.length) {
      if (!doAno(nota.data)) continue;
      for (const [tipo, v] of compras) {
        duplicatas[Number(nota.data.slice(5, 7)) - 1][DUPLICATA[tipo]![1]] += v;
        semDuplicata += v;
      }
      continue;
    }
    for (const d of nota.duplicatas) {
      if (!doAno(d.vencimento)) continue;
      temColunas = true;
      const mes = duplicatas[Number(d.vencimento.slice(5, 7)) - 1];
      const valor = emCentavos(d.valor);
      // nota com mais de um tipo: cada duplicata se reparte na proporção dos itens (a sobra do arredondamento vai no último)
      const partes = [...compras].map(([tipo, v]) => [tipo, total ? Math.round(valor * v / total) : 0] as const);
      const soCompras = [...compras.values()].reduce((s, v) => s + v, 0) === total;
      partes.forEach(([tipo, parte], i) => {
        const certa = soCompras && i === partes.length - 1 ? valor - partes.slice(0, i).reduce((s, [, p]) => s + p, 0) : parte;
        mes[DUPLICATA[tipo]![d.aVista ? 1 : 0]] += certa;
      });
    }
  }

  const reais = <T extends string>(o: Record<T, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v as number) / 100])) as Record<T, number>;
  return {
    ano,
    entradas: reais(entradas),
    saidas: reais(saidas),
    duplicatas: duplicatas.map(reais),
    temColunas,
    faturamento: { comercio: comercio.map(v => v / 100), servico: servico.map(v => v / 100) },
    comprasSemDuplicata: semDuplicata / 100,
    foraDoQuadro: [...fora].map(([cfop, v]) => ({ cfop, valor: v / 100 })).sort((a, b) => a.cfop.localeCompare(b.cfop)),
  };
}
