// O status de cada pessoa da equipe (23/12/2026, o dono: "preciso trabalhar em status para lidar com a questão de férias e afins"
// e "teria um status, disponível e tals, pra poder a Sona avisar para o cliente"). Fica em nadsStatus/{uid}, em duas partes que
// não se atrapalham: `agora` (em reunião, almoço: vence sozinho na hora marcada) e `ausencia` (férias, folga, afastado: com o dia
// em que sai, o dia em que volta e quem cobre), que pode ser marcada antes. Sem documento, ou vencido = disponível. A ausência em
// vigor manda na outra. Só a lógica: a tela grava e o robô do WhatsApp lê (robos/whatsappStatus.ts).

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

/** de e volta: 'aaaa-mm-dd' (volta = o primeiro dia de novo no escritório; '' = sem data). cobre: o uid de quem atende no lugar */
export interface Ausencia { tipo: TipoDeAusencia; de: string; volta: string; cobre: string }
export interface DocStatus { agora: { tipo: StatusDeAgora; ate: string } | null; ausencia: Ausencia | null }
/** nadsStatus/{uid} como está gravado */
export type DocStatusGravado = { agora?: unknown; ausencia?: unknown; em?: unknown; por?: unknown } | null | undefined;

const DIA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const ehDia = (v: unknown): v is string => typeof v === 'string' && DIA.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const objeto = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

/** O documento conferido; o que estiver estragado conta como não marcado. */
export function lerStatus(d: DocStatusGravado): DocStatus {
  const a = objeto(objeto(d).agora), f = objeto(objeto(d).ausencia);
  const agora = STATUS_DE_AGORA.includes(a.tipo as StatusDeAgora) && !isNaN(Date.parse(String(a.ate))) ? { tipo: a.tipo as StatusDeAgora, ate: String(a.ate) } : null;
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

export interface StatusDaPessoa { tipo: TipoDeStatus; rotulo: string; /** 'até 14h20', 'volta 05/01', '' */ quando: string; /** fora do escritório: outra pessoa atende */ fora: boolean }

export function statusDaPessoa(d: DocStatusGravado, agora: number): StatusDaPessoa {
  const a = ausenciaDe(d, agora);
  if (a) return { tipo: a.tipo, rotulo: ROTULO_DO_STATUS[a.tipo], quando: a.volta ? 'volta ' + diaCurto(a.volta) : '', fora: true };
  const t = lerStatus(d).agora;
  if (t && Date.parse(t.ate) > agora) return { tipo: t.tipo, rotulo: ROTULO_DO_STATUS[t.tipo], quando: 'até ' + horaCurtaDe(t.ate), fora: false };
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

/** Voltar a Disponível: tira o de agora e a ausência em vigor; a marcada para depois continua. */
export function disponivelDeNovo(d: DocStatusGravado, agora: number): DocStatus {
  return { agora: null, ausencia: ausenciaMarcada(d, agora) };
}
