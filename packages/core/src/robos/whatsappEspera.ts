// A espera do cliente na lista do WhatsApp (19/12/2026): quanto tempo faz que ele escreveu e ninguém respondeu. Só conta quando a
// última mensagem da conversa é do cliente (se o escritório ou o robô falou depois, ninguém espera). Regra pura, sem banco.
import type { AtendimentoComProtocolo } from './whatsappProtocolo';

export interface EsperaDaConversa { minutos: number; texto: string }

/** os minutos desde a última mensagem do cliente (null = a última não é dele, grupo, ou a data não vale) e o texto "há 25 min" */
export function esperaDe(c: { ultimaDe: string; ultimaEm: string; grupo?: boolean }, agora: number): EsperaDaConversa | null {
  const em = Date.parse(c.ultimaEm);
  if (c.ultimaDe !== 'cliente' || c.grupo || !Number.isFinite(em)) return null;
  const minutos = Math.max(0, Math.floor((agora - em) / 60000));
  // 19/12/2026: de 24 h para cima conta o dia de Brasília (UTC−3), não os minutos: quarta 23h vista na sexta 0h30 é "há 2 dias"
  const dia = (t: number) => Math.floor((t - 3 * 3600000) / 864e5);
  const dias = Math.max(1, dia(agora) - dia(em));
  const texto = minutos < 1 ? 'agora' : minutos < 60 ? 'há ' + minutos + ' min' : minutos < 1440 ? 'há ' + Math.floor(minutos / 60) + ' h' : dias === 1 ? 'desde ontem' : 'há ' + dias + ' dias';
  return { minutos, texto };
}

/** o protocolo aberto que ninguém aceitou ainda (o filtro "Sem aceite" de quem vê tudo) */
export const semAceite = (a: Pick<AtendimentoComProtocolo, 'status' | 'aceitoPor'> | null | undefined): boolean => !!a && a.status === 'aberto' && !a.aceitoPor;
