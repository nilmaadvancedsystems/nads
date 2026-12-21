// O suporte aberto pelo popup da foto de perfil (21/12/2026: "coloca o botao de suporte como opcao no popup de perfil e deixa
// apenas o whatsapp la em baixo"): o balão continua sendo um só, montado na casca; o item "Suporte" do popup pede para abrir, e o
// balão conta aqui os pedidos em aberto, que aparecem no item.
import { useSyncExternalStore } from 'react';

export interface EstadoDoSuporte { pedidos: number; aviso: '' | 'responder' | 'testar' }

let estado: EstadoDoSuporte = { pedidos: 0, aviso: '' };
let pedidoDeAbrir = 0;
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

/** o item "Suporte" do popup da foto: o balão abre na próxima vez que se desenhar */
export function abrirSuporte() { pedidoDeAbrir++; avisar(); }
export const usePedidoDeAbrirOSuporte = () => useSyncExternalStore(assinar, () => pedidoDeAbrir, () => 0);

/** o balão conta os pedidos em aberto (o item do popup mostra o número) */
export function contarSuporte(novo: EstadoDoSuporte) {
  if (novo.pedidos === estado.pedidos && novo.aviso === estado.aviso) return;
  estado = novo;
  avisar();
}
export const useEstadoDoSuporte = () => useSyncExternalStore(assinar, () => estado, () => estado);
