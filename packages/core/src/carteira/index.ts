// A Carteira (12/11/2026: "cada funcionário vai registrar sua comissão, ter seu controle financeiro pessoal (individual);
// o cara do financeiro pode upar o holerite e o comprovante de pagamento, aparecendo pra pessoa"): o dashboard do
// salário e das finanças de cada pessoa e o controle das comissões, resumido para o Financeiro pagar.
// Só a lógica (sem tela e sem banco). Por enquanto só o Vitor usa; os outros veem o botão e a tela "em desenvolvimento".
import { diaEmBrasilia } from '../formatos';
import { rotuloDoVinculo, type ContaAPagar, type TipoDoVinculo } from '../financeiro/contasPagar';
import type { ContaDoPlano, LancamentoDeCaixa } from '../financeiro/index';

/** Quem já usa a Carteira (12/11/2026: "deixe essa nova função apenas para o Vítor disponível"): pelo primeiro nome. */
export const LIBERADA_PARA: readonly string[] = ['vitor'];

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function liberadaPara(nome: string | null | undefined): boolean {
  const primeiro = semAcento(String(nome || '')).split(/\s+/)[0] || '';
  return LIBERADA_PARA.includes(primeiro);
}

// ── comissões ───────────────────────────────────────────────────────────────

/** lançada pela pessoa → aprovada pelo Financeiro → paga (ou recusada, com o motivo) */
export type SituacaoDaComissao = 'lancada' | 'aprovada' | 'paga' | 'recusada';

export const SITUACOES_DA_COMISSAO: readonly { valor: SituacaoDaComissao; rotulo: string }[] = [
  { valor: 'lancada', rotulo: 'Lançada' },
  { valor: 'aprovada', rotulo: 'Aprovada' },
  { valor: 'paga', rotulo: 'Paga' },
  { valor: 'recusada', rotulo: 'Recusada' },
];

export const rotuloDaSituacao = (s: SituacaoDaComissao) => SITUACOES_DA_COMISSAO.find(x => x.valor === s)?.rotulo ?? s;

export interface Comissao {
  id: string;
  /** de quem é (usuarios/{uid}) */
  uid: string;
  nome: string;
  /** o mês em que entra para pagamento, AAAA-MM */
  competencia: string;
  /** o dia da venda/serviço, AAAA-MM-DD */
  data: string;
  /** o cliente ou a empresa (texto livre) */
  cliente: string;
  descricao: string;
  valor: number;
  situacao: SituacaoDaComissao;
  criadoEm: string;
  /** a decisão do Financeiro (aprovar, recusar, pagar): quem, quando e o motivo da recusa */
  decididoPor?: string;
  decididoEm?: string;
  motivo?: string;
  pagoEm?: string;
  /** o cliente do cadastro (o código do ERP); null/ausente = cliente avulso ou comissão de antes (12/11/2026) */
  clienteCodigo?: number | null;
  /** o porte do cliente avulso */
  porte?: Porte | null;
  /** o serviço comissionado, quanto o cliente pagou por ele e a % do Financeiro naquele dia (valor = valorServico × %) */
  servico?: string;
  valorServico?: number;
  percentual?: number;
  /**
   * A comissão escondida (16/11/2026): a de quem tem uma % própria, que nenhuma tela lê. Vai sem o valor e sem a %; o robô da
   * nuvem calcula o valor e tira o valor do serviço (calculo 'fila' → 'feito', ou 'erro'). A pessoa não vê o valor; o
   * Financeiro vê o valor, sem o do serviço.
   */
  oculta?: boolean;
  calculo?: CalculoDaComissao;
}

export type CalculoDaComissao = 'fila' | 'feito' | 'erro';

/** O porte do cliente avulso (Vitor, 12/11/2026). */
// a pessoa física também (Vitor, 19/11/2026: "Em porte, coloca o tipo, pessoa fisica")
export type Porte = 'MEI' | 'ME' | 'EPP' | 'Demais' | 'Pessoa física';
export const PORTES: readonly Porte[] = ['Pessoa física', 'MEI', 'ME', 'EPP', 'Demais'];

/**
 * O que a pessoa registra: o cliente (do cadastro, ou avulso, com o porte se souber), o serviço comissionado e quanto o cliente pagou
 * por ele; a comissão sai sozinha pela % que o Financeiro definiu para o serviço (Vitor, 12/11/2026: "Sim, sobre o valor do
 * serviço"). A descrição gravada é o nome do serviço.
 */
export interface ComissaoParaSalvar {
  competencia: string;
  data: string;
  cliente: string;
  clienteCodigo: number | null;
  porte: Porte | null;
  servico: string;
  valorServico: number;
  percentual: number;
  /** a escondida: vai sem a % (percentual 0) e o robô calcula */
  oculta?: boolean;
  /** quantos do serviço (Vitor, 23/11/2026: "Adiciona quantidade tambem, que as vezes tem"): o valorServico é o total; 1 = sem */
  quantidade?: number;
}

/** A maior quantidade de um serviço numa comissão. */
export const QUANTIDADE_MAXIMA = 999;

/**
 * A descrição gravada: o nome do serviço e, com mais de um, a quantidade ("Emissão de GTA × 3"). A quantidade vai no texto, que a
 * regra do banco já aceita, sem um campo novo; o valorServico gravado é o total.
 */
export const descricaoDaComissao = (c: { servico: string; quantidade?: number }) =>
  c.servico + ((c.quantidade ?? 1) > 1 ? ' × ' + c.quantidade : '');

/** A quantidade lida da descrição ("Emissão de GTA × 3" → 3); sem ela, 1. */
export function quantidadeDaComissao(c: Pick<Comissao, 'descricao' | 'servico'>): number {
  const m = /\s×\s(\d{1,3})$/.exec(c.descricao || '');
  return m && (!c.servico || c.descricao.startsWith(c.servico)) ? Math.max(1, Number(m[1])) : 1;
}

// ── serviços comissionados ──────────────────────────────────────────────────

/**
 * Um serviço que dá comissão e a % dela, que o Financeiro define. O valor do serviço (23/11/2026: "O valor que nao foi inputado no
 * financeiro, o usuario coloca manual, mas deixa configurado no financeiro"): com ele, a pessoa só escolhe a quantidade; sem ele
 * (0 ou ausente), digita quanto o cliente pagou.
 */
export interface ServicoComissionado { id: string; nome: string; percentual: number; valor?: number }

/** O valor de uma unidade do serviço que o Financeiro definiu (0 = não definiu: a pessoa digita). */
export const valorDoServico = (servicos: readonly ServicoComissionado[], servico: string): number => servicos.find(s => s.nome === servico)?.valor ?? 0;

/** Os serviços com que a lista começa (Vitor, 12/11/2026); o Financeiro acrescenta outros e define a % de cada um. */
export const SERVICOS_PADRAO: readonly string[] = [
  'Emissão de NFE', 'Emissão de NFSE', 'NF de Carvão', 'Emissão de GTA', 'Contrato de Locação', 'Contrato de Compra e Venda',
  'Serviços de Licitação', 'Abertura de MEI', 'Alteração de MEI', 'Declaração de MEI',
];

const idDoServico = (nome: string) => semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'servico';

/** A lista padrão, ainda sem a % (o Financeiro define). */
export const servicosPadrao = (): ServicoComissionado[] => SERVICOS_PADRAO.map(nome => ({ id: idDoServico(nome), nome, percentual: 0 }));

/** Um serviço novo, com um id que não repete os da lista. */
export function novoServico(lista: readonly ServicoComissionado[], nome: string): ServicoComissionado {
  const base = idDoServico(nome);
  let id = base;
  for (let i = 2; lista.some(s => s.id === id); i++) id = base + '-' + i;
  return { id, nome: nome.trim(), percentual: 0 };
}

/** O que está errado na lista de serviços (lista vazia = pode gravar). */
export function conferirServicos(lista: readonly ServicoComissionado[]): string[] {
  const erros: string[] = [];
  if (lista.some(s => !s.nome.trim())) erros.push('Todo serviço precisa de um nome.');
  if (lista.some(s => s.nome.length > 80)) erros.push('O nome do serviço está grande demais.');
  if (lista.some(s => !(s.percentual >= 0 && s.percentual <= 100))) erros.push('A % fica entre 0 e 100.');
  if (lista.some(s => s.valor != null && !(s.valor >= 0 && s.valor < 10_000_000))) erros.push('Confira o valor do serviço.');
  const nomes = lista.map(s => semAcento(s.nome));
  if (new Set(nomes).size !== nomes.length) erros.push('Há serviço repetido.');
  if (lista.length > 100) erros.push('São serviços demais (até 100).');
  return erros;
}

/** A % do serviço (0 = ainda sem %). A % própria de uma pessoa não passa por aqui: é a da comissão escondida (16/11/2026). */
export const percentualDoServico = (servicos: readonly ServicoComissionado[], servico: string): number => servicos.find(s => s.nome === servico)?.percentual ?? 0;

/** A escondida que o robô ainda não calculou (ou não conseguiu): sem valor, o Financeiro não aprova. */
export const esperandoCalculo = (c: Comissao) => !!c.oculta && c.calculo !== 'feito';

/** As que mostram o valor para a própria pessoa: as escondidas não (nem no total, senão a conta mostra a %). */
export const comValorParaAPessoa = (lista: readonly Comissao[]) => lista.filter(c => !c.oculta);

/** A comissão: o valor do serviço × a % (em centavos). */
export const valorDaComissao = (valorServico: number, percentual: number) => Math.round(valorServico * percentual) / 100;

/**
 * O que não bate numa comissão a pagar (auditoria de segurança, 24/11/2026): a regra do banco só confere a faixa de cada
 * campo, e a tela calcula o valor; quem grava pelo console manda 100% ou um valor qualquer. Sem a aprovação do Financeiro
 * (19/11/2026), a registrada já é a pagar: a lista do Financeiro mostra estes avisos antes do Marcar como pago.
 * A escondida (o robô calcula) e a já decidida (paga, recusada) não entram. A % diferente da tabela pode ser a do Diretor:
 * é aviso, não bloqueio.
 */
export function avisosDaComissao(c: Comissao, servicos: readonly ServicoComissionado[]): string[] {
  if (c.oculta || c.situacao === 'paga' || c.situacao === 'recusada') return [];
  const avisos: string[] = [];
  const servico = c.servico ?? '';
  if (c.valorServico != null && c.percentual != null && Math.abs(c.valor - valorDaComissao(c.valorServico, c.percentual)) > 0.01) {
    avisos.push('O valor não é o do serviço × a %.');
  }
  const pctDaTabela = percentualDoServico(servicos, servico);
  if (servico && c.percentual != null && pctDaTabela > 0 && Math.abs(c.percentual - pctDaTabela) > 0.001) {
    avisos.push('A % (' + c.percentual + '%) não é a da tabela (' + pctDaTabela + '%).');
  }
  const unidade = valorDoServico(servicos, servico);
  if (unidade > 0 && c.valorServico != null && Math.abs(c.valorServico - unidade * quantidadeDaComissao(c)) > 0.01) {
    avisos.push('O valor do serviço não é o definido pelo Financeiro.');
  }
  if (servico && servicos.length && !servicos.some(s => s.nome === servico)) avisos.push('O serviço não está na tabela.');
  return avisos;
}

/** O mês em que a comissão registrada pela pessoa entra para pagamento: sempre o seguinte ao atual (Vitor, 12/11/2026). */
export const mesDoPagamento = (hoje: Date) => competenciaDe(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1));

const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** O que está errado na comissão (lista vazia = pode salvar). */
export function conferirComissao(c: ComissaoParaSalvar): string[] {
  const erros: string[] = [];
  if (!COMPETENCIA.test(c.competencia)) erros.push('Escolha o mês do pagamento.');
  if (!DATA.test(c.data)) erros.push('Informe a data.');
  if (!c.cliente.trim()) erros.push(c.clienteCodigo == null ? 'Escreva o nome do cliente avulso.' : 'Escolha o cliente.');
  // o porte do avulso é opcional (08/12/2026, o dono: "resolve o bug de nao conseguir gravar"): sem ele, a comissão não gravava
  if (!c.servico.trim()) erros.push('Escolha o serviço.');
  else if (!c.oculta && !(c.percentual > 0)) erros.push('O Financeiro ainda não definiu a % de ' + c.servico + '.');
  if (!(c.valorServico > 0)) erros.push('Informe quanto o cliente pagou pelo serviço.');
  if (c.valorServico >= 10_000_000) erros.push('Confira o valor do serviço.');
  else if (!c.oculta && c.valorServico > 0 && c.percentual > 0 && !(valorDaComissao(c.valorServico, c.percentual) > 0)) erros.push('A comissão deu zero: confira o valor.');
  if (c.cliente.length > 150 || c.servico.length > 80) erros.push('O texto está grande demais.');
  if (c.quantidade != null && !(Number.isInteger(c.quantidade) && c.quantidade >= 1 && c.quantidade <= QUANTIDADE_MAXIMA)) erros.push('A quantidade vai de 1 a ' + QUANTIDADE_MAXIMA + '.');
  return erros;
}

/** A pessoa só mexe na comissão enquanto ela está lançada (depois de aprovada, só o Financeiro). */
export const podeEditar = (c: Comissao) => c.situacao === 'lancada';

/**
 * A pessoa muda ou apaga a dela só antes de virar o mês (Vitor, 19/11/2026: "Virou o mes, a comissao e bloqueada, e lancada somente no
 * proximo, retroativo so vale se o financeiro lancar"): lançada e com o mês do pagamento ainda à frente do mês de hoje.
 */
export const pessoaPodeMexer = (c: Comissao, hoje: Date) => podeEditar(c) && c.competencia > competenciaDe(hoje);

/** A data da comissão que a pessoa registra: do mês de hoje (a de mês que já virou, só o Financeiro lança); '' = vale */
export function conferirDataDaPessoa(dataIso: string, hoje: Date): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(dataIso) && dataIso.slice(0, 7) < competenciaDe(hoje)
    ? 'A comissão de um mês que já virou só o Financeiro lança. Use uma data deste mês.' : '';
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const soma = (xs: readonly number[]) => r2(xs.reduce((s, x) => s + x, 0));

export interface TotaisDasComissoes { lancadas: number; aprovadas: number; pagas: number; recusadas: number; total: number; quantas: number }

export function totaisDasComissoes(lista: readonly Comissao[]): TotaisDasComissoes {
  const de = (s: SituacaoDaComissao) => soma(lista.filter(c => c.situacao === s).map(c => c.valor));
  const lancadas = de('lancada'), aprovadas = de('aprovada'), pagas = de('paga'), recusadas = de('recusada');
  return { lancadas, aprovadas, pagas, recusadas, total: r2(lancadas + aprovadas + pagas), quantas: lista.filter(c => c.situacao !== 'recusada').length };
}

/** Para o Financeiro pagar: por pessoa, no mês, o que está aprovado (a pagar), o que falta revisar e o que já foi pago. */
export interface ResumoParaPagar { uid: string; nome: string; aRevisar: number; aPagar: number; pagas: number; quantas: number; ids: { aprovadas: string[]; lancadas: string[] } }

export function resumoParaPagar(lista: readonly Comissao[]): ResumoParaPagar[] {
  const porPessoa = new Map<string, Comissao[]>();
  for (const c of lista) porPessoa.set(c.uid, [...(porPessoa.get(c.uid) || []), c]);
  return [...porPessoa.entries()].map(([uid, cs]) => {
    const t = totaisDasComissoes(cs);
    return {
      uid, nome: cs[0].nome, aRevisar: t.lancadas, aPagar: t.aprovadas, pagas: t.pagas, quantas: t.quantas,
      // a escondida ainda sem o valor fica fora do Aprovar tudo
      ids: { aprovadas: cs.filter(c => c.situacao === 'aprovada').map(c => c.id), lancadas: cs.filter(c => c.situacao === 'lancada' && !esperandoCalculo(c)).map(c => c.id) },
    };
  }).sort((a, b) => b.aPagar - a.aPagar || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ── finanças pessoais ───────────────────────────────────────────────────────

export type TipoDeLancamento = 'entrada' | 'saida';

export interface Lancamento {
  id: string;
  tipo: TipoDeLancamento;
  /** AAAA-MM-DD */
  data: string;
  descricao: string;
  categoria: string;
  valor: number;
}
export type LancamentoParaSalvar = Omit<Lancamento, 'id'>;

export const CATEGORIAS: Record<TipoDeLancamento, readonly string[]> = {
  entrada: ['Salário', 'Comissão', 'Extra', 'Outros'],
  saida: ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Contas', 'Cartão', 'Outros'],
};

export function conferirLancamento(l: LancamentoParaSalvar): string[] {
  const erros: string[] = [];
  if (!DATA.test(l.data)) erros.push('Informe a data.');
  if (!l.descricao.trim()) erros.push('Descreva o lançamento.');
  if (!(l.valor > 0)) erros.push('O valor precisa ser maior que zero.');
  if (l.valor >= 10_000_000) erros.push('Confira o valor.');
  if (l.descricao.length > 200 || l.categoria.length > 40) erros.push('O texto está grande demais.');
  return erros;
}

export interface ResumoDasFinancas { entradas: number; saidas: number; saldo: number; porCategoria: { categoria: string; valor: number; parte: number }[] }

/** O mês (AAAA-MM) das finanças: entradas, saídas, o saldo e onde o dinheiro foi (as saídas por categoria, maior primeiro). */
export function resumoDasFinancas(lista: readonly Lancamento[], competencia: string): ResumoDasFinancas {
  const doMes = lista.filter(l => l.data.slice(0, 7) === competencia);
  const entradas = soma(doMes.filter(l => l.tipo === 'entrada').map(l => l.valor));
  const saidas = soma(doMes.filter(l => l.tipo === 'saida').map(l => l.valor));
  const cats = new Map<string, number>();
  for (const l of doMes) if (l.tipo === 'saida') cats.set(l.categoria || 'Outros', r2((cats.get(l.categoria || 'Outros') || 0) + l.valor));
  const porCategoria = [...cats.entries()].map(([categoria, valor]) => ({ categoria, valor, parte: saidas ? valor / saidas : 0 })).sort((a, b) => b.valor - a.valor);
  return { entradas, saidas, saldo: r2(entradas - saidas), porCategoria };
}

// ── holerites e comprovantes ────────────────────────────────────────────────

export type TipoDeDocumento = 'holerite' | 'comprovante';

export interface DocumentoDaCarteira {
  id: string;
  /** de quem é */
  uid: string;
  nome: string;
  tipo: TipoDeDocumento;
  /** o mês a que se refere, AAAA-MM */
  competencia: string;
  /** o valor líquido (holerite) ou pago (comprovante), quando o Financeiro informa */
  valor: number | null;
  arquivo: string;
  tamanho: number;
  partes: number;
  enviadoEm: string;
  enviadoPor: string;
  /** quando a pessoa imprimiu e tirou da tela dela (Fernando, 17/12/2026: "apagar a informação do contracheque quando imprimir");
   *  o Financeiro continua vendo o arquivo, o valor e a baixa */
  impressoEm?: string;
}

/** Os documentos que aparecem na Carteira da pessoa: sem os que ela já imprimiu e tirou da tela. */
export const naTelaDaPessoa = <T extends Pick<DocumentoDaCarteira, 'impressoEm'>>(docs: readonly T[]): T[] => docs.filter(d => !d.impressoEm);

export const rotuloDoDocumento = (t: TipoDeDocumento) => (t === 'holerite' ? 'Holerite' : 'Comprovante de pagamento');

/** Até quanto o arquivo do holerite ou do comprovante pode ter (sobe em pedaços pelo banco, como os anexos das contas). */
export const LIMITE_DO_DOCUMENTO = 10 * 1024 * 1024;

/** O salário do mês: o valor do holerite daquele mês (o mais novo, se tiver dois); null = não informado. */
export function salarioDoMes(docs: readonly DocumentoDaCarteira[], competencia: string): number | null {
  const h = docs.filter(d => d.tipo === 'holerite' && d.competencia === competencia && d.valor != null).sort((a, b) => b.enviadoEm.localeCompare(a.enviadoEm))[0];
  return h ? h.valor : null;
}

// ── meses ───────────────────────────────────────────────────────────────────

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export const competenciaDe = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');

/** "novembro de 2026" */
export function mesPorExtenso(c: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(c);
  return m ? MESES[Number(m[2]) - 1] + ' de ' + m[1] : c;
}

/** Os últimos n meses, do atual para trás (para os seletores e o histórico). */
export function ultimosMeses(hoje: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => competenciaDe(new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)));
}

/** O histórico dos meses para o gráfico do painel: o salário, as comissões (sem as recusadas) e o saldo das finanças. */
export function historico(meses: readonly string[], comissoes: readonly Comissao[], lancamentos: readonly Lancamento[], docs: readonly DocumentoDaCarteira[]) {
  return [...meses].reverse().map(c => ({
    competencia: c,
    salario: salarioDoMes(docs, c) ?? 0,
    comissoes: totaisDasComissoes(comissoes.filter(x => x.competencia === c)).total,
    saldo: resumoDasFinancas(lancamentos, c).saldo,
  }));
}

// ── o que o Financeiro pagou à pessoa (as contas a pagar ligadas a ela) ─────

export interface PagamentoNaCarteira {
  /** o id da conta a pagar */
  id: string;
  tipo: TipoDoVinculo;
  rotulo: string;
  /** o mês do vencimento, AAAA-MM */
  competencia: string;
  vencimento: string;
  valor: number;
  pago: boolean;
  pagoEm: string | null;
  valorPago: number | null;
  /** os comprovantes anexados na conta (o boleto não aparece para a pessoa) */
  comprovantes: { id: string; nome: string; tamanho: number }[];
  /** paga pelo Caixa do Financeiro (a saída lançada no Caixa; 17/12/2026): é a baixa do salário, sem precisar de comprovante */
  peloCaixa: boolean;
}

/** As contas ligadas à pessoa, do vencimento mais novo para o mais velho. */
export function pagamentosDaCarteira(contas: readonly ContaAPagar[], uid: string): PagamentoNaCarteira[] {
  return contas.filter(c => c.funcionario?.uid === uid).map(c => ({
    id: c.id, tipo: c.funcionario!.tipo, rotulo: rotuloDoVinculo(c.funcionario!.tipo) + (c.documento ? ' · ' + c.documento : ''),
    competencia: c.vencimento.slice(0, 7), vencimento: c.vencimento, valor: c.valor,
    pago: !!c.pagamento, pagoEm: c.pagamento?.data ?? null, valorPago: c.pagamento?.valorPago ?? null,
    comprovantes: c.anexos.filter(a => a.tipo === 'comprovante').map(a => ({ id: a.id, nome: a.nome, tamanho: a.tamanho })),
    peloCaixa: !!c.pagamento?.lancamentoId,
  })).sort((a, b) => b.vencimento.localeCompare(a.vencimento));
}

/** O que o escritório pagou à pessoa no mês (o pago, pelo valor pago) e o que ainda está para pagar. */
export function recebidoNoMes(pags: readonly PagamentoNaCarteira[], competencia: string): { recebido: number; aReceber: number } {
  const doMes = pags.filter(p => (p.pagoEm ?? p.vencimento).slice(0, 7) === competencia);
  return {
    recebido: soma(doMes.filter(p => p.pago).map(p => p.valorPago ?? p.valor)),
    aReceber: soma(doMes.filter(p => !p.pago).map(p => p.valor)),
  };
}

// ── a baixa do holerite (17/12/2026) ────────────────────────────────────────

export interface BaixaDoSalario {
  pago: boolean;
  /** o que deu a baixa: o comprovante (da Carteira ou da conta do salário) ou o pagamento pelo Caixa */
  como: 'comprovante' | 'caixa' | null;
  /** AAAA-MM-DD, quando se sabe */
  pagoEm: string | null;
  /** o comprovante que a pessoa abre: o documento da Carteira ou o anexo da conta do salário */
  doc: DocumentoDaCarteira | null;
  anexo: { contaId: string; id: string; nome: string } | null;
  /** as contas de salário que são a baixa (na tela, ficam dentro da linha do holerite) */
  contas: string[];
}

/**
 * O holerite entra a receber (Vitor, 17/12/2026: "holerite entra a receber e vc paga com o comprovante") e a baixa é o comprovante
 * de pagamento do mês (o que o Financeiro sobe na Carteira, ou o anexado na conta do salário) ou a conta do salário paga pelo Caixa
 * ("ele marca como pago no caixa"). docsDoMes: os documentos do mês da pessoa; pagsDoMes: as contas dela que vencem ou foram pagas no mês.
 */
export function baixaDoSalario(docsDoMes: readonly DocumentoDaCarteira[], pagsDoMes: readonly PagamentoNaCarteira[]): BaixaDoSalario {
  const salarios = pagsDoMes.filter(p => p.tipo === 'salario');
  const contas = salarios.map(p => p.id);
  const doc = docsDoMes.filter(d => d.tipo === 'comprovante').sort((a, b) => a.enviadoEm.localeCompare(b.enviadoEm))[0] ?? null;
  const comAnexo = salarios.find(p => p.comprovantes.length > 0) ?? null;
  const anexo = comAnexo ? { contaId: comAnexo.id, id: comAnexo.comprovantes[0].id, nome: comAnexo.comprovantes[0].nome } : null;
  if (doc) return { pago: true, como: 'comprovante', pagoEm: diaEmBrasilia(doc.enviadoEm) || null, doc, anexo, contas };
  const caixa = salarios.find(p => p.pago && p.peloCaixa);
  if (caixa) return { pago: true, como: 'caixa', pagoEm: caixa.pagoEm, doc: null, anexo, contas };
  if (comAnexo && comAnexo.pago) return { pago: true, como: 'comprovante', pagoEm: comAnexo.pagoEm, doc: null, anexo, contas };
  return { pago: false, como: null, pagoEm: null, doc: null, anexo, contas };
}

// ── os salários já pagos no Caixa do Financeiro (17/12/2026) ────────────────

/** A conta do plano dos salários: a de despesa, que recebe lançamento, com "salário" no nome (a "Salários" primeiro). */
export function contaDosSalarios(plano: readonly ContaDoPlano[]): ContaDoPlano | null {
  const boas = plano.filter(c => c.ativo && c.movimentavel && c.tipo === 'DESPESA' && /sal[aá]rio/i.test(c.descricao) && !/13|f[eé]rias|pro.?labore|fgts|inss/i.test(c.descricao));
  return boas.sort((a, b) => a.descricao.length - b.descricao.length || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))[0] ?? null;
}

const mesBarraAno = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
/** "PAG SALÁRIO FULANO 11/2026": a saída do salário no Caixa */
export const descricaoDoSalario = (nome: string, competencia: string) => ['PAG SALÁRIO', (nome || 'FUNCIONÁRIO').trim().toUpperCase(), competencia ? mesBarraAno(competencia) : ''].filter(Boolean).join(' ');

export interface SalarioParaOCaixa {
  /** o id fixo da saída no Caixa (o mesmo salário não entra duas vezes): salario-conta-<id> ou salario-doc-<id do comprovante> */
  id: string;
  uid: string;
  nome: string;
  /** o mês do salário, AAAA-MM */
  competencia: string;
  /** o dia que sai do Caixa, AAAA-MM-DD (o do pagamento; sem ele, o dia em que o comprovante subiu) */
  data: string;
  valor: number;
  /** a conta do salário paga, sem a saída no Caixa (ganha o lancamentoId) */
  contaId?: string;
  /** a conta contábil da conta a pagar (vazia: a dos salários) */
  conta?: string;
  /** de onde veio, para a observação no Caixa */
  origem: string;
  /** um lançamento do Caixa que pode já ser este (saída do mesmo valor no mesmo mês): fica desmarcado */
  parecido: LancamentoDeCaixa | null;
  /** por que parece ser o mesmo salário de outro item (fica desmarcado) */
  motivo?: string;
}

const mesmoValor = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100);

/**
 * Os salários que já foram pagos e ainda não estão no Caixa (Vitor, 17/12/2026: "vc mesmo cria o lançamento replicando os salários
 * pagos com o caixa"): as contas de salário pagas sem a saída no Caixa e, de quem não tem conta de salário no mês, cada comprovante
 * de pagamento que o Financeiro subiu na Carteira (o valor do comprovante; sem ele, o do holerite do mês). O que já tem a saída (pelo
 * id fixo) fica de fora; a saída parecida (o mesmo valor no mesmo mês) vem junto, para conferir.
 */
export function salariosParaOCaixa(contas: readonly ContaAPagar[], docs: readonly DocumentoDaCarteira[], caixa: readonly LancamentoDeCaixa[]): SalarioParaOCaixa[] {
  const noCaixa = new Set(caixa.map(l => l.id));
  const itens: SalarioParaOCaixa[] = [];
  const salarios = contas.filter(c => c.funcionario?.tipo === 'salario');
  for (const c of salarios) {
    const p = c.pagamento;
    if (!p || p.lancamentoId || !(p.valorPago > 0)) continue;
    const id = 'salario-conta-' + c.id;
    if (noCaixa.has(id)) continue;
    itens.push({ id, uid: c.funcionario!.uid, nome: c.funcionario!.nome, competencia: c.vencimento.slice(0, 7), data: p.data, valor: p.valorPago, contaId: c.id, conta: c.conta, origem: 'Contas a pagar, ID ' + c.numero, parecido: null });
  }
  // quem tem conta de salário no mês (vencendo ou paga nele) fica pela conta
  const temConta = (uid: string, competencia: string) => salarios.some(c => c.funcionario!.uid === uid && (c.vencimento.startsWith(competencia) || (c.pagamento?.data || '').startsWith(competencia)));
  for (const d of docs.filter(x => x.tipo === 'comprovante').sort((a, b) => a.enviadoEm.localeCompare(b.enviadoEm))) {
    if (temConta(d.uid, d.competencia)) continue;
    const id = 'salario-doc-' + d.id;
    if (noCaixa.has(id)) continue;
    const holerites = docs.filter(x => x.tipo === 'holerite' && x.uid === d.uid && x.competencia === d.competencia && x.valor != null);
    const comprovantes = docs.filter(x => x.tipo === 'comprovante' && x.uid === d.uid && x.competencia === d.competencia);
    const valor = d.valor ?? (holerites.length === 1 && comprovantes.length === 1 ? holerites[0].valor : null);
    if (!valor || !(valor > 0)) continue;
    // o salário do mês pago no começo do mês seguinte (28/12/2026): a conta daquele mês, do mesmo valor, é o mesmo dinheiro
    const [ano, mes] = d.competencia.split('-').map(Number);
    const seguinte = mes === 12 ? (ano + 1) + '-01' : ano + '-' + String(mes + 1).padStart(2, '0');
    const daConta = salarios.find(c => c.funcionario!.uid === d.uid && c.pagamento && mesmoValor(c.pagamento.valorPago, valor) && (c.vencimento.startsWith(seguinte) || c.pagamento.data.startsWith(seguinte)));
    const motivo = daConta ? 'Parece ser o da conta a pagar ID ' + daConta.numero + ', paga no mês seguinte' : '';
    itens.push({ id, uid: d.uid, nome: d.nome, competencia: d.competencia, data: diaEmBrasilia(d.enviadoEm), valor, origem: 'Ihul!, comprovante ' + d.arquivo, parecido: null, ...(motivo ? { motivo } : {}) });
  }
  // a saída parecida (o mesmo valor no mesmo mês), uma para cada: primeiro a que tem o nome da pessoa, depois qualquer uma
  const usados = new Set<string>();
  const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const candidatas = (x: SalarioParaOCaixa) => caixa.filter(l => l.tipo === 'S' && !usados.has(l.id) && l.data.slice(0, 7) === x.data.slice(0, 7) && mesmoValor(l.valor, x.valor));
  for (const comNome of [true, false]) {
    for (const x of itens) {
      if (x.parecido) continue;
      const primeiro = semAcento(x.nome.trim().split(/\s+/)[0] || '');
      const l = candidatas(x).find(c => !comNome || (!!primeiro && semAcento(c.descricao).includes(primeiro)));
      if (l) { x.parecido = l; usados.add(l.id); }
    }
  }
  return itens.sort((a, b) => a.competencia.localeCompare(b.competencia) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// os Insumos (12/11/2026): impressões, pastas, envelopes e caixas de cada pessoa, por cliente
export * from './insumos';
export { lerHolerite, pessoaDoHolerite, type HoleriteLido, type PessoaParaHolerite } from './holerites';
