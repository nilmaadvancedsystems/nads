// A apuração da planilha da DEFIS a partir do balancete e do razão do Alterdata (07/12/2026: "precisamos trabalhar na
// apuracao dos dados desse backup"). Esta é a parte CONTÁBIL: o que foi pago do caixa e do banco, mês a mês, separado nas
// colunas da aba DRE da planilha do escritório, e os saldos do começo do ano. O que é do Fiscal (compras, vendas,
// devoluções, transferências, a separação das duplicatas) e do PGDAS-D (o faturamento e o IRPJ do DAS) não sai daqui.
//
// As regras (as colunas acertadas contra uma planilha preenchida à mão, 07/12/2026):
//   - impostos, folha, pró-labore e juros: pelo que foi PAGO. Energia, água, telefone, internet, aluguel, honorários,
//     serviços tomados e frete (CT-e): pelo que foi LANÇADO na despesa do mês (o pagamento dessas contas não conta, a não
//     ser que a despesa esteja em conta de outro nome e não apareça na coluna);
//   - o imposto, a guia ou a folha APURADOS e sem o pagamento lançado contam no mês seguinte ao da apuração, até o que
//     ficou em aberto na conta a pagar (são os "previstos": em laranja na planilha). O ICMS antecipado e a diferença de
//     alíquota vencem dois meses depois, e o ICMS-ST, três (08/12/2026; é o que os pagamentos lançados mostram);
//   - o honorário do escritório lançado na conta de serviços tomados vai para a coluna Honorário (08/12/2026);
//   - o adiantamento (a funcionário ou fornecedor) conta quando é baixado contra a conta que ele pagou, não quando sai;
//   - do FGTS sai o crédito consignado que a guia do mês anterior recolheu junto;
//   - o quadro de entradas e saídas e o faturamento saem do contábil quando não há as notas do Fiscal;
//   - pago = crédito numa conta do Disponível (caixa ou banco) contra o débito numa conta que não é do Disponível;
//   - a coluna sai do nome da conta debitada. A conta de fornecedor nunca é julgada pelo nome (o nome é o do fornecedor);
//   - a DESPESA, o CUSTO ou a conta a pagar que não tem coluna própria vai para "Outros" (07/12/2026: "muita coisa, tem
//     como resolver"). Nenhum pagamento some: ou tem coluna, ou é dinheiro que não é despesa (destino 'fora': a maquininha
//     de cartão, a devolução a cliente, o lucro distribuído, o capital) ou empréstimo e mútuo;
//   - a despesa comprada a prazo de fornecedor conta no lançamento (o pagamento ao fornecedor não diz o que se comprou);
//   - o cheque especial, o cheque a compensar e o cartão de crédito a pagar são meio de pagamento: a despesa conta quando se usa, e não de
//     novo quando o banco desconta. O bem parcelado (terreno, consórcio) vai para as duplicatas do ativo a prazo;
//   - a partida múltipla (uma linha só com débito ou só com crédito) é juntada pela data, lote e documento; fechando os dois
//     lados, o que saiu do caixa e do banco (menos o que só passou de um para o outro) é repartido entre os débitos;
//
// Sinais do Alterdata: débito negativo, crédito positivo (o saldo devedor é negativo). No lançamento o valor é positivo.

import type { ColunaDeDuplicata, Entrada, Saida } from './fiscal';

export interface ContaDaDefis {
  reduzida: number;
  classificador: string;
  descricao: string;
  /** 0 = sintética, 1 = analítica */
  tipo: number;
  saldoAnterior: number;
  saldoAtual: number;
}
export interface LadoDaDefis { reduzida: number; classificador: string; descricao: string }
export interface LancamentoDaDefis {
  /** AAAA-MM-DD */
  data: string;
  debito: LadoDaDefis | null;
  credito: LadoDaDefis | null;
  valor: number;
  lote: string;
  documento: string;
}
/** Um mês como o robô guarda (balancetesAlterdata): serve o DadosDoBalancete inteiro. */
export interface MesDoAlterdata {
  /** AAAA-MM */
  competencia: string;
  contas: readonly ContaDaDefis[];
  lancamentos: readonly LancamentoDaDefis[];
  alertaDados?: string;
}

/** As colunas da aba DRE, na ordem e na letra da planilha. `doRazao: false` = não sai do razão (fica em branco). */
export const COLUNAS_DA_DRE = [
  { id: 'salario', letra: 'E', rotulo: 'SALARIO', doRazao: true },
  { id: 'decimo13', letra: 'F', rotulo: '13° SALARIO', doRazao: true },
  { id: 'ferias', letra: 'G', rotulo: 'FÉRIAS', doRazao: true },
  { id: 'rescisao', letra: 'H', rotulo: 'RESCISAO', doRazao: true },
  { id: 'prolabore', letra: 'I', rotulo: 'PROLABORE', doRazao: true },
  { id: 'autonomo', letra: 'J', rotulo: 'AUTONOMO', doRazao: true },
  { id: 'irrf', letra: 'K', rotulo: 'IRRF', doRazao: true },
  { id: 'gps', letra: 'L', rotulo: 'GPS', doRazao: true },
  { id: 'fgts', letra: 'M', rotulo: 'FGTS', doRazao: true },
  { id: 'parcelamento', letra: 'N', rotulo: 'PARCELAMENTO', doRazao: true },
  { id: 'outros', letra: 'O', rotulo: 'OUTROS', doRazao: true },
  // o IRPJ é a parte de dentro do DAS (vem do PGDAS-D); o total do mês da planilha não o soma
  { id: 'irpj', letra: 'P', rotulo: 'IRPJ', doRazao: false },
  { id: 'das', letra: 'Q', rotulo: 'DAS', doRazao: true },
  { id: 'juros', letra: 'R', rotulo: 'JUROS', doRazao: true },
  { id: 'icmsAntecipado', letra: 'S', rotulo: 'ICMS. ANTEC.', doRazao: true },
  { id: 'icmsSt', letra: 'T', rotulo: 'ICMS-ST', doRazao: true },
  { id: 'difal', letra: 'U', rotulo: 'DIF. ALIQU.', doRazao: true },
  // as duplicatas pedem o tipo da compra e o prazo, que são do Fiscal
  { id: 'dupComercioPrazo', letra: 'V', rotulo: 'DUPLICATAS COMERCIO A PRAZO', doRazao: false },
  { id: 'dupComercioVista', letra: 'W', rotulo: 'DUPLICATAS COMERCIO A VISTA', doRazao: false },
  { id: 'dupUsoPrazo', letra: 'X', rotulo: 'DUPLICATAS USO/CONSUMO A PRAZO', doRazao: false },
  { id: 'dupUsoVista', letra: 'Y', rotulo: 'DUPLICATAS USO/CONSUMO A VISTA', doRazao: false },
  { id: 'dupFretePrazo', letra: 'Z', rotulo: 'DUPLICATAS FRETE A PRAZO', doRazao: false },
  { id: 'dupFreteVista', letra: 'AA', rotulo: 'DUPLICATAS FRETE A VISTA', doRazao: false },
  { id: 'dupAtivoPrazo', letra: 'AB', rotulo: 'DUPLICATAS ATIVO A PRAZO', doRazao: false },
  { id: 'dupAtivoVista', letra: 'AC', rotulo: 'DUPLICATAS ATIVO A VISTA', doRazao: false },
  { id: 'servicosTomados', letra: 'AD', rotulo: 'SERVIÇO TOMADOS', doRazao: true },
  { id: 'tarifa', letra: 'AE', rotulo: 'TARIFA BANCARIA', doRazao: true },
  { id: 'aluguel', letra: 'AF', rotulo: 'ALUGUEL', doRazao: true },
  { id: 'internet', letra: 'AG', rotulo: 'INTERNET', doRazao: true },
  { id: 'telefone', letra: 'AH', rotulo: 'TELEFONE', doRazao: true },
  { id: 'energia', letra: 'AI', rotulo: 'ENERGIA', doRazao: true },
  { id: 'agua', letra: 'AJ', rotulo: 'AGUA', doRazao: true },
  { id: 'honorarios', letra: 'AK', rotulo: 'HONORARIO', doRazao: true },
] as const;

export type ColunaDaDre = (typeof COLUNAS_DA_DRE)[number]['id'];
/** Para onde vai o pagamento de uma conta: uma coluna, os fornecedores, a parcela de empréstimo ou fora da planilha. */
export type DestinoDaConta = ColunaDaDre | 'fornecedores' | 'emprestimo' | 'fora';

export interface ContaApurada {
  reduzida: number;
  classificador: string;
  descricao: string;
  /** null = não casou com coluna nenhuma */
  destino: DestinoDaConta | null;
  /** pelo que foi pago ou pelo que foi lançado na despesa */
  base: 'pago' | 'lancado';
  /** o valor em cada mês (jan a dez), já sem os estornos */
  meses: number[];
  total: number;
}

export interface ApuracaoDaDefis {
  ano: number;
  /** jan a dez: o valor de cada coluna */
  meses: Record<ColunaDaDre, number>[];
  mesesSemDados: string[];
  /** sem balancete ou com ele vazio (a empresa sem contábil, ou o contábil atrasado): aí valem as notas e o DAS do Fiscal */
  mesesSemLancamento: string[];
  /** as células que são o valor apurado, porque o pagamento não foi lançado: "coluna:mês" (mês de 0 a 11) */
  previstos: string[];
  /** pago a fornecedores, por mês (falta repartir nas colunas de duplicatas, com o Fiscal) */
  fornecedores: number[];
  emprestimosPagos: number[];
  /** saiu do caixa ou do banco numa partida múltipla que não deu para repartir */
  naoRepartido: number[];
  /** todas as contas pagas, com o destino de cada uma */
  contas: ContaApurada[];
  /** null = falta o balancete de janeiro (o final do estoque: o de dezembro) */
  caixaInicial: number | null;
  bancoInicial: number | null;
  /** o que o balancete diz que há em caixa e bancos no último mês lido: para comparar com o CAIXA calculado */
  saldoNoBalancete: { competencia: string; caixa: number; banco: number } | null;
  estoqueInicial: number | null;
  estoqueFinal: number | null;
  /** dinheiro que entrou no caixa ou no banco no ano */
  capitalRecebido: number;
  emprestimosRecebidos: number;
  avisos: string[];
  /** o que o contábil sabe das notas: serve enquanto não há as do Fiscal */
  contabil: {
    entradas: Record<Entrada, number>;
    saidas: Record<Saida, number>;
    /** compras, uso e consumo e ativo: a prazo (lançado contra fornecedor) ou à vista (pago na hora), no mês do lançamento */
    duplicatas: Record<ColunaDeDuplicata, number>[];
    faturamento: { comercio: number[]; servico: number[] };
  };
}

/** as colunas em que o apurado serve quando falta o pagamento */
const PREVISTAS: ReadonlySet<string> = new Set<ColunaDaDre>(['salario', 'decimo13', 'ferias', 'rescisao', 'prolabore', 'irrf', 'gps', 'fgts', 'das', 'icmsAntecipado', 'icmsSt', 'difal']);
/** quantos meses depois de apurado se paga; as outras colunas, um */
const MESES_ATE_PAGAR: Partial<Record<ColunaDaDre, number>> = { icmsAntecipado: 2, difal: 2, icmsSt: 3 };
/** as colunas que valem pelo lançamento da despesa */
const LANCADAS: ReadonlySet<string> = new Set<ColunaDaDre>(['dupFreteVista', 'servicosTomados', 'aluguel', 'internet', 'telefone', 'energia', 'agua', 'honorarios']);
const resultado = (c: LadoDaDefis) => !/^[12]/.test(c.classificador);

const normal = (s: string) => s.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();

const SERVICO_TOMADO = /SERVICOS? (PRESTADOS? )?((DE|POR) )?TERCEIROS?\b|SERVICOS? (DE )?TOMADOS|SERVICOS? PRESTADOS? (PJ|PF)\b/;
/** o que se compra para usar: no Fiscal é nota de uso e consumo */
const PARA_USAR = /USO E CONSUMO|MATERIA(L|IS) (DE|PARA) (USO|CONSUMO|ESCRITORIO|EXPEDIENTE|LIMPEZA|CONSTRUCAO)|COMBUSTIVE|\bPECAS\b|GENEROS ALIMENTICIOS/;
/** a conta de venda, pelo grupo ou pelo nome (há plano com a venda fora da receita bruta) */
const GRUPO_DE_VENDA = /RECEITA BRUTA|RECEITAS? (DE|COM) VENDAS|RECEITAS? OPERACIONAIS BRUTAS/;
const NOME_DE_VENDA = /^(RE)?VENDAS?\b|^PRESTACAO DE SERVICO|^SERVICOS? PRESTADOS?\b|^RECEITAS? (DE|COM) (VENDA|SERVICO)|^MENSALIDADE/;
const NAO_E_VENDA = /DEVOLUC|DEDUC|^\(-\)|^\( - \)|IMOBILIZADO|FINANCEIR|RENDIMENTO|CAMBIAL|DESCONTO/;

/** despesa que só existe na contabilidade: ninguém paga */
const SEM_DINHEIRO = /DEPRECIA|AMORTIZACAO|EXAUSTAO/;

/** As regras pelo nome da conta; a primeira que casa vale. */
const REGRAS: readonly [ColunaDaDre, RegExp][] = [
  ['parcelamento', /PARCELAMENTO/],
  ['fgts', /\bFGTS\b|\bGRRF\b/],
  // a multa da rescisão fica em juros e multas: a rescisão do DP não a traz, e na coluna dela o valor sumiria. O INSS e o IRRF sobre férias, 13º e pró-labore são as guias (30/12/2026)
  ['juros', /\bJUROS\b|\bMULTAS?\b|\bMORA\b/],
  ['irrf', /\bIRRF\b|IMPOSTO DE RENDA (RETIDO|NA FONTE)|\bIR (RETIDO|NA FONTE)/],
  ['gps', /\bGPS\b|\bINSS\b|PREVIDENCIA SOCIAL/],
  ['decimo13', /\b13 ?[O°.]? ?(SALARIO|SAL\b|A PAGAR)|DECIMO TERCEIRO/],
  ['ferias', /\bFERIAS\b/],
  ['rescisao', /RESCIS|AVISO PREVIO/],
  ['prolabore', /PRO ?-? ?LABORE/],
  ['autonomo', /AUTONOM|\bRPA\b/],
  ['difal', /\bDIFAL\b|DIFEREN\w+ DE ALIQUOTA|\bDIF\.? ?(DE )?ALIQ/],
  ['icmsSt', /ICMS.*\bST\b|\bST\b.*ICMS|SUBSTITUICAO TRIBUTARIA/],
  ['icmsAntecipado', /ICMS.*ANTECIP|ANTECIPAC.*ICMS|^ICMS( A RECOLHER| A PAGAR)?$/],
  ['das', /SIMPLES NACIONAL|^DAS\b|\bDAS A (RECOLHER|PAGAR)\b/],
  ['salario', /SALARIO|ORDENADO|FOLHA DE PAGAMENTO/],
  ['honorarios', /HONORARIOS? (CONTAB|A PAGAR)|^HONORARIOS?$|CONTABILIDADE|SERVICOS? CONTABEIS/],
  ['tarifa', /TARIFA|DESPESAS? BANCARIAS?/],
  ['aluguel', /\bALUGUEL\b|\bALUGUEIS\b/],
  ['internet', /\bINTERNET\b|PROVEDOR/],
  ['telefone', /TELEFON|\bCELULAR\b/],
  ['energia', /ENERGIA|FORCA E LUZ|CONSUMO DE LUZ|AGUA E LUZ|LUZ E AGUA/],
  ['agua', /\bAGUA\b|SANEAMENTO|ESGOTO/],
  ['servicosTomados', SERVICO_TOMADO],
];

/** O plano juntado dos meses: pelo classificador, os nomes de cima (do mais perto para o mais longe). */
function planoDe(meses: readonly MesDoAlterdata[]) {
  const nomes = new Map<string, string>();
  for (const m of meses) for (const c of m.contas) if (c.tipo === 0) nomes.set(c.classificador, normal(c.descricao));
  const acima = (classificador: string) => {
    const p = classificador.split('.');
    const r: string[] = [];
    for (let i = p.length - 1; i > 0; i--) { const n = nomes.get(p.slice(0, i).join('.')); if (n) r.push(n); }
    return r;
  };
  const noDisponivel = (c: LadoDaDefis) => c.classificador.startsWith('1')
    && acima(c.classificador).some(n => /^(DISPONIVEL|DISPONIBILIDADE|CAIXA|BANCOS?\b)|CAIXA E EQUIVALENTE/.test(n));
  /** de onde se paga: o caixa, o banco (e o cheque especial), o cheque que ainda não caiu e o cartão de crédito */
  const ehDisponivel = (c: LadoDaDefis) => noDisponivel(c)
    || (c.classificador.startsWith('2') && /CHEQUES? (A COMPENSAR|EMITIDO|ESPECIA)|CONTA GARANTIDA|CART(AO|OES) DE CREDITO/.test(normal(c.descricao)));
  /** caixa ou banco, pelo nome mais perto que diga um dos dois ("Caixa Econômica" é banco) */
  const tipoDoDisponivel = (c: LadoDaDefis): 'caixa' | 'banco' => {
    for (const n of [normal(c.descricao), ...acima(c.classificador)]) {
      const banco = /BANCO|APLICAC|POUPANCA|ECONOMICA/.test(n);
      const caixa = /CAIXA/.test(n) && !/ECONOMICA/.test(n);
      if (banco !== caixa) return banco ? 'banco' : 'caixa';
    }
    return 'banco';
  };
  const doGrupo = (c: LadoDaDefis, re: RegExp) => [normal(c.descricao), ...acima(c.classificador)].some(n => re.test(n));
  const ehAdiantamento = (c: LadoDaDefis) => c.classificador.startsWith('1') && !ehDisponivel(c) && doGrupo(c, /ADIANTAMENTO/);
  /** conta de custo (o grupo de cima, "DESPESAS/CUSTOS", não vale) */
  const ehCusto = (c: LadoDaDefis) => resultado(c) && acima(c.classificador).slice(0, -1).some(n => /CUSTO|\bC[MPS][VP]\b/.test(n));
  const ehFornecedor = (c: LadoDaDefis) => acima(c.classificador).some(n => /FORNECEDOR|DUPLICATAS A PAGAR/.test(n)) && !ehAdiantamento(c);
  return { acima, noDisponivel, ehDisponivel, tipoDoDisponivel, doGrupo, ehAdiantamento, ehCusto, ehFornecedor };
}

const EMPRESTIMO = /EMPRESTIMO|FINANCIAMENTO|\bMUTUOS?\b/;
/** o bem comprado: vai para as duplicatas do ativo */
const BEM = /IMOBILIZADO|ATIVO (PERMANENTE|BIOLOGICO|NAO BIOLOGICO)|TERRENO|IMOVEIS|\bTERRAS?\b|FLORESTAS? EM FORMACAO|BENS EM (CONSTRUCAO|OPERACAO)|OBRAS? EM ANDAMENTO/;

/** "pago do caixa", quando não importa qual */
const DO_CAIXA: LadoDaDefis = { reduzida: 0, classificador: '1', descricao: '' };

/** O pagamento de uma conta que nenhuma regra pelo nome conhece: nunca some. */
function destinoDoResto(plano: ReturnType<typeof planoDe>, c: LadoDaDefis): DestinoDaConta {
  if (resultado(c)) return 'outros';
  if (c.classificador.startsWith('1')) {
    if (plano.doGrupo(c, EMPRESTIMO)) return 'emprestimo';
    // o imposto pago adiantado é despesa; o resto do ativo é dinheiro a receber (cartões, clientes, contas correntes)
    return plano.doGrupo(c, /TRIBUT|IMPOST|A (COMPENSAR|RECUPERAR)/) ? 'outros' : 'fora';
  }
  if (plano.doGrupo(c, /\bLUCROS\b|DIVIDENDO|\bCAPITAL\b|AUMENTOS? DE CAPITAL|PATRIMONIO LIQUIDO|IMPLANTACAO|AJUSTES? DE EXERCICIO|ADIANTAMENTOS? DE CLIENTE/)) return 'fora';
  return plano.doGrupo(c, /TERRENO|COMPRA (-|DA|DE) ?(FAZ|IMOVEL|TERR)|CONSORCIO|IMOVE(L|IS) A PAGAR/) ? 'dupAtivoPrazo' : 'outros';
}

function destinoPeloNome(plano: ReturnType<typeof planoDe>, c: LadoDaDefis): DestinoDaConta | null {
  const nome = normal(c.descricao);
  const grupos = plano.acima(c.classificador);
  if (!resultado(c) && !plano.ehAdiantamento(c) && (grupos.some(n => /FORNECEDOR|DUPLICATAS A PAGAR/.test(n)) || /^FORNECEDOR/.test(nome))) return 'fornecedores';
  // a conta de cliente ou de dinheiro a receber tem o nome de outra empresa: não se julga pelo nome
  if (c.classificador.startsWith('1') && !plano.ehAdiantamento(c)) return null;
  if (c.classificador.startsWith('2') && plano.doGrupo(c, EMPRESTIMO)) return 'emprestimo';
  // frete: o do custo é o CT-e das compras; o da despesa com vendas fica sem coluna
  if (/FRETE|CARRETO/.test(nome)) return !resultado(c) || plano.ehCusto(c) ? 'dupFreteVista' : null;
  // a depreciação (da rede de esgoto, da telefonia) não é gasto do mês; o IRPF descontado na folha é o IRRF
  if (resultado(c) && SEM_DINHEIRO.test(nome)) return null;
  if (c.classificador.startsWith('2') && /\bIRPF\b/.test(nome) && grupos.some(n => /TRABALH/.test(n))) return 'irrf';
  return REGRAS.find(([, re]) => re.test(nome))?.[0] ?? null;
}

/** a conta a pagar ao escritório de contabilidade (o próprio) ou a de honorários */
const ehDoEscritorio = (c: LadoDaDefis | null) => !!c && c.classificador.startsWith('2') && /^NILMA DIAS\b|^HONORARIOS? (CONTAB|A PAGAR)/.test(normal(c.descricao));

const emCentavos = (n: number) => Math.round(n * 100);
const emReais = (c: number) => c / 100;
const doze = () => Array<number>(12).fill(0);

/**
 * Apura um ano. `meses`: os balancetes do Alterdata (um por mês, os que houver). `ajustes`: o destino escolhido à mão
 * para uma conta (pelo código reduzido), que vale no lugar da regra do nome.
 */
export function apurarDefis(ano: number, meses: readonly MesDoAlterdata[], ajustes: Readonly<Record<number, DestinoDaConta>> = {}, antes: { consignadoDeDezembro?: number } = {}): ApuracaoDaDefis {
  const competencias = Array.from({ length: 12 }, (_, i) => ano + '-' + String(i + 1).padStart(2, '0'));
  const porMes = competencias.map(c => meses.find(m => m.competencia === c) ?? null);
  const doAno = porMes.filter((m): m is MesDoAlterdata => !!m);
  const plano = planoDe(doAno);

  const pagos = new Map<number, { lado: LadoDaDefis; meses: number[]; cada: number[][] }>();
  const estornos: { lado: LadoDaDefis; mes: number; valor: number }[] = [];
  const naoRepartido = doze();
  let capital = 0, emprestimos = 0;

  const pagar = (lado: LadoDaDefis, mes: number, valor: number) => {
    let p = pagos.get(lado.reduzida);
    if (!p) pagos.set(lado.reduzida, p = { lado, meses: doze(), cada: doze().map(() => []) });
    p.meses[mes] += valor;
    p.cada[mes].push(valor);
  };
  /** entrou no caixa ou no banco, vindo desta conta */
  const entrar = (lado: LadoDaDefis, mes: number, valor: number) => {
    if (lado.classificador.startsWith('2') && plano.doGrupo(lado, /CAPITAL (SOCIAL|SUBSCRITO|INTEGRALIZADO|REALIZADO|A (INTEGRALIZAR|REALIZAR))|AUMENTOS? DE CAPITAL/)) capital += valor;
    else if (lado.classificador.startsWith('2') && plano.doGrupo(lado, EMPRESTIMO)) emprestimos += valor;
    else estornos.push({ lado, mes, valor });
  };

  const compraDe = (d: LadoDaDefis, c: LadoDaDefis | null): Entrada | null => {
    const nome = normal(d.descricao);
    if (resultado(d)) {
      if (/DEVOLUC.*VENDA/.test(nome)) return 'devolucaoVenda';
      // a baixa do estoque para a despesa: a compra já contou quando entrou no estoque
      if (c && c.classificador.startsWith('1') && plano.doGrupo(c, /\bESTOQUES?\b|\bINSUMOS?\b/)) return null;
      if (SEM_DINHEIRO.test(nome)) return null;
      if (PARA_USAR.test(nome)) return 'usoConsumo';
      if (/FRETE|CARRETO/.test(nome)) return plano.ehCusto(d) ? 'cte' : null;
      if (SERVICO_TOMADO.test(nome)) return 'servico';
      return /^COMPRAS?\b/.test(nome) ? 'compra' : null;
    }
    if (!c || !d.classificador.startsWith('1') || !(c === DO_CAIXA || plano.ehFornecedor(c) || plano.ehDisponivel(c) || plano.ehAdiantamento(c))) return null;
    if (plano.doGrupo(d, BEM) && !/DEPRECIA/.test(nome)) return 'ativo';
    return plano.doGrupo(d, /\bESTOQUES?\b|\bINSUMOS?\b/) ? 'compra' : null;
  };
  /**
   * O que mexeu em cada conta a pagar sem ser pagamento. 'contada': veio de despesa ou compra que já conta pelo lançamento
   * (o pagamento não a repete). 'semContar': a dívida que só conta quando é paga. 'baixa': saiu sem dinheiro (passada ao
   * fornecedor, retenção, desconto, estorno). `outros`: as contas do outro lado que dizem de qual dívida é o estorno.
   */
  interface Movimento { tipo: 'contada' | 'semContar' | 'baixa'; mes: number; data: string; valor: number; outros: readonly number[] }
  const movimentos = new Map<number, Movimento[]>();
  const contaPeloLancamento = (lado: LadoDaDefis, c: LadoDaDefis | null) => resultado(lado)
    && (LANCADAS.has(destinoPeloNome(plano, lado) ?? '') || ['usoConsumo', 'compra'].includes(compraDe(lado, c) ?? ''));
  const ehContaAPagar = (c: LadoDaDefis) => c.classificador.startsWith('2') && !plano.ehDisponivel(c);
  const anotar = (tipo: Movimento['tipo'], c: LadoDaDefis, mes: number, data: string, valor: number, outros: readonly LadoDaDefis[]) => {
    if (!valor || !ehContaAPagar(c)) return;
    let x = movimentos.get(c.reduzida);
    if (!x) movimentos.set(c.reduzida, x = []);
    x.push({ tipo, mes, data, valor, outros: outros.filter(o => tipo === 'baixa' || !ehContaAPagar(o)).map(o => o.reduzida) });
  };
  /** a despesa comprada a prazo de fornecedor; a que já conta pelo lançamento e a compra ficam nas regras delas */
  const aPrazo = (lado: LadoDaDefis, mes: number, valor: number) => {
    if (resultado(lado) && !LANCADAS.has(destinoPeloNome(plano, lado) ?? '') && !compraDe(lado, null)) pagar(lado, mes, valor);
  };

  porMes.forEach((m, mes) => {
    if (!m) return;
    const multiplas = new Map<string, LancamentoDaDefis[]>();
    for (const l of m.lancamentos) {
      const valor = emCentavos(l.valor);
      if (l.debito && l.credito) {
        const d = plano.ehDisponivel(l.debito), c = plano.ehDisponivel(l.credito);
        if (contaPeloLancamento(l.debito, l.credito)) anotar('contada', l.credito, mes, l.data, valor, [l.debito]);
        else if (contaPeloLancamento(l.credito, l.debito)) anotar('contada', l.debito, mes, l.data, -valor, [l.credito]);
        else if (!d && !c) {
          anotar('semContar', l.credito, mes, l.data, valor, [l.debito]);
          if (!plano.ehAdiantamento(l.credito)) anotar('baixa', l.debito, mes, l.data, valor, [l.credito]);
        }
        if (c && !d) pagar(l.debito, mes, valor);
        else if (d && !c) entrar(l.credito, mes, valor);
        else if (!d && !c && plano.ehAdiantamento(l.credito) && !plano.ehAdiantamento(l.debito)) pagar(l.debito, mes, valor);
        else if (!d && !c && plano.ehFornecedor(l.credito)) aPrazo(l.debito, mes, valor);
        else if (!d && !c && plano.ehFornecedor(l.debito) && resultado(l.credito)) estornos.push({ lado: l.credito, mes, valor });
        continue;
      }
      const chave = l.data + '|' + l.lote + '|' + l.documento;
      const g = multiplas.get(chave);
      if (g) g.push(l); else multiplas.set(chave, [l]);
    }
    for (const g of multiplas.values()) {
      const lados = (qual: 'debito' | 'credito') => g.flatMap(l => (l[qual] ? [{ lado: l[qual]!, valor: emCentavos(l.valor) }] : []));
      const deb = lados('debito'), cred = lados('credito');
      const foraDoDisponivel = (l: { lado: LadoDaDefis; valor: number }[]) => l.filter(x => !plano.ehDisponivel(x.lado));
      const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0);
      const debFora = foraDoDisponivel(deb), credFora = foraDoDisponivel(cred);
      const noDisponivel = soma(cred) - soma(credFora);
      const deFornecedor = soma(cred.filter(x => plano.ehFornecedor(x.lado)));
      if (deFornecedor && soma(deb) === soma(cred)) deb.forEach(x => aPrazo(x.lado, mes, Math.round(x.valor * deFornecedor / soma(deb))));
      // a baixa de adiantamento conta como na partida simples: o dinheiro saiu antes
      const doAdiantamento = debFora.length && !debFora.some(x => plano.ehAdiantamento(x.lado)) ? soma(cred.filter(x => plano.ehAdiantamento(x.lado))) : 0;
      const semDinheiro = !noDisponivel && !doAdiantamento && soma(deb) === soma(debFora);
      const fecha = soma(deb) === soma(cred);
      // a conta a pagar nos dois lados da partida sem dinheiro (a nota com a retenção junto) entra pelo líquido; com o débito
      // maior que o crédito há dívida antiga na partida, e cada lado entra inteiro
      const daConta = (y: typeof deb, l: LadoDaDefis) => soma(y.filter(x => x.lado.reduzida === l.reduzida));
      const nosDois = (l: LadoDaDefis) => semDinheiro && fecha && ehContaAPagar(l) && daConta(deb, l) > 0 && daConta(cred, l) >= daConta(deb, l);
      const debLiquido = deb.filter(x => !nosDois(x.lado));
      const credLiquido = cred.flatMap((x, i) => {
        if (!nosDois(x.lado)) return [x];
        const valor = daConta(cred, x.lado) - daConta(deb, x.lado);
        return valor > 0 && cred.findIndex(z => z.lado.reduzida === x.lado.reduzida) === i ? [{ lado: x.lado, valor }] : [];
      });
      const ladosDe = (l: typeof deb) => l.map(x => x.lado);
      const queContam = deb.filter(x => contaPeloLancamento(x.lado, null)), lancado = soma(queContam);
      if (fecha) credLiquido.forEach(x => {
        const contada = Math.round(x.valor * lancado / soma(credLiquido));
        anotar('contada', x.lado, mes, g[0].data, contada, ladosDe(queContam));
        anotar('semContar', x.lado, mes, g[0].data, Math.max(0, Math.round(x.valor * soma(foraDoDisponivel(debLiquido)) / soma(debLiquido)) - contada), ladosDe(debLiquido.filter(y => !queContam.includes(y))));
      });
      if (semDinheiro) { debLiquido.forEach(x => anotar('baixa', x.lado, mes, g[0].data, x.valor, ladosDe(credLiquido))); continue; }
      if (soma(deb) !== soma(cred)) { naoRepartido[mes] += noDisponivel; continue; }
      // o que saiu de verdade: o crédito no caixa e no banco menos o que entrou neles (transferência)
      const saiu = noDisponivel + doAdiantamento - (soma(deb) - soma(debFora));
      if (saiu > 0) {
        // o adiantamento é de quem trabalhou ou vendeu: não paga a guia que está na mesma partida
        const semGuias = debFora.filter(x => !['fgts', 'gps', 'irrf'].includes(destinoPeloNome(plano, x.lado) ?? ''));
        const daBaixa = Math.min(doAdiantamento, saiu, soma(semGuias));
        const baixas = debFora.map(x => (daBaixa && semGuias.includes(x) ? x.valor * daBaixa / soma(semGuias) : 0));
        // o resto, que saiu do caixa e do banco, na proporção do que falta pagar de cada uma
        const falta = soma(debFora) - daBaixa;
        debFora.forEach((x, i) => pagar(x.lado, mes, Math.round(baixas[i] + (falta > 0 ? (x.valor - baixas[i]) * (saiu - daBaixa) / falta : 0))));
      }
      else if (saiu < 0) credFora.forEach(x => entrar(x.lado, mes, Math.round(x.valor * -saiu / soma(credFora))));
    }
  });

  // o dinheiro que voltou de uma conta paga no ano é estorno: abate. De outra conta (venda, recebimento) não mexe em nada.
  for (const e of estornos) {
    const p = pagos.get(e.lado.reduzida);
    if (!p) continue;
    p.meses[e.mes] -= e.valor;
    // o pagamento devolvido no próprio mês não pagou nenhuma dívida
    const devolvido = p.cada[e.mes].indexOf(e.valor);
    if (devolvido >= 0) p.cada[e.mes].splice(devolvido, 1);
  }

  const valores = competencias.map(() => Object.fromEntries(COLUNAS_DA_DRE.map(c => [c.id, 0])) as Record<ColunaDaDre, number>);
  const fornecedores = doze(), emprestimosPagos = doze();
  // as despesas que valem pelo lançamento: o débito na conta de resultado, menos o que voltou. O honorário que está na
  // conta de serviços tomados fica à parte, com o código reduzido negativo
  const lancados = new Map<number, { lado: LadoDaDefis; destino: ColunaDaDre; meses: number[] }>();
  const consignado = doze();
  const entradas = { compra: 0, usoConsumo: 0, cte: 0, servico: 0, ativo: 0, devolucaoVenda: 0, transferencia: 0 } as Record<Entrada, number>;
  const saidas = { venda: 0, servico: 0, devolucaoCompra: 0, transferencia: 0 } as Record<Saida, number>;
  const dup = Array.from({ length: 12 }, () => ({ dupComercioPrazo: 0, dupComercioVista: 0, dupUsoPrazo: 0, dupUsoVista: 0, dupFretePrazo: 0, dupFreteVista: 0, dupAtivoPrazo: 0, dupAtivoVista: 0 }) as Record<ColunaDeDuplicata, number>);
  const faturamento = { comercio: doze(), servico: doze() };

  const DUPLICATA: Partial<Record<Entrada, [ColunaDeDuplicata, ColunaDeDuplicata]>> = {
    compra: ['dupComercioPrazo', 'dupComercioVista'], usoConsumo: ['dupUsoPrazo', 'dupUsoVista'], ativo: ['dupAtivoPrazo', 'dupAtivoVista'],
  };

  porMes.forEach((m, mes) => {
    for (const l of m?.lancamentos ?? []) {
      const valor = emCentavos(l.valor);
      const { debito: d, credito: c } = l;
      if (d) {
        const destino = resultado(d) ? destinoPeloNome(plano, d) : null;
        const honorario = destino === 'servicosTomados' && ehDoEscritorio(c);
        if (destino && LANCADAS.has(destino)) {
          const chave = honorario ? -d.reduzida : d.reduzida;
          let x = lancados.get(chave);
          if (!x) lancados.set(chave, x = { lado: d, destino: honorario ? 'honorarios' : destino as ColunaDaDre, meses: doze() });
          x.meses[mes] += valor;
        }
        const tipo = compraDe(d, c);
        if (tipo && !honorario) {
          entradas[tipo] += valor;
          const colunas = DUPLICATA[tipo];
          if (colunas) dup[mes][colunas[c && (plano.ehDisponivel(c) || plano.ehAdiantamento(c)) ? 1 : 0]] += valor;
        }
        if (c && /CONSIGNADO/.test(normal(d.descricao)) && destinoPeloNome(plano, c) === 'fgts') consignado[mes] += valor;
      }
      if (d && c?.classificador.startsWith('1') && plano.ehFornecedor(d) && plano.doGrupo(c, /\bESTOQUES?\b|\bINSUMOS?\b/)) saidas.devolucaoCompra += valor;
      if (c && resultado(c)) {
        const nome = normal(c.descricao);
        if (/DEVOLUC.*COMPRA/.test(nome)) saidas.devolucaoCompra += valor;
        else if ((plano.doGrupo(c, GRUPO_DE_VENDA) || (NOME_DE_VENDA.test(nome) && plano.doGrupo(c, /^RECEITAS?\b/))) && !NAO_E_VENDA.test(nome) && !plano.doGrupo(c, /^(\( ?- ?\) ?)?DEDUC/)) {
          const servico = /SERVICO/.test(nome);
          saidas[servico ? 'servico' : 'venda'] += valor;
          // o transporte de carga é serviço no quadro, mas a presunção do lucro dele é 8% (07/12/2026: "Sim, 8%")
          const carga = /TRANSPORTE|\bFRETES?\b/.test(nome) && !/PASSAGEIRO/.test(nome);
          faturamento[servico && !carga ? 'servico' : 'comercio'][mes] += valor;
        }
        // o que voltou de uma despesa lançada (dinheiro de volta ou a conta a pagar estornada)
        const x = lancados.get(ehDoEscritorio(d) && lancados.has(-c.reduzida) ? -c.reduzida : c.reduzida);
        if (x && d && (plano.ehDisponivel(d) || plano.ehFornecedor(d) || destinoPeloNome(plano, d) === x.destino)) x.meses[mes] -= valor;
      }
    }
  });

  const somaDe = (meses: number[]) => emReais(meses.reduce((s, v) => s + v, 0));
  const lancadas: ContaApurada[] = [...lancados.values()].map(x => {
    const destino = ajustes[x.lado.reduzida] ?? x.destino;
    x.meses.forEach((v, i) => { if (destino !== 'fornecedores' && destino !== 'emprestimo' && destino !== 'fora') valores[i][destino] += v; });
    return { reduzida: x.lado.reduzida, classificador: x.lado.classificador, descricao: x.lado.descricao, destino, base: 'lancado', meses: x.meses.map(emReais), total: somaDe(x.meses) };
  });

  const noAno = (l: Iterable<{ destino: string | null; meses: number[] }>) => {
    const s = new Map<string, number>();
    for (const x of l) if (x.destino) s.set(x.destino, (s.get(x.destino) ?? 0) + x.meses.reduce((a, b) => a + b, 0));
    return s;
  };
  const lancadoNoAno = noAno(lancados.values());
  const pagoNoAno = noAno([...pagos.values()].filter(p => !lancados.has(p.lado.reduzida)).map(p => ({ destino: destinoPeloNome(plano, p.lado), meses: p.meses })));
  const pelaDespesa = (d: string) => LANCADAS.has(d) && (lancadoNoAno.get(d) ?? 0) >= (pagoNoAno.get(d) ?? 0) / 2;

  /**
   * O pagamento de uma conta a pagar menos o que já contou no lançamento, até o que foi lançado antes dele. A dívida que vinha
   * do ano anterior sai na mesma proporção: era despesa do ano passado. O que sobra é despesa sem coluna, e conta no pagamento.
   * A baixa sem dinheiro só é da dívida que não tinha contado quando há sinal disso: o estorno dela ou o mesmo valor (30/12/2026).
   */
  const semOJaLancado = (lado: LadoDaDefis, meses: number[], cada: number[][]): number[] => {
    const daConta = [...movimentos.get(lado.reduzida) ?? []].sort((a, b) => a.mes - b.mes || a.data.localeCompare(b.data));
    if (!daConta.some(x => x.tipo === 'contada')) return meses;
    const jaLancado = daConta.reduce((s, x) => s + (x.tipo === 'contada' ? x.valor : 0), 0);
    const creditos = porMes.reduce((s, m) => s + (m?.lancamentos ?? []).reduce((x, y) => x + (y.credito?.reduzida === lado.reduzida ? emCentavos(y.valor) : 0), 0), 0);
    const parte = creditos ? Math.min(1, Math.max(0, jaLancado) / creditos) : 0;
    let aAbater = Math.round(parte * Math.max(0, emCentavos(porMes[0]?.contas.find(c => c.tipo === 1 && c.reduzida === lado.reduzida)?.saldoAnterior ?? 0)));
    let abatido = 0;
    /** as dívidas lançadas, com o que resta em aberto de cada uma */
    interface Divida { conta: boolean; resta: number; outros: readonly number[] }
    const dividas: Divida[] = [{ conta: true, resta: aAbater, outros: [] }];
    const abertas = (conta: boolean) => dividas.filter(d => d.conta === conta && d.resta > 0);
    const emAberto = (conta: boolean) => abertas(conta).reduce((s, d) => s + d.resta, 0);
    const temDe = (conta: boolean, valor: number) => abertas(conta).some(d => d.resta === valor);
    /** tira da dívida do mesmo valor; sem ela, da primeira em que cabe; sem ela, das mais antigas */
    const tirar = (conta: boolean, valor: number) => {
      const lista = abertas(conta), certa = lista.find(d => d.resta === valor) ?? lista.find(d => d.resta > valor);
      for (const d of certa ? [certa] : lista) { const t = Math.min(valor, d.resta); d.resta -= t; valor -= t; }
    };
    /** a baixa é da dívida que só conta quando é paga? */
    const ehDoSemContar = (x: Movimento, k: number) => {
      const contraA = (conta: boolean) => x.outros.length > 0 && x.outros.every(c => dividas.some(d => d.conta === conta && d.outros.includes(c)));
      if (contraA(false)) return true;
      if (contraA(true) || (aAbater >= x.valor && temDe(true, x.valor))) return false;
      // a mesma dívida passada em partes no mesmo dia
      const partes = daConta.slice(k).filter(y => y.tipo === 'baixa' && y.mes === x.mes && y.data === x.data && String(y.outros) === String(x.outros));
      if (temDe(true, partes.reduce((s, y) => s + y.valor, 0))) return false;
      return temDe(false, x.valor) || (emAberto(true) !== x.valor && emAberto(false) === x.valor);
    };
    return meses.map((v, i) => {
      daConta.forEach((x, k) => {
        if (x.mes !== i) return;
        if (x.tipo !== 'baixa') {
          const conta = x.tipo === 'contada';
          if (conta) aAbater += x.valor;
          if (x.valor > 0) dividas.push({ conta, resta: x.valor, outros: x.outros }); else tirar(conta, -x.valor);
          return;
        }
        // sem sinal de qual é, sai do que falta abater (com o que ainda entra no mês); só o que passa dele sai da que não tinha contado
        const falta = daConta.slice(k).reduce((s, y) => s + (y.tipo === 'contada' && y.mes === i ? y.valor : 0), aAbater);
        const doSemContar = Math.min(emAberto(false), ehDoSemContar(x, k) ? x.valor : Math.max(0, x.valor - Math.max(0, falta)));
        tirar(false, doSemContar);
        tirar(true, x.valor - doSemContar);
        aAbater -= x.valor - doSemContar;
      });
      aAbater = Math.max(0, aAbater);
      // o pagamento que o banco devolveu: o que não tinha contado volta a esperar o pagamento
      if (v < 0) {
        const volta = Math.min(-v, abatido);
        aAbater += volta;
        abatido -= volta;
        if (v + volta < 0) dividas.push({ conta: false, resta: -v - volta, outros: [] });
        return v + volta;
      }
      // o pagamento do mesmo valor de uma dívida que não tinha contado é dela, e não abate (30/12/2026)
      let daSemContar = 0;
      const ehDela = (valor: number) => temDe(false, valor) && !temDe(true, valor);
      for (const valor of ehDela(v) ? [v] : cada[i]) {
        if (daSemContar + valor > v || !ehDela(valor)) continue;
        tirar(false, valor);
        daSemContar += valor;
      }
      const abate = Math.max(0, Math.min(v - daSemContar, aAbater));
      aAbater -= abate;
      abatido += abate;
      tirar(true, abate);
      tirar(false, v - daSemContar - abate);
      return v - abate;
    });
  };

  const pagas: ContaApurada[] = [...pagos.values()].filter(p => !lancados.has(p.lado.reduzida)).map(p => {
    const peloNome = destinoPeloNome(plano, p.lado);
    // o que já conta pelo lançamento, e o adiantamento (conta na baixa), não contam de novo no pagamento
    // a compra paga na hora e a devolução de venda já estão no quadro (e, a compra, nas duplicatas)
    const jaContado = (peloNome && pelaDespesa(peloNome)) || plano.ehAdiantamento(p.lado) || (!peloNome && (resultado(p.lado) || plano.doGrupo(p.lado, BEM) || plano.doGrupo(p.lado, /\bESTOQUES?\b|\bINSUMOS?\b/)) && !!compraDe(p.lado, DO_CAIXA));
    const destino = ajustes[p.lado.reduzida] ?? (jaContado ? 'fora' : peloNome ?? destinoDoResto(plano, p.lado));
    // a conta a pagar com outro nome (a "Água e Luz" paga em "Energia a pagar") contava duas vezes (30/12/2026)
    const abate = ajustes[p.lado.reduzida] === undefined && destino !== 'fora' && destino !== 'fornecedores' && destino !== 'emprestimo' && !PREVISTAS.has(destino);
    const meses = abate ? semOJaLancado(p.lado, p.meses, p.cada) : p.meses;
    if (p.meses.some(Boolean) && !meses.some(Boolean)) return { reduzida: p.lado.reduzida, classificador: p.lado.classificador, descricao: p.lado.descricao, destino: 'fora', base: 'pago', meses: p.meses.map(emReais), total: somaDe(p.meses) };
    meses.forEach((v, i) => {
      if (destino === 'fornecedores') fornecedores[i] += v;
      else if (destino === 'emprestimo') emprestimosPagos[i] += v;
      else if (destino && destino !== 'fora') valores[i][destino] += v;
    });
    return { reduzida: p.lado.reduzida, classificador: p.lado.classificador, descricao: p.lado.descricao, destino, base: 'pago', meses: meses.map(emReais), total: somaDe(meses) };
  });
  // o apurado sem pagamento: em cada conta a pagar, o que entrou no mês (menos o que saiu sem ser pagamento) vence depois
  const apurado = new Map<number, { destino: ColunaDaDre; meses: number[] }>();
  /** a provisão de férias e de 13º não vence no mês seguinte: só conta quando é paga ou passa para a conta a pagar */
  const ehProvisao = (c: LadoDaDefis) => /\bFERIAS\b|\b13(O|°)?(?=\W|$)|DECIMO TERCEIRO/.test(normal(c.descricao)) && (/PROVIS/.test(normal(c.descricao)) || plano.acima(c.classificador).some(n => /^PROVIS/.test(n)));
  const mexer = (lado: LadoDaDefis | null, outro: LadoDaDefis | null, mes: number, valor: number) => {
    if (!lado || !lado.classificador.startsWith('2') || (outro && (plano.ehDisponivel(outro) || plano.ehAdiantamento(outro)))) return;
    const destino = ajustes[lado.reduzida] ?? destinoPeloNome(plano, lado);
    if (!destino || !PREVISTAS.has(destino) || ehProvisao(lado)) return;
    let x = apurado.get(lado.reduzida);
    if (!x) apurado.set(lado.reduzida, x = { destino: destino as ColunaDaDre, meses: doze() });
    x.meses[mes] += valor;
  };
  porMes.forEach((m, mes) => {
    for (const l of m?.lancamentos ?? []) {
      // na partida múltipla só a apuração (o crédito): o débito dela é o pagamento
      mexer(l.credito, l.debito, mes, emCentavos(l.valor));
      if (l.credito) mexer(l.debito, l.credito, mes, -emCentavos(l.valor));
    }
  });
  const previstos = new Set<string>();
  const ultimoMes = porMes.reduce((u, m, i) => (m?.lancamentos.length ? i : u), -1);
  for (const [reduzida, { destino, meses: entrou }] of apurado) {
    const saiu = pagos.get(reduzida)?.meses ?? doze();
    const prazo = MESES_ATE_PAGAR[destino] ?? 1;
    // só até vencer o último mês com lançamento
    const ultimo = Math.min(11, ultimoMes + prazo);
    // o pago antes de vencer o de janeiro é o que vinha do ano anterior: não abate o apurado deste ano
    const doAnoAnterior = Math.min(saiu.slice(0, prazo).reduce((s, v) => s + v, 0), Math.max(0, emCentavos(porMes[0]?.contas.find(c => c.tipo === 1 && c.reduzida === reduzida)?.saldoAnterior ?? 0)));
    let aberto = entrou.slice(0, Math.max(0, ultimo - prazo + 1)).reduce((s, v) => s + v, 0) - saiu.reduce((s, v) => s + v, 0) + doAnoAnterior;
    for (let i = ultimo; i >= prazo && aberto > 0; i--) {
      if (saiu[i] || entrou[i - prazo] <= 0) continue;
      const v = Math.min(aberto, entrou[i - prazo]);
      valores[i][destino] += v;
      aberto -= v;
      previstos.add(destino + ':' + i);
    }
  }

  const contas = [...pagas, ...lancadas].sort((a, b) => a.classificador.localeCompare(b.classificador, 'pt-BR', { numeric: true }));
  // a guia do FGTS recolhe junto o consignado descontado no mês anterior
  const deDezembro = emCentavos(antes.consignadoDeDezembro ?? 0);
  for (let i = 0; i < 12; i++) if (valores[i].fgts > 0) valores[i].fgts = Math.max(0, valores[i].fgts - (i ? consignado[i - 1] : deDezembro));

  const saldo = (m: MesDoAlterdata | null, campo: 'saldoAnterior' | 'saldoAtual', serve: (c: ContaDaDefis) => boolean) =>
    m && emReais(-m.contas.filter(c => c.tipo === 1 && serve(c)).reduce((s, c) => s + emCentavos(c[campo]), 0) || 0);
  const noCaixa = (tipo: 'caixa' | 'banco') => (c: ContaDaDefis) => plano.noDisponivel(c) && plano.tipoDoDisponivel(c) === tipo;
  const noEstoque = (c: ContaDaDefis) => c.classificador.startsWith('1') && plano.doGrupo(c, /\bESTOQUES?\b/);

  const mesesSemDados = competencias.filter((_, i) => !porMes[i]);
  const avisos = doAno.flatMap(m => (m.alertaDados ? [m.competencia + ': ' + m.alertaDados] : []));
  if (consignado.some(Boolean) && valores[0].fgts && antes.consignadoDeDezembro === undefined) avisos.push('O FGTS de janeiro pode incluir o consignado descontado em dezembro (o balancete dele não está aqui).');
  if (!porMes[0]) avisos.push('Falta o balancete de janeiro: os saldos do começo do ano ficam em branco.');

  const estoqueInicial = saldo(porMes[0], 'saldoAnterior', noEstoque);
  let estoqueFinal = saldo(porMes[11], 'saldoAtual', noEstoque);
  // saldo igual ao do começo do ano: ninguém lançou o inventário, e repetir o inicial daria um custo errado
  if (estoqueFinal && estoqueFinal === estoqueInicial) {
    estoqueFinal = null;
    avisos.push('O estoque não teve lançamento no ano: o estoque final fica em branco, para informar o inventário.');
  }

  return {
    ano,
    meses: valores.map(v => Object.fromEntries(COLUNAS_DA_DRE.map(c => [c.id, emReais(v[c.id])])) as Record<ColunaDaDre, number>),
    mesesSemDados,
    mesesSemLancamento: competencias.filter((_, i) => !porMes[i]?.lancamentos.length),
    previstos: [...previstos],
    fornecedores: fornecedores.map(emReais),
    emprestimosPagos: emprestimosPagos.map(emReais),
    naoRepartido: naoRepartido.map(emReais),
    contas,
    saldoNoBalancete: (() => {
      const ultimo = doAno[doAno.length - 1] ?? null;
      return ultimo && { competencia: ultimo.competencia, caixa: saldo(ultimo, 'saldoAtual', noCaixa('caixa'))!, banco: saldo(ultimo, 'saldoAtual', noCaixa('banco'))! };
    })(),
    caixaInicial: saldo(porMes[0], 'saldoAnterior', noCaixa('caixa')),
    bancoInicial: saldo(porMes[0], 'saldoAnterior', noCaixa('banco')),
    estoqueInicial,
    estoqueFinal,
    capitalRecebido: emReais(capital),
    emprestimosRecebidos: emReais(emprestimos),
    avisos,
    contabil: {
      entradas: Object.fromEntries(Object.entries(entradas).map(([k, v]) => [k, emReais(v)])) as Record<Entrada, number>,
      saidas: Object.fromEntries(Object.entries(saidas).map(([k, v]) => [k, emReais(v)])) as Record<Saida, number>,
      duplicatas: dup.map(m => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, emReais(v)])) as Record<ColunaDeDuplicata, number>),
      faturamento: { comercio: faturamento.comercio.map(emReais), servico: faturamento.servico.map(emReais) },
    },
  };
}
