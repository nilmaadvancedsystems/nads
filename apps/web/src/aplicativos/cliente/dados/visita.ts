// "Continuar conectado neste aparelho" desmarcado (23/12/2026, a entrada sem o link; o dono: "a pessoa que ja for cliente
// logue por ela e acesse por esse site"): a marca vale só nesta aba. Com ela, a Área não anota a empresa no aparelho e fecha
// depois de meia hora parada; o login também é só desta aba (areaCliente.firestore.ts, entrarSemLink).
const CHAVE = 'nads-area-cliente|so-nesta-visita';

/** quanto tempo a Área fica aberta sem ninguém mexer, para quem não marcou "Continuar conectado" */
export const PARADA_MS = 30 * 60 * 1000;

export function soNestaVisita(): boolean {
  try { return sessionStorage.getItem(CHAVE) === '1'; } catch { return false; }
}

export function marcarSoNestaVisita(sim: boolean): void {
  try { if (sim) sessionStorage.setItem(CHAVE, '1'); else sessionStorage.removeItem(CHAVE); } catch { /* sem armazenamento: nada fica guardado mesmo */ }
}
