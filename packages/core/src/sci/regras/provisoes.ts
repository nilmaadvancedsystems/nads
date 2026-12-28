// As provisões de uma conta, mês a mês, e os pagamentos que faltam (27/11/2026, o Vitor: "esse balancete quero o relatorio de todos
// os lancamentos de cada conta em um dropdown, onde eu consigo ver as provisoes e pedir para o sistema identificar quais meses tao com
// pagamento e quais estao sem, e diretamente de la, com um botao ele ja gerar os lancamentos e pagar sem esforco"; o objetivo final:
// "Exportar uma planilha com tudo pago, conciliacao bancaria com o extrato batendo e o que nao tem no banco jogar caixa").
//
// Com os lançamentos que o SCI tem (a consulta da Contabilização):
//   - a conta do passivo (02: fornecedores, impostos, salários a pagar): a provisão é o crédito, o pagamento é o débito;
//   - a conta do ativo a receber (01, fora do disponível 01.1.1: clientes): a provisão é o débito, o recebimento é o crédito.
// Cada pagamento quita primeiro a provisão de mesmo valor ainda aberta (a mais antiga); o que sobra quita as mais antigas, em ordem.
// O que ficou aberto vira o pagamento: pelo banco quando o extrato tem a saída (ou a entrada) do mesmo valor, na data do extrato; senão,
// pelo caixa, no último dia do mês da provisão.
import type { LancamentoDaConsulta } from './consulta';
import { diaSemLancamento } from './dias';
import type { CamposDoLancamento } from './lancamentos';

/**
 * De que lado a conta provisiona: o passivo exigível (02.1 circulante e 02.2 não circulante: fornecedores, impostos, salários a pagar)
 * no crédito; os créditos do ativo (01.1.2: clientes, adiantamentos) no débito. null = a conta não tem provisão: o disponível, os
 * estoques, o imobilizado, o patrimônio líquido (02.3: o capital social não é conta a pagar) e o resultado (03 e 04) (27/11/2026, a 590:
 * o "Capital Social Integralizado" aparecia em aberto).
 */
export function ladoDaProvisao(classificacao: string, nome = ''): 'credito' | 'debito' | null {
  // a redutora "(-)" não é dinheiro a pagar nem a receber: a apropriação de encargos não vira pagamento (28/12/2026)
  if (/^\s*\(\s*-\s*\)/.test(nome)) return null;
  const p = classificacao.replace(/\s/g, '').split('.').map(x => String(Number(x)));
  if (p[0] === '2' && (p[1] === '1' || p[1] === '2')) return 'credito';
  // fora as aplicações (.05 a .07), os tributos a compensar (.09) e os estoques (.11): não se recebem no caixa (28/12/2026)
  if (p[0] === '1' && p[1] === '1' && p[2] === '2') return ['5', '6', '7', '9', '11'].includes(p[3]) ? null : 'debito';
  return null;
}

export interface ProvisaoAberta {
  /** o lançamento da provisão */
  lancamento: LancamentoDaConsulta;
  /** centavos ainda sem pagamento */
  aberto: number;
}

export interface MesDaProvisao {
  /** aaaa-mm */
  mes: string;
  /** centavos provisionados no mês */
  provisionado: number;
  /** centavos dessas provisões que já têm pagamento */
  pago: number;
  aberto: number;
  situacao: 'pago' | 'parcial' | 'aberto';
  /** as provisões do mês com o que falta de cada uma */
  provisoes: ProvisaoAberta[];
}

export interface ProvisoesDaConta {
  lado: 'credito' | 'debito';
  /** todos os lançamentos da conta, por data */
  lancamentos: LancamentoDaConsulta[];
  meses: MesDaProvisao[];
  /** os pagamentos que sobraram sem provisão (pagou mais do que provisionou) */
  pagoSemProvisao: number;
  aberto: number;
}

const ladoDe = (l: LancamentoDaConsulta, conta: string): 'debito' | 'credito' | null => (l.debito === conta ? 'debito' : l.credito === conta ? 'credito' : null);

/** As provisões da conta (o código reduzido no SCI) e o que cada mês tem de pagamento. null = a conta não provisiona. */
export function provisoesDaConta(todos: readonly LancamentoDaConsulta[], conta: string, classificacao: string, nome = ''): ProvisoesDaConta | null {
  const lado = ladoDaProvisao(classificacao, nome);
  if (!lado || !conta) return null;
  const daConta = todos.filter(l => l.debito === conta || l.credito === conta).sort((a, b) => a.data.localeCompare(b.data));
  const provisoes = daConta.filter(l => ladoDe(l, conta) === lado).map(l => ({ lancamento: l, aberto: l.valor }));
  const pagamentos = daConta.filter(l => ladoDe(l, conta) !== lado && !(l.debito === conta && l.credito === conta));
  let pagoSemProvisao = 0;
  for (const p of pagamentos) {
    let resta = p.valor;
    // o mesmo participante e o mesmo documento na frente, quando os dois lados os têm; no empate, a mais antiga (28/12/2026)
    const afim = (a: string, b: string) => (!a || !b ? 1 : a === b ? 2 : 0);
    const doPagamento = lado === 'credito' ? p.participanteD : p.participanteC;
    const nota = (l: LancamentoDaConsulta) => 3 * afim(doPagamento, lado === 'credito' ? l.participanteC : l.participanteD) + afim(p.documento, l.documento);
    const emOrdem = [...provisoes].sort((a, b) => nota(b.lancamento) - nota(a.lancamento));
    // o mesmo valor primeiro (o pagamento daquela provisão), a mais antiga aberta
    const igual = emOrdem.find(x => x.aberto === resta && x.lancamento.data <= (p.data || '9999'));
    if (igual) { igual.aberto = 0; continue; }
    for (const x of emOrdem) {
      if (!resta) break;
      if (!x.aberto || x.lancamento.data > (p.data || '9999')) continue;
      const usa = Math.min(x.aberto, resta);
      x.aberto -= usa;
      resta -= usa;
    }
    pagoSemProvisao += resta;
  }
  const porMes = new Map<string, ProvisaoAberta[]>();
  for (const x of provisoes) {
    const m = x.lancamento.data.slice(0, 7) || 'sem data';
    porMes.set(m, [...(porMes.get(m) || []), x]);
  }
  const meses = [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, ps]): MesDaProvisao => {
    const provisionado = ps.reduce((t, x) => t + x.lancamento.valor, 0);
    const aberto = ps.reduce((t, x) => t + x.aberto, 0);
    return { mes, provisionado, pago: provisionado - aberto, aberto, situacao: !aberto ? 'pago' : aberto === provisionado ? 'aberto' : 'parcial', provisoes: ps };
  });
  return { lado, lancamentos: daConta, meses, pagoSemProvisao, aberto: meses.reduce((t, m) => t + m.aberto, 0) };
}

/** Uma linha do extrato para casar com o pagamento: a data (aaaa-mm-dd) e o valor (centavos; + entrada, − saída). */
export interface LinhaDoExtratoParaPagar { data: string; valor: number; historico: string }

/**
 * Os históricos padrão do SCI do Vitor (27/11/2026): "813 Pagamento de título nº" e "478 Recebimento de clientes cfe NF nº". O
 * complemento leva o número e o nome (o que a provisão diz), porque o histórico termina no "nº".
 */
export const HISTORICO_DO_PAGAMENTO = '813';
export const HISTORICO_DO_RECEBIMENTO = '478';
/** a multa e os juros (27/11/2026, o Vitor: "recorra ao banco, se tem multa e juros"): o extrato pode ter até 30% a mais, em até 120 dias */
export const ACRESCIMO_MAXIMO = 0.3;
export const DIAS_DO_ACRESCIMO = 120;

export interface OpcoesDoPagamento {
  /** a conta da provisão (o código reduzido) */
  conta: string;
  lado: 'credito' | 'debito';
  /** a conta do caixa no SCI (o código reduzido) */
  caixa: string;
  /** a conta do banco no SCI e as linhas do extrato (vazio = tudo pelo caixa) */
  banco?: string;
  extrato?: readonly LinhaDoExtratoParaPagar[];
  /** a conta da multa e dos juros pagos (a despesa financeira): o que o extrato pagou a mais que a provisão */
  juros?: string;
  /** o número do histórico padrão do SCI do pagamento */
  historico: string;
  /** as linhas do extrato já usadas (o fechamento passa a mesma para todas as contas: cada linha paga uma provisão só) */
  usadas?: Set<number>;
  /** as linhas já casadas com as provisões (o fechamento casa todas as contas antes): não casa de novo (28/12/2026) */
  linhas?: ReadonlyMap<ProvisaoAberta, number>;
}

/** Casa as provisões com as linhas livres do extrato: a passagem dos valores iguais ou a com acréscimo (só no passivo). */
function casarComOExtrato(lista: readonly ProvisaoAberta[], lado: 'credito' | 'debito', extrato: readonly LinhaDoExtratoParaPagar[], usadas: Set<number>, linha: Map<ProvisaoAberta, number>, passagem: 'iguais' | 'acrescimo') {
  const sinal = lado === 'credito' ? -1 : 1;
  if (passagem === 'iguais') {
    for (const x of lista) {
      if (linha.has(x)) continue;
      const i = extrato.findIndex((e, k) => !usadas.has(k) && e.valor === sinal * x.aberto && e.data >= x.lancamento.data);
      if (i >= 0) { usadas.add(i); linha.set(x, i); }
    }
  } else if (lado === 'credito') {
    for (const x of lista) {
      if (linha.has(x)) continue;
      let melhor = -1;
      extrato.forEach((e, k) => {
        const pago = -e.valor;
        if (usadas.has(k) || pago <= x.aberto || pago > Math.round(x.aberto * (1 + ACRESCIMO_MAXIMO)) || e.data < x.lancamento.data || diasEntre(x.lancamento.data, e.data) > DIAS_DO_ACRESCIMO) return;
        if (melhor < 0 || e.data < extrato[melhor].data) melhor = k;
      });
      if (melhor >= 0) { usadas.add(melhor); linha.set(x, melhor); }
    }
  }
}

/**
 * As linhas do extrato que já estão lançadas no SCI (a mesma data, o mesmo valor e o mesmo sentido na conta do banco), uma para um:
 * não pagam outra provisão nem aparecem como sem conta. O principal e os juros separados (o mesmo documento, ou a conta de juros)
 * somam a linha (28/12/2026).
 */
export function linhasJaLancadas(todos: readonly LancamentoDaConsulta[], banco: string | undefined, extrato: readonly LinhaDoExtratoParaPagar[], juros?: string): Set<number> {
  const usadas = new Set<number>();
  if (!banco) return usadas;
  let livres = todos.filter(l => (l.debito === banco) !== (l.credito === banco));
  const valorNoBanco = (l: LancamentoDaConsulta) => (l.debito === banco ? l.valor : -l.valor);
  extrato.forEach((e, k) => {
    const l = livres.find(x => x.data === e.data && valorNoBanco(x) === e.valor);
    if (l) { usadas.add(k); livres = livres.filter(x => x !== l); }
  });
  extrato.forEach((e, k) => {
    if (usadas.has(k)) return;
    const doDia = livres.filter(x => x.data === e.data && Math.sign(valorNoBanco(x)) === Math.sign(e.valor));
    for (const a of doDia) {
      const b = doDia.find(x => x !== a && valorNoBanco(a) + valorNoBanco(x) === e.valor
        && ((!!a.documento && a.documento === x.documento) || (!!juros && (a.debito === juros || x.debito === juros))));
      if (b) { usadas.add(k); livres = livres.filter(x => x !== a && x !== b); return; }
    }
  });
  return usadas;
}

/** O último dia útil do mês (aaaa-mm → aaaa-mm-dd): o SCI não aceita lançamento no fim de semana nem no feriado nacional. */
export function ultimoDiaUtil(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  for (let d = new Date(a, m, 0).getDate(); d >= 1; d--) {
    const iso = mes + '-' + String(d).padStart(2, '0');
    if (!diaSemLancamento(iso)) return iso;
  }
  return mes + '-01';
}

export interface PagamentoGerado {
  lancamento: CamposDoLancamento;
  /** a multa e os juros: o que o extrato pagou a mais (D a conta de juros × C o banco) */
  acrescimo?: CamposDoLancamento;
  /** por onde: o banco (achou no extrato) ou o caixa */
  pelo: 'banco' | 'caixa';
  provisao: LancamentoDaConsulta;
  /** a linha do extrato que pagou (o índice), no banco */
  linhaDoExtrato?: number;
}

/** A chave de uma provisão (a conta e o lançamento): a tela guarda por ela o "deixar em aberto". */
export const chaveDaProvisao = (conta: string, p: LancamentoDaConsulta) => [conta, p.data, p.valor, p.documento, p.complemento].join('|');

const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * Os pagamentos das provisões abertas: cada uma vira um lançamento do valor aberto.
 *   1. pelo banco, quando o extrato tem a linha do mesmo valor (a saída, no passivo; a entrada, no a receber) na data da provisão ou
 *      depois, ainda não usada;
 *   2. no passivo, pelo banco com multa e juros, quando o extrato tem a saída maior (até 30% a mais, em até 120 dias): a provisão
 *      paga e o acréscimo na conta de juros, os dois na data do extrato;
 *   3. senão, pelo caixa, no último dia útil do mês da provisão.
 * Primeiro os valores iguais de todas, depois os com acréscimo (um igual nunca é tomado por outro com juros). O complemento leva o
 * número e o nome da provisão (o documento; sem ele, o mês da provisão, MMAAAA).
 */
export function pagamentosDasProvisoes(abertas: readonly ProvisaoAberta[], o: OpcoesDoPagamento): PagamentoGerado[] {
  const usadas = o.usadas || new Set<number>();
  const extrato = o.banco ? o.extrato || [] : [];
  const lista = abertas.filter(x => x.aberto > 0);
  const linha = new Map<ProvisaoAberta, number>(o.linhas);
  if (!o.linhas) {
    casarComOExtrato(lista, o.lado, extrato, usadas, linha, 'iguais');
    casarComOExtrato(lista, o.lado, extrato, usadas, linha, 'acrescimo');
  }
  return lista.map(x => {
    const p = x.lancamento;
    const i = linha.get(x);
    const pelo: 'banco' | 'caixa' = i != null ? 'banco' : 'caixa';
    const contra = pelo === 'banco' ? o.banco! : o.caixa;
    const data = i != null ? extrato[i].data : (/^\d{4}-\d{2}/.test(p.data) ? ultimoDiaUtil(p.data.slice(0, 7)) : '');
    // o documento é obrigatório no SCI: o da provisão; sem ele, o mês da provisão (MMAAAA)
    const documento = p.documento || (/^\d{4}-\d{2}/.test(p.data) ? p.data.slice(5, 7) + p.data.slice(0, 4) : '');
    const participante = o.lado === 'credito' ? p.participanteC : p.participanteD;
    // o histórico termina no "nº": o complemento começa pelo número (o complemento do fiscal já começa: "245 - CLIENTE")
    const texto = p.complemento.trim();
    const complemento = !texto ? documento : documento && !texto.startsWith(documento) ? documento + ' - ' + texto : texto;
    const lancamento: CamposDoLancamento = o.lado === 'credito'
      ? { data, debito: o.conta, credito: contra, valor: x.aberto, historico: o.historico, complemento, documento, participanteD: participante, participanteC: '' }
      : { data, debito: contra, credito: o.conta, valor: x.aberto, historico: o.historico, complemento, documento, participanteD: '', participanteC: participante };
    const pago = i != null ? Math.abs(extrato[i].valor) : x.aberto;
    const acrescimo: CamposDoLancamento | undefined = pago > x.aberto
      ? { data, debito: o.juros || '', credito: contra, valor: pago - x.aberto, historico: o.historico, complemento: 'Multa e juros - ' + complemento, documento, participanteD: '', participanteC: '' }
      : undefined;
    return { lancamento, ...(acrescimo ? { acrescimo } : {}), pelo, provisao: p, ...(i != null ? { linhaDoExtrato: i } : {}) };
  });
}

/** Uma conta do balancete para o fechamento: o código reduzido, a classificação e o nome. */
export interface ContaParaFechar { codigo: string; classificacao: string; nome: string }

export interface OpcoesDoFechamento {
  caixa: string;
  banco?: string;
  extrato?: readonly LinhaDoExtratoParaPagar[];
  /** o histórico do pagamento (passivo) e o do recebimento (a receber) */
  historicoPagamento: string;
  historicoRecebimento: string;
  /** o período das provisões que entram (aaaa-mm, os dois inclusive) */
  de: string;
  ate: string;
  /** a conta da multa e dos juros */
  juros?: string;
  /** o que não está no extrato fica em aberto, em vez de ir para o caixa (27/11/2026: "ajustavel na aplicacao para termos controle") */
  semCaixa?: boolean;
  /** as provisões que a pessoa deixou em aberto (chaveDaProvisao) */
  deixarAbertas?: ReadonlySet<string>;
  /**
   * As decisões da pessoa (27/11/2026, o Vitor: "em cada um dos lancamentos o usuario vai poder pesquisar no plano de contas"; "faz de
   * uma maneira que e automatizavel depois"): são só dados, por chave, que um robô pode preencher do mesmo jeito.
   *   trocas: a contrapartida do pagamento trocada (chaveDaProvisao → a conta no lugar do banco ou do caixa);
   *   doExtrato: a linha do extrato sem provisão lançada (chaveDaLinhaDoExtrato → a conta da contrapartida do banco).
   */
  trocas?: Readonly<Record<string, string>>;
  doExtrato?: Readonly<Record<string, string>>;
}

/** A chave de uma linha do extrato: a data, o valor, o histórico e a vez (duas linhas iguais no mesmo dia são duas). */
export function chavesDoExtrato(linhas: readonly LinhaDoExtratoParaPagar[]): string[] {
  const vistas = new Map<string, number>();
  return linhas.map(e => {
    const base = [e.data, e.valor, e.historico].join('|');
    const n = (vistas.get(base) || 0) + 1;
    vistas.set(base, n);
    return base + '|' + n;
  });
}

/** A linha do extrato sem provisão que a pessoa lançou: D a conta × C o banco (a saída) ou D o banco × C a conta (a entrada). */
export interface LinhaDoExtratoLancada { chave: string; linha: LinhaDoExtratoParaPagar; lancamento: CamposDoLancamento }

export interface PagamentoDoFechamento extends PagamentoGerado { conta: ContaParaFechar; chave: string }

export interface Fechamento {
  pagamentos: PagamentoDoFechamento[];
  /** as que ficaram em aberto (a pessoa deixou, ou o caixa desligado), com o pagamento que teriam */
  abertas: PagamentoDoFechamento[];
  /** por conta: quantos, quanto pelo banco e quanto pelo caixa */
  porConta: { conta: ContaParaFechar; qtd: number; banco: number; caixa: number }[];
  /** o que os pagamentos mexem no banco e no caixa (centavos; + entra, − sai) */
  movimentoNoBanco: number;
  movimentoNoCaixa: number;
  /** as linhas do extrato do período que não pagaram nenhuma provisão e ainda não têm conta (o que a pessoa resolve) */
  extratoSemProvisao: (LinhaDoExtratoParaPagar & { chave: string })[];
  /** as linhas do extrato sem provisão que já têm conta: viram lançamento */
  doExtrato: LinhaDoExtratoLancada[];
  /** todos os lançamentos da planilha: os pagamentos (com a multa e os juros) e as linhas do extrato lançadas */
  lancamentos: CamposDoLancamento[];
}

/**
 * O fechamento do período (27/11/2026, o Vitor: "Exportar uma planilha com tudo pago, conciliacao bancaria com o extrato batendo e o
 * que nao tem no banco jogar caixa com os pespectivos historicos"): as provisões abertas de todas as contas no período viram os
 * pagamentos, uma linha do extrato paga uma provisão só (entre todas as contas), e diz o que sobrou do extrato. A linha já lançada no
 * SCI não entra (28/12/2026).
 */
export function fechamentoDoPeriodo(todos: readonly LancamentoDaConsulta[], contas: readonly ContaParaFechar[], o: OpcoesDoFechamento): Fechamento {
  const extrato = o.banco ? o.extrato || [] : [];
  const usadas = linhasJaLancadas(todos, o.banco, extrato, o.juros);
  const pagamentos: PagamentoDoFechamento[] = [];
  const deixadas: PagamentoDoFechamento[] = [];
  const porConta: Fechamento['porConta'] = [];
  const noPeriodo = (data: string) => data.slice(0, 7) >= o.de && data.slice(0, 7) <= o.ate;
  const aPagar = contas.flatMap(conta => {
    const p = provisoesDaConta(todos, conta.codigo, conta.classificacao, conta.nome);
    if (!p || !p.aberto) return [];
    const abertas = p.meses.flatMap(m => m.provisoes).filter(x => x.aberto > 0 && noPeriodo(x.lancamento.data));
    return abertas.length ? [{ conta, p, abertas }] : [];
  });
  // os valores iguais de todas as contas antes dos com acréscimo: a multa de uma não toma a saída exata de outra (28/12/2026)
  const linhas = new Map<ProvisaoAberta, number>();
  const deixada = (conta: ContaParaFechar, x: ProvisaoAberta) => !!o.deixarAbertas?.has(chaveDaProvisao(conta.codigo, x.lancamento));
  for (const passagem of ['iguais', 'acrescimo'] as const) {
    for (const { conta, p, abertas } of aPagar) casarComOExtrato(abertas.filter(x => !deixada(conta, x)), p.lado, extrato, usadas, linhas, passagem);
  }
  // as deixadas em aberto mostram o pagamento que teriam, sem segurar a linha
  for (const { conta, p, abertas } of aPagar) {
    const soDeixadas = abertas.filter(x => deixada(conta, x));
    const copia = new Set(usadas);
    casarComOExtrato(soDeixadas, p.lado, extrato, copia, linhas, 'iguais');
    casarComOExtrato(soDeixadas, p.lado, extrato, copia, linhas, 'acrescimo');
  }
  for (const { conta, p, abertas } of aPagar) {
    const todas = pagamentosDasProvisoes(abertas, {
      conta: conta.codigo, lado: p.lado, caixa: o.caixa, banco: o.banco, extrato: o.extrato, linhas, juros: o.juros,
      historico: p.lado === 'credito' ? o.historicoPagamento : o.historicoRecebimento,
    });
    const g: PagamentoDoFechamento[] = [];
    for (const x0 of todas) {
      const chave = chaveDaProvisao(conta.codigo, x0.provisao);
      // a contrapartida trocada pela pessoa: no lugar do banco ou do caixa (o lado do pagamento)
      const troca = o.trocas?.[chave];
      const x = troca ? {
        ...x0,
        lancamento: p.lado === 'credito' ? { ...x0.lancamento, credito: troca } : { ...x0.lancamento, debito: troca },
        ...(x0.acrescimo ? { acrescimo: { ...x0.acrescimo, credito: troca } } : {}),
      } : x0;
      const comConta = { ...x, conta, chave };
      // deixada em aberto: a linha do extrato que ela usaria fica livre (a do caixa desligado não tem linha)
      if (o.deixarAbertas?.has(comConta.chave) || (o.semCaixa && x.pelo === 'caixa')) {
        deixadas.push(comConta);
      } else g.push(comConta);
    }
    pagamentos.push(...g);
    if (!g.length) continue;
    porConta.push({
      conta, qtd: g.length,
      banco: g.filter(x => x.pelo === 'banco').reduce((t, x) => t + x.lancamento.valor + (x.acrescimo?.valor || 0), 0),
      caixa: g.filter(x => x.pelo === 'caixa').reduce((t, x) => t + x.lancamento.valor, 0),
    });
  }
  // as linhas do extrato sem provisão: com a conta escolhida viram lançamento; sem, ficam para a pessoa
  const chaves = chavesDoExtrato(extrato);
  const extratoSemProvisao: Fechamento['extratoSemProvisao'] = [];
  const doExtrato: LinhaDoExtratoLancada[] = [];
  extrato.forEach((e, k) => {
    if (usadas.has(k) || !noPeriodo(e.data)) return;
    const conta = o.doExtrato?.[chaves[k]];
    if (!conta) { extratoSemProvisao.push({ ...e, chave: chaves[k] }); return; }
    const sai = e.valor < 0;
    const complemento = e.historico.replace(/\s+/g, ' ').trim().slice(0, 200);
    doExtrato.push({
      chave: chaves[k], linha: e,
      lancamento: {
        data: e.data, debito: sai ? conta : o.banco!, credito: sai ? o.banco! : conta, valor: Math.abs(e.valor),
        historico: sai ? o.historicoPagamento : o.historicoRecebimento, complemento, documento: e.data.slice(8, 10) + e.data.slice(5, 7) + e.data.slice(0, 4),
        participanteD: '', participanteC: '',
      },
    });
  });
  const lancamentos = [...pagamentos.flatMap(x => (x.acrescimo ? [x.lancamento, x.acrescimo] : [x.lancamento])), ...doExtrato.map(x => x.lancamento)];
  // + entra, − sai, pelos lançamentos de verdade (com as trocas e as linhas do extrato)
  const movimento = (conta: string | undefined) => (conta ? lancamentos.reduce((t, l) => t + (l.debito === conta ? l.valor : 0) - (l.credito === conta ? l.valor : 0), 0) : 0);
  return { pagamentos, abertas: deixadas, porConta, movimentoNoBanco: movimento(o.banco), movimentoNoCaixa: movimento(o.caixa), extratoSemProvisao, doExtrato, lancamentos };
}

