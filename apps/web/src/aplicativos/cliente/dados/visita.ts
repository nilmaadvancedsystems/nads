// "Continuar conectado neste aparelho" desmarcado (23/12/2026, a entrada sem o link; o dono: "a pessoa que ja for cliente
// logue por ela e acesse por esse site"): a marca vale só nesta aba. Com ela, a Área não anota a empresa no aparelho e fecha
// depois de meia hora parada; o login também é só desta aba (areaCliente.firestore.ts, entrarSemLink).
const CHAVE = 'nads-area-cliente|so-nesta-visita';
// a hora em que alguém mexeu pela última vez (24/12/2026): fica na aba, para a recarga da página (o F5, a atualização
// sozinha quando sai versão nova) não dar meia hora nova a quem largou a tela aberta
const CHAVE_DA_HORA = 'nads-area-cliente|mexeu-em';
// quando a Área fecha por ficar parada a página recarrega na entrada, e o motivo vai guardado na aba
const CHAVE_DO_RECADO = 'nads-area-cliente|fechou-por';

/** quanto tempo a Área fica aberta sem ninguém mexer, para quem não marcou "Continuar conectado" */
export const PARADA_MS = 30 * 60 * 1000;

export function soNestaVisita(): boolean {
  try { return sessionStorage.getItem(CHAVE) === '1'; } catch { return false; }
}

export function marcarSoNestaVisita(sim: boolean): void {
  try {
    if (sim) { sessionStorage.setItem(CHAVE, '1'); sessionStorage.setItem(CHAVE_DA_HORA, String(Date.now())); }
    else { sessionStorage.removeItem(CHAVE); sessionStorage.removeItem(CHAVE_DA_HORA); }
  } catch { /* sem armazenamento: nada fica guardado mesmo */ }
}

/** quando alguém mexeu pela última vez nesta aba (0 = sem registro) */
export function mexeuEm(): number {
  try { const n = Number(sessionStorage.getItem(CHAVE_DA_HORA)); return Number.isFinite(n) && n > 0 ? n : 0; } catch { return 0; }
}

export function anotarQueMexeu(quando: number): void {
  try { sessionStorage.setItem(CHAVE_DA_HORA, String(quando)); } catch { /* sem armazenamento */ }
}

/** Saiu: a hora guardada era daquela entrada. Sem isto, quem entrasse de novo nesta aba mais tarde era fechado na hora. */
export function esquecerQueMexeu(): void {
  try { sessionStorage.removeItem(CHAVE_DA_HORA); } catch { /* sem armazenamento */ }
}

/**
 * Desde quando contar a parada nesta aba (0 = não contar). Precisa da marca E da hora de uma entrada feita aqui. A hora some
 * no Sair e quando a Área fecha por parada; o login que aparecer depois veio de outra aba (guardado no aparelho por quem
 * marcou "Continuar conectado" lá) e não é desta visita. Sem isto, a aba esquecida aberta derrubava esse login meia hora
 * depois, no aparelho inteiro (24/12/2026).
 */
export function paradaDesde(): number {
  return soNestaVisita() ? mexeuEm() : 0;
}

/** a Área fechou por ficar parada e a página recarregou na entrada? (o recado guardado na aba) */
export function fechouPorParada(): boolean {
  try { return sessionStorage.getItem(CHAVE_DO_RECADO) === 'parada'; } catch { return false; }
}

export function guardarQueFechouPorParada(sim: boolean): void {
  try { if (sim) sessionStorage.setItem(CHAVE_DO_RECADO, 'parada'); else sessionStorage.removeItem(CHAVE_DO_RECADO); } catch { /* sem armazenamento */ }
}
