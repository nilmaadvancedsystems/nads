// As janelas que aparecem sozinhas no Início, abertas pelo ⚡ Dados de teste (Vitor, 10/12/2026: "deixa em dados teste todas as
// popups que aparecem nessa tela de inicio, vamos migrar elas para notificacoes, mas vamos fazer os fluxos primeiro"). Só nesta
// aba e com dados de exemplo: nada vai ao banco. Cada janela olha o usePopupDeTeste e mostra o exemplo; fechar volta ao normal.
import { useSyncExternalStore } from 'react';

export type PopupDeTeste = 'cobranca' | 'confirmar-reuniao' | 'confirmar-aviso' | 'certificados' | 'foto' | 'foto-aviso'
  // os avisos prontos com a corujinha (10/12/2026)
  | 'modelo-celular' | 'modelo-redes' | 'modelo-cafe' | 'modelo-cafe2' | 'modelo-horario' | 'modelo-atraso' | 'modelo-banheiro' | 'modelo-chama';

let atual: PopupDeTeste | null = null;
const ouvintes = new Set<() => void>();

export function abrirPopupDeTeste(p: PopupDeTeste | null): void {
  atual = p;
  ouvintes.forEach(f => f());
}
export const fecharPopupDeTeste = () => abrirPopupDeTeste(null);

export function usePopupDeTeste(): PopupDeTeste | null {
  return useSyncExternalStore(f => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => atual);
}
