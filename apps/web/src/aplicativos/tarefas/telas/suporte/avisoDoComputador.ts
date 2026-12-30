// O aviso do Nadszap fora da página (22/12/2026: "nao ta caindo notificacao quando ta com o nads minimizado ... nem reproduzindo
// som"): a notificação do Windows, com o nads minimizado ou atrás de outra janela, e o toque, com a janela do Nadszap aberta ou não.
// Um lugar só para os dois (antes o toque morava nos cartões do canto, que não existem com a janela aberta). Com o nads em mais de
// uma aba, só uma avisa: a primeira que marca no navegador; a aba escondida espera um pouco, para a que está à vista marcar antes.
import { robos } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { tocarAviso } from './gravador';

/** o que pode virar aviso: a mensagem do cliente que espera esta pessoa, ou o pedido de atendimento */
export interface EventoDoZap { /** muda a cada mensagem */ chave: string; conversa: string; titulo: string; texto: string; foto: string; /** a letra de quem não tem foto */ inicial: string; /** quando, em ms */ em: number; /** o pedido de atendimento: o botão é Aceitar */ pedido?: boolean; /** o mesmo texto, separado, para o cartão do aplicativo do Windows */ partes?: PartesDoAviso; /** até quando dar tempo de a IA responder, em ms (a que ela resolver sai da lista e não avisa) */ aguardaAte?: number }
export interface PartesDoAviso { nome: string; linha: string; itens: string[]; /** respostas de um clique */ rapidas?: string[]; /** dá para deixar com a IA */ podeIa?: boolean }
/** o que os botões da notificação fazem */
export interface AcoesDoAviso { abrir: (id: string) => void; aceitar: (id: string) => void; /** manda ao cliente; o motivo se não foi ('' = foi) */ responder: (id: string, texto: string) => Promise<string>; /** a IA responde no lugar da pessoa; o motivo se não deu */ paraAIa?: (id: string) => Promise<string> }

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

/** Uma notificação por conversa: a do pedido de atendimento ganha da mensagem, e a mensagem de quem espera o aceite também traz o Aceitar. */
export function umPorConversa(novos: readonly EventoDoZap[], todos: readonly EventoDoZap[]): EventoDoZap[] {
  const pedindo = new Set(todos.filter(e => e.pedido).map(e => e.conversa)), saem = new Map<string, EventoDoZap>();
  for (const e of novos) if (e.pedido || !saem.get(e.conversa)?.pedido) saem.set(e.conversa, pedindo.has(e.conversa) ? { ...e, pedido: true } : e);
  return [...saem.values()];
}

/**
 * A mensagem é com esta pessoa? Com atendimento aberto, só quem aceitou (antes do aceite, quem recebeu o pedido): quem vê todas as
 * conversas não é avisado da dos outros (o dono, 22/12/2026: "só quando precisasse de mim"). Sem ninguém marcado, avisa todos; se
 * quem cuida não recebe mais (`recebe`: saiu, foi desativado), também (30/12/2026).
 */
export function eComEsta(a: { status: string; aceitoPor?: { uid: string } | null; responsaveis: readonly string[] } | null | undefined, uid: string, recebe: (uid: string) => boolean = () => true): boolean {
  if (a?.status !== 'aberto') return true;
  const cuidam = a.aceitoPor ? [a.aceitoPor.uid] : a.responsaveis;
  return cuidam.includes(uid) || !cuidam.some(recebe);
}

/**
 * A conversa sem protocolo está com outra pessoa? Quem vê todas não é avisado (30/12/2026, o dono: "só quem atende"). São três casos:
 * redirecionada, enquanto a marca vale (ninguém da equipe escreveu depois dela); o atendimento frequente com uma pessoa (nas férias
 * dela, com quem cobre); e a que um colega respondeu há pouco (a conversa fica com ele por FICA_COM_A_PESSOA_MS). Só vale se quem
 * atende está na espera e ainda recebe: senão, ninguém seria avisado. Sem saber quem é a pessoa, avisa.
 */
export function estaComOutro(c: ConversaSemProtocolo, uid: string, recebe: (uid: string) => boolean = () => true): boolean {
  if (!uid || c.atendimento?.status === 'aberto') return false;
  const atende = (u: string | undefined) => !!u && u !== uid && c.esperaDe.includes(u) && recebe(u);
  const pessoa = c.frequente?.pessoa;
  if (pessoa === uid) return false;
  // o frequente ligado com a conversa já na espera do setor: vale a pessoa dele, mesmo com esta na lista
  if (atende(pessoa)) return true;
  if (c.esperaDe.includes(uid)) return false;
  if (pessoa) return c.esperaDe.some(atende);
  const marca = c.redirecionada, daEquipe = c.mensagens.filter(m => m.de === 'equipe'), respondeu = daEquipe[daEquipe.length - 1];
  if (marca && c.esperaDe.some(u => marca.para.includes(u) && atende(u)) && !daEquipe.some(m => m.em > marca.em)) return true;
  const agora = Date.parse(c.mensagens[c.mensagens.length - 1]?.em || '');
  // o "menu" devolve a conversa à Sona: a partir dele ela não é mais de quem respondeu (30/12/2026)
  if (respondeu && c.mensagens.slice(c.mensagens.indexOf(respondeu) + 1).some(m => m.de === 'cliente' && robos.pediuOMenu(m.texto || ''))) return false;
  return !!respondeu && atende(respondeu.uid) && agora - Date.parse(respondeu.em) < robos.FICA_COM_A_PESSOA_MS;
}
export interface ConversaSemProtocolo {
  atendimento?: { status: string } | null; redirecionada?: { para: readonly string[]; em: string } | null; frequente?: { pessoa?: string } | null;
  esperaDe: readonly string[]; mensagens: readonly { de: string; em: string; uid?: string; texto?: string }[];
}

/**
 * O que pode avisar: os pedidos e as mensagens. O pedido avisa sempre (22/12/2026: a IA passou para a equipe depois que a pessoa já
 * tinha visto a mensagem, e nada avisava); o botão Aceitar, só com o cartão do pedido ligado nesta tela.
 */
export const paraAvisar = (e: { pedidos: readonly EventoDoZap[]; mensagens: readonly EventoDoZap[] }, comAceitar: boolean): EventoDoZap[] =>
  [...e.pedidos.map(p => (comAceitar ? p : { ...p, pedido: false })), ...e.mensagens];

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

// ---------- a notificação do Windows ----------
// Com o ajudante (nadszap-avisos.js), ela tem botões e o campo de resposta; sem ele, sai a simples, em que só o clique abre a conversa.

const TAG = 'nads-zap-';
const estaAba = Math.random().toString(36).slice(2);
let ajudante: Promise<ServiceWorkerRegistration | null> | null = null;
function pegarAjudante(): Promise<ServiceWorkerRegistration | null> {
  ajudante ??= (async () => {
    try { await navigator.serviceWorker.register('/nadszap-avisos.js'); return await navigator.serviceWorker.ready; } catch { return null; }
  })();
  return ajudante;
}

const LADO = 128;
const icones = new Map<string, string>();
/** A foto redonda, como no WhatsApp; sem foto, a letra na cor do nads. */
async function iconeRedondo(foto: string, inicial: string): Promise<string> {
  const chave = foto || inicial, ja = icones.get(chave);
  if (ja) return ja;
  try {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    if (!x) return foto;
    c.width = c.height = LADO;
    x.beginPath(); x.arc(LADO / 2, LADO / 2, LADO / 2, 0, Math.PI * 2); x.clip();
    if (foto) {
      const i = new Image();
      i.src = foto;
      await i.decode();
      const m = Math.min(i.naturalWidth, i.naturalHeight);
      x.drawImage(i, (i.naturalWidth - m) / 2, (i.naturalHeight - m) / 2, m, m, 0, 0, LADO, LADO);
    } else {
      x.fillStyle = '#B0262D'; x.fillRect(0, 0, LADO, LADO);
      x.fillStyle = '#fff'; x.font = '600 64px "Segoe UI", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(inicial || 'N', LADO / 2, LADO / 2 + 4);
    }
    const url = c.toDataURL('image/png');
    icones.set(chave, url);
    return url;
  } catch { return foto; }
}

/** os botões: no pedido, Aceitar; na mensagem, o campo para responder ali mesmo */
const botoesDe = (e: Pick<EventoDoZap, 'pedido'>) => (e.pedido ? [{ action: 'aceitar', title: 'Aceitar' }, { action: 'abrir', title: 'Abrir' }]
  : [{ action: 'responder', type: 'text', title: 'Responder', placeholder: 'Escreva a resposta' }, { action: 'abrir', title: 'Abrir' }]);

// O aplicativo do Windows (programas/nadszap-windows, 22/12/2026): o nads aberto nele ganha esta ponte, e o aviso é o cartão do
// aplicativo, que não some sozinho e responde ali mesmo. No navegador ela não existe e sai a notificação do Windows.
interface PonteDoAplicativo { mostrar: (aviso: object) => void; pendentes: (conversas: string[]) => void; fecharTodas: () => void; aoAgir: (f: (p: { acao: string; conversa: string; texto?: string }) => Promise<string>) => void; /** "Não avisar por 1 hora" ligado (falta no aplicativo antigo) */ calado?: () => boolean }
export const aplicativoDoWindows = (): PonteDoAplicativo | null => (window as { nadszapApp?: PonteDoAplicativo }).nadszapApp || null;

const simples = new Map<string, Notification>();
/** A notificação do Windows: uma por conversa (a mensagem nova troca a anterior). */
export async function notificarNoComputador(e: Pick<EventoDoZap, 'conversa' | 'titulo' | 'texto' | 'foto' | 'inicial' | 'pedido' | 'partes'> & { em?: number }, calada: boolean, aoClicar: () => void, botoes = true): Promise<void> {
  const ponte = aplicativoDoWindows();
  if (ponte) {
    ponte.mostrar({ conversa: e.conversa, foto: e.foto, inicial: e.inicial, pedido: !!e.pedido, em: e.em || Date.now(), ...(e.partes || { nome: e.titulo, linha: '', itens: e.texto.split('\n') }) });
    return;
  }
  if (permissaoDoAviso() !== 'granted') return;
  const icone = await iconeRedondo(e.foto, e.inicial);
  const base = { body: e.texto, tag: TAG + e.conversa, silent: calada, ...(icone ? { icon: icone } : {}) };
  const sw = botoes ? await pegarAjudante() : null;
  try {
    if (sw) {
      // actions e renotify (a que troca a anterior aparece de novo) faltam no tipo do TypeScript
      await sw.showNotification(e.titulo, { ...base, renotify: true, actions: botoesDe(e), data: { tipo: 'nadszap', aba: estaAba, conversa: e.conversa } } as NotificationOptions);
      return;
    }
  } catch { /* o ajudante falhou: vai a simples */ }
  try {
    simples.get(e.conversa)?.close();
    const n = new Notification(e.titulo, base);
    n.onclick = () => { window.focus(); aoClicar(); n.close(); };
    simples.set(e.conversa, n);
  } catch { /* o navegador não deixou: ficam o toque e o número na aba */ }
}
function fecharAsDaTela() {
  aplicativoDoWindows()?.fecharTodas();
  for (const n of simples.values()) n.close();
  simples.clear();
  void ajudante?.then(async sw => { for (const n of (await sw?.getNotifications()) || []) if (n.tag.startsWith(TAG)) n.close(); }).catch(() => { /* ficam no canto do Windows */ });
}

let ultimoToque = 0;
/** Liga os avisos: `lendo` = a conversa que está aberta na frente da pessoa (essa não avisa). */
export function useAvisoDoComputador({ eventos, lendo, olhando, som, toque, abrir, aceitar, responder, paraAIa }: { eventos: readonly EventoDoZap[]; lendo: string; olhando: boolean; som: boolean; toque: 'zap' | 'coruja' } & AcoesDoAviso): void {
  const agora = useRef({ eventos, lendo, olhando, som, toque, abrir, aceitar, responder, paraAIa });
  agora.current = { eventos, lendo, olhando, som, toque, abrir, aceitar, responder, paraAIa };
  const chaves = eventos.map(e => e.chave).join('\n');
  const houve = useRef(false);
  useEffect(() => {
    // o cartão da conversa respondida ou lida em outro lugar sai, e o da que a IA está respondendo também (se ela não resolver,
    // volta); na partida as conversas ainda não chegaram: a lista vazia não quer dizer que ninguém espera
    const pendentes = () => {
      if (!chaves && !houve.current) return;
      houve.current = true;
      aplicativoDoWindows()?.pendentes([...new Set(agora.current.eventos.filter(e => (e.aguardaAte || 0) <= Date.now()).map(e => e.conversa))]);
    };
    if (!chaves) { pendentes(); return; }
    const avisar = () => {
      const a = agora.current;
      const novos = pegarParaAvisar(a.eventos.filter(e => (e.aguardaAte || 0) <= Date.now()), Date.now()).filter(e => e.conversa !== a.lendo);
      if (!novos.length) return;
      // sem um clique na página desde que ela abriu, o navegador não toca: aí o som fica com o Windows
      // "Não avisar por 1 hora" no aplicativo: sem toque; o cartão vai assim mesmo, e o aplicativo o mostra quando a hora acabar
      const podeTocar = a.som && !aplicativoDoWindows()?.calado?.() && (!!aplicativoDoWindows() || navigator.userActivation?.hasBeenActive !== false);
      if (!a.olhando) for (const e of umPorConversa(novos, a.eventos)) void notificarNoComputador(e, !a.som || podeTocar, () => agora.current.abrir(e.conversa));
      if (podeTocar && Date.now() - ultimoToque > ENTRE_TOQUES_MS) { ultimoToque = Date.now(); try { tocarAviso(a.toque); } catch { /* sem som neste navegador */ } }
    };
    let t = 0;
    const rodar = () => {
      avisar();
      pendentes();
      const falta = Math.min(...agora.current.eventos.map(e => (e.aguardaAte || 0) - Date.now()).filter(x => x > 0));
      if (Number.isFinite(falta)) t = window.setTimeout(rodar, falta + 50);
    };
    if (agora.current.olhando) rodar(); else t = window.setTimeout(rodar, ESPERA_ESCONDIDA_MS);
    return () => clearTimeout(t);
  }, [chaves]);
  // o aplicativo: o que a pessoa fez no cartão
  useEffect(() => {
    aplicativoDoWindows()?.aoAgir(async ({ acao, conversa, texto }) => {
      if (acao === 'responder') return agora.current.responder(conversa, texto || '');
      if (acao === 'ia') return agora.current.paraAIa?.(conversa) ?? 'Abra a conversa para passar para a IA.';
      if (acao === 'aceitar') agora.current.aceitar(conversa); else agora.current.abrir(conversa);
      return '';
    });
  }, []);
  // o clique, o Aceitar e a resposta escrita na notificação chegam pelo ajudante; só a aba que mostrou o aviso atende
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const ouvir = (m: MessageEvent<{ tipo?: string; aba?: string; conversa?: string; acao?: string; texto?: string } | undefined>) => {
      const d = m.data;
      if (d?.tipo !== 'nadszap' || d.aba !== estaAba || !d.conversa) return;
      m.ports[0]?.postMessage('ok');
      const id = d.conversa, texto = d.texto || '';
      if (d.acao === 'aceitar') agora.current.aceitar(id);
      else if (d.acao !== 'responder') agora.current.abrir(id);
      else void agora.current.responder(id, texto).then(motivo => {
        if (motivo) void notificarNoComputador({ conversa: id, titulo: /na fila/i.test(motivo) ? 'A resposta está na fila' : 'Não enviei a resposta', texto: motivo + '\nVocê escreveu: ' + texto, foto: '', inicial: '!' }, false, () => agora.current.abrir(id));
      });
    };
    sw.addEventListener('message', ouvir);
    return () => sw.removeEventListener('message', ouvir);
  }, []);
  // voltou para o nads: as notificações que ficaram no canto do Windows saem
  useEffect(() => { if (olhando) fecharAsDaTela(); }, [olhando]);
}
