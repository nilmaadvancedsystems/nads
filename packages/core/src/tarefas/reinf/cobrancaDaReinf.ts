// A cobrança da REINF (Vitor, 14/12/2026: "pessoal do fiscal ta esquecendo de transmitir reinf, e o cara do dp quer cobrar
// isso"): no Painel do DP, a REINF que falta transmitir tem o Cobrar, que avisa o responsável fiscal da empresa nas
// Notificações do nads. A cobrança fica na execução do DP do mês (cobrancasReinf, uma por id), com quem cobrou e quem foi
// cobrado pelo login (uid), nunca pelo nome. A mesma REINF não se cobra duas vezes no mesmo dia. Quando o Fiscal transmite
// (a etapa dp-reinf feita), a cobrança sai da lista do fiscal e quem cobrou é avisado.
import { diasAtePrazo, prazoDaObrigacaoDp } from '../regras/prazosDoDp';
import type { Evento, Execucao } from '../tipos';

export interface CobrancaDaReinf {
  /** quem cobrou: o login e o nome (o nome só para mostrar) */
  porUid: string;
  por: string;
  /** o responsável fiscal cobrado: o login e o nome */
  paraUid: string;
  para: string;
  /** ISO */
  em: string;
  /**
   * quando o responsável fiscal viu a cobrança nas Notificações (ISO; Vitor, 14/12/2026: "deixa um historico de cobranca tbm, se foi
   * visualizada a notificacao"). Sem = não vista.
   */
  vistaEm?: string;
}

export const ETAPA_DA_REINF = 'dp-reinf';

/** o dia local de um instante ('aaaa-mm-dd') */
const diaLocal = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** a REINF do mês já está transmitida (a etapa do DP feita, pelo Fiscal ou dispensada) */
export function reinfTransmitida(ex: Execucao | null | undefined): boolean {
  const s = ex?.etapas[ETAPA_DA_REINF]?.situacao;
  return s === 'feita' || s === 'dispensada';
}

/** as cobranças da REINF do mês, da mais antiga para a mais nova */
export function cobrancasDaReinf(ex: Execucao | null | undefined): (CobrancaDaReinf & { id: string })[] {
  const m = ex?.cobrancasReinf || {};
  return Object.entries(m).map(([id, c]) => ({ ...c, id })).sort((a, b) => a.em.localeCompare(b.em));
}

/** a última cobrança (null = ninguém cobrou) */
export function ultimaCobrancaDaReinf(ex: Execucao | null | undefined): (CobrancaDaReinf & { id: string }) | null {
  const l = cobrancasDaReinf(ex);
  return l.length ? l[l.length - 1] : null;
}

/** alguém já cobrou esta REINF hoje (a mesma cobrança não se repete no mesmo dia) */
export function reinfCobradaHoje(ex: Execucao | null | undefined, agora: Date): boolean {
  const hoje = diaLocal(agora);
  return cobrancasDaReinf(ex).some(c => diaLocal(new Date(c.em)) === hoje);
}

/** o que impede a cobrança ('' = pode cobrar) */
export function porqueNaoCobrarReinf(ex: Execucao | null | undefined, paraUid: string, agora: Date): string {
  if (reinfTransmitida(ex)) return 'A REINF já foi transmitida.';
  if (!paraUid) return 'A empresa não tem responsável fiscal com login no nads (Cadastro › Responsáveis).';
  if (reinfCobradaHoje(ex, agora)) return 'Já foi cobrada hoje. Amanhã dá para cobrar de novo.';
  return '';
}

/**
 * O DP cobra a REINF do mês: grava a cobrança na execução do DP. null = não dá (já transmitida, sem responsável fiscal com
 * login, ou já cobrada hoje).
 */
export function cobrarReinf(ex: Execucao, quem: Omit<CobrancaDaReinf, 'em'>, agora: Date): { execucao: Execucao; evento: Evento } | null {
  if (porqueNaoCobrarReinf(ex, quem.paraUid, agora)) return null;
  const em = agora.toISOString();
  const id = 'c' + agora.getTime().toString(36);
  const cobranca: CobrancaDaReinf = { porUid: quem.porUid, por: quem.por, paraUid: quem.paraUid, para: quem.para, em };
  return {
    execucao: { ...ex, cobrancasReinf: { ...(ex.cobrancasReinf || {}), [id]: cobranca } },
    evento: { tipo: 'cobranca', etapa: ETAPA_DA_REINF, por: quem.por, em, observacao: 'REINF cobrada de ' + quem.para },
  };
}

/**
 * O responsável fiscal viu estas cobranças (leu a notificação): grava a hora em cada uma que é dele e ainda não estava vista.
 * null = nada a gravar.
 */
export function marcarCobrancasVistas(ex: Execucao, ids: readonly string[], quem: { uid: string; nome: string }, agora: Date): { execucao: Execucao; evento: Evento } | null {
  const m = { ...(ex.cobrancasReinf || {}) };
  const em = agora.toISOString();
  let quantas = 0;
  for (const id of ids) {
    const c = m[id];
    if (!c || c.paraUid !== quem.uid || c.vistaEm) continue;
    m[id] = { ...c, vistaEm: em };
    quantas++;
  }
  if (!quantas) return null;
  return {
    execucao: { ...ex, cobrancasReinf: m },
    evento: { tipo: 'cobranca', etapa: ETAPA_DA_REINF, por: quem.nome, em, observacao: 'Cobrança da REINF vista por ' + quem.nome },
  };
}

/** o prazo da REINF da competência ('aaaa-mm-dd'): o dia 15 do mês seguinte, antecipado se não for dia útil */
export function prazoDaReinf(competencia: string): string {
  return prazoDaObrigacaoDp('reinf', competencia) || competencia + '-15';
}

/** o prazo como a tela mostra: "15/01/2027" */
export function prazoDaReinfNaTela(competencia: string): string {
  const [a, m, d] = prazoDaReinf(competencia).split('-');
  return d + '/' + m + '/' + a;
}

/** quantos dias faltam para o prazo da REINF (negativo = venceu) */
export function diasParaOPrazoDaReinf(competencia: string, hoje: Date): number {
  return diasAtePrazo(prazoDaReinf(competencia), hoje);
}

/** As cobranças da REINF em aberto para esta pessoa (a mais nova de cada empresa; some quando a REINF é transmitida). */
export function reinfCobradasDe(execucoes: readonly Execucao[], uid: string): { execucao: Execucao; cobranca: CobrancaDaReinf & { id: string }; vezes: number }[] {
  if (!uid) return [];
  return execucoes.flatMap(ex => {
    if (reinfTransmitida(ex)) return [];
    const minhas = cobrancasDaReinf(ex).filter(c => c.paraUid === uid);
    return minhas.length ? [{ execucao: ex, cobranca: minhas[minhas.length - 1], vezes: minhas.length }] : [];
  });
}

/**
 * As REINF que esta pessoa cobrou e o Fiscal já transmitiu (quem cobrou fica sabendo): a transmissão depois da última
 * cobrança dela.
 */
export function reinfCobradasTransmitidas(execucoes: readonly Execucao[], uid: string): { execucao: Execucao; cobranca: CobrancaDaReinf & { id: string }; em: string; por: string }[] {
  if (!uid) return [];
  return execucoes.flatMap(ex => {
    const e = ex.etapas[ETAPA_DA_REINF];
    if (!e || !reinfTransmitida(ex)) return [];
    const minhas = cobrancasDaReinf(ex).filter(c => c.porUid === uid);
    const ultima = minhas[minhas.length - 1];
    if (!ultima || e.em < ultima.em) return [];
    return [{ execucao: ex, cobranca: ultima, em: e.em, por: e.por.replace(/\s*\(Fiscal\)$/, '') }];
  });
}

/** o lembrete começa 2 dias antes do prazo (dia 13, com o prazo no 15) e vai até o dia do prazo */
export const DIAS_DO_LEMBRETE_DA_REINF = 2;

export interface LembreteDaReinf {
  /** o dia do lembrete ('aaaa-mm-dd'): um por dia, o de ontem não vale mais */
  dia: string;
  /** dias até o prazo (0 = vence hoje) */
  dias: number;
  /** "Faltam 2 dias", "Falta 1 dia", "Vence hoje" */
  contagem: string;
  prazo: string;
  /** só as que ainda faltam agora, na ordem do código */
  faltam: { codigo: number; nome: string }[];
}

/**
 * O lembrete automático da REINF de uma pessoa (Vitor, 14/12/2026: "sempre manda com o dia atualizado"): montado na hora, com as
 * empresas dela que ainda faltam transmitir (quem marcou ontem ou agora sai), a contagem do dia e o dia de hoje. null = fora dos
 * dias do lembrete ou nada falta (a notificação some).
 */
export function lembreteDaReinf(competencia: string, empresas: readonly { codigo: number; nome: string }[], execucoes: readonly Execucao[], hoje: Date): LembreteDaReinf | null {
  const dias = diasParaOPrazoDaReinf(competencia, hoje);
  if (dias > DIAS_DO_LEMBRETE_DA_REINF || dias < 0) return null;
  const faltam = empresas.filter(e => !reinfTransmitida(execucoes.find(x => x.empresa === e.nome))).slice().sort((a, b) => a.codigo - b.codigo);
  if (!faltam.length) return null;
  return { dia: diaLocal(hoje), dias, contagem: dias > 1 ? 'Faltam ' + dias + ' dias' : dias === 1 ? 'Falta 1 dia' : 'Vence hoje', prazo: prazoDaReinfNaTela(competencia), faltam };
}
