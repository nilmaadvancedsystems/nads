// O popup da foto de perfil aberto (um só, em qualquer tela): a notificação do sistema da chamada na mesa abre ele.
import { useSyncExternalStore } from 'react';

let aberto = false;
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };
export function abrirPopupDoPerfil() { aberto = true; avisar(); }
export function mudarPopupDoPerfil(v: boolean) { aberto = v; avisar(); }
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const usePopupDoPerfilAberto = () => useSyncExternalStore(assinar, () => aberto, () => false);

// A central de notificações em janela (Vitor, 10/12/2026: "coloca isso em uma popup, a central de notificacoes"): o sino ao lado
// da foto e o "Ver todas" do popup da foto abrem ela, em qualquer tela.
let central = false;
export function abrirCentralDeNotificacoes() { central = true; aberto = false; avisar(); }
export function fecharCentralDeNotificacoes() { central = false; avisar(); }
export const useCentralDeNotificacoesAberta = () => useSyncExternalStore(assinar, () => central, () => false);

// A tarefa aberta por uma notificação (a central ou o popup da foto), em qualquer tela (11/12/2026: clicar só marcava como lida,
// porque a tarefa só se desenhava no Início).
let tarefa: string | null = null;
export function abrirTarefaDaNotificacao(id: string) { tarefa = id; avisar(); }
export function fecharTarefaDaNotificacao() { tarefa = null; avisar(); }
export const useTarefaDaNotificacao = () => useSyncExternalStore(assinar, () => tarefa, () => null);

// A janela dos Feedbacks (o envelope do pé da gaveta), que a notificação do pedido novo também abre (28/12/2026).
let feedbacks = false;
export function abrirFeedbacks() { feedbacks = true; central = false; avisar(); }
export function fecharFeedbacks() { feedbacks = false; avisar(); }
export const useFeedbacksAbertos = () => useSyncExternalStore(assinar, () => feedbacks, () => false);
