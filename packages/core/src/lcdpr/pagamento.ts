// O pagamento de cada nota do LCDPR (07/12/2026: "o cliente nao envia extrato bancario, mais ele manda escrito nas notas
// fiscais qual a data e banco que fez o pagamento"). O livro caixa vale pela data em que pagou: com a nota de papel na mão,
// a pessoa bipa o código de barras (ou digita o número), o nads acha a nota puxada do SIEG e ela diz o dia e o banco. O
// lançamento fica com a data do pagamento (a da nota fica guardada em `emissao`) e vai para o mês em que foi pago. Puro:
// quem grava os dois meses de uma vez é o repositório (dados/lcdpr.firestore.ts).
import { limparDocumento } from '../formatos';
import { soDigitos } from './classificar';
import { baseDoMes, chaveDoLancamento, contasDePagamento, marcaDaConta, proximoIdDoMes, type MesDoLcdpr } from './mes';
import { dataBr, dataDaCelula, numeroDoDocumento } from './relatorios';
import type { ConfigLcdpr, Lancamento } from './tipos';

// ---------- a chave do código de barras ----------

/** A chave de 44 posições (o CNPJ de quem emitiu pode ter letras) com o dígito verificador certo? */
export function chaveValida(chave: string): boolean {
  if (!/^\d{6}[0-9A-Z]{12}\d{26}$/.test(chave)) return false;
  let soma = 0;
  for (let i = 0; i < 43; i++) soma += (chave.charCodeAt(42 - i) - 48) * (2 + (i % 8));
  const resto = soma % 11;
  return (resto < 2 ? 0 : 11 - resto) === Number(chave[43]);
}

/** A chave da nota no que foi lido ou digitado: o código de barras da DANFE, o QR da NFC-e (o link) ou os 44 números; '' sem. */
export function chaveDaNota(lido: string): string {
  const t = String(lido || '').toUpperCase();
  for (const m of t.matchAll(/(?<![0-9A-Z])\d{6}[0-9A-Z]{12}\d{26}(?![0-9A-Z])/g)) if (chaveValida(m[0])) return m[0];
  // digitada ou colada em grupos de quatro
  const junto = t.replace(/[\s.-]/g, '');
  return chaveValida(junto) ? junto : '';
}

/** O que a chave diz: o mês da emissão, o CNPJ de quem emitiu e o número como o LCDPR escreve ("6490", "6490/4"). */
export function partesDaChave(chave: string): { mes: string; cnpj: string; documento: string; numero: string; cte: boolean } {
  const numero = String(Number(chave.slice(25, 34)));
  return { mes: '20' + chave.slice(2, 4) + '-' + chave.slice(4, 6), cnpj: chave.slice(6, 20), documento: numeroDoDocumento(numero, String(Number(chave.slice(22, 25)))), numero, cte: ['57', '67'].includes(chave.slice(20, 22)) };
}

/** O lançamento da chave: pela chave guardada; o que veio dos relatórios (sem a chave), pelo CNPJ e o número. */
export function lancamentoDaChave(chave: string, lancs: readonly Lancamento[]): Lancamento | null {
  const direto = lancs.find(l => l.chave === chave);
  if (direto) return direto;
  const p = partesDaChave(chave);
  return lancs.find(l => !l.chave && l.origem === (p.cte ? 'CTe' : 'NF') && limparDocumento(l.cnpj) === p.cnpj && l.documento === p.documento) || null;
}

/** Os lançamentos com este número de nota (sem a série e os zeros da frente). */
export function lancamentosDoNumero(digitado: string, lancs: readonly Lancamento[]): Lancamento[] {
  const numero = (t: string) => soDigitos(String(t || '').split('/')[0]).replace(/^0+/, '');
  const n = numero(digitado);
  return n ? lancs.filter(l => numero(l.documento) === n) : [];
}

// ---------- a data ----------

/** A data da nota: a da emissão, guardada quando o pagamento foi marcado; antes disso, a do lançamento. */
export const dataDaNota = (l: Pick<Lancamento, 'data' | 'emissao'>): string => l.emissao || l.data;

/** O mês em que a nota foi puxada do SIEG (o da emissão, mesmo depois de ir para o mês do pagamento). */
export const mesDaNotaDoLancamento = (l: Pick<Lancamento, 'emissao'>, mesDele: string): string => (l.emissao ? l.emissao.slice(0, 7) : mesDele);

/**
 * A data do pagamento digitada (aaaa-mm-dd; '' quando não é data ou ainda não chegou). Aceita o dia e o mês ("0512",
 * "5/12"), com o ano ("051226", "05/12/2026"). Sem o ano, vale o primeiro depois da nota que já passou; se não houver, o
 * pagamento adiantado (até 90 dias antes da nota). Nunca cai num ano distante: o dia que ainda não chegou fica sem data.
 */
export function dataDoPagamento(digitado: string, emissao: string, hoje: string): string {
  const t = String(digitado || '').trim();
  const partes = t.split(/[/.\-\s]+/).filter(Boolean);
  const n = soDigitos(t);
  const [d, m, a] = partes.length > 1 ? partes : [n.slice(0, 2), n.slice(2, 4), n.slice(4)];
  if (!d || !m || (partes.length <= 1 && ![4, 6, 8].includes(n.length))) return '';
  const em = (ano: string | number) => dataDaCelula(d + '/' + m + '/' + ano);
  const passou = (x: string) => !!x && x <= hoje;
  if (a) {
    const x = em(a.length === 2 ? '20' + a : a);
    return passou(x) ? x : '';
  }
  const base = Number((emissao || hoje).slice(0, 4));
  const anos = [base, base + 1].map(em).filter(passou);
  const diasAntes = (x: string) => (Date.parse(emissao || hoje) - Date.parse(x)) / 864e5;
  return anos.find(x => !emissao || x >= emissao) || [em(base), em(base - 1)].find(x => passou(x) && diasAntes(x) <= 90) || '';
}

// ---------- o combustível ----------

/** A conta "Combustíveis e Lubrificantes". */
const CONTA_COMBUSTIVEL = '924';
/** gasolina, diesel (e óleo combustível), etanol e biodiesel; o lubrificante (2710.19.3x) e a graxa (3403) não */
const NCM_DE_COMBUSTIVEL = /^(271012|2710192|2207|3826)/;

/** É compra de combustível? (a nota do posto só com óleo de motor ou peça, não) */
export const ehCombustivel = (l: Pick<Lancamento, 'contaDeved' | 'ncm'>): boolean =>
  l.contaDeved === CONTA_COMBUSTIVEL && String(l.ncm || '').split(/[^0-9]+/).some(n => NCM_DE_COMBUSTIVEL.test(n));

/**
 * O banco que costuma pagar a nota (07/12/2026: "unica coisa que tem base padrao e a questao do da compra de combustiveis
 * (postos) apenas combustiveis, que normalmente sao pagos pelo banco do brasil"); '' quando não há costume.
 */
export function contaDeCostume(l: Pick<Lancamento, 'contaDeved' | 'ncm'>, c: Pick<ConfigLcdpr, 'planoContas' | 'config'>): string {
  return ehCombustivel(l) ? contasDePagamento(c).find(x => marcaDaConta(x.nome) === 'banco-do-brasil')?.codigo || '' : '';
}

/** Os lançamentos novos com o banco de costume. */
export const comContaDeCostume = (lancs: readonly Lancamento[], c: Pick<ConfigLcdpr, 'planoContas' | 'config'>): Lancamento[] =>
  lancs.map(l => { const conta = contaDeCostume(l, c); return conta && conta !== l.contaCred ? { ...l, contaCred: conta } : l; });

// ---------- marcar o pagamento ----------

/** Uma nota que saiu deste mês porque foi paga em outro: o "Puxar do SIEG" não traz de volta. */
export interface NotaMovida { chave: string; para: string }

export interface PagamentoDaNota {
  /** aaaa-mm-dd */
  data: string;
  /** a conta que pagou (o Caixa ou o banco) */
  conta: string;
  /** o valor corrigido na tela (16/12/2026); sem ele, fica o da nota */
  valor?: number;
}

/** Dá para saber que é o mesmo documento? (o lançamento à mão sem número e sem CNPJ, não) */
const temIdentidade = (l: Lancamento) => !!String(l.documento || '').trim() && !!limparDocumento(l.cnpj);

/**
 * Marca o pagamento de um lançamento. No mesmo mês, só mudam a data e a conta. Em outro, ele sai de `origem` (que guarda
 * que a nota foi para lá) e entra em `destino` com um id novo. Quem muda deixa de estar "baixado"; o mês de onde a nota só
 * saiu continua como está (o resto dele já foi para a planilha). null quando o lançamento não está mais em `origem`.
 */
export function marcarPagamento(origem: MesDoLcdpr, destino: MesDoLcdpr, id: number, p: PagamentoDaNota): { origem: MesDoLcdpr; destino: MesDoLcdpr; lancamento: Lancamento } | null {
  const l = origem.lancamentos.find(x => x.id === id);
  if (!l) return null;
  const valor = p.valor != null && Number.isFinite(p.valor) && p.valor > 0 ? Math.round(p.valor * 100) / 100 : l.valor;
  const pago: Lancamento = { ...l, emissao: dataDaNota(l) || p.data, data: p.data, contaCred: p.conta, valor };
  if (origem.competencia === destino.competencia) {
    const mes = { ...origem, lancamentos: origem.lancamentos.map(x => (x.id === id ? pago : x)), baixadaEm: '', baixadaPor: '' };
    return { origem: mes, destino: mes, lancamento: pago };
  }
  const k = chaveDoLancamento(l), identidade = temIdentidade(l);
  // a mesma nota que já estava no destino (puxada de novo) dá lugar a esta
  const doDestino = destino.lancamentos.filter(x => !(identidade && temIdentidade(x) && chaveDoLancamento(x) === k));
  const novo = { ...pago, id: Math.max(proximoIdDoMes(destino.lancamentos, destino.competencia), baseDoMes(destino.competencia) + 1) };
  return {
    origem: {
      ...origem,
      lancamentos: origem.lancamentos.filter(x => x.id !== id),
      // o id pode ser usado de novo: o Desfazer da importação não pode levar o próximo
      importacoes: origem.importacoes.map(i => (i.ids.includes(id) ? { ...i, ids: i.ids.filter(x => x !== id) } : i)),
      movidos: [...(origem.movidos || []).filter(x => x.chave !== k), ...(identidade ? [{ chave: k, para: destino.competencia }] : [])],
    },
    destino: { ...destino, lancamentos: [...doDestino, novo], movidos: (destino.movidos || []).filter(x => x.chave !== k), baixadaEm: '', baixadaPor: '' },
    lancamento: novo,
  };
}

/** Para onde foi a nota da chave que saiu deste mês ('' = não saiu). */
export function mesParaOndeFoi(chave: string, mes: Pick<MesDoLcdpr, 'movidos'>): string {
  const p = partesDaChave(chave);
  const k = chaveDoLancamento({ origem: p.cte ? 'CTe' : 'NF', documento: p.documento, cnpj: p.cnpj });
  return (mes.movidos || []).find(x => x.chave === k)?.para || '';
}

/** Limpar o mês: ficam as notas de outros meses pagas neste e as parcelas (o "Puxar do SIEG" não as traria de volta; a parcela, 28/12/2026). */
export const vieramDeOutroMes = (m: Pick<MesDoLcdpr, 'competencia' | 'lancamentos'>): Lancamento[] =>
  m.lancamentos.filter(l => !!l.parcela || (!!l.emissao && l.emissao.slice(0, 7) !== m.competencia));

// ---------- a nota paga em parcelas ----------

/** Uma parcela paga: o valor, o dia (aaaa-mm-dd) e a conta que pagou. */
export interface ParcelaPaga { valor: number; data: string; conta: string }

/**
 * A nota paga em vários boletos (09/12/2026: "cada boleto com o seu PG Sicoob e o seu dia"; o livro caixa vale pelo dia
 * em que cada um foi pago): a nota sai do mês dela, que guarda que ela foi tratada (o "Puxar do SIEG" não a traz de
 * volta), e cada parcela entra no mês em que foi paga, com o valor dela, a conta e a marca "1/3" (a identidade da parcela
 * no mês). `meses`: o mês da nota e os meses dos pagamentos, já lidos do banco. Devolve os meses que mudaram (para gravar),
 * ou o problema. Com `hoje` (aaaa-mm-dd), o dia que ainda não chegou é recusado, como no pagamento único (28/12/2026).
 */
export function dividirEmParcelas(meses: readonly MesDoLcdpr[], id: number, parcelas: readonly ParcelaPaga[], hoje = ''): { meses: MesDoLcdpr[]; parcelas: Lancamento[] } | { erro: string } {
  const origem = meses.find(m => m.lancamentos.some(l => l.id === id));
  if (!origem) return { erro: 'A nota não está mais no mês. Feche e abra de novo.' };
  if (parcelas.length < 2) return { erro: 'Uma parcela só: marque o pagamento da nota.' };
  if (parcelas.some(p => !(p.valor > 0) || !p.data || !p.conta)) return { erro: 'Cada parcela precisa do valor, do dia e do banco.' };
  const futura = hoje ? parcelas.find(p => p.data > hoje) : undefined;
  if (futura) return { erro: 'O dia ' + dataBr(futura.data) + ' ainda não chegou: o livro caixa vale pelo dia em que pagou.' };
  const l = origem.lancamentos.find(x => x.id === id) as Lancamento;
  if (l.parcela) return { erro: 'Esta já é uma parcela.' };
  const k = chaveDoLancamento(l);
  const porMes = new Map(meses.map(m => [m.competencia, { ...m, lancamentos: [...m.lancamentos] }]));
  for (const p of parcelas) if (!porMes.has(p.data.slice(0, 7))) return { erro: 'O mês ' + p.data.slice(0, 7) + ' não foi lido.' };
  const mudaram = new Set<string>([origem.competencia]);
  const o = porMes.get(origem.competencia)!;
  o.lancamentos = o.lancamentos.filter(x => x.id !== id);
  o.importacoes = o.importacoes.map(i => (i.ids.includes(id) ? { ...i, ids: i.ids.filter(x => x !== id) } : i));
  if (temIdentidade(l)) o.movidos = [...(o.movidos || []).filter(x => x.chave !== k), { chave: k, para: parcelas[0].data.slice(0, 7) }];
  const n = parcelas.length;
  const novas: Lancamento[] = [];
  parcelas.forEach((p, i) => {
    const c = p.data.slice(0, 7);
    const m = porMes.get(c)!;
    const parcela = (i + 1) + '/' + n;
    const novo: Lancamento = {
      ...l, id: Math.max(proximoIdDoMes(m.lancamentos, c), baseDoMes(c) + 1), valor: Math.round(p.valor * 100) / 100, data: p.data, contaCred: p.conta,
      emissao: dataDaNota(l) || p.data, parcela, historico: (l.historico || '').trim() + ' - parcela ' + parcela,
    };
    // a mesma parcela gravada antes (dividiu de novo) dá lugar a esta
    m.lancamentos = [...m.lancamentos.filter(x => chaveDoLancamento(x) !== chaveDoLancamento(novo)), novo];
    novas.push(novo);
    mudaram.add(c);
  });
  return { meses: [...mudaram].map(c => ({ ...porMes.get(c)!, baixadaEm: '', baixadaPor: '' })), parcelas: novas };
}
