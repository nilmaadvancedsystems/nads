// O status de cada pessoa da equipe (23/12/2026, o dono: "preciso trabalhar em status para lidar com a questão de férias e afins"
// e "teria um status, disponível e tals, pra poder a Sona avisar para o cliente"). Fica em nadsStatus/{uid}, em duas partes que
// não se atrapalham: `agora` (em reunião, almoço: vence sozinho na hora marcada) e `ausencia` (férias, folga, afastado: com o dia
// em que sai, o dia em que volta e quem cobre), que pode ser marcada antes. Sem documento, ou vencido = disponível. A ausência em
// vigor manda na outra. Só a lógica: a tela grava e o robô do WhatsApp lê (robos/whatsappStatus.ts).

import { ehFeriado } from '../../tarefas/regras/diasUteis';
import { feriadoDoDia } from '../../tarefas/regras/feriados';

export type StatusDeAgora = 'reuniao' | 'almoco';
export type TipoDeAusencia = 'ferias' | 'folga' | 'afastado';
export type TipoDeStatus = 'disponivel' | StatusDeAgora | TipoDeAusencia;

export const ROTULO_DO_STATUS: Readonly<Record<TipoDeStatus, string>> = {
  disponivel: 'Disponível', reuniao: 'Em reunião', almoco: 'Almoço', ferias: 'Férias', folga: 'Folga', afastado: 'Afastado',
};
export const STATUS_DE_AGORA: readonly StatusDeAgora[] = ['reuniao', 'almoco'];
export const TIPOS_DE_AUSENCIA: readonly TipoDeAusencia[] = ['ferias', 'folga', 'afastado'];
/** quanto dura o de agora quando a pessoa não muda a hora */
export const DURACAO_PADRAO_MS = 60 * 60000;
/** o almoço do escritório, que entra sozinho (23/12/2026, o dono: "pode ir automático quando der 11 até as 13 horas") */
export const HORA_DO_ALMOCO = { de: 11, ate: 13 } as const;

/** de e volta: 'aaaa-mm-dd' (volta = o primeiro dia de novo no escritório; '' = sem data). cobre: o uid de quem atende no lugar */
export interface Ausencia { tipo: TipoDeAusencia; de: string; volta: string; cobre: string }
/** o 'disponivel' em agora: a pessoa saiu do almoço automático antes da hora */
export interface DocStatus { agora: { tipo: StatusDeAgora | 'disponivel'; ate: string } | null; ausencia: Ausencia | null }
/** nadsStatus/{uid} como está gravado */
export type DocStatusGravado = { agora?: unknown; ausencia?: unknown; em?: unknown; por?: unknown } | null | undefined;

const DIA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const ehDia = (v: unknown): v is string => typeof v === 'string' && DIA.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const objeto = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

/** O documento conferido; o que estiver estragado conta como não marcado. */
export function lerStatus(d: DocStatusGravado): DocStatus {
  const a = objeto(objeto(d).agora), f = objeto(objeto(d).ausencia);
  const agora = (a.tipo === 'disponivel' || STATUS_DE_AGORA.includes(a.tipo as StatusDeAgora)) && !isNaN(Date.parse(String(a.ate))) ? { tipo: a.tipo as StatusDeAgora | 'disponivel', ate: String(a.ate) } : null;
  const ausencia = TIPOS_DE_AUSENCIA.includes(f.tipo as TipoDeAusencia) && ehDia(f.de)
    ? { tipo: f.tipo as TipoDeAusencia, de: f.de, volta: ehDia(f.volta) ? f.volta : '', cobre: typeof f.cobre === 'string' ? f.cobre : '' } : null;
  return { agora, ausencia };
}

/** O dia no relógio de Brasília ('aaaa-mm-dd'). */
export const diaDe = (agora: number): string => new Date(agora - 3 * 3600000).toISOString().slice(0, 10);
/** '2027-01-05' → '05/01' */
export const diaCurto = (iso: string): string => iso.slice(8) + '/' + iso.slice(5, 7);
/** A hora no relógio de Brasília: '14h', '14h20'. */
export function horaCurtaDe(iso: string): string {
  const [h, m] = new Date(Date.parse(iso) - 3 * 3600000).toISOString().slice(11, 16).split(':');
  return Number(h) + 'h' + (m === '00' ? '' : m);
}

/** A ausência em vigor hoje (null = a pessoa está no escritório). */
export function ausenciaDe(d: DocStatusGravado, agora: number): Ausencia | null {
  const a = lerStatus(d).ausencia, hoje = diaDe(agora);
  return a && a.de <= hoje && (!a.volta || hoje < a.volta) ? a : null;
}
/** A ausência marcada para depois. */
export function ausenciaMarcada(d: DocStatusGravado, agora: number): Ausencia | null {
  const a = lerStatus(d).ausencia;
  return a && a.de > diaDe(agora) ? a : null;
}

/** Quando acaba o almoço do escritório, se agora é hora dele ('' = não é): dia de semana, sem feriado nem meio expediente. */
export function fimDoAlmoco(agora: number): string {
  const local = new Date(agora - 3 * 3600000), dia = diaDe(agora);
  if (local.getUTCHours() < HORA_DO_ALMOCO.de || local.getUTCHours() >= HORA_DO_ALMOCO.ate) return '';
  if ([0, 6].includes(local.getUTCDay()) || ehFeriado(dia, 'municipal') || feriadoDoDia(dia)?.tipo === 'meio-expediente') return '';
  return dia + 'T' + (HORA_DO_ALMOCO.ate + 3) + ':00:00.000Z';
}

/**
 * Em reunião ou no almoço agora (null = nenhum dos dois). O que a pessoa marcou manda; sem nada marcado, das 11h às 13h é Almoço.
 * Quem marcou o almoço do dia e já voltou não almoça de novo. sozinho = false: sem o automático.
 */
export function deAgora(d: DocStatusGravado, agora: number, sozinho = true): { tipo: StatusDeAgora; ate: string } | null {
  const t = lerStatus(d).agora;
  if (t && Date.parse(t.ate) > agora) return t.tipo === 'disponivel' ? null : { tipo: t.tipo, ate: t.ate };
  if (!sozinho || (t && t.tipo === 'almoco' && diaDe(Date.parse(t.ate)) === diaDe(agora))) return null;
  const ate = fimDoAlmoco(agora);
  return ate ? { tipo: 'almoco', ate } : null;
}

export interface StatusDaPessoa { tipo: TipoDeStatus; rotulo: string; /** 'até 14h20', 'volta 05/01', '' */ quando: string; /** fora do escritório: outra pessoa atende */ fora: boolean }

export function statusDaPessoa(d: DocStatusGravado, agora: number): StatusDaPessoa {
  const a = ausenciaDe(d, agora);
  if (a) return { tipo: a.tipo, rotulo: ROTULO_DO_STATUS[a.tipo], quando: a.volta ? 'volta ' + diaCurto(a.volta) : '', fora: true };
  const t = deAgora(d, agora);
  if (t) return { tipo: t.tipo, rotulo: ROTULO_DO_STATUS[t.tipo], quando: 'até ' + horaCurtaDe(t.ate), fora: false };
  return { tipo: 'disponivel', rotulo: ROTULO_DO_STATUS.disponivel, quando: '', fora: false };
}

/** O que falta para gravar a ausência ('' = pode). */
export function erroDaAusencia(a: Ausencia, uid: string, agora: number): string {
  if (!ehDia(a.de)) return 'Escolha o dia em que sai.';
  if (a.volta && !ehDia(a.volta)) return 'O dia da volta não existe.';
  if (!a.volta && a.tipo !== 'afastado') return 'Escolha o dia em que volta.';
  if (a.volta && a.volta <= a.de) return 'A volta precisa ser depois da saída.';
  if (a.volta && a.volta <= diaDe(agora)) return 'A volta já passou.';
  if (a.cobre && a.cobre === uid) return 'Quem cobre precisa ser outra pessoa.';
  return '';
}

/** Voltar a Disponível: tira o de agora e a ausência em vigor; a marcada para depois continua. Na hora do almoço, vale até o fim dela. */
export function disponivelDeNovo(d: DocStatusGravado, agora: number): DocStatus {
  const ate = fimDoAlmoco(agora);
  return { agora: ate ? { tipo: 'disponivel', ate } : null, ausencia: ausenciaMarcada(d, agora) };
}
