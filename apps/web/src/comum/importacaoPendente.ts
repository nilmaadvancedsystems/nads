// O pedido ao robô do Alterdata que ainda não foi registrado na tela (18/12/2026, TELA-2): antes ele vivia só na memória do
// botão, e quem saía do Registro (ou trocava o mês) antes de o robô terminar perdia o registro; a próxima exportação levava o
// mês inteiro de novo e o Alterdata ficava em dobro. Agora fica guardado pelo lugar do botão (a empresa, a conta e o período do
// lote) até o robô terminar, e quem montar o botão do mesmo lugar registra uma vez só.
import type { ImportacaoNoAlterdata } from './importarNoAlterdata';

export interface ImportacaoPendente { id: string; linhas: number; chaves?: readonly string[] }

/** onde guardar (o localStorage; nos testes, um de mentira) */
export interface Guardador { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

// na memória também (18/12/2026): sem o localStorage (janela anônima, bloqueado), ao menos a troca de seção não perde o pedido
const naMemoria = new Map<string, ImportacaoPendente>();
const chaveDoPendente = (lugar: string) => 'importarAlterdataPendente|' + lugar;
const guardadorPadrao = (): Guardador | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function guardarPendente(lugar: string, p: ImportacaoPendente, g: Guardador | null = guardadorPadrao()): void {
  naMemoria.set(lugar, p);
  try { g?.setItem(chaveDoPendente(lugar), JSON.stringify(p)); } catch { /* sem armazenamento: fica a memória */ }
}

export function lerPendente(lugar: string, g: Guardador | null = guardadorPadrao()): ImportacaoPendente | null {
  try {
    const t = g?.getItem(chaveDoPendente(lugar));
    if (t) {
      const p = JSON.parse(t) as Partial<ImportacaoPendente>;
      if (typeof p.id === 'string' && p.id && typeof p.linhas === 'number') return { id: p.id, linhas: p.linhas, ...(Array.isArray(p.chaves) ? { chaves: p.chaves.map(String) } : {}) };
    }
  } catch { /* guardado estragado ou sem armazenamento: vale a memória */ }
  return naMemoria.get(lugar) || null;
}

export function apagarPendente(lugar: string, g: Guardador | null = guardadorPadrao()): void {
  naMemoria.delete(lugar);
  try { g?.removeItem(chaveDoPendente(lugar)); } catch { /* sem armazenamento */ }
}

/** a trava entre as abas (o navigator.locks; nos testes, uma de mentira) */
export type Trava = (nome: string, fn: () => void) => void;
const travaPadrao = (): Trava | null => {
  try {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    return locks ? (nome, fn) => { void locks.request(nome, () => fn()).catch(() => undefined); } : null;
  } catch { return null; }
};

/**
 * Lê, trata e apaga o pendente dentro da trava do lugar (18/12/2026): com o mesmo mês e banco em duas abas, as duas viam o
 * pendente quando o robô terminava e a exportação ia duas vezes para o histórico. A segunda aba entra depois da primeira e já
 * não acha o pendente. Sem a trava (navegador antigo), faz direto, como antes.
 */
export function tratarPendente(lugar: string, fn: (p: ImportacaoPendente | null) => void, t: Trava | null = travaPadrao(), g: Guardador | null = guardadorPadrao()): void {
  const tratar = () => fn(lerPendente(lugar, g));
  if (t) t('importarAlterdataPendente|' + lugar, tratar); else tratar();
}

/**
 * O que fazer com o pendente quando chega o estado do pedido: 'registrar' (o robô importou), 'apagar' (terminou sem importar:
 * erro, cancelado ou "já estava importada", que não conta) ou 'esperar' (ainda andando, ou o estado é de outro pedido).
 */
export function destinoDoPendente(p: ImportacaoPendente | null, estado: Pick<ImportacaoNoAlterdata, 'id' | 'status' | 'mesmoQue'> | null): 'registrar' | 'apagar' | 'esperar' {
  if (!p || !estado || estado.id !== p.id) return 'esperar';
  if (estado.status === 'pronto') return estado.mesmoQue ? 'apagar' : 'registrar';
  if (estado.status === 'erro' || estado.status === 'cancelado') return 'apagar';
  return 'esperar';
}
