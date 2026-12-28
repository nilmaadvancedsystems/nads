// Verificar por conta: cruza as notas da conta com o relatório da conta (razão) e diz
// o que falta, o que está duplicado, o que está a mais e o ICMS.
// Origem: conferencia.html — o algoritmo morava DENTRO do clique $('#vcBtConferir').onclick
// (~L3980-4108); vcNumerosDoHistorico/vcPartesHistorico/ehLinhaIcms (~L3754-3792),
// vcLinhasDuplicadas/vcLinhasFaltando/vcLinhaRazao (~L3785-3806), vcComposicao (~L4110),
// vcNotasServ (~L3735), vcBtCsv (~L4225). O relatório nunca é salvo: só memória.
import { brl, cnpjsComLetrasNoTexto, compararNumerico, dataOrdem, docLimpo, limparDocumento, nomeNorm } from '../../formatos';
import { SV } from '../tabelas/servicos';
import type { Conta, Empresa, FiltroMovimento, NotaComTipo, NotaServico, TipoServico } from '../tipos';
import { agruparTotaisPorNatureza, chaveNaturezaNota, chaveNota, emCentavos } from './cfop';
import { noPeriodo } from './periodo';
import { tipoDoCfopDeBem } from '../../tarefas/regras/bens';
import { nomeComumContas } from './conciliacao';
import { contasDaNatureza, listaTipo, naturezasDaConta, todasNotasComTipo } from './empresa';
import { catDoPart, catServ, chaveContaCat, contasDoPart, notasCfopDeServico } from './servicos';

/** Uma linha do relatório da conta. */
export interface LinhaRazao {
  txt: string;
  data: string;
  /** sempre positivo */
  valor: number;
  sinal: 1 | -1;
  contra: string;
  /** conta de origem, quando são várias contas */
  conta?: string;
  /** "é do CFOP 1201 (conta 60502)" */
  dica?: string;
  /** a operação da nota do histórico (Entrada, Saída, Tomado, Prestado), achada nas notas fiscais */
  operacao?: string;
  /** o CFOP da nota do histórico (30/11/2026, Vitor: "quando for a mais na conta, coloca uma coluna de cfop daquela nota") */
  cfop?: string;
}

/** Nota alvo da conferência: fiscal (com CFOP) ou de serviço. */
export type NotaAlvo = (NotaComTipo | (NotaServico & { cfop?: string; tipo?: undefined })) & { exportado?: string };

const IGUAL = 0.005;
const semZeros = (t: string) => t.replace(/^0+/, '') || t;

/**
 * Números de nota no histórico. Padrão fiscal: "… 29-54540585000161-NOME // NF 9009" — o número
 * real vem logo antes do CNPJ. Sem esse padrão, todo número de 3+ dígitos (serviço aceita até 15,
 * sem confundir com CPF/CNPJ). O grupo é limitado ({1,9}) pra regex não travar em texto comprido.
 */
// o que já se leu de cada histórico (03/12/2026: as Vendas da 237, 23 mil linhas, liam o mesmo histórico 5 vezes com as mesmas
// regex e o navegador travava). As funções são puras: a mesma entrada dá sempre a mesma saída. Limpa quando passa do tamanho.
const LEMBRAR_ATE = 200000;
const lidosNumeros = new Map<string, string[]>();
const lidosPartes = new Map<string, { nota: string; doc: string; nome: string; contra: string; lanc: string }>();

export function numerosDoHistorico(txt: string, serv: boolean): string[] {
  const k = (serv ? '1' : '0') + txt;
  const j = lidosNumeros.get(k);
  if (j) return j.slice();
  const r = numerosDoHistoricoSemLembrar(txt, serv);
  if (lidosNumeros.size > LEMBRAR_ATE) lidosNumeros.clear();
  lidosNumeros.set(k, r);
  return r.slice();
}

function numerosDoHistoricoSemLembrar(txt: string, serv: boolean): string[] {
  // o código do histórico padrão (a coluna Histórico do relatório, "00014" antes do texto) não é nota (Vitor, 22/10/2026:
  // na 75001 da 289, todo "… 00014 Pelos Serviços Prestados conf. Nota Fiscal nº 186/186 -CNPJ -NOME" virava a NF 14, e
  // 60 lançamentos de clientes diferentes apareciam em "Duplicadas na conta", sem nada duplicado no razão)
  // o nome da contrapartida vem antes desse código, e o código do cliente no nome não é nota (Vitor, 07/12/2026: na 237, o "135 JOAO
  // MOURA ROCHA 00194 Pelas vendas … nº 2343-CPF-…" virava a NF 135, "Duplicadas na conta" sem nada duplicado). Só sai quando o resto
  // do histórico traz a nota com o documento
  // o CNPJ com letras vira 14 noves: daqui para baixo ele só conta como "o documento", e os pedaços dele não são nota
  txt = cnpjsComLetrasNoTexto(txt).reverse().reduce((t, c) => t.slice(0, c.inicio) + '9'.repeat(14) + t.slice(c.fim), txt);
  const semContra = /^.*?\s0\d{4}\s+(?=\p{L})(.+)$/su.exec(txt);
  if (semContra && NOTA_DOC_NOME.test(semContra[1])) txt = semContra[1];
  txt = txt.replace(/(^|\s)0\d{4}(?=\s+\p{L})/gu, '$1');
  // o documento do consumidor final vem com 16 zeros ("nº 56-0000000000000000-CONSUMIDOR FINAL"; Vitor, 04/12/2026: as notas de 1 e 2
  // dígitos da 237 apareciam "Faltando na conta" estando lá)
  const m = txt.match(/(\d{1,9})-(\d{14}|0{15,16})-/);
  if (m) return [m[1]];
  // "nota - documento - nome" (o CNPJ com ou sem pontuação, o CPF): a nota é o número de antes do documento; os números do
  // documento e do nome não são nota (Vitor, 08/10/2026: na 309, o "/0001-" do CNPJ "08760011/0001-81" virava a NF 1 do
  // Raimundo, e 6 lançamentos de outros fornecedores apareciam em "Duplicadas na conta", 4.206,00, sem nada duplicado no razão)
  const ndn = txt.match(NOTA_DOC_NOME);
  if (ndn && ndn.index != null) {
    const antes = (txt.slice(0, ndn.index).match(/\d{3,}/g) || []).filter(t => (serv ? t.length <= 15 && t.length !== 11 && t.length !== 14 : t.length < 11));
    return antes.includes(ndn[1]) ? antes : [...antes, ndn[1]];
  }
  // com espaços em volta do traço (o relatório de serviços tomados): "NF nº - 6 - 27203457000150-NOME" — sem isso, a
  // nota de 1 ou 2 dígitos sumia (Vitor, 01/10/2026: a nota 6 do Raimundo, na 80005 da 292). Entra junto com os outros
  // números (como o original fazia), só quando ainda não veio
  const lista = (txt.match(/\d{3,}/g) || []).filter(t => (serv ? t.length <= 15 && t.length !== 11 && t.length !== 14 : t.length < 11));
  const s = txt.match(/(\d{1,15})\s+-\s+(\d{14}|\d{11})\s*-/);
  return s && lista.indexOf(s[1]) < 0 ? [...lista, s[1]] : lista;
}

/**
 * "nota - documento - nome" no fim do histórico. O documento vem de vários jeitos:
 * 54540585000161, 7314935000191 (CNPJ sem o zero da frente), 07314935/0001-91, 12345678901 (CPF).
 */
const NOTA_DOC_NOME = /(\d{1,15})\s*-\s*(\d{2}\.?\d{3}\.?\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11,14}|0{15,16})\s*-\s*(.+)$/;

function docDoHistorico(bruto: string): string {
  const d = limparDocumento(bruto);
  return d.length > 11 ? d.padStart(14, '0') : d;
}

export function partesDoHistorico(txt: string): { nota: string; doc: string; nome: string; contra: string; lanc: string } {
  const j = lidosPartes.get(txt);
  if (j) return { ...j };
  const r = partesDoHistoricoSemLembrar(txt);
  if (lidosPartes.size > LEMBRAR_ATE) lidosPartes.clear();
  lidosPartes.set(txt, r);
  return { ...r };
}

function partesDoHistoricoSemLembrar(txt: string): { nota: string; doc: string; nome: string; contra: string; lanc: string } {
  const t = String(txt || '').replace(/\s+/g, ' ').trim();
  const p = { nota: '', doc: '', nome: '', contra: '', lanc: '' };
  // o CNPJ com letras entra nas expressões como um número marcado (9999999999999 + a ordem) e volta depois
  const letras = cnpjsComLetrasNoTexto(t);
  const marcado = [...letras.keys()].reverse().reduce((s, i) => s.slice(0, letras[i].inicio) + '9999999999999' + i + s.slice(letras[i].fim), t);
  const volta = (s: string) => letras.reduce((x, c, i) => x.replace('9999999999999' + i, () => t.slice(c.inicio, c.fim)), s);
  const m = marcado.match(NOTA_DOC_NOME);
  if (m) { p.nota = m[1].replace(/^0+(?=\d)/, ''); p.doc = docDoHistorico(volta(m[2])); p.nome = volta(m[3]).trim(); }
  const c = marcado.match(/^(.*?)\s(\d{4,6})\s+pelo valor/i);
  if (c) { p.contra = volta(c[1]).trim(); p.lanc = c[2]; }
  return p;
}

/** Lançamento de ICMS não é nota repetida: sai da conferência e vai pra lista própria. */
export function ehLinhaIcms(l: Pick<LinhaRazao, 'txt'>): boolean {
  return /\bicms\b/.test(nomeNorm(l.txt));
}

/** Linha do relatório no formato da tabela. */
export interface LinhaTabela { data: string; nota: string; part: string; contra: string; valor: number; txt?: string; conta?: string; cfop?: string; exportado?: string; operacao?: string; /** a chave da nota (as faltando), para o "Não vai para o Contábil" */ chave?: string }

/** Os CFOPs em que a nota pode não ir para o Contábil, marcada uma a uma (Vitor, 22/10/2026: quase sempre é a água). */
export const CFOPS_QUE_PODEM_NAO_IR = ['1949', '2949'];
export const podeNaoIrParaOContabil = (cfop?: string): boolean => CFOPS_QUE_PODEM_NAO_IR.includes(String(cfop || '').replace(/\D/g, ''));

export function linhaDaTabela(l: LinhaRazao): LinhaTabela {
  const p = partesDoHistorico(l.txt);
  return { data: l.data, nota: p.nota, part: (p.nome || l.txt) + (l.dica ? ' · ' + l.dica : ''), contra: l.contra || p.lanc, valor: l.valor, txt: l.txt, conta: l.conta, operacao: l.operacao || '', cfop: l.cfop || '' };
}

// ---------- a operação da nota (Vitor, 14/10/2026: serviço prestado lançado na conta de tomados aparecia só como "A mais
// na conta"; a coluna Operação mostra de onde a nota é, e a linha de outra operação vira "Operação incorreta") ----------
export type Operacao = 'Entrada' | 'Saída' | 'Tomado' | 'Prestado';
const OPERACAO_DO_SERVICO: Record<TipoServico, Operacao> = { tomados: 'Tomado', prestados: 'Prestado' };
interface NotaDaOperacao { op: Operacao; nome: string; doc: string; valor: number; cfop: string }

/** As notas da empresa (entradas, saídas, tomados, prestados) pelo número, com a operação de cada uma. */
function notasPorNumero(e: Empresa): Record<string, NotaDaOperacao[]> {
  const m: Record<string, NotaDaOperacao[]> = {};
  const add = (numero: string, n: NotaDaOperacao) => { const k = semZeros(String(numero || '').trim()); if (k) (m[k] = m[k] || []).push(n); };
  for (const n of todasNotasComTipo(e)) add(n.numero, { op: n.tipo, nome: n.nome, doc: limparDocumento(n.doc), valor: n.valor, cfop: String(n.cfop || '') });
  for (const t of ['tomados', 'prestados'] as const) {
    for (const n of listaTipo(e, t)) add(n.numero, { op: OPERACAO_DO_SERVICO[t], nome: n.nome, doc: limparDocumento(n.cnpj), valor: n.valor, cfop: '' });
  }
  return m;
}

export const mesmoNome = (a: string, b: string) => {
  const x = nomeNorm(a), y = nomeNorm(b);
  return x.length >= 5 && y.length >= 5 && (x.startsWith(y) || y.startsWith(x));
};

/**
 * As operações da nota que a linha do razão cita: o número do histórico e, para não pegar a nota de mesmo número de
 * outro participante, o valor, o CPF/CNPJ ou o nome batendo.
 */
function operacoesDaLinha(l: LinhaRazao, porNumero: Record<string, NotaDaOperacao[]>): { ops: Operacao[]; cfops: string[] } {
  const p = partesDoHistorico(l.txt);
  const numeros = new Set([...numerosDoHistorico(l.txt, true), ...numerosDoHistorico(l.txt, false), p.nota].filter(Boolean).map(semZeros));
  const ops: Operacao[] = [];
  const cfops: string[] = [];
  for (const k of numeros) {
    for (const n of porNumero[k] || []) {
      const bate = Math.abs(Math.abs(n.valor) - l.valor) < IGUAL || (!!p.doc && !!n.doc && p.doc.replace(/^0+/, '') === n.doc.replace(/^0+/, '')) || (!!p.nome && mesmoNome(p.nome, n.nome));
      if (!bate) continue;
      if (ops.indexOf(n.op) < 0) ops.push(n.op);
      for (const c of n.cfop.split(/[^\d]+/).filter(Boolean)) if (cfops.indexOf(c) < 0) cfops.push(c);
    }
  }
  return { ops, cfops: cfops.sort() };
}

// ---------- o que conferir ----------
/** Conta ligada só a serviço → modo serviços (sem CFOP). */
export function servicoDaContaVerificar(e: Empresa, codigo: string): TipoServico | null {
  for (const k of Object.keys(e.naturezaConta || {})) {
    const m = /^serv\|(tomados|prestados)\|/.exec(k);
    if (m && contasDaNatureza(e, k).indexOf(codigo) > -1) return m[1] as TipoServico;
  }
  return null;
}

/** Notas de serviço (e com CFOP ligadas às mesmas contas) da conta. */
export function notasServicoDaConta(e: Empresa, t: TipoServico, codigos: string[]): NotaAlvo[] {
  const tNf = t === 'tomados' ? 'Entrada' : 'Saída';
  const serv = listaTipo(e, t).filter(n => contasDoPart(e, t, n.nome).some(c => codigos.indexOf(c) > -1));
  const nf = notasCfopDeServico(e, t).filter(n => contasDaNatureza(e, chaveNaturezaNota(n, tNf)).some(c => codigos.indexOf(c) > -1))
    .map(n => ({ ...n, tipo: tNf } as NotaComTipo));
  return (serv as NotaAlvo[]).concat(nf);
}

/** Opções de CFOP (naturezas) para o formulário; a vinculada à conta vem travada. */
export function opcoesCfop(e: Empresa, conta: Conta | null, codigos?: string[]): { chaves: string[]; rotulos: Record<string, string>; vinculada: string | null } {
  const grupos = agruparTotaisPorNatureza(todasNotasComTipo(e));
  const chaves = Object.keys(grupos).sort((a, b) => compararNumerico(grupos[a].cfops.slice().sort()[0] || '', grupos[b].cfops.slice().sort()[0] || ''));
  const rotulos: Record<string, string> = {};
  for (const k of chaves) {
    const g = grupos[k];
    rotulos[k] = g.cfops.slice().sort(compararNumerico).join(', ') + (g.desc ? ' — ' + g.desc : '') + ' (' + g.itens.length + ' notas)';
  }
  const cods = codigos && codigos.length ? codigos : conta ? [conta.codigo] : [];
  const ligadas = naturezasLigadas(e, cods, grupos);
  const vinculada = ligadas[0] || null;
  // conta ligada a várias naturezas: confere contra todas, e o campo mostra todos os CFOPs
  if (vinculada && ligadas.length > 1) {
    const gs = ligadas.map(k => grupos[k]);
    rotulos[vinculada] = uniaoCfops(gs).join(', ') + ' (' + gs.reduce((s, g) => s + g.itens.length, 0) + ' notas)';
  }
  return { chaves, rotulos, vinculada };
}

/** Naturezas (com notas) ligadas a essas contas no Cadastro, na ordem do CFOP. */
function naturezasLigadas(e: Empresa, codigos: string[], grupos: ReturnType<typeof agruparTotaisPorNatureza>): string[] {
  const ks: string[] = [];
  for (const cod of codigos) for (const k of naturezasDaConta(e, cod)) if (grupos[k] && ks.indexOf(k) < 0) ks.push(k);
  return ks.sort((a, b) => compararNumerico(grupos[a].cfops.slice().sort()[0] || '', grupos[b].cfops.slice().sort()[0] || ''));
}

function uniaoCfops(gs: { cfops: string[] }[]): string[] {
  const cf: string[] = [];
  for (const g of gs) for (const c of g.cfops) if (cf.indexOf(c) < 0) cf.push(c);
  return cf.sort(compararNumerico);
}

/**
 * Naturezas que entram na conferência: se o CFOP escolhido é um dos ligados à(s) conta(s),
 * entram todas as naturezas ligadas (ex.: 96501 = 5102 + 5405); senão, só a escolhida.
 * (O original usava só a primeira natureza ligada — as outras viravam "a mais".)
 */
export function naturezasDaConferencia(e: Empresa, codigos: string[], cfopGrupo: string | null): string[] {
  const grupos = agruparTotaisPorNatureza(todasNotasComTipo(e));
  if (!cfopGrupo || !grupos[cfopGrupo]) return [];
  const ligadas = naturezasLigadas(e, codigos, grupos);
  return ligadas.indexOf(cfopGrupo) > -1 ? ligadas : [cfopGrupo];
}

/** "70002 + 70006 — Compras de Mercadorias" (ou uma conta só). */
export function rotuloContas(contas: Pick<Conta, 'codigo' | 'nome'>[]): string {
  if (!contas.length) return '';
  if (contas.length === 1) return contas[0].codigo + ' — ' + contas[0].nome;
  const nomes = contas.map(a => a.nome);
  return contas.map(a => a.codigo).join(' + ') + ' — ' + (nomeComumContas(nomes) || nomes.join(' / '));
}

// ---------- o cruzamento ----------
export interface Duplicada { numero: string; vezes: number; valor: number; linhas: LinhaRazao[] }

/** Até quantos dias de distância uma linha sem o número da nota confere com ela pelo valor. */
export const DIAS_PELO_VALOR = 5;

/** O dia, de 'dd/mm/aaaa' e das outras máscaras que o Excel dá ('05/07/26', '05-07-2026', com a hora): pelo dataOrdem, como o resto. */
const diaDe = (d: string) => { const o = dataOrdem(d); return o ? Date.UTC(Math.floor(o / 10000), (Math.floor(o / 100) % 100) - 1, o % 100) / 86400000 : NaN; };

/** A nota lançada por menos: o número está na conta, mas o lançado não chega no valor dela (28/12/2026). */
export interface ValorMenor { /** as contas em que está lançada (várias contas) */ contas: string[]; numero: string; notas: NotaAlvo[]; lancado: number; falta: number }

export interface ResultadoVerificacao {
  faltando: NotaAlvo[];
  duplicada: Duplicada[];
  /** as notas lançadas por menos (o valor digitado errado, ou o mesmo número de outro participante sem lançamento) */
  valorMenor?: ValorMenor[];
  /** quanto do ICMS lançado na conta é parte do valor das notas (o ICMS-ST em linha própria) */
  icmsNaNota?: number;
  aMais: LinhaRazao[];
  /** a mais que é nota de outra operação (o serviço prestado na conta de tomados, a saída na de entradas…) */
  operacaoIncorreta: LinhaRazao[];
  /** as operações das notas da conta (Entrada, Saída, Tomado, Prestado) */
  operacoesDaConta: Operacao[];
  /**
   * Conferidas pelo valor: a nota sem o número no histórico, lançada com o mesmo valor até DIAS_PELO_VALOR dias de
   * distância (ex.: a comissão lançada pelo pagamento no banco, "comissao Raimundo DOC.: 16283133").
   */
  peloValor: { nota: NotaAlvo; linha: LinhaRazao }[];
  /** as notas marcadas "Não vai para o Contábil" (fora da conferência e da soma das notas; dá para desfazer) */
  foraDoContabil?: NotaAlvo[];
  icms: LinhaRazao[];
  /** o honorário lançado sem nota, na conta do Honorário: aparece à parte e não é pendência (como o ICMS) */
  honorarioSemNota?: LinhaRazao[];
  somaRazao: number;
  somaSemIcms: number;
  icmsSub: number;
  somaFiscal: number;
  serv: TipoServico | null;
  conta: { codigo: string; nome: string };
  /** mais de uma conta com relatório: abas Todas · 70002 · 70006 */
  contas: { codigo: string; nome: string }[] | null;
  fonte: string;
  /** todas as linhas usadas (com a conta de origem), para as abas por conta */
  linhas: LinhaRazao[];
  /**
   * Só as notas (Vitor, 05/11/2026: "a conta de adiantamento movimenta outras coisas que não são da mesma área e assunto,
   * procure apenas a nota e dê um check"): no simples faturamento da entrega futura (5922/6922) e nas contas de adiantamento,
   * cada nota é procurada na conta; os outros lançamentos dela não são pendência e a diferença dos totais não conta.
   */
  soNotas?: { encontradas: number; total: number; outros: number };
}

/** A conferência só procura as notas na conta (os outros lançamentos são de outro assunto)? */
export function conferirSoAsNotas(cfops: readonly string[], contas: readonly Pick<Conta, 'nome'>[]): boolean {
  return (cfops.length > 0 && cfops.every(c => /922$/.test(c))) || (contas.length > 0 && contas.every(a => /\badiantament/.test(nomeNorm(a.nome)))) || contaDeCaixa(contas);
}

/**
 * A conta Caixa (01/12/2026, Vitor: "quando a conta for caixa, só procura aquele cupom no meio de tudo"): o caixa movimenta a
 * empresa inteira; a conferência só procura as notas (o 5929 do cupom) nele. A Caixa Econômica (o banco) não é o caixa.
 */
export function contaDeCaixa(contas: readonly Pick<Conta, 'nome'>[]): boolean {
  return contas.length > 0 && contas.every(a => { const n = nomeNorm(a.nome); return /\bcaixa\b/.test(n) && !/econom|\bcef\b|banco/.test(n); });
}

export interface EntradaVerificacao {
  empresa: Empresa;
  /** contas conferidas (uma, ou o grupo que divide os CFOPs) */
  contas: Conta[];
  /** relatório de cada conta (código → linhas) */
  razaoPorConta: Record<string, LinhaRazao[]>;
  /** natureza escolhida (modo CFOP) */
  cfopGrupo: string | null;
  /** modo serviços */
  servTipo: TipoServico | null;
  /**
   * o período do Movimento (o da Tarefa, dentro dela): só as notas dele entram (Vitor, 22/10/2026: "se eu tô fazendo até o
   * mês 8, por que falta o mês 09 na conta?"). Sem = todas.
   */
  periodo?: Pick<FiltroMovimento, 'dataDe' | 'dataAte' | 'meses'>;
}

export function conferirConta(x: EntradaVerificacao): ResultadoVerificacao {
  const e = x.empresa;
  const codigos = x.contas.map(c => c.codigo);
  const multi = x.contas.length > 1;
  const todas = todasNotasComTipo(e);
  let alvo: NotaAlvo[];
  let fonte: string;
  let gs: ReturnType<typeof agruparTotaisPorNatureza>[string][] = [];
  if (x.servTipo) {
    alvo = notasServicoDaConta(e, x.servTipo, codigos);
  } else {
    const grupos = agruparTotaisPorNatureza(todas);
    gs = naturezasDaConferencia(e, codigos, x.cfopGrupo).map(k => grupos[k]);
    if (!gs.length) throw new Error('Escolha o CFOP antes de conferir.');
    alvo = gs.flatMap(g => g.itens);
  }
  // só as notas do período (o relatório da conta é o do período; a nota do mês seguinte não falta nele)
  const periodo = x.periodo;
  if (periodo) alvo = alvo.filter(n => noPeriodo({ data: n.data, comp: n.comp || '' }, periodo));
  // as notas que não vão para o Contábil (marcadas uma a uma) saem da conferência
  const marcadas = e.naoContabilNotas || {};
  const foraDoContabil = x.servTipo ? [] : alvo.filter(n => n.cfop && marcadas[chaveNota(n as NotaComTipo)]);
  if (foraDoContabil.length) alvo = alvo.filter(n => foraDoContabil.indexOf(n) < 0);
  const razao: LinhaRazao[] = multi
    ? x.contas.flatMap(a => (x.razaoPorConta[a.codigo] || []).map(l => ({ ...l, conta: a.codigo, dica: undefined })))
    : (x.razaoPorConta[codigos[0]] || []).map(l => ({ ...l, dica: undefined }));

  // a nota do fornecedor desta categoria que veio com o CFOP de outra natureza e a conta cita pelo número e pelo valor: é desta
  // conta (Vitor, 10/11/2026, na 287: a fatura da internet com CFOP 1556 aparecia "A mais na conta", com a nota lá)
  if (x.servTipo) {
    const tNf = x.servTipo === 'tomados' ? 'Entrada' : 'Saída';
    const servTipo = x.servTipo;
    alvo = alvo.concat(todas.filter(n => n.tipo === tNf && !!n.numero && !alvo.some(a => a.numero === n.numero && Math.abs(a.valor - n.valor) < IGUAL)
      && (!periodo || noPeriodo({ data: n.data, comp: n.comp || '' }, periodo))
      && contasDoPart(e, servTipo, n.nome).some(c => codigos.indexOf(c) > -1)
      && razao.some(l => Math.abs(l.valor - n.valor) < IGUAL && numerosDoHistorico(l.txt, true).some(t => semZeros(t) === semZeros(n.numero)))));
  }

  // o razão do robô vem até o fim do mês seguinte (18/11/2026: o pagamento pode estar lá): o lançamento depois do período serve para
  // achar a nota, mas o que sobrar dele não é "A mais" nem soma na conta (08/12/2026, a 49: a compra de 06/11 na conferência de 01 a 10)
  const fimDoPeriodo = periodo?.dataAte?.length === 10 ? dataOrdem(periodo.dataAte) : 0;
  const depoisDoPeriodo = (l: LinhaRazao) => fimDoPeriodo > 0 && dataOrdem(l.data) > fimDoPeriodo;
  const icmsLinhas = razao.filter(l => ehLinhaIcms(l) && !depoisDoPeriodo(l));
  let linhasConf = razao.filter(l => !ehLinhaIcms(l));

  // nota com mais de um CFOP (ex.: NF 21112 = CFOP 1411 + CFOP 1201): a linha com o valor do item
  // do outro CFOP não é duplicada — pertence a outra conta; vai pra "A mais" com a dica
  const deOutroCfop: LinhaRazao[] = [];
  // os itens da mesma nota (número, data, documento e operação) com o CFOP de outra conta
  let itensDeOutroCfop: (numero: string) => NotaComTipo[] = () => [];
  const dicaDoCfop = (f: NotaComTipo) => { const cs = contasDaNatureza(e, chaveNaturezaNota(f, f.tipo)); return 'é do CFOP ' + f.cfop + (cs.length ? ' (conta ' + cs.join(', ') + ')' : ' (sem conta vinculada)'); };
  if (!x.servTipo) {
    const chAlvo: Record<string, 1> = {};
    for (const n of alvo) chAlvo[chaveNota(n as NotaComTipo)] = 1;
    const porNum: Record<string, NotaComTipo[]> = {};
    for (const n of todas) { const k = String(n.numero || '').replace(/^0+/, '') || n.numero; if (k) (porNum[k] = porNum[k] || []).push(n); }
    itensDeOutroCfop = numero => {
      const ns = porNum[numero] || [];
      const doAlvo = ns.filter(n => chAlvo[chaveNota(n)]);
      return ns.filter(n => !chAlvo[chaveNota(n)] && doAlvo.some(a => a.tipo === n.tipo && a.data === n.data && docLimpo(a.doc) === docLimpo(n.doc)));
    };
    linhasConf = linhasConf.filter(l => {
      for (const t of numerosDoHistorico(l.txt, false)) {
        const ns = porNum[semZeros(t)] || [];
        const doAlvo = ns.filter(n => chAlvo[chaveNota(n)]);
        if (!doAlvo.length || doAlvo.some(n => Math.abs(n.valor - l.valor) < IGUAL)) continue;
        const f = ns.find(n => !chAlvo[chaveNota(n)] && Math.abs(n.valor - l.valor) < IGUAL);
        if (f) {
          l.dica = dicaDoCfop(f);
          deOutroCfop.push(l);
          return false;
        }
      }
      return true;
    });
  }

  const serv = !!x.servTipo;
  const numerosPorLinha = linhasConf.map(l => numerosDoHistorico(l.txt, serv));
  const vistos: Record<string, number> = {};
  linhasConf.forEach((_, i) => { for (const t of numerosPorLinha[i]) { const k = semZeros(t); vistos[k] = (vistos[k] || 0) + 1; } });
  const numerosAlvo: Record<string, 1> = {};
  for (const n of alvo) if (n.numero) numerosAlvo[n.numero.replace(/^0+/, '') || n.numero] = 1;
  // nota de valor zero não tem o que lançar: não entra em "Faltando na conta"
  const faltandoPeloNumero = alvo.filter(n => !!n.numero && Math.abs(n.valor) >= IGUAL && !vistos[n.numero.replace(/^0+/, '') || n.numero]);

  const itensPorNumero: Record<string, NotaAlvo[]> = {};
  const linhasPorNumero: Record<string, LinhaRazao[]> = {};
  for (const n of alvo) { if (!n.numero) continue; const k = n.numero.replace(/^0+/, '') || n.numero; (itensPorNumero[k] = itensPorNumero[k] || []).push(n); }
  linhasConf.forEach((l, i) => { for (const t of numerosPorLinha[i]) { const k = semZeros(t); const a = (linhasPorNumero[k] = linhasPorNumero[k] || []); if (a.indexOf(l) < 0) a.push(l); } });
  // a nota com mais de um CFOP: o lançamento de cada CFOP tem a soma dos itens dele
  const somaPorCfop = (its: readonly NotaAlvo[]) => { const m = new Map<string, number>(); for (const n of its) m.set(n.cfop || '', (m.get(n.cfop || '') || 0) + n.valor); return m; };
  const repetidaDeOutroCfop: LinhaRazao[] = [];
  // duplicada é decidida pelo VALOR: só quando o lançado com o número da nota passa do valor dela
  const duplicada: Duplicada[] = Object.keys(linhasPorNumero).filter(k => numerosAlvo[k] && linhasPorNumero[k].length > 1).map(k => {
    const ls = linhasPorNumero[k];
    const its = itensPorNumero[k] || [];
    const esperado = its.reduce((s, n) => s + n.valor, 0);
    const lancado = ls.reduce((s, l) => s + l.valor, 0);
    let extra = lancado - esperado;
    if (extra < IGUAL) return null; // bate com a nota (inteira ou item a item)
    let resto = ls.slice().sort((a, b) => a.valor - b.valor);
    const tirar = (v: number) => { const i = resto.findIndex(l => Math.abs(l.valor - v) < IGUAL); if (i >= 0) resto.splice(i, 1); return i >= 0; };
    if (!tirar(esperado)) for (const [cfop, soma] of somaPorCfop(its)) if (!tirar(soma)) for (const n of its) if ((n.cfop || '') === cfop) tirar(n.valor);
    // o que sobrou com o valor da mesma nota em outro CFOP não é a nota lançada de novo (Vitor, 07/12/2026: "fala que tá duplicado, mas
    // às vezes é uma nota com CFOP diferente"): vai para "A mais" com a dica, como a linha de outro CFOP lá em cima
    const outros = itensDeOutroCfop(k);
    for (const [cfop, soma] of somaPorCfop(outros)) {
      const l = resto.find(r => Math.abs(r.valor - soma) < IGUAL);
      if (!l) continue;
      l.dica = dicaDoCfop(outros.find(n => n.cfop === cfop)!);
      repetidaDeOutroCfop.push(l);
      resto = resto.filter(r => r !== l);
      extra -= l.valor;
    }
    if (extra < IGUAL) return null;
    return { numero: k, vezes: ls.length, valor: extra, linhas: resto };
  }).filter((d): d is Duplicada => d !== null);

  // a nota de 100,00 lançada por 10,00 saía "sem pendências", e a conta ficava Ok sozinha com a diferença (28/12/2026)
  // a parte lançada como ICMS-ST na mesma conta e do mesmo lado, citando a nota, é da nota: a linha de ICMS já aparece à parte
  let icmsNaNota = 0;
  const icmsDaNota = (k: string) => {
    const ls = linhasPorNumero[k];
    const lado = ls.filter(l => l.sinal < 0).length > ls.length / 2 ? -1 : 1;
    return emCentavos(icmsLinhas.filter(l => (l.sinal < 0 ? -1 : 1) === lado && numerosDoHistorico(l.txt, serv).some(t => semZeros(t) === k)).reduce((s, l) => s + l.valor, 0));
  };
  const lancadaPorMenos: ValorMenor[] = Object.keys(linhasPorNumero).filter(k => numerosAlvo[k]).map(k => {
    const notas = itensPorNumero[k] || [];
    const lancado = emCentavos(linhasPorNumero[k].reduce((s, l) => s + l.valor, 0));
    const falta = emCentavos(notas.reduce((s, n) => s + n.valor, 0) - lancado);
    const icms = falta >= IGUAL ? Math.min(falta, icmsDaNota(k)) : 0;
    icmsNaNota += icms;
    const contas = [...new Set(linhasPorNumero[k].map(l => l.conta || ''))].filter(Boolean);
    return { contas, numero: k, notas, lancado: emCentavos(lancado + icms), falta: emCentavos(falta - icms) };
  }).filter(v => v.falta >= IGUAL);

  // as linhas sem o número de nenhuma nota: a que falta pelo número pode estar aqui pelo valor (a mais perto na data)
  const semNumero = linhasConf.filter((_, i) => !numerosPorLinha[i].some(t => numerosAlvo[semZeros(t)]));
  const usadas = new Set<LinhaRazao>();
  const peloValor: { nota: NotaAlvo; linha: LinhaRazao }[] = [];
  // em ordem de data, depois número (e a linha por data e texto): com uma linha para duas notas de mesmo valor, a nota que ficava
  // "Faltando" mudava conforme a ordem do arquivo (10/11/2026)
  const linhasEmOrdem = semNumero.slice().sort((a, b) => dataOrdem(a.data) - dataOrdem(b.data) || a.txt.localeCompare(b.txt));
  // as linhas por valor em centavos e, dentro do valor, em ordem de data (03/12/2026: as Vendas da 237, 25 mil notas contra 23 mil
  // linhas, travavam o navegador; cada nota olhava todas as linhas). Cada nota olha só as do mesmo valor (e o centavo vizinho, pelo
  // arredondamento) que caem nos DIAS_PELO_VALOR em volta, achadas por busca binária. Empate de distância: a linha que vem antes na
  // ordem de antes (data, texto), como no laço original
  const porCentavos = new Map<number, { dia: number; ordem: number; l: LinhaRazao }[]>();
  linhasEmOrdem.forEach((l, i) => {
    const dia = diaDe(l.data);
    if (Number.isNaN(dia)) return;   // sem data legível, o laço original nunca casava a linha
    const c = Math.round(l.valor * 100);
    const it = { dia, ordem: i, l };
    const g = porCentavos.get(c);
    if (g) g.push(it); else porCentavos.set(c, [it]);
  });
  for (const g of porCentavos.values()) g.sort((p, q) => (p.dia - q.dia) || (p.ordem - q.ordem));
  const primeiroDesde = (g: { dia: number }[], dia: number) => { let lo = 0, hi = g.length; while (lo < hi) { const m = (lo + hi) >> 1; if (g[m].dia < dia) lo = m + 1; else hi = m; } return lo; };
  const casadas = new Set<NotaAlvo>();
  for (const n of faltandoPeloNumero.slice().sort((a, b) => dataOrdem(a.data) - dataOrdem(b.data) || compararNumerico(a.numero, b.numero))) {
    let melhor: LinhaRazao | null = null, dist = Infinity, ordemMelhor = Infinity;
    const alvoValor = Math.abs(n.valor);
    const c = Math.round(alvoValor * 100);
    const diaNota = diaDe(n.data);
    for (const cc of [c - 1, c, c + 1]) {
      const g = porCentavos.get(cc);
      if (!g) continue;
      // sem data legível (NaN), o laço original nunca casava: aqui também não
      if (Number.isNaN(diaNota)) continue;
      for (let i = primeiroDesde(g, diaNota - DIAS_PELO_VALOR); i < g.length && g[i].dia <= diaNota + DIAS_PELO_VALOR; i++) {
        const { l, ordem } = g[i];
        if (usadas.has(l) || Math.abs(l.valor - alvoValor) >= IGUAL) continue;
        const d = Math.abs(g[i].dia - diaNota);
        if (d < dist || (d === dist && ordem < ordemMelhor)) { dist = d; melhor = l; ordemMelhor = ordem; }
      }
    }
    if (!melhor) continue;
    usadas.add(melhor);
    casadas.add(n);
    peloValor.push({ nota: n, linha: melhor });
  }
  const faltando = faltandoPeloNumero.filter(n => !casadas.has(n));
  // no caixa, as outras linhas que citam o número (o Pix com o CPF "014…" e a nota 14) não são a nota lançada de novo
  const semDuplicadas = !x.servTipo && contaDeCaixa(x.contas);
  const sobrou = semNumero.filter(l => !usadas.has(l)).concat(deOutroCfop, semDuplicadas ? [] : repetidaDeOutroCfop);
  const doMesSeguinte = new Set(sobrou.filter(depoisDoPeriodo));
  const sobra = sobrou.filter(l => !doMesSeguinte.has(l));
  const daConta = linhasConf.concat(deOutroCfop).filter(l => !doMesSeguinte.has(l));
  // a operação de cada linha (a coluna Operação) e a da conta: a linha que só é nota de outra operação sai do "A mais"
  const porNumero = notasPorNumero(e);
  const operacoesDaConta: Operacao[] = [];
  const addOp = (o: Operacao) => { if (operacoesDaConta.indexOf(o) < 0) operacoesDaConta.push(o); };
  if (x.servTipo) { addOp(OPERACAO_DO_SERVICO[x.servTipo]); for (const n of alvo) if (n.tipo) addOp(n.tipo); }
  else for (const n of alvo) if (n.tipo) addOp(n.tipo);
  const opsDe = new Map<LinhaRazao, Operacao[]>();
  for (const l of razao) {
    const { ops, cfops } = operacoesDaLinha(l, porNumero);
    opsDe.set(l, ops);
    if (ops.length) l.operacao = ops.join(' / ');
    if (cfops.length) l.cfop = cfops.join(', ');
  }
  const deOutraOperacao = (l: LinhaRazao) => { const ops = opsDe.get(l) || []; return ops.length > 0 && operacoesDaConta.length > 0 && ops.every(o => operacoesDaConta.indexOf(o) < 0); };
  // só as notas: o que sobrou na conta é de outro assunto (recebimentos, Pix, baixas do adiantamento), não pendência
  const soNotas = !x.servTipo && conferirSoAsNotas(uniaoCfops(gs), x.contas);
  // o honorário lançado sem nota (Vitor, 09/11/2026: a provisão do mês, "… a pagar 01/2026", está certa no razão e não tem
  // nota nos tomados): não é "A mais". A linha que cita um número de nota continua sendo conferida
  const contasDoHonorario = x.servTipo === 'tomados' ? contasDaNatureza(e, chaveContaCat('tomados', 'honorario')) : [];
  const honorarioSemNota = sobra.filter(l => contasDoHonorario.indexOf(l.conta || codigos[0]) > -1 && semNumeroDeNota(l.txt));
  const restante = sobra.filter(l => honorarioSemNota.indexOf(l) < 0);
  const operacaoIncorreta = soNotas ? [] : restante.filter(deOutraOperacao);
  const aMais = soNotas ? [] : restante.filter(l => !deOutraOperacao(l));
  const somaSemIcms = emCentavos(daConta.reduce((s, l) => s + l.valor, 0));
  const neg = linhasConf.filter(l => l.sinal < 0).length;
  const sinalConta = neg > linhasConf.length / 2 ? -1 : 1;
  const icmsSub = icmsLinhas.reduce((s, l) => s + (l.sinal === sinalConta ? -l.valor : l.valor), 0);
  const somaRazao = emCentavos(somaSemIcms + icmsLinhas.reduce((s, l) => s + l.valor, 0));
  const somaFiscal = emCentavos(alvo.reduce((s, n) => s + n.valor, 0));

  if (x.servTipo) {
    const cats: string[] = [];
    for (const n of alvo) { const c = catServ(x.servTipo, catDoPart(e, x.servTipo, n.nome)).nome; if (cats.indexOf(c) < 0) cats.push(c); }
    fonte = SV[x.servTipo].rotulo + (cats.length ? ' · ' + cats.join(', ') : '');
  } else {
    fonte = 'CFOP ' + uniaoCfops(gs).join(', ') + (gs.length === 1 && gs[0].desc ? ' — ' + gs[0].desc : '');
  }
  const comRel = multi ? x.contas.filter(a => x.razaoPorConta[a.codigo]) : [];
  const rot = rotuloContas(x.contas);
  const conta = !multi ? { codigo: x.contas[0].codigo, nome: x.contas[0].nome }
    : comRel.length === 1 ? { codigo: comRel[0].codigo, nome: comRel[0].nome }
    : { codigo: comRel.map(a => a.codigo).join(' + '), nome: nomeComumContas(comRel.map(a => a.nome)) || rot.slice(rot.indexOf(' — ') + 3) };

  return {
    faltando, duplicada: semDuplicadas ? [] : duplicada, valorMenor: soNotas ? [] : lancadaPorMenos, icmsNaNota: emCentavos(icmsNaNota), aMais, operacaoIncorreta, operacoesDaConta, peloValor, foraDoContabil, icms: icmsLinhas, honorarioSemNota, somaRazao, somaSemIcms, icmsSub, somaFiscal,
    serv: x.servTipo, conta,
    contas: comRel.length > 1 ? comRel.map(a => ({ codigo: a.codigo, nome: a.nome })) : null,
    fonte, linhas: razao.filter(l => !doMesSeguinte.has(l) && !(ehLinhaIcms(l) && depoisDoPeriodo(l))),
    ...(soNotas ? { soNotas: { encontradas: alvoComValor(alvo).length - faltando.length, total: alvoComValor(alvo).length, outros: sobra.length } } : {}),
  };
}

/** O histórico não cita número de nota? (o mês da provisão, "01/2026", não é nota) */
const semNumeroDeNota = (txt: string) => !numerosDoHistorico(txt.replace(/\b\d{1,2}\/\d{4}\b/g, ''), true).length;

/** as notas que têm o que lançar (a de valor zero não entra no "Faltando na conta") */
const alvoComValor = (alvo: NotaAlvo[]) => alvo.filter(n => !!n.numero && Math.abs(n.valor) >= IGUAL);

/** As linhas de outra operação (o resultado de antes da coluna Operação não tem a lista). */
export const operacaoIncorretaDe = (r: ResultadoVerificacao): LinhaRazao[] => r.operacaoIncorreta || [];

/** O honorário sem nota (o resultado de antes não tem a lista). */
export const honorarioSemNotaDe = (r: ResultadoVerificacao): LinhaRazao[] => r.honorarioSemNota || [];

/** As notas lançadas por menos (o resultado de antes não tem a lista). */
export const valorMenorDe = (r: ResultadoVerificacao): ValorMenor[] => r.valorMenor || [];

/** Sobrou diferença que nenhuma lista explica? (só as notas: a diferença dos totais não conta) */
export const temDiferencaSemExplicacao = (r: ResultadoVerificacao): boolean => !r.soNotas && Math.abs(totaisVerificacao(r).semExplicacao) >= IGUAL;

export function semPendencias(r: ResultadoVerificacao): boolean {
  return !r.faltando.length && !r.duplicada.length && !r.aMais.length && !operacaoIncorretaDe(r).length && !valorMenorDe(r).length && !temDiferencaSemExplicacao(r);
}

/**
 * Sobrou só o que costuma ir para outra conta (Vitor, 13/10/2026: "quando for CFOP de bens ou ativos, ICMS, deixa passar"):
 * as notas de bem do ativo imobilizado faltando na conta (1551, 2551, 1406…) — o ICMS no razão já não é pendência. Aponta,
 * mas a conta fica Ok ("Conferir mais adiante...").
 */
export function soPendenciasQuePassam(r: ResultadoVerificacao): boolean {
  return !semPendencias(r) && !r.duplicada.length && !r.aMais.length && !operacaoIncorretaDe(r).length && !valorMenorDe(r).length && !temDiferencaSemExplicacao(r) && r.faltando.every(n => !!tipoDoCfopDeBem(n.cfop || ''));
}

/** Linhas "a mais" por repetição (as que sobram de cada número duplicado). */
export function linhasDuplicadas(r: ResultadoVerificacao): LinhaTabela[] {
  const out: LinhaTabela[] = [];
  for (const d of r.duplicada) for (const l of d.linhas) out.push(linhaDaTabela(l));
  return out;
}

export function linhasFaltando(r: ResultadoVerificacao): LinhaTabela[] {
  // a nota faltando é da própria conta: a operação é a dela (Entrada/Saída) ou a do serviço da conta
  const daConta = r.serv ? OPERACAO_DO_SERVICO[r.serv] : '';
  return r.faltando.map(n => linhaDaNota(n, daConta));
}

const linhaDaNota = (n: NotaAlvo, daConta: string): LinhaTabela =>
  ({ data: n.data, nota: n.numero, part: n.nome, contra: '', valor: n.valor, cfop: n.cfop || '', exportado: n.exportado || '', operacao: n.tipo || daConta, ...(n.cfop ? { chave: chaveNota(n as NotaComTipo) } : {}) });

/** As notas marcadas "Não vai para o Contábil", na tabela (com a chave, para desfazer). */
export function linhasForaDoContabil(r: ResultadoVerificacao): LinhaTabela[] {
  return (r.foraDoContabil || []).map(n => linhaDaNota(n, ''));
}

export interface Totais { faltando: number; valorMenor: number; duplicadas: number; aMais: number; operacaoIncorreta: number; icms: number; honorarioSemNota: number; diferenca: number; semExplicacao: number }

/** Diferença = Faltando + Valor menor − Duplicadas − A mais − Operação incorreta − ICMS − Honorário sem nota; o que sobrar é "Sem explicação". */
export function totaisVerificacao(r: ResultadoVerificacao): Totais {
  const faltando = emCentavos(r.faltando.reduce((s, n) => s + n.valor, 0));
  const duplicadas = emCentavos(r.duplicada.reduce((s, d) => s + d.valor, 0));
  const aMais = emCentavos(r.aMais.reduce((s, l) => s + l.valor, 0));
  const operacaoIncorreta = emCentavos(operacaoIncorretaDe(r).reduce((s, l) => s + l.valor, 0));
  const icms = emCentavos(r.icms.reduce((s, l) => s + l.valor, 0));
  const honorarioSemNota = emCentavos(honorarioSemNotaDe(r).reduce((s, l) => s + l.valor, 0));
  const valorMenor = emCentavos(valorMenorDe(r).reduce((s, v) => s + v.falta, 0));
  const diferenca = emCentavos(r.somaFiscal - r.somaRazao);
  return { faltando, valorMenor, duplicadas, aMais, operacaoIncorreta, icms, honorarioSemNota, diferenca, semExplicacao: emCentavos(diferenca - (faltando + valorMenor - duplicadas - aMais - operacaoIncorreta - (icms - (r.icmsNaNota || 0)) - honorarioSemNota)) };
}

/** Aba de uma conta (várias contas): o relatório dela e o que sobrou nela. */
export function resultadoDaConta(r: ResultadoVerificacao, codigo: string) {
  const dups = linhasDuplicadas(r).filter(l => l.conta === codigo);
  const mais = r.aMais.filter(l => l.conta === codigo).map(linhaDaTabela);
  const incorretas = operacaoIncorretaDe(r).filter(l => l.conta === codigo).map(linhaDaTabela);
  const porMenos = valorMenorDe(r).filter(v => v.contas.includes(codigo));
  const soma = (ls: { valor: number }[]) => ls.reduce((s, l) => s + l.valor, 0);
  const somaConta = soma(r.linhas.filter(l => l.conta === codigo && !ehLinhaIcms(l)));
  return { dups, mais, incorretas, porMenos, somaConta, pendencias: soma(dups) + soma(mais) + soma(incorretas) + porMenos.reduce((s, v) => s + v.falta, 0) };
}

/** CSV do resultado (mesmas colunas da tela + totalizador). */
export function csvVerificacao(r: ResultadoVerificacao): string[] {
  const t = totaisVerificacao(r);
  const multi = !!(r.contas && r.contas.length > 1);
  const L = [(multi ? 'Tipo;Conta;' : 'Tipo;') + 'Data;Nota;Participante;Operação;Contrapartida;Valor'];
  // sem o "-0,00" (o -0 do "− duplicadas" quando não tem nenhuma)
  const menos = (v: number) => brl(0 - v);
  const add = (tipo: string, l: LinhaTabela) => L.push([tipo].concat(multi ? [l.conta || ''] : []).concat([l.data, l.nota || '', String(l.part || '').replace(/;/g, ',').replace(/[\r\n]+/g, ' '), l.operacao || '', l.contra || '', brl(l.valor)]).join(';'));
  linhasFaltando(r).forEach(l => add('Faltando', l));
  linhasDuplicadas(r).forEach(l => add('Duplicada', l));
  operacaoIncorretaDe(r).map(linhaDaTabela).forEach(l => add('Operação incorreta', l));
  r.aMais.map(linhaDaTabela).forEach(l => add('A mais', l));
  r.icms.map(linhaDaTabela).forEach(l => add('ICMS', l));
  honorarioSemNotaDe(r).map(linhaDaTabela).forEach(l => add('Honorário sem nota', l));
  L.push('');
  const vz = multi ? ['', '', '', '', ''] : ['', '', '', ''];
  L.push(['Totalizador', ...vz, 'Faltando', brl(t.faltando)].join(';'));
  L.push(['Totalizador', ...vz, 'Duplicadas', menos(t.duplicadas)].join(';'));
  if (t.operacaoIncorreta) L.push(['Totalizador', ...vz, 'Operação incorreta', menos(t.operacaoIncorreta)].join(';'));
  L.push(['Totalizador', ...vz, 'A mais', menos(t.aMais)].join(';'));
  const icms = emCentavos(t.icms - (r.icmsNaNota || 0));
  if (t.valorMenor) L.push(['Totalizador', ...vz, 'Lançadas por menos', brl(t.valorMenor)].join(';'));
  if (icms) L.push(['Totalizador', ...vz, 'ICMS', menos(icms)].join(';'));
  if (t.honorarioSemNota) L.push(['Totalizador', ...vz, 'Honorário sem nota', menos(t.honorarioSemNota)].join(';'));
  L.push(['Totalizador', ...vz, 'Diferença', brl(emCentavos(t.faltando - t.duplicadas - t.aMais - t.operacaoIncorreta - icms - t.honorarioSemNota + t.valorMenor))].join(';'));
  return L;
}

/** O que falta preencher antes de conferir. */
export function faltaParaConferir(x: { temPlano: boolean; conta: Conta | null; multi: boolean; algumRelatorio: boolean; relatorioUnico: boolean; servTipo: TipoServico | null; qtdNotasServ: number; cfopGrupo: string | null }): string[] {
  const f: string[] = [];
  if (!x.temPlano) f.push('Importar o balancete em Importação › Balancete');
  if (!x.conta) f.push('Escolher qual conta você quer conferir');
  if (x.multi) { if (!x.algumRelatorio) f.push('Importar o relatório de pelo menos uma das contas'); }
  else if (!x.relatorioUnico) f.push('Importar o relatório da conta contábil');
  if (x.servTipo) { if (!x.qtdNotasServ) f.push('Nenhuma nota de ' + SV[x.servTipo].rotulo.toLowerCase() + ' ligada a essa conta'); }
  else if (!x.cfopGrupo) f.push('Escolher o CFOP referente a essa conta');
  return f;
}
