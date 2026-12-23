// O status de cada pessoa da equipe (23/12/2026, o dono: "preciso trabalhar em status para lidar com a questão de férias e afins"
// e "teria um status, disponível e tals, pra poder a Sona avisar para o cliente"). Fica em nadsStatus/{uid}, em duas partes que
// não se atrapalham: `agora` (Ausente: um clique liga e desliga, e vale até o fim do dia) e `ausencia` (férias ou folga: com o dia
// em que sai, o dia em que volta e quem cobre), que pode ser marcada antes. Sem documento, ou vencido = disponível. A ausência em
// vigor manda na outra. No mesmo dia, o dono: "ausente, ao invés de almoço", "deixa só férias e folga". Só a lógica: a tela grava
// e o robô do WhatsApp lê (robos/whatsappStatus.ts).

import { ehFeriado } from '../../tarefas/regras/diasUteis';
import { feriadoDoDia } from '../../tarefas/regras/feriados';

export type StatusDeAgora = 'ausente';
export type TipoDeAusencia = 'ferias' | 'folga';
export type TipoDeStatus = 'disponivel' | StatusDeAgora | TipoDeAusencia;

export const ROTULO_DO_STATUS: Readonly<Record<TipoDeStatus, string>> = { disponivel: 'Disponível', ausente: 'Ausente', ferias: 'Férias', folga: 'Folga' };
export const TIPOS_DE_AUSENCIA: readonly TipoDeAusencia[] = ['ferias', 'folga'];
/** o almoço do escritório, que entra sozinho como Ausente (23/12/2026, o dono: "de segunda a sexta das 10:50 às 13:10, estou
 *  contando com atrasos e para não iniciar um atendimento que atrapalha o almoço"), em minutos do dia */
export const HORA_DO_ALMOCO = { de: 10 * 60 + 50, ate: 13 * 60 + 10 } as const;
/** quantos dias antes das férias o cliente já fica sabendo */
export const AVISA_AS_FERIAS_DIAS = 3;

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
  const agora = (a.tipo === 'disponivel' || a.tipo === 'ausente') && !isNaN(Date.parse(String(a.ate))) ? { tipo: a.tipo as StatusDeAgora | 'disponivel', ate: String(a.ate) } : null;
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

/** As férias que começam nos próximos dias (null = nenhuma): quem encerra um atendimento nelas avisa o cliente. */
export function feriasChegando(d: DocStatusGravado, agora: number): Ausencia | null {
  const a = ausenciaMarcada(d, agora);
  return a && a.tipo === 'ferias' && Date.parse(a.de) - Date.parse(diaDe(agora)) <= AVISA_AS_FERIAS_DIAS * 86400000 ? a : null;
}

/** O dia tem almoço do escritório? Só o de semana, sem feriado nem meio expediente. */
export const temAlmoco = (dia: string): boolean => ![0, 6].includes(new Date(dia).getUTCDay()) && !ehFeriado(dia, 'municipal') && feriadoDoDia(dia)?.tipo !== 'meio-expediente';
/** Quando acaba o almoço do escritório, se agora é hora dele ('' = não é). */
export function fimDoAlmoco(agora: number): string {
  const local = new Date(agora - 3 * 3600000), dia = diaDe(agora), minuto = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (minuto < HORA_DO_ALMOCO.de || minuto >= HORA_DO_ALMOCO.ate) return '';
  if (!temAlmoco(dia)) return '';
  return new Date(Date.parse(dia) + (HORA_DO_ALMOCO.ate + 180) * 60000).toISOString();
}
/** A meia-noite de hoje, em Brasília: o Ausente que a pessoa esqueceu ligado acaba aí. */
export const fimDoDia = (agora: number): string => new Date(Date.parse(diaDe(agora)) + 27 * 3600000).toISOString();

/**
 * Ausente agora (null = não). O que a pessoa marcou manda; sem nada marcado, das 10h50 às 13h10 é Ausente. `ate` '' = sem hora
 * para voltar. sozinho = false: sem o automático.
 */
export function deAgora(d: DocStatusGravado, agora: number, sozinho = true): { tipo: StatusDeAgora; ate: string } | null {
  const t = lerStatus(d).agora, ate = sozinho ? fimDoAlmoco(agora) : '';
  if (t && Date.parse(t.ate) > agora) return t.tipo === 'disponivel' ? null : { tipo: 'ausente', ate: t.ate === fimDoDia(agora) ? ate : t.ate };
  return ate ? { tipo: 'ausente', ate } : null;
}
/** No almoço agora: ninguém chama a pessoa até ela voltar. Quem clicou em Disponível no meio dele, não. */
export const noAlmoco = (d: DocStatusGravado, agora: number, sozinho = true): boolean => sozinho && !!fimDoAlmoco(agora) && !!deAgora(d, agora);

export interface StatusDaPessoa { tipo: TipoDeStatus; rotulo: string; /** 'até 14h20', 'volta 05/01', '' */ quando: string; /** fora do escritório: outra pessoa atende */ fora: boolean }

export function statusDaPessoa(d: DocStatusGravado, agora: number): StatusDaPessoa {
  const a = ausenciaDe(d, agora);
  if (a) return { tipo: a.tipo, rotulo: ROTULO_DO_STATUS[a.tipo], quando: a.volta ? 'volta ' + diaCurto(a.volta) : '', fora: true };
  const t = deAgora(d, agora);
  if (t) return { tipo: t.tipo, rotulo: ROTULO_DO_STATUS[t.tipo], quando: t.ate ? 'até ' + horaCurtaDe(t.ate) : '', fora: false };
  return { tipo: 'disponivel', rotulo: ROTULO_DO_STATUS.disponivel, quando: '', fora: false };
}

/** O que falta para gravar a ausência ('' = pode). */
export function erroDaAusencia(a: Ausencia, uid: string, agora: number): string {
  if (!ehDia(a.de)) return 'Escolha o dia em que sai.';
  if (!a.volta) return 'Escolha o dia em que volta.';
  if (!ehDia(a.volta)) return 'O dia da volta não existe.';
  if (a.volta <= a.de) return 'A volta precisa ser depois da saída.';
  if (a.volta <= diaDe(agora)) return 'A volta já passou.';
  if (a.cobre && a.cobre === uid) return 'Quem cobre precisa ser outra pessoa.';
  return '';
}

/** Voltar a Disponível: tira o de agora e a ausência em vigor; a marcada para depois continua. Na hora do almoço, vale até o fim dela. */
export function disponivelDeNovo(d: DocStatusGravado, agora: number): DocStatus {
  const ate = fimDoAlmoco(agora);
  return { agora: ate ? { tipo: 'disponivel', ate } : null, ausencia: ausenciaMarcada(d, agora) };
}
/** O clique em Disponível: Ausente até a pessoa clicar de novo (ou o dia acabar). A ausência marcada para depois continua. */
export const ficarAusente = (d: DocStatusGravado, agora: number): DocStatus => ({ agora: { tipo: 'ausente', ate: fimDoDia(agora) }, ausencia: ausenciaMarcada(d, agora) });
