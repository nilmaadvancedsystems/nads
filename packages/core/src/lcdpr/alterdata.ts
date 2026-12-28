// O LCDPR transmitido, que o robô tira do backup do Alterdata (03/12/2026: "puxa do backup os lancamentos de anos
// anteriores"; "verifique o lcdpr que foi transmitido e resolva os problemas de leitura errada"). O robô
// (robo/lcdpr-backup.js) grava um documento por empresa e ano, lcdprEmpresas/{empresa}/alterdata/{AAAA}, com os
// lançamentos num texto JSON. Daqui saem: a leitura desse documento, os lançamentos de um mês, a conferência com o que o
// nads leu no mesmo mês (o que está igual, em outra conta, com outro valor, só num dos lados) e a conta de cada
// fornecedor (o participante do LCDPR) pelo que o escritório lançou.
import { ehCnpj, limparDocumento } from '../formatos';
import { soDigitos, umaLinha } from './classificar';
import { fornecedoresDasLinhas, type FornecedorAprendido } from './historicos';
import type { Lancamento } from './tipos';

/** Um lançamento do LCDPR do Alterdata (o razão marcado no livro). */
export interface LancamentoDoAlterdata {
  /** aaaa-mm-dd */
  data: string;
  /** a conta do LCDPR (a despesa ou a receita) e a contrapartida (o Caixa ou o banco), pelo código reduzido */
  conta: string;
  contaNome: string;
  contrapartida: string;
  contrapartidaNome: string;
  valor: number;
  historico: string;
  documento: string;
  imovel: string;
  /** 1 receita, 2 despesa, 3 investimento (o layout do LCDPR) */
  tipoLanc: string;
  tipoDoc: string;
  /** o CNPJ do participante ('' quando é pessoa física: o CPF não é gravado) */
  cnpj: string;
}

/** Um ano do LCDPR do Alterdata, como está no banco. */
export interface AnoDoAlterdata {
  ano: string;
  /** o backup de onde saiu e quando o robô leu */
  origem: string;
  geradoEm: string;
  quantos: number;
  total: number;
  lancamentos: LancamentoDoAlterdata[];
}

const txt = (v: unknown, max = 400) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

/** Um lançamento lido do JSON do robô (o que não tem data e conta fica de fora). */
function lancamentoDoAlterdata(v: unknown): LancamentoDoAlterdata | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const data = txt(o.data, 10);
  const conta = txt(o.conta, 30);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !conta) return null;
  const cnpj = limparDocumento(o.cnpj);
  return {
    data, conta, contaNome: txt(o.contaNome, 200), contrapartida: txt(o.contrapartida, 30), contrapartidaNome: txt(o.contrapartidaNome, 200),
    valor: Math.abs(num(o.valor)), historico: txt(o.historico), documento: txt(o.documento, 60), imovel: txt(o.imovel, 30),
    tipoLanc: txt(o.tipoLanc, 5), tipoDoc: txt(o.tipoDoc, 5), cnpj: ehCnpj(cnpj) ? cnpj : '',
  };
}

/** O ano lido do banco (sem documento, ou com o JSON quebrado, o ano vazio). */
export function anoDoAlterdata(d: unknown, ano = ''): AnoDoAlterdata {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  let lista: unknown;
  try { lista = JSON.parse(typeof o.json === 'string' ? o.json : '[]'); } catch { lista = []; }
  const lancamentos = (Array.isArray(lista) ? lista : []).map(lancamentoDoAlterdata).filter((l): l is LancamentoDoAlterdata => !!l);
  return { ano: txt(o.ano, 4) || ano, origem: txt(o.origem, 200), geradoEm: txt(o.geradoEm, 40), quantos: lancamentos.length, total: num(o.total), lancamentos };
}

/** Os lançamentos do Alterdata de um mês (aaaa-mm). */
export const doMesNoAlterdata = (anos: readonly AnoDoAlterdata[], mes: string): LancamentoDoAlterdata[] =>
  anos.filter(a => a.ano === mes.slice(0, 4)).flatMap(a => a.lancamentos.filter(l => l.data.slice(0, 7) === mes));

/**
 * A conta de cada fornecedor pelo LCDPR do Alterdata (o participante com CNPJ): a que ele teve em 75% das vezes ou mais
 * (2 vezes ou mais), com o modelo dos textos dele. Só as despesas (tipo 2 e 3): a receita não vem de nota de compra.
 */
export const fornecedoresDoAlterdata = (anos: readonly AnoDoAlterdata[]): FornecedorAprendido[] =>
  fornecedoresDasLinhas(anos.flatMap(a => a.lancamentos).filter(l => l.cnpj && l.tipoLanc !== '1').map(l => ({ cnpj: l.cnpj, conta: l.conta, historico: l.historico })));

// ---------- a conferência: o que o nads leu × o que foi para o LCDPR ----------

export type ResultadoDaConferencia = 'igual' | 'conta' | 'valor' | 'outroMes' | 'soNads' | 'soAlterdata';

export interface ItemDaConferencia {
  resultado: ResultadoDaConferencia;
  /** o lançamento do nads (não há em soAlterdata) */
  nads: Lancamento | null;
  /** o do Alterdata (não há em soNads) */
  alterdata: LancamentoDoAlterdata | null;
  /** o lançamento do nads é de um mês que não está aberto */
  foraDoPeriodo?: boolean;
}

export interface ConferenciaComOAlterdata {
  itens: ItemDaConferencia[];
  /** quantos de cada */
  contagem: Record<ResultadoDaConferencia, number>;
}

/** O número da nota, sem a série e sem os zeros da frente ("006490/1" → "6490"). */
export function numeroDaNota(documento: string): string {
  const antes = String(documento || '').split('/')[0];
  return soDigitos(antes).replace(/^0+/, '');
}

const mesmoValor = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * Confere os lançamentos do nads com os do Alterdata do mesmo período. Cada um do nads procura o seu, nesta ordem: o mesmo
 * fornecedor (CNPJ) e a mesma nota (o documento ou o número no histórico; quando o Alterdata não tem o CNPJ, a nota e o
 * valor); a mesma nota em outro mês; e, por fim, o mesmo fornecedor e o mesmo valor. Achado no período: "igual" quando a
 * conta e o valor batem, senão "conta" ou "valor". Em outro mês: "outroMes" (07/12/2026: o livro caixa vale pelo dia em
 * que pagou, e a nota de um mês paga no outro não é erro). Sobrou de um lado: "soNads" ou "soAlterdata".
 *   vizinhos  os dos meses em volta, fora do período: do Alterdata e do nads
 */
export function conferirComOAlterdata(nads: readonly Lancamento[], alterdata: readonly LancamentoDoAlterdata[],
  vizinhos: { alterdata?: readonly LancamentoDoAlterdata[]; nads?: readonly Lancamento[] } = {}): ConferenciaComOAlterdata {
  /** a mesma nota, com certeza: o CNPJ e o número, ou o número e o valor (o lado do Alterdata sem CNPJ) */
  const mesmaNota = (l: Lancamento) => {
    const cnpj = limparDocumento(l.cnpj), nota = numeroDaNota(l.documento);
    const noTexto = nota ? new RegExp('(?<!\\d)0*' + nota + '(?!\\d)') : null;
    return (a: LancamentoDoAlterdata) => !!noTexto && (a.cnpj ? a.cnpj === cnpj : mesmoValor(a.valor, l.valor))
      && (numeroDaNota(a.documento) === nota || noTexto.test(umaLinha(a.historico)));
  };
  const tirarDe = (lista: readonly LancamentoDoAlterdata[]) => {
    const livres = new Set(lista.keys());
    return { livres, acha: (f: (a: LancamentoDoAlterdata) => boolean) => { for (const i of livres) if (f(lista[i])) { livres.delete(i); return lista[i]; } return null; } };
  };
  const periodo = tirarDe(alterdata), emVolta = tirarDe(vizinhos.alterdata || []);
  const doPeriodo = (l: Lancamento, a: LancamentoDoAlterdata): ItemDaConferencia =>
    ({ resultado: !mesmoValor(a.valor, l.valor) ? 'valor' : String(a.conta) !== String(l.contaDeved || '') ? 'conta' : 'igual', nads: l, alterdata: a });
  // um passo de cada vez para todos: o palpite pelo valor não leva a nota certa de outro lançamento
  const achados: (ItemDaConferencia | null)[] = nads.map(l => { const a = periodo.acha(mesmaNota(l)); return a && doPeriodo(l, a); });
  nads.forEach((l, i) => {
    if (achados[i]) return;
    const a = emVolta.acha(mesmaNota(l));
    if (a) achados[i] = { resultado: 'outroMes', nads: l, alterdata: a };
  });
  nads.forEach((l, i) => {
    const cnpj = limparDocumento(l.cnpj);
    if (achados[i] || !cnpj) return;
    const a = periodo.acha(x => x.cnpj === cnpj && mesmoValor(x.valor, l.valor));
    if (a) achados[i] = doPeriodo(l, a);
  });
  const itens = nads.map((l, i): ItemDaConferencia => achados[i] || { resultado: 'soNads', nads: l, alterdata: null });
  // o que o Alterdata tem no período e o nads tem em outro mês
  for (const l of vizinhos.nads || []) {
    const a = periodo.acha(mesmaNota(l));
    if (a) itens.push({ resultado: 'outroMes', nads: l, alterdata: a, foraDoPeriodo: true });
  }
  for (const i of periodo.livres) itens.push({ resultado: 'soAlterdata', nads: null, alterdata: alterdata[i] });
  const contagem: Record<ResultadoDaConferencia, number> = { igual: 0, conta: 0, valor: 0, outroMes: 0, soNads: 0, soAlterdata: 0 };
  for (const it of itens) contagem[it.resultado]++;
  return { itens, contagem };
}
