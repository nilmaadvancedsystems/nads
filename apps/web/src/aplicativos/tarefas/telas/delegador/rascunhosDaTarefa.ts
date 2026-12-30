// O rascunho da tarefa nova (Vitor, 04/12/2026: "deixa um botão de salvar, que vira rascunho"): o Salvar rascunho guarda o que
// a pessoa já escreveu (o cliente, o título, o prazo, quem recebe, o checklist) neste navegador, sem criar a tarefa nem avisar
// ninguém. No Início, o botão Rascunhos abre de volta; criar a tarefa (ou excluir o rascunho) tira ele da lista. Os anexos ainda
// não escolhidos não ficam guardados (são arquivos).
import { entregas, tarefas } from '@nads/core';
import { useSyncExternalStore } from 'react';

type Rascunho = tarefas.delegadas.Rascunho;
type TipoDaEntrega = (typeof entregas.TIPOS_DA_ENTREGA_DA_TAREFA)[number]['valor'];

export interface RascunhoGuardado {
  id: string;
  /** quando foi salvo (ISO) */
  em: string;
  r: Rascunho;
  /** o prazo como estava na tela (dd/mm/aaaa) */
  prazoTexto: string;
  /** o Delegar ligado ou desligado (null = a pessoa não mexeu) */
  delegar: boolean | null;
  /** a repetição, quantas vezes, os links e o tipo da entrega ao office boy (30/12/2026); os rascunhos de antes não têm */
  repete?: tarefas.recorrencia.Repeticao;
  vezes?: string;
  links?: string[];
  tipoDaEntrega?: TipoDaEntrega;
}

const PREFIXO = 'nads-rascunhos-tarefa|';
const EVENTO = 'nads-rascunhos-tarefa';
/** o prefixo do alvo da janela: 'rascunho:<id>' */
export const ALVO_RASCUNHO = 'rascunho:';

const vazio: RascunhoGuardado[] = [];
const cache = new Map<string, { bruto: string | null; lista: RascunhoGuardado[] }>();

/** os campos de 30/12/2026, só com o que a tela oferece (o que veio torto fica de fora) */
function lerOpcionais({ repete, vezes, links, tipoDaEntrega, ...resto }: RascunhoGuardado): RascunhoGuardado {
  return {
    ...resto,
    ...(tarefas.recorrencia.REPETICOES.some(x => x.valor === repete) ? { repete } : {}),
    ...(typeof vezes === 'string' && /^\d{1,3}$/.test(vezes) ? { vezes } : {}),
    ...(Array.isArray(links) ? { links: links.filter(x => typeof x === 'string' && !!x) } : {}),
    ...(entregas.TIPOS_DA_ENTREGA_DA_TAREFA.some(x => x.valor === tipoDaEntrega) ? { tipoDaEntrega } : {}),
  };
}

function ler(uid: string): RascunhoGuardado[] {
  if (!uid) return vazio;
  let bruto: string | null;
  try { bruto = localStorage.getItem(PREFIXO + uid); } catch { return vazio; }
  const ja = cache.get(uid);
  if (ja && ja.bruto === bruto) return ja.lista;
  let lista: RascunhoGuardado[];
  try {
    const v = bruto ? JSON.parse(bruto) : [];
    lista = Array.isArray(v) ? v.filter(x => x && typeof x.id === 'string' && x.r && typeof x.r === 'object').map(lerOpcionais) : vazio;
  } catch { lista = vazio; }
  cache.set(uid, { bruto, lista });
  return lista;
}

function gravar(uid: string, lista: RascunhoGuardado[]) {
  try { localStorage.setItem(PREFIXO + uid, JSON.stringify(lista)); } catch { /* sem espaço: não guarda */ }
  window.dispatchEvent(new Event(EVENTO));
}

export function rascunhosDe(uid: string): RascunhoGuardado[] { return ler(uid); }

export function rascunhoGuardado(uid: string, id: string): RascunhoGuardado | null {
  return ler(uid).find(x => x.id === id) || null;
}

/** Guarda (ou troca, com o mesmo id) e devolve o id. */
export function guardarRascunho(uid: string, item: Omit<RascunhoGuardado, 'id' | 'em'> & { id?: string }): string {
  const id = item.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const novo: RascunhoGuardado = { ...item, id, em: new Date().toISOString() };
  gravar(uid, [novo, ...ler(uid).filter(x => x.id !== id)]);
  return id;
}

export function apagarRascunho(uid: string, id: string) {
  gravar(uid, ler(uid).filter(x => x.id !== id));
}

function assinar(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener('storage', aviso);
  return () => { window.removeEventListener(EVENTO, aviso); window.removeEventListener('storage', aviso); };
}

/** Os rascunhos da pessoa, o mais novo primeiro (desenha de novo quando muda, nesta aba ou em outra). */
export function useRascunhosDaTarefa(uid: string): RascunhoGuardado[] {
  return useSyncExternalStore(assinar, () => ler(uid), () => vazio);
}
