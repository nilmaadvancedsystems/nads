// O aviso do Nadszap fora da página (22/12/2026: "nao ta caindo notificacao quando ta com o nads minimizado ... nem reproduzindo
// som"): a notificação do Windows, com o nads minimizado ou atrás de outra janela, e o toque, com a janela do Nadszap aberta ou não.
// Um lugar só para os dois (antes o toque morava nos cartões do canto, que não existem com a janela aberta). Com o nads em mais de
// uma aba, só uma avisa: a primeira que marca no navegador; a aba escondida espera um pouco, para a que está à vista marcar antes.
import { useEffect, useRef, useState } from 'react';
import { tocarAviso } from './gravador';

/** o que pode virar aviso: a mensagem do cliente que espera esta pessoa, ou o pedido de atendimento */
export interface EventoDoZap { /** muda a cada mensagem */ chave: string; conversa: string; titulo: string; texto: string; foto: string; /** quando, em ms */ em: number }

/** só o que acabou de chegar: abrir o nads com conversas antigas esperando não toca nem notifica */
export const RECENTE_MS = 10 * 60 * 1000;
const ESPERA_ESCONDIDA_MS = 500;
/** mensagens em seguida: um toque só */
const ENTRE_TOQUES_MS = 3000;
const CHAVE = 'nads-zap-avisados';
const MAX_AVISADOS = 200;

/** Os que ainda não foram avisados e acabaram de chegar. */
export const novosParaAvisar = (eventos: readonly EventoDoZap[], avisados: readonly string[], agora: number): EventoDoZap[] =>
  eventos.filter(e => agora - e.em < RECENTE_MS && !avisados.includes(e.chave));

let naMemoria: string[] = [];
function lerAvisados(): string[] {
  try { const l: unknown = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(l) ? l.map(String) : []; } catch { return naMemoria; }
}
/** Marca e devolve só os que esta aba pegou primeiro. */
export function pegarParaAvisar(eventos: readonly EventoDoZap[], agora: number): EventoDoZap[] {
  const avisados = lerAvisados(), novos = novosParaAvisar(eventos, [...avisados, ...naMemoria], agora);
  if (!novos.length) return novos;
  naMemoria = [...new Set([...avisados, ...naMemoria, ...novos.map(e => e.chave)])].slice(-MAX_AVISADOS);
  try { localStorage.setItem(CHAVE, JSON.stringify(naMemoria)); } catch { /* vale nesta aba */ }
  return novos;
}

const olhandoAgora = () => document.visibilityState === 'visible' && document.hasFocus();
/** A pessoa está com o nads na frente? (minimizado, em outra aba ou atrás de outro programa = não) */
export function useOlhandoONads(): boolean {
  const [olhando, setOlhando] = useState(olhandoAgora);
  useEffect(() => {
    const ver = () => setOlhando(olhandoAgora());
    ver();
    window.addEventListener('focus', ver);
    window.addEventListener('blur', ver);
    document.addEventListener('visibilitychange', ver);
    return () => { window.removeEventListener('focus', ver); window.removeEventListener('blur', ver); document.removeEventListener('visibilitychange', ver); };
  }, []);
  return olhando;
}

export type PermissaoDoAviso = NotificationPermission | 'sem-suporte';
export const permissaoDoAviso = (): PermissaoDoAviso => (typeof Notification === 'undefined' ? 'sem-suporte' : Notification.permission);
/** Pede a permissão (só no clique, que é quando o navegador deixa perguntar). */
export async function pedirPermissaoDoAviso(): Promise<PermissaoDoAviso> {
  try { if (permissaoDoAviso() === 'default') await Notification.requestPermission(); } catch { /* fica como estava */ }
  return permissaoDoAviso();
}

const naTela = new Map<string, Notification>();
/** A notificação do Windows: uma por conversa (a mensagem nova troca a anterior). */
export function notificarNoComputador(e: Pick<EventoDoZap, 'conversa' | 'titulo' | 'texto' | 'foto'>, calada: boolean, aoClicar: () => void): boolean {
  if (permissaoDoAviso() !== 'granted') return false;
  try {
    naTela.get(e.conversa)?.close();
    const n = new Notification(e.titulo, { body: e.texto.slice(0, 200), tag: 'nads-zap-' + e.conversa, silent: calada, ...(e.foto ? { icon: e.foto } : {}) });
    n.onclick = () => { window.focus(); aoClicar(); n.close(); };
    naTela.set(e.conversa, n);
    return true;
  } catch { return false; /* o navegador não deixou: ficam o toque e o número na aba */ }
}
function fecharAsDaTela() { for (const n of naTela.values()) n.close(); naTela.clear(); }

let ultimoToque = 0;
/** Liga os avisos: `lendo` = a conversa que está aberta na frente da pessoa (essa não avisa). */
export function useAvisoDoComputador({ eventos, lendo, olhando, som, toque, abrir }: { eventos: readonly EventoDoZap[]; lendo: string; olhando: boolean; som: boolean; toque: 'zap' | 'coruja'; abrir: (id: string) => void }): void {
  const agora = useRef({ eventos, lendo, olhando, som, toque, abrir });
  agora.current = { eventos, lendo, olhando, som, toque, abrir };
  const chaves = eventos.map(e => e.chave).join('\n');
  useEffect(() => {
    if (!chaves) return;
    const avisar = () => {
      const a = agora.current;
      const novos = pegarParaAvisar(a.eventos, Date.now()).filter(e => e.conversa !== a.lendo);
      if (!novos.length) return;
      // sem um clique na página desde que ela abriu, o navegador não toca: aí o som fica com o Windows
      const podeTocar = a.som && navigator.userActivation?.hasBeenActive !== false;
      if (!a.olhando) for (const e of novos) notificarNoComputador(e, !a.som || podeTocar, () => agora.current.abrir(e.conversa));
      if (podeTocar && Date.now() - ultimoToque > ENTRE_TOQUES_MS) { ultimoToque = Date.now(); try { tocarAviso(a.toque); } catch { /* sem som neste navegador */ } }
    };
    if (agora.current.olhando) { avisar(); return; }
    const t = setTimeout(avisar, ESPERA_ESCONDIDA_MS);
    return () => clearTimeout(t);
  }, [chaves]);
  // voltou para o nads: as notificações que ficaram no canto do Windows saem
  useEffect(() => { if (olhando) fecharAsDaTela(); }, [olhando]);
}
