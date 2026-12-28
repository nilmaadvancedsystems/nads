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

/** O que a caixa guarda neste navegador, por pessoa. */
export interface EstadoDaCaixa { lidas: string[]; naoLidas: string[]; arquivadas: string[]; arquivadasEm: Record<string, string>; desde: string; semAviso?: boolean }

/** O que a caixa precisa saber da linha para dizer se está lida. */
export interface LinhaDaCaixa {
  chave: string;
  em?: string;
  /** ainda espera a pessoa: não fica lida só por ser antiga */
  pendente: boolean;
  /** a própria pessoa fez (publicou o aviso, marcou a reunião): o sino não sobe para ela */
  minha?: boolean;
  /** já nasce lida, mesmo que espere algo (a cobrança respondida, a reunião antiga) */
  vista?: boolean;
  /** o grupo: a chave de cada item dele; lido quando todos estão lidos */
  partes?: string[];
  /** as chaves de antes de 22/12/2026: a lida ou arquivada com elas continua assim, enquanto nada mudou desde então */
  antigas?: string[];
}

/** Quando as chaves da reunião, dos documentos e do grupo da REINF mudaram; o que aconteceu depois é sempre pela chave nova. */
export const CHAVES_NOVAS_EM = '2026-12-22T17:00:00.000Z';

/** As chaves com que a linha é lida e guardada: as novas ou, se só a antiga está guardada, ela. */
export function chavesEmUso(l: LinhaDaCaixa, e: EstadoDaCaixa): string[] {
  const novas = l.partes?.length ? l.partes : [l.chave];
  if (!l.antigas?.length || !l.em || l.em >= CHAVES_NOVAS_EM) return novas;
  const guardada = (c: string) => e.lidas.includes(c) || e.naoLidas.includes(c) || e.arquivadas.includes(c);
  if (novas.some(guardada)) return novas;
  const antiga = l.antigas.find(guardada);
  return antiga ? [antiga] : novas;
}

/** A reunião de um dia que já passou e que não mudou desde as chaves novas: não volta como não lida (hoje: 'aaaa-mm-dd' local). */
export const reuniaoAntiga = (mudouEm: string, quando: string, hoje: string): boolean => mudouEm < CHAVES_NOVAS_EM && !!quando && quando.slice(0, 10) < hoje;

export function linhaLida(l: LinhaDaCaixa, e: EstadoDaCaixa): boolean {
  // a foto que falta fica não lida até a foto entrar
  if (l.chave === 'foto') return false;
  const cs = chavesEmUso(l, e);
  if (cs.some(c => e.naoLidas.includes(c))) return false;
  if (cs.every(c => e.lidas.includes(c))) return true;
  return !!l.vista || !l.pendente && (!!l.minha || (!!l.em && l.em < e.desde));
}

/** O guardado da caixa desta pessoa, sempre em dia: o número do sino e a janela leem o mesmo (16/12/2026). */
export function useTextoDaCaixa(uid: string): string | null {
  return useSyncExternalStore(assinar, () => textoDaCaixa(uid), () => null);
}
// sem armazenamento (janela anônima cheia), vale o que está na memória desta aba
const memoria = new Map<string, string>();
export function textoDaCaixa(uid: string): string | null {
  const chave = chaveDaCaixa(uid);
  try { return localStorage.getItem(chave) ?? memoria.get(chave) ?? null; } catch { return memoria.get(chave) ?? null; }
}
export function guardarCaixa(uid: string, texto: string) {
  const chave = chaveDaCaixa(uid);
  try { localStorage.setItem(chave, texto); memoria.delete(chave); } catch { memoria.set(chave, texto); }
  avisarQueLeu();
}

/** Marca como lidas fora da central (o pedido visto na janela dos Feedbacks); sem nada novo, não mexe no guardado. */
export function lerNaCaixa(uid: string, chaves: readonly string[]) {
  const texto = textoDaCaixa(uid);
  let v: Partial<EstadoDaCaixa> | null = null;
  try { v = JSON.parse(texto || 'null') as Partial<EstadoDaCaixa> | null; } catch { /* começa do zero */ }
  const ja = lidasDoTexto(texto);
  const novas = chaves.filter(c => !ja.has(c));
  if (!novas.length) return;
  guardarCaixa(uid, JSON.stringify({ ...v, lidas: [...new Set([...(v?.lidas || []), ...novas])].slice(-2000), naoLidas: (v?.naoLidas || []).filter(c => !novas.includes(c)) }));
}

/** As lidas desta pessoa, sempre em dia. */
export function useLidasDaCaixa(uid: string): ReadonlySet<string> {
  return lidasDoTexto(useTextoDaCaixa(uid));
}
