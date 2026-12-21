// As conversas do chip conectado (21/12/2026, o dono: "quero que as conversas do outro whatsapp não apareçam aqui"). O robô
// usou o número do Contábil de 08/12 a 14/12; em 18/12/2026 leram o QR com um chip novo. Desde 21/12 o robô marca cada
// mensagem guardada com o chip (chip) e a conversa com os chips que a tocaram (chips). A tela mostra só o que é do chip de
// agora; nada é apagado do banco. Regra pura, sem banco.
import type { ConversaNaTela, MensagemDaConversa } from './whatsappAtendimento';

/**
 * Quando o chip novo foi conectado: 18/12/2026 às 16:04 de Brasília. O que não tem a marca do chip (gravado antes de 21/12)
 * e é de depois disto só pode ser do chip novo; o que é de antes é do outro número.
 */
export const CORTE_DO_CHIP_NOVO = '2026-12-18T19:04:00.000Z';
const CORTE_MS = Date.parse(CORTE_DO_CHIP_NOVO);

const soDigitos = (v: unknown) => (typeof v === 'string' ? v.replace(/\D/g, '') : '');
const depoisDoCorte = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) && t >= CORTE_MS; };

/** Os chips da conversa com mais um (só dígitos, sem repetir; '' não entra). */
export function chipsCom(antes: unknown, chip?: string): string[] {
  const lista = (Array.isArray(antes) ? antes : []).map(soDigitos).filter(Boolean);
  const novo = soDigitos(chip);
  return [...new Set(novo ? [...lista, novo] : lista)];
}

/**
 * A mensagem é do chip de agora? Sem o chip conhecido (21/12/2026: a tela ainda não ouviu o estado do robô e nada está
 * marcado), vale só o corte: o número antigo nunca marcou nada, então a sem marca de antes do corte some e a marcada fica.
 */
export function mensagemDoChip(m: Pick<MensagemDaConversa, 'em' | 'chip'>, chip: string): boolean {
  if (m.chip) return !chip || m.chip === chip;
  return depoisDoCorte(m.em);
}

/** A conversa é do chip de agora? Marcada com ele, ou sem marca e com a última atividade depois do corte (sem o chip conhecido, qualquer marca vale). */
export function conversaDoChip(c: Pick<ConversaNaTela, 'ultimaEm' | 'chips'>, chip: string): boolean {
  const chips = c.chips || [];
  if (chips.length) return !chip || chips.includes(chip);
  return depoisDoCorte(c.ultimaEm);
}

/**
 * O chip de agora pelas próprias conversas, sem ler o banco: o da mensagem marcada mais nova (o robô só marca com o chip
 * conectado). '' = nenhuma marcada ainda.
 */
export function chipDasConversas(lista: readonly Pick<ConversaNaTela, 'mensagens'>[]): string {
  let melhor = { em: '', chip: '' };
  for (const c of lista) {
    for (let i = c.mensagens.length - 1; i >= 0; i--) {
      const m = c.mensagens[i];
      if (!m.chip) continue;
      if (m.em > melhor.em) melhor = { em: m.em, chip: m.chip };
      break;
    }
  }
  return melhor.chip;
}

/**
 * Só as conversas do chip de agora, e dentro delas só as mensagens dele. A última mensagem e as não lidas passam a contar
 * só o que aparece. Sem o chip conhecido, vale só o corte (o que é do número antigo, sem marca e de antes, some).
 */
export function soDoChip(lista: readonly ConversaNaTela[], chip: string): ConversaNaTela[] {
  const fica: ConversaNaTela[] = [];
  for (const c of lista) {
    if (!conversaDoChip(c, chip)) continue;
    const mensagens = c.mensagens.filter(m => mensagemDoChip(m, chip));
    if (mensagens.length === c.mensagens.length) { fica.push(c); continue; }
    const ultima = mensagens[mensagens.length - 1];
    const doCliente = mensagens.filter(m => m.de === 'cliente').length;
    fica.push({
      ...c, mensagens, naoLidas: Math.min(c.naoLidas, doCliente),
      ...(ultima ? { ultimaEm: ultima.em, ultimaDe: ultima.de, ultimaTexto: ultima.texto.slice(0, 200) } : {}),
    });
  }
  return fica;
}
