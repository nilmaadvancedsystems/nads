// A apuração da planilha da DEFIS a partir do balancete e do razão do Alterdata (07/12/2026: "precisamos trabalhar na
// apuracao dos dados desse backup"). Esta é a parte CONTÁBIL: o que foi pago do caixa e do banco, mês a mês, separado nas
// colunas da aba DRE da planilha do escritório, e os saldos do começo do ano. O que é do Fiscal (compras, vendas,
// devoluções, transferências, a separação das duplicatas) e do PGDAS-D (o faturamento e o IRPJ do DAS) não sai daqui.
//
// As regras:
//   - pago = crédito numa conta do Disponível (caixa ou banco) contra o débito numa conta que não é do Disponível;
//   - a coluna sai do nome da conta debitada. A conta de fornecedor nunca é julgada pelo nome (o nome é o do fornecedor);
//   - o que não casa com coluna nenhuma NÃO vai para "Outros": fica na lista "sem coluna", para a pessoa decidir;
//   - a partida múltipla (uma linha só com débito ou só com crédito) é juntada pela data, lote e documento; só é repartida
//     quando todo o outro lado é caixa ou banco e os dois lados fecham.
//
// Sinais do Alterdata: débito negativo, crédito positivo (o saldo devedor é negativo). No lançamento o valor é positivo.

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
  /** o pago em cada mês (jan a dez), já sem os estornos */
  meses: number[];
  total: number;
}

export interface ApuracaoDaDefis {
  ano: number;
  /** jan a dez: o valor de cada coluna */
  meses: Record<ColunaDaDre, number>[];
  mesesSemDados: string[];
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
  estoqueInicial: number | null;
  estoqueFinal: number | null;
  /** dinheiro que entrou no caixa ou no banco no ano */
  capitalRecebido: number;
  emprestimosRecebidos: number;
  avisos: string[];
}

const normal = (s: string) => s.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** As regras pelo nome da conta; a primeira que casa vale. */
const REGRAS: readonly [ColunaDaDre, RegExp][] = [
  ['parcelamento', /PARCELAMENTO/],
  ['fgts', /\bFGTS\b|\bGRRF\b/],
  ['juros', /\bJUROS\b|\bMULTAS?\b|\bMORA\b/],
  ['decimo13', /\b13 ?O? ?(SALARIO|SAL\b)|DECIMO TERCEIRO/],
  ['ferias', /\bFERIAS\b/],
  ['rescisao', /RESCIS|AVISO PREVIO/],
  ['prolabore', /PRO[ -]?LABORE/],
  ['autonomo', /AUTONOM|\bRPA\b/],
  ['irrf', /\bIRRF\b|IMPOSTO DE RENDA RETIDO|\bIR RETIDO/],
  ['gps', /\bGPS\b|\bINSS\b|PREVIDENCIA SOCIAL/],
  ['difal', /\bDIFAL\b|DIFERENCIAL DE ALIQUOTA|\bDIF\.? ?(DE )?ALIQ/],
  ['icmsSt', /ICMS.*\bST\b|\bST\b.*ICMS|SUBSTITUICAO TRIBUTARIA/],
  ['icmsAntecipado', /ICMS.*ANTECIP|ANTECIPAC.*ICMS/],
  ['das', /SIMPLES NACIONAL|^DAS\b|\bDAS A (RECOLHER|PAGAR)\b/],
  ['salario', /SALARIO|ORDENADO|FOLHA DE PAGAMENTO/],
  ['honorarios', /HONORARIOS? (CONTAB|A PAGAR)|^HONORARIOS?$|CONTABILIDADE|SERVICOS? CONTABEIS/],
  ['tarifa', /TARIFA|DESPESAS? BANCARIAS?/],
  ['aluguel', /\bALUGUEL\b|\bALUGUEIS\b/],
  ['internet', /\bINTERNET\b|PROVEDOR/],
  ['telefone', /TELEFON|\bCELULAR\b/],
  ['energia', /ENERGIA|FORCA E LUZ/],
  ['agua', /\bAGUA\b|SANEAMENTO|ESGOTO/],
  ['servicosTomados', /SERVICOS? (DE TERCEIROS|TOMADOS)/],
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
  const ehDisponivel = (c: LadoDaDefis) => c.classificador.startsWith('1')
    && acima(c.classificador).some(n => /^(DISPONIVEL|DISPONIBILIDADE|CAIXA|BANCOS?\b)|CAIXA E EQUIVALENTE/.test(n));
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
  return { acima, ehDisponivel, tipoDoDisponivel, doGrupo };
}

const EMPRESTIMO = /EMPRESTIMO|FINANCIAMENTO/;

function destinoPeloNome(plano: ReturnType<typeof planoDe>, c: LadoDaDefis): DestinoDaConta | null {
  const nome = normal(c.descricao);
  const grupos = plano.acima(c.classificador);
  if (grupos.some(n => /FORNECEDOR/.test(n)) || /^FORNECEDOR/.test(nome)) return 'fornecedores';
  // a conta de cliente tem o nome do cliente: não se julga pelo nome
  if (grupos.some(n => /\bCLIENTES?\b|DUPLICATAS A RECEBER/.test(n))) return null;
  if (c.classificador.startsWith('2') && plano.doGrupo(c, EMPRESTIMO)) return 'emprestimo';
  return REGRAS.find(([, re]) => re.test(nome))?.[0] ?? null;
}

const emCentavos = (n: number) => Math.round(n * 100);
const emReais = (c: number) => c / 100;
const doze = () => Array<number>(12).fill(0);

/**
 * Apura um ano. `meses`: os balancetes do Alterdata (um por mês, os que houver). `ajustes`: o destino escolhido à mão
 * para uma conta (pelo código reduzido), que vale no lugar da regra do nome.
 */
export function apurarDefis(ano: number, meses: readonly MesDoAlterdata[], ajustes: Readonly<Record<number, DestinoDaConta>> = {}): ApuracaoDaDefis {
  const competencias = Array.from({ length: 12 }, (_, i) => ano + '-' + String(i + 1).padStart(2, '0'));
  const porMes = competencias.map(c => meses.find(m => m.competencia === c) ?? null);
  const doAno = porMes.filter((m): m is MesDoAlterdata => !!m);
  const plano = planoDe(doAno);

  const pagos = new Map<number, { lado: LadoDaDefis; meses: number[] }>();
  const estornos: { lado: LadoDaDefis; mes: number; valor: number }[] = [];
  const naoRepartido = doze();
  let capital = 0, emprestimos = 0;

  const pagar = (lado: LadoDaDefis, mes: number, valor: number) => {
    let p = pagos.get(lado.reduzida);
    if (!p) pagos.set(lado.reduzida, p = { lado, meses: doze() });
    p.meses[mes] += valor;
  };
  /** entrou no caixa ou no banco, vindo desta conta */
  const entrar = (lado: LadoDaDefis, mes: number, valor: number) => {
    if (lado.classificador.startsWith('2') && plano.doGrupo(lado, /CAPITAL (SOCIAL|SUBSCRITO|INTEGRALIZADO|A INTEGRALIZAR)/)) capital += valor;
    else if (lado.classificador.startsWith('2') && plano.doGrupo(lado, EMPRESTIMO)) emprestimos += valor;
    else estornos.push({ lado, mes, valor });
  };

  porMes.forEach((m, mes) => {
    if (!m) return;
    const multiplas = new Map<string, LancamentoDaDefis[]>();
    for (const l of m.lancamentos) {
      const valor = emCentavos(l.valor);
      if (l.debito && l.credito) {
        const d = plano.ehDisponivel(l.debito), c = plano.ehDisponivel(l.credito);
        if (c && !d) pagar(l.debito, mes, valor);
        else if (d && !c) entrar(l.credito, mes, valor);
        continue;
      }
      const chave = l.data + '|' + l.lote + '|' + l.documento;
      const g = multiplas.get(chave);
      if (g) g.push(l); else multiplas.set(chave, [l]);
    }
    for (const g of multiplas.values()) {
      const lados = (qual: 'debito' | 'credito') => g.flatMap(l => (l[qual] ? [{ lado: l[qual]!, valor: emCentavos(l.valor) }] : []));
      const deb = lados('debito'), cred = lados('credito');
      const debNoDisponivel = deb.filter(x => plano.ehDisponivel(x.lado)), credNoDisponivel = cred.filter(x => plano.ehDisponivel(x.lado));
      if (!debNoDisponivel.length && !credNoDisponivel.length) continue;
      const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0);
      const fecha = soma(deb) === soma(cred);
      if (fecha && !debNoDisponivel.length && credNoDisponivel.length === cred.length) deb.forEach(x => pagar(x.lado, mes, x.valor));
      else if (fecha && !credNoDisponivel.length && debNoDisponivel.length === deb.length) cred.forEach(x => entrar(x.lado, mes, x.valor));
      // só entre caixa e banco: não é pagamento
      else if (!(debNoDisponivel.length === deb.length && credNoDisponivel.length === cred.length)) naoRepartido[mes] += soma(credNoDisponivel);
    }
  });

  // o dinheiro que voltou de uma conta paga no ano é estorno: abate. De outra conta (venda, recebimento) não mexe em nada.
  for (const e of estornos) { const p = pagos.get(e.lado.reduzida); if (p) p.meses[e.mes] -= e.valor; }

  const valores = competencias.map(() => Object.fromEntries(COLUNAS_DA_DRE.map(c => [c.id, 0])) as Record<ColunaDaDre, number>);
  const fornecedores = doze(), emprestimosPagos = doze();
  const contas: ContaApurada[] = [...pagos.values()].map(p => {
    const destino = ajustes[p.lado.reduzida] ?? destinoPeloNome(plano, p.lado);
    p.meses.forEach((v, i) => {
      if (destino === 'fornecedores') fornecedores[i] += v;
      else if (destino === 'emprestimo') emprestimosPagos[i] += v;
      else if (destino && destino !== 'fora') valores[i][destino] += v;
    });
    const total = p.meses.reduce((s, v) => s + v, 0);
    return { reduzida: p.lado.reduzida, classificador: p.lado.classificador, descricao: p.lado.descricao, destino, meses: p.meses.map(emReais), total: emReais(total) };
  }).sort((a, b) => a.classificador.localeCompare(b.classificador, 'pt-BR', { numeric: true }));

  const saldo = (m: MesDoAlterdata | null, campo: 'saldoAnterior' | 'saldoAtual', serve: (c: ContaDaDefis) => boolean) =>
    m && emReais(-m.contas.filter(c => c.tipo === 1 && serve(c)).reduce((s, c) => s + emCentavos(c[campo]), 0) || 0);
  const noCaixa = (tipo: 'caixa' | 'banco') => (c: ContaDaDefis) => plano.ehDisponivel(c) && plano.tipoDoDisponivel(c) === tipo;
  const noEstoque = (c: ContaDaDefis) => c.classificador.startsWith('1') && plano.doGrupo(c, /\bESTOQUES?\b/);

  const mesesSemDados = competencias.filter((_, i) => !porMes[i]);
  const avisos = doAno.flatMap(m => (m.alertaDados ? [m.competencia + ': ' + m.alertaDados] : []));
  if (!porMes[0]) avisos.push('Falta o balancete de janeiro: os saldos do começo do ano ficam em branco.');

  return {
    ano,
    meses: valores.map(v => Object.fromEntries(COLUNAS_DA_DRE.map(c => [c.id, emReais(v[c.id])])) as Record<ColunaDaDre, number>),
    mesesSemDados,
    fornecedores: fornecedores.map(emReais),
    emprestimosPagos: emprestimosPagos.map(emReais),
    naoRepartido: naoRepartido.map(emReais),
    contas,
    caixaInicial: saldo(porMes[0], 'saldoAnterior', noCaixa('caixa')),
    bancoInicial: saldo(porMes[0], 'saldoAnterior', noCaixa('banco')),
    estoqueInicial: saldo(porMes[0], 'saldoAnterior', noEstoque),
    estoqueFinal: saldo(porMes[11], 'saldoAtual', noEstoque),
    capitalRecebido: emReais(capital),
    emprestimosRecebidos: emReais(emprestimos),
    avisos,
  };
}
