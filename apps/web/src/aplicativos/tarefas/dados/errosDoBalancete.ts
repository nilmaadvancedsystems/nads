// Os erros do balancete do Alterdata (Vitor, 07/12/2026: "eu quero que esteja la os errados para o supervisor ver e corrigir",
// "quero bem explicado o que esta errado"): o robô noturno confere cada mês e guarda, no próprio documento de
// balancetesAlterdata, a lista `erros` (até 300) e o total em `resumo.erros`. O documento de antes disso não tem a lista: a
// empresa está "ainda não conferida", nunca "sem erro".

import { razaoDaConta, type ContaDoBalancete, type DadosDoBalancete, type LancamentoDoRazao, type LinhaDoRazao } from './alterdataBalancete';

export interface ErroDoBalancete {
  /** 'nao-fecha' (débito e crédito do mês diferentes), 'sem-contrapartida' ou a regra do Fechamento (caixa, clientes…) */
  tipo: string;
  titulo: string;
  conta: number | null;
  nome: string;
  /** como no Alterdata: devedor negativo, credor positivo */
  saldo: number;
  data: string;
  lote: string;
  /** o que está errado e o que conferir no Alterdata, pronto para ler */
  explica: string;
}

export interface EmpresaConferida {
  codigo: number;
  empresa: string;
  /** AAAA-MM */
  competencia: string;
  geradoEm: string;
  /** null = o robô ainda não conferiu este mês */
  erros: readonly ErroDoBalancete[] | null;
  /** o total (a lista guardada para em 300) */
  total: number;
}

const texto = (v: unknown) => (v == null ? '' : String(v));
const ORDEM: Record<string, number> = { 'nao-fecha': 0, 'sem-contrapartida': 1 };
const ordem = (e: ErroDoBalancete) => ORDEM[e.tipo] ?? 2;

/** O documento do banco → a empresa conferida, com o mês que não fecha na frente. */
export function empresaConferida(d: Record<string, unknown>): EmpresaConferida {
  const erros = Array.isArray(d.erros) ? (d.erros as Record<string, unknown>[]).map((e): ErroDoBalancete => ({
    tipo: texto(e.tipo), titulo: texto(e.titulo), conta: e.conta == null ? null : Number(e.conta), nome: texto(e.nome).replace(/\s+/g, ' ').trim(),
    saldo: Number(e.saldo) || 0, data: texto(e.data), lote: texto(e.lote), explica: texto(e.explica),
  })).sort((a, b) => ordem(a) - ordem(b)) : null;
  const resumo = (d.resumo || {}) as Record<string, unknown>;
  return { codigo: Number(d.codigo) || 0, empresa: texto(d.empresa), competencia: texto(d.competencia), geradoEm: texto(d.geradoEm), erros, total: Math.max(Number(resumo.erros) || 0, erros?.length || 0) };
}

export const naoFecha = (e: EmpresaConferida) => !!e.erros?.some(x => x.tipo === 'nao-fecha');

/** Só as empresas com erro: as que não fecham primeiro, depois as com mais erros, depois o código. */
export function empresasComErro(lista: readonly EmpresaConferida[]): EmpresaConferida[] {
  return lista.filter(e => e.total > 0).sort((a, b) => Number(naoFecha(b)) - Number(naoFecha(a)) || b.total - a.total || a.codigo - b.codigo);
}


const centavos = (n: number) => Math.round(n * 100) / 100;
export const emReais = (v: number) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const ladoDe = (v: number) => (v < 0 ? 'devedor' : 'credor');

// ---------- os problemas (a tela refeita em 07/12/2026: "quero algo bem feito, extremamente trabalhado") ----------

/** O que se resolve de uma vez: o mês que não fecha (com os lançamentos sem contrapartida dele) ou uma conta do lado errado. */
export interface Problema {
  id: string;
  tipo: string;
  titulo: string;
  erro: ErroDoBalancete;
  /** no mês que não fecha: os lançamentos para olhar */
  lancamentos: readonly ErroDoBalancete[];
}

export function problemasDe(erros: readonly ErroDoBalancete[]): Problema[] {
  const soltos = erros.filter(e => e.tipo === 'sem-contrapartida');
  return erros.filter(e => e.tipo !== 'sem-contrapartida').map((erro, i) => ({
    id: erro.tipo === 'nao-fecha' ? 'nao-fecha' : erro.tipo + '-' + erro.conta + '-' + i, tipo: erro.tipo,
    titulo: erro.tipo === 'nao-fecha' ? 'O mês não fecha' : erro.titulo, erro, lancamentos: erro.tipo === 'nao-fecha' ? soltos : [],
  }));
}

/** A empresa numa linha, sem abrir: "Não fecha por 320,15 · Caixa credor · 2 fornecedores…". */
export function resumoDaEmpresa(erros: readonly ErroDoBalancete[]): string {
  const vezes = new Map<string, number>();
  const partes: string[] = [];
  for (const p of problemasDe(erros)) {
    if (p.tipo === 'nao-fecha') partes.push('Não fecha por ' + emReais(p.erro.saldo));
    else vezes.set(p.titulo, (vezes.get(p.titulo) || 0) + 1);
  }
  for (const [titulo, n] of vezes) partes.push(titulo + (n > 1 ? ' (' + n + ')' : ''));
  return partes.join(' · ');
}

/** Os lançamentos sem contrapartida por dia, com quanto falta em cada dia (devedor negativo). */
export function porDia(lancamentos: readonly ErroDoBalancete[]): { data: string; diferenca: number; itens: ErroDoBalancete[] }[] {
  const dias = new Map<string, ErroDoBalancete[]>();
  for (const l of lancamentos) dias.set(l.data, [...(dias.get(l.data) || []), l]);
  return [...dias].sort(([a], [b]) => a.localeCompare(b)).map(([data, itens]) => ({ data, itens, diferenca: centavos(itens.reduce((t, x) => t + x.saldo, 0)) }));
}

// ---------- o que é e como corrigir ----------

/** Por que é erro e o passo a passo no Alterdata, por tipo. O tipo que a tela não conhece fica com a explicação do robô. */
export const COMO_CORRIGIR: Readonly<Record<string, { porque: string; passos: readonly string[] }>> = {
  'nao-fecha': { porque: 'Todo débito tem um crédito do mesmo valor. Se o total do mês é diferente, falta um lado em algum lançamento.',
    passos: ['Comece pelo primeiro dia da lista.', 'Abra no Alterdata os lotes daquele dia e procure o lançamento com um lado só.', 'Complete a conta que falta, ou exclua o lançamento se ele entrou por engano.'] },
  caixa: { porque: 'O caixa é dinheiro em espécie: não dá para sair mais do que entrou.',
    passos: ['Veja o dia em que o caixa virou credor.', 'Confira se algum pagamento desse dia saiu do banco, e não do caixa.', 'Confira se falta lançar uma venda à vista ou um saque do banco para o caixa.'] },
  bancos: { porque: 'Banco credor na contabilidade quer dizer conta negativa, e o saldo negativo fica no Passivo.',
    passos: ['Compare o saldo do fim do mês com o extrato.', 'Se o extrato também está negativo, faça o ajuste do cheque especial.', 'Se o extrato está positivo, procure o depósito que falta ou o pagamento lançado em dobro.'] },
  clientes: { porque: 'O cliente pagou mais do que comprou, pelo que está lançado.',
    passos: ['Veja qual recebimento deixou o cliente credor.', 'Confira se falta a nota de venda dele.', 'Se o recebimento é de outro cliente, troque a conta. Se foi antecipado, passe para Adiantamento de clientes.'] },
  fornecedores: { porque: 'A empresa pagou ao fornecedor mais do que comprou, pelo que está lançado.',
    passos: ['Veja qual pagamento deixou o fornecedor devedor.', 'Confira se falta a nota de compra dele.', 'Se o pagamento é de outro fornecedor, troque a conta. Se foi antecipado, passe para Adiantamento a fornecedores.'] },
  'adiantamento-fornecedores': { porque: 'Foi baixado mais adiantamento do que a empresa tinha pago antes.',
    passos: ['Compare a baixa com o adiantamento que foi pago.', 'Baixe só o valor adiantado.', 'O resto da nota fica na conta do fornecedor.'] },
  'adiantamento-clientes': { porque: 'Foi baixado mais adiantamento do que o cliente tinha pago antes.',
    passos: ['Compare a baixa com o adiantamento recebido.', 'Baixe só o valor adiantado.', 'O resto da nota fica na conta do cliente.'] },
  'adiantamento-salarial': { porque: 'O adiantamento pago no mês é descontado na folha do mesmo mês, então a conta zera.',
    passos: ['Compare o adiantamento pago com o desconto da folha.', 'Se a folha ainda não foi contabilizada, contabilize.', 'Se os valores são diferentes, confira com o DP qual é o certo.'] },
  passivo: { porque: 'É uma conta a pagar: fica credora enquanto a empresa deve e zera quando paga.',
    passos: ['Confira se a provisão do mês foi lançada.', 'Compare o pagamento com a guia ou o recibo.', 'Se houve juros ou multa, eles vão para a despesa, e não para esta conta.'] },
  despesas: { porque: 'Despesa aumenta no débito. Credora, ela está diminuindo os gastos da empresa.',
    passos: ['Veja o lançamento a crédito.', 'Se débito e crédito foram trocados, inverta.', 'Se é um estorno, confira se a despesa original está nesta mesma conta.'] },
  receitas: { porque: 'Receita aumenta no crédito. Devedora, ela está diminuindo o faturamento da empresa.',
    passos: ['Veja o lançamento a débito.', 'Se débito e crédito foram trocados, inverta.', 'Se é devolução ou cancelamento, use a conta de deduções da receita.'] },
  ativo: { porque: 'Conta do Ativo é o que a empresa tem: não dá para sair mais do que entrou.',
    passos: ['Veja o lançamento que deixou a conta credora.', 'Confira se a baixa entrou em dobro ou com o valor maior.', 'Confira se falta lançar a entrada.'] },
  'outro-passivo': { porque: 'Conta do Passivo é o que a empresa deve: não dá para pagar mais do que devia.',
    passos: ['Veja o lançamento que deixou a conta devedora.', 'Confira se falta lançar a dívida ou a provisão.', 'Confira se o pagamento era desta conta.'] },
};

// ---------- desde quando e quando virou ----------

export type SituacaoDoMes = 'erro' | 'certo' | 'sem-dado';

const somarMes = (c: string, n: number) => { const t = Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7)) - 1 + n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };

/** Os 12 meses até a competência: em quais este mesmo problema aparece. `desde` é o começo da sequência que chega até ela. */
export function linhaDoTempo(p: Problema, historico: readonly EmpresaConferida[], competencia: string) {
  const doMes = new Map(historico.map(h => [h.competencia, h]));
  const meses = Array.from({ length: 12 }, (_, i) => somarMes(competencia, i - 11)).map(mes => {
    const h = doMes.get(mes);
    const tem = h?.erros?.some(e => e.tipo === p.tipo && e.conta === p.erro.conta);
    // com a lista cortada em 300, não achar não quer dizer que estava certo
    const situacao: SituacaoDoMes = mes === competencia || tem ? 'erro' : !h?.erros || h.total > h.erros.length ? 'sem-dado' : 'certo';
    return { mes, situacao };
  });
  let i = 11;
  while (i > 0 && meses[i - 1].situacao === 'erro') i--;
  // antes do começo não há dado: pode ser mais antigo
  return { meses, desde: meses[i].mes, quantos: 12 - i, podeSerAntes: i === 0 || meses[i - 1].situacao === 'sem-dado' };
}

export interface CaminhoDaConta {
  conta: ContaDoBalancete;
  linhas: readonly LinhaDoRazao[];
  /** o dia em que o saldo foi para o lado errado e não voltou mais no mês; '' = já veio errado do mês anterior */
  virouEm: string | null;
}

/** O saldo da conta no mês, do anterior ao final, e o dia em que virou. null: o balancete não tem a conta. */
export function caminhoDaConta(erro: ErroDoBalancete, dados: DadosDoBalancete): CaminhoDaConta | null {
  const conta = dados.contas.find(c => c.tipo === 1 && c.reduzida === erro.conta && Math.abs(c.saldoAtual - erro.saldo) < 0.005);
  if (!conta) return null;
  const linhas = razaoDaConta(conta, dados.lancamentos);
  // os lançamentos guardados têm que levar ao saldo final; se não levam, não se diz o dia
  if (erro.tipo === 'adiantamento-salarial' || Math.abs((linhas[linhas.length - 1]?.saldo ?? conta.saldoAnterior) - conta.saldoAtual) >= 0.005) return { conta, linhas, virouEm: null };
  const errado = (v: number) => (erro.saldo < 0 ? v <= -0.005 : v >= 0.005);
  // vale o saldo do fim do dia: dentro do dia, a ordem dos lançamentos não diz nada
  const dias = new Map<string, number>();
  for (const x of linhas) dias.set(x.l.data, x.saldo);
  let virouEm = '';
  for (const [data, saldo] of [...dias].reverse()) { if (!errado(saldo)) return { conta, linhas, virouEm }; virouEm = data; }
  return { conta, linhas, virouEm: errado(conta.saldoAnterior) ? '' : virouEm };
}

const diaMes = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7);

/** O que corrigir na empresa, em texto, para mandar a quem vai corrigir. */
export function textoParaMandar(e: EmpresaConferida): string {
  const linhas = [e.codigo + ' · ' + e.empresa, 'Corrigir no balancete de ' + e.competencia.slice(5, 7) + '/' + e.competencia.slice(0, 4) + ':', ''];
  problemasDe(e.erros || []).forEach((p, i) => {
    linhas.push((i + 1) + '. ' + p.titulo + (p.erro.conta == null ? ': diferença de ' + emReais(p.erro.saldo) : ': ' + (p.erro.conta > 0 ? p.erro.conta + ' ' : '') + p.erro.nome + ', saldo ' + ladoDe(p.erro.saldo) + ' de ' + emReais(p.erro.saldo)));
    for (const l of p.lancamentos.slice(0, 10)) linhas.push('   - ' + diaMes(l.data) + (l.lote ? ', lote ' + l.lote : '') + ', conta ' + l.conta + ', ' + l.titulo.toLowerCase() + ', ' + emReais(l.saldo));
    if (p.lancamentos.length > 10) linhas.push('   - e mais ' + (p.lancamentos.length - 10));
  });
  return linhas.join('\n');
}

// ---------- os exemplos (rodando local): empresas, contas e valores inventados ----------

type ContaDeExemplo = { tipo: string; titulo: string; conta: number; nome: string; anterior: number; meses: number; movimento: [dia: number, valor: number, contra: string][] };
const CONTAS_DE_EXEMPLO: Record<number, { naoFecha?: boolean; contas: ContaDeExemplo[] }> = {
  9002: { naoFecha: true, contas: [
    { tipo: 'caixa', titulo: 'Caixa credor', conta: 101, nome: 'CAIXA GERAL', anterior: -2150, meses: 1, movimento: [[4, 900, 'ENERGIA ELÉTRICA'], [9, -1200, 'VENDAS À VISTA'], [14, 3700, 'FORNECEDOR DE EXEMPLO ME'], [23, -450, 'VENDAS À VISTA'], [28, 450, 'MATERIAL DE LIMPEZA']] },
    { tipo: 'fornecedores', titulo: 'Fornecedor devedor', conta: 20418, nome: 'DISTRIBUIDORA DE EXEMPLO LTDA', anterior: -840, meses: 4, movimento: [] },
    { tipo: 'passivo', titulo: 'Obrigação com saldo devedor', conta: 2107, nome: 'INSS A RECOLHER', anterior: 3218.4, meses: 2, movimento: [[20, -3394.22, 'BANCO DE EXEMPLO']] },
  ] },
  9001: { contas: [
    { tipo: 'clientes', titulo: 'Cliente credor', conta: 10234, nome: 'CLIENTE DE EXEMPLO LTDA', anterior: -1500, meses: 1, movimento: [[11, 2000, 'BANCO DE EXEMPLO']] },
    { tipo: 'despesas', titulo: 'Despesa credora', conta: 31305, nome: 'TELEFONE E INTERNET', anterior: 0, meses: 1, movimento: [[18, 82.4, 'BANCO DE EXEMPLO']] },
  ] },
  9005: { contas: [{ tipo: 'bancos', titulo: 'Banco credor', conta: 112, nome: 'BANCO DE EXEMPLO', anterior: -4120.55, meses: 1, movimento: [[6, 2800, 'SALÁRIOS A PAGAR'], [19, 3105.9, 'SIMPLES NACIONAL A RECOLHER']] }] },
  9006: { contas: [{ tipo: 'adiantamento-salarial', titulo: 'Adiantamento salarial com saldo', conta: 1162, nome: 'ADIANTAMENTO DE SALÁRIOS', anterior: 0, meses: 1, movimento: [[15, -1900, 'BANCO DE EXEMPLO']] }] },
  9003: { contas: [] },
};
const SOLTOS: [dia: number, conta: number, nome: string, valor: number, lote: string][] = [[12, 40231, 'FORNECEDOR DE EXEMPLO ME', -320.15, '00017'], [26, 31410, 'FRETES E CARRETOS', -95, '00031']];
const GERADO_EM = '2026-12-07T07:40:00.000Z';
const nomeDeExemplo = (codigo: number) => 'EMPRESA DE EXEMPLO ' + (codigo - 9000);
const saldoDe = (c: ContaDeExemplo) => centavos(c.movimento.reduce((t, m) => t + m[1], c.anterior));

function exemplo(codigo: number, competencia: string, mesesAtras = 0): EmpresaConferida {
  const x = CONTAS_DE_EXEMPLO[codigo];
  const erros = x && [
    ...(x.naoFecha && !mesesAtras ? [{ tipo: 'nao-fecha', titulo: 'Débito e crédito não batem', saldo: centavos(SOLTOS.reduce((t, s) => t + s[3], 0)) },
      ...SOLTOS.map(s => ({ tipo: 'sem-contrapartida', titulo: 'Débito sem crédito', conta: s[1], nome: s[2], saldo: s[3], data: competencia + '-' + s[0], lote: s[4] }))] : []),
    ...x.contas.filter(c => c.meses > mesesAtras).map(c => ({ tipo: c.tipo, titulo: c.titulo, conta: c.conta, nome: c.nome, saldo: saldoDe(c) })),
  ];
  return empresaConferida({ codigo, empresa: nomeDeExemplo(codigo), competencia, geradoEm: GERADO_EM, ...(erros ? { erros, resumo: { erros: erros.length } } : {}) });
}
export const errosDeExemplo = (competencia: string): EmpresaConferida[] => [9001, 9002, 9003, 9004, 9005, 9006].map(c => exemplo(c, competencia));
export const historicoDeExemplo = (codigo: number, ate: string): EmpresaConferida[] => Array.from({ length: 12 }, (_, i) => exemplo(codigo, somarMes(ate, -i), i));

/** O balancete das empresas de exemplo, com as contas dos erros. null: não é uma delas. */
export function balanceteDosErrosDeExemplo(codigo: number, competencia: string): DadosDoBalancete | null {
  const x = CONTAS_DE_EXEMPLO[codigo];
  if (!x) return null;
  const lancamentos: LancamentoDoRazao[] = [];
  const contas = x.contas.map((c): ContaDoBalancete => {
    const eu = { reduzida: c.conta, classificador: '1.' + c.conta, descricao: c.nome };
    c.movimento.forEach(([dia, v, contra], i) => {
      const outra = { reduzida: 90000 + i, classificador: '9.' + i, descricao: contra };
      lancamentos.push({ chave: c.conta + '-' + i, data: competencia + '-' + String(dia).padStart(2, '0'), debito: v < 0 ? eu : outra, credito: v < 0 ? outra : eu, valor: Math.abs(v), lote: String(10 + dia).padStart(5, '0'), documento: '', historico: 0 });
    });
    const soma = (sinal: number) => centavos(c.movimento.reduce((t, m) => t + (m[1] * sinal > 0 ? m[1] : 0), 0));
    return { ...eu, tipo: 1, nivel: 2, inverteSinal: 0, saldoAnterior: c.anterior, debito: soma(-1), credito: soma(1), saldoAtual: saldoDe(c) };
  });
  return { codigo, empresa: nomeDeExemplo(codigo), competencia, geradoEm: GERADO_EM, origem: 'exemplo', contas, lancamentos };
}
