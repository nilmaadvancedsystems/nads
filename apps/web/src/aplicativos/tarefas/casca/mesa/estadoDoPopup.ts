// O popup da foto de perfil aberto (um só, em qualquer tela): a notificação do sistema da chamada na mesa abre ele.
import { useSyncExternalStore } from 'react';

let aberto = false;
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };
export function abrirPopupDoPerfil() { aberto = true; avisar(); }
export function mudarPopupDoPerfil(v: boolean) { aberto = v; avisar(); }
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const usePopupDoPerfilAberto = () => useSyncExternalStore(assinar, () => aberto, () => false);
