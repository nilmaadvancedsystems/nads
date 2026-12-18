// Limpar as regras pela conferência (18/12/2026): apagar as repetidas e as de número que não se repete em lote, juntar a
// mesma expressão numa conta só e desfazer (até 30 dias, a última limpeza primeiro). Funções puras: quem grava é a tela,
// só depois do clique e da confirmação. As regras apagadas vão inteiras para um documento à parte (limpezas); o config
// só guarda o resumo da última, para a dica com o Desfazer.
import type { ConfigDoLancatudo, LimpezaDasRegras, RegraDoLancatudo, ResumoDaLimpeza, TipoDaLimpeza } from '../tipos';
import { cruzam, lancamentoDa, textosDoMes, type AvisoDaRegra, type DadosDaConferencia } from './conferenciaDasRegras';
import { contarLinhasDasRegras, ehDaAplicacaoAutomatica, expressaoLimpa, regraCasa, regraDaLinha, type EmpresaDasRegras } from './motor';

/** Por quantos dias a limpeza pode ser desfeita (o dono, 18/12/2026). */
export const DIAS_PARA_DESFAZER = 30;
/** O documento das limpezas: no máximo 20 lotes e 800 regras guardadas (há empresa com centenas de regras do Mister). */
const MAX_LOTES = 20;
const MAX_REGRAS = 800;
/** O Firestore aceita até 1 MiB por documento (em bytes UTF-8): acima disto, a limpeza não grava. */
export const LIMITE_DE_BYTES = 900_000;

/** A conferência com todas as contas bancárias da empresa (a regra geral vale em todas). */
export interface DadosDaLimpeza extends DadosDaConferencia {
  bancos: readonly string[];
  /**
   * as linhas do mês das outras contas bancárias (o Extrator da empresa já está carregado; sem o texto do comprovante): sem
   * elas, a geral não sai em lote, porque poderia mudar uma linha de outra conta
   */
  linhasDosOutros?: Readonly<Record<string, readonly { historico: string; valor: number }[]>>;
}

const propriaDe = (d: DadosDaConferencia): EmpresaDasRegras => ({ cnpj: d.cnpjDaEmpresa, razaoSocial: d.razaoDaEmpresa });
const mesmoLancamento = (a: RegraDoLancatudo | null, b: RegraDoLancatudo | null) => (!a || !b ? a === b : lancamentoDa(a) === lancamentoDa(b));

/**
 * As linhas do mês de uma conta bancária como o Registro escolhe a regra (o texto do banco e, com comprovante, o com o nome
 * dele), com as vezes de cada regra calculadas uma vez só: tirar uma regra não muda as vezes das outras.
 */
function mesDaConferencia(regras: readonly RegraDoLancatudo[], d: DadosDaConferencia) {
  const banco = d.banco || '';
  const propria = propriaDe(d);
  const textos = banco ? textosDoMes(d) : [];
  const vezes = contarLinhasDasRegras(regras, textos.map(t => ({ valor: t.valor, textos: t.comComp ? [t.base, t.comComp] : [t.base] })), banco);
  const vencedora = (rs: readonly RegraDoLancatudo[], i: number) => {
    const t = textos[i];
    return (t.comComp ? regraDaLinha(rs.filter(x => !ehDaAplicacaoAutomatica(x)), { historico: t.comComp, valor: t.valor }, banco, propria, vezes) : null)
      || regraDaLinha(rs, { historico: t.base, valor: t.valor }, banco, propria, vezes);
  };
  const casa = (r: RegraDoLancatudo, i: number) => {
    const t = textos[i];
    return regraCasa(r, { historico: t.base, valor: t.valor }, banco) || (!!t.comComp && regraCasa(r, { historico: t.comComp, valor: t.valor }, banco));
  };
  return { banco, textos, vencedora, casa };
}

/** O mês de cada conta bancária com as linhas carregadas: a aberta primeiro. */
function mesesDaEmpresa(regras: readonly RegraDoLancatudo[], d: DadosDaLimpeza) {
  const outros = Object.entries(d.linhasDosOutros || {}).filter(([b]) => b && b !== d.banco);
  return [mesDaConferencia(regras, d), ...outros.map(([banco, linhas]) => mesDaConferencia(regras, { ...d, banco, linhas }))];
}

/** A geral só sai quando dá para ver as linhas do mês de todas as contas bancárias da empresa. */
const valeConferir = (r: RegraDoLancatudo, d: DadosDaLimpeza) =>
  r.banco ? r.banco === d.banco || !!d.linhasDosOutros?.[r.banco] : d.bancos.every(b => b === d.banco || !!d.linhasDosOutros?.[b]);

/**
 * As repetidas que dá para apagar sem mudar nenhum lançamento: em cada conta bancária em que ela vale, o próprio texto dela
 * sai igual sem ela, e nenhuma linha do mês muda de lançamento. A remoção é simulada em sequência (b coberta por a e a por
 * c: as duas só saem se a segunda continuar segura sem a primeira).
 */
export function repetidasSeguras(config: Pick<ConfigDoLancatudo, 'regras'>, avisos: readonly AvisoDaRegra[], d: DadosDaLimpeza): string[] {
  const propria = propriaDe(d);
  const meses = mesesDaEmpresa(config.regras, d);
  let restantes: readonly RegraDoLancatudo[] = config.regras;
  const atuais = meses.map(m => m.textos.map((_, i) => m.vencedora(restantes, i)));
  const ids: string[] = [];
  for (const a of avisos) {
    if (a.tipo !== 'repetida') continue;
    const b = restantes.find(r => r.id === a.regras[0]);
    if (!b || ehDaAplicacaoAutomatica(b) || !valeConferir(b, d)) continue;
    const sem = restantes.filter(r => r.id !== b.id);
    // a geral vale em todas as contas bancárias: confere em cada uma, com as regras daquela conta
    const bancos = b.banco ? [b.banco] : d.bancos.length ? d.bancos : [''];
    const historico = expressaoLimpa(b.expressao).replace(/\*/g, ' ');
    const valores = b.sentido === 'entrada' ? [1] : b.sentido === 'saida' ? [-1] : [1, -1];
    const igualNosBancos = bancos.every(banco => valores.every(valor =>
      mesmoLancamento(regraDaLinha(restantes, { historico, valor }, banco, propria), regraDaLinha(sem, { historico, valor }, banco, propria))));
    if (!igualNosBancos) continue;
    // as linhas do mês: só as que ela casa podem mudar (nas outras ela nem concorre)
    const mudam = meses.map(m => {
      const r = new Map<number, RegraDoLancatudo | null>();
      for (let i = 0; i < m.textos.length; i++) if (m.casa(b, i)) r.set(i, m.vencedora(sem, i));
      return r;
    });
    if (mudam.some((r, k) => [...r].some(([i, v]) => !mesmoLancamento(atuais[k][i], v)))) continue;
    mudam.forEach((r, k) => { for (const [i, v] of r) atuais[k][i] = v; });
    ids.push(b.id);
    restantes = sem;
  }
  return ids;
}

/**
 * As de número que não se repete que não pegaram nenhuma linha do mês (o dono, 18/12/2026: só essas saem em lote), em
 * nenhuma conta bancária em que valem.
 */
export function semLinhaNoMes(config: Pick<ConfigDoLancatudo, 'regras'>, avisos: readonly AvisoDaRegra[], d: DadosDaLimpeza): string[] {
  if (!d.banco) return [];
  const meses = mesesDaEmpresa(config.regras, d);
  const ids: string[] = [];
  for (const a of avisos) {
    if (a.tipo !== 'nao-se-repete') continue;
    const r = config.regras.find(x => x.id === a.regras[0]);
    if (!r || ehDaAplicacaoAutomatica(r) || ids.includes(r.id) || !valeConferir(r, d)) continue;
    if (meses.some(m => m.textos.some((_, i) => m.casa(r, i)))) continue;
    ids.push(r.id);
  }
  return ids;
}

const idDoLote = (agora: Date) => 'l' + agora.getTime().toString(36);
export const resumoDoLote = (l: LimpezaDasRegras): ResumoDaLimpeza =>
  ({ id: l.id, em: l.em, por: l.por, texto: l.texto, quantas: l.apagadas.length + (l.alteradas?.length || 0) });

/**
 * Tira as regras que existem e devolve o lote para o Desfazer; nada a tirar = null. Em lote, a da aplicação automática nunca
 * sai; pela lixeira (manual) sai, como antes (18/12/2026: a lixeira dela parou de funcionar quando passou por aqui).
 */
export function apagarComLimpeza(config: ConfigDoLancatudo, ids: readonly string[], tipo: TipoDaLimpeza, texto: string, agora: Date, por: string):
  { config: ConfigDoLancatudo; lote: LimpezaDasRegras } | null {
  const fora = new Set(ids);
  const apagadas = config.regras.filter(r => fora.has(r.id) && (tipo === 'manual' || !ehDaAplicacaoAutomatica(r)));
  if (!apagadas.length) return null;
  const sai = new Set(apagadas.map(r => r.id));
  const lote: LimpezaDasRegras = { id: idDoLote(agora), em: agora.toISOString(), por, tipo, texto, apagadas };
  return { config: { ...config, regras: config.regras.filter(r => !sai.has(r.id)), ultimaLimpeza: resumoDoLote(lote) }, lote };
}

/**
 * Junta a mesma expressão numa conta só: as regras da conta escolhida ficam; das outras, a que uma das que ficam já cobre (o
 * mesmo tipo, o sentido e a conta bancária) sai, e a que só ela cobria passa para a conta escolhida. A geral fica como está
 * quando as que ficam e a cruzam são todas de conta bancária: ela continua valendo nos outros bancos (o dono, 18/12/2026).
 */
export function juntarRegras(config: ConfigDoLancatudo, ids: readonly string[], contaQueFica: string, agora: Date, por: string):
  { config: ConfigDoLancatudo; lote: LimpezaDasRegras; mexidas: string[] } | null {
  const doAviso = config.regras.filter(r => ids.includes(r.id) && !ehDaAplicacaoAutomatica(r));
  const ficam = doAviso.filter(r => r.conta === contaQueFica);
  if (!ficam.length) return null;
  const em = agora.toISOString();
  const apagadas: RegraDoLancatudo[] = [];
  const alteradas: { antes: RegraDoLancatudo; depois: RegraDoLancatudo }[] = [];
  for (const o of doAviso) {
    if (o.conta === contaQueFica) continue;
    // só contam as que cruzam com ela (18/12/2026: uma geral de outro sentido na escolhida trocava a conta da geral em todos os bancos)
    const cruzando = ficam.filter(k => cruzam(k, o));
    if (!cruzando.length || (!o.banco && cruzando.every(k => k.banco))) continue;
    const coberta = ficam.some(k => k.tipo === o.tipo && (k.sentido === 'ambos' || k.sentido === o.sentido) && (!k.banco || k.banco === o.banco));
    if (coberta) apagadas.push(o);
    else alteradas.push({ antes: o, depois: { ...o, conta: contaQueFica, alteradaEm: em, alteradaPor: por } });
  }
  if (!apagadas.length && !alteradas.length) return null;
  const sai = new Set(apagadas.map(r => r.id));
  const troca = new Map(alteradas.map(a => [a.antes.id, a.depois]));
  const lote: LimpezaDasRegras = {
    id: idDoLote(agora), em, por, tipo: 'juntar', texto: 'juntou "' + ficam[0].expressao.trim() + '" na ' + contaQueFica, apagadas,
    ...(alteradas.length ? { alteradas } : {}),
  };
  return {
    config: { ...config, regras: config.regras.filter(r => !sai.has(r.id)).map(r => troca.get(r.id) || r), ultimaLimpeza: resumoDoLote(lote) },
    lote, mexidas: [...sai, ...troca.keys()],
  };
}

/** A regra de hoje é a mesma gravada? Campo a campo (a ordem dos campos muda na ida e volta pelo banco). */
const CAMPOS: readonly (keyof RegraDoLancatudo)[] = ['id', 'tipo', 'expressao', 'sentido', 'conta', 'banco', 'historico', 'comHistoricoDoExtrato', 'codHistorico', 'descricao', 'criadaEm', 'por', 'alteradaEm', 'alteradaPor'];
export const mesmaRegra = (a: RegraDoLancatudo, b: RegraDoLancatudo) => CAMPOS.every(k => (a[k] ?? '') === (b[k] ?? '') || (k === 'comHistoricoDoExtrato' && !!a[k] === !!b[k]));

/**
 * Desfaz o lote: a apagada volta se ninguém recriou o mesmo id; a alterada volta se continua como ficou (mexida depois, fica).
 * `proximo` é o resumo do lote anterior (a dica passa a ele); sem, a dica sai.
 */
export function desfazerLimpeza(config: ConfigDoLancatudo, lote: LimpezaDasRegras, proximo?: ResumoDaLimpeza | null):
  { config: ConfigDoLancatudo; voltaram: number; ficaram: number } {
  let regras = [...config.regras];
  let voltaram = 0, ficaram = 0;
  for (const a of lote.alteradas || []) {
    const i = regras.findIndex(r => r.id === a.antes.id);
    if (i >= 0 && mesmaRegra(regras[i], a.depois)) { regras[i] = a.antes; voltaram++; } else ficaram++;
  }
  for (const r of lote.apagadas) {
    if (regras.some(x => x.id === r.id)) { ficaram++; continue; }
    // volta no fim da lista: só muda a vencedora no empate total (mesmo criadaEm), o que é desprezível (18/12/2026)
    regras = [...regras, r];
    voltaram++;
  }
  const novo: ConfigDoLancatudo = { ...config, regras };
  if (proximo) novo.ultimaLimpeza = proximo; else delete novo.ultimaLimpeza;
  return { config: novo, voltaram, ficaram };
}

/** Os bytes do documento como o Firestore conta (UTF-8: o acento vale 2). */
export const bytesDoDocumento = (obj: unknown) => new TextEncoder().encode(JSON.stringify(obj)).length;

/** Tira os lotes velhos (mais de 30 dias) e os que passam de 20 lotes ou 800 regras guardadas; o mais novo fica sempre. */
export function podarLimpezas(lotes: readonly LimpezaDasRegras[], agora: Date): LimpezaDasRegras[] {
  const desde = agora.getTime() - DIAS_PARA_DESFAZER * 86_400_000;
  const r: LimpezaDasRegras[] = [];
  let regras = 0;
  for (const l of lotes) {
    const t = Date.parse(l.em);
    if (!Number.isFinite(t) || t < desde) continue;
    const n = l.apagadas.length + (l.alteradas?.length || 0);
    if (r.length && (r.length >= MAX_LOTES || regras + n > MAX_REGRAS)) break;
    r.push(l);
    regras += n;
  }
  return r;
}

/**
 * A lista que vai para o documento das limpezas: o lote novo na frente, podada; acima do limite de bytes, sai o mais velho.
 * null = só o lote novo já passa do limite (a tela não grava e avisa).
 */
export function limpezasParaGravar(anteriores: readonly LimpezaDasRegras[], novo: LimpezaDasRegras, agora: Date, documento: (l: readonly LimpezaDasRegras[]) => unknown): LimpezaDasRegras[] | null {
  const lotes = podarLimpezas([novo, ...anteriores.filter(l => l.id !== novo.id)], agora);
  while (lotes.length > 1 && bytesDoDocumento(documento(lotes)) > LIMITE_DE_BYTES) lotes.pop();
  return bytesDoDocumento(documento(lotes)) > LIMITE_DE_BYTES ? null : lotes;
}

/** O lote que o Desfazer pega: o mais novo ainda no prazo (a última limpeza primeiro). */
export function loteParaDesfazer(lotes: readonly LimpezaDasRegras[], agora: Date): { lote: LimpezaDasRegras; resto: LimpezaDasRegras[] } | null {
  const valem = podarLimpezas(lotes, agora);
  return valem.length ? { lote: valem[0], resto: valem.slice(1) } : null;
}
