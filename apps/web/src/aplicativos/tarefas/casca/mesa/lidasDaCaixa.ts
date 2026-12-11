// O que a pessoa já leu ou arquivou na caixa de entrada das Notificações, para o sino e a aba pararem de piscar (11/12/2026: o Sávio
// marcava como lida e a aba continuava piscando; o sino contava o Recebido pendente sem olhar o lido). Mora neste navegador, por
// pessoa; as outras abas do nads ficam sabendo pelo evento storage.
import { useSyncExternalStore } from 'react';

export const chaveDaCaixa = (uid: string) => 'nads-caixa-de-entrada-' + (uid || 'anonimo');

const ouvintes = new Set<() => void>();
/** A caixa mudou nesta aba. */
export const avisarQueLeu = () => queueMicrotask(() => { for (const f of ouvintes) f(); });
const assinar = (f: () => void) => {
  ouvintes.add(f);
  window.addEventListener('storage', f);
  return () => { ouvintes.delete(f); window.removeEventListener('storage', f); };
};

/** As chaves lidas ou arquivadas no texto guardado (a que a pessoa voltou para não lida não conta). */
export function lidasDoTexto(texto: string | null): ReadonlySet<string> {
  try {
    const v = JSON.parse(texto || 'null') as { lidas?: string[]; naoLidas?: string[]; arquivadas?: string[] } | null;
    const voltou = new Set(v?.naoLidas || []);
    return new Set([...(v?.lidas || []), ...(v?.arquivadas || [])].filter(c => !voltou.has(c)));
  } catch { return new Set(); }
}

/** As lidas desta pessoa, sempre em dia. */
export function useLidasDaCaixa(uid: string): ReadonlySet<string> {
  return lidasDoTexto(useSyncExternalStore(assinar, () => { try { return localStorage.getItem(chaveDaCaixa(uid)); } catch { return null; } }, () => null));
}
