// A janela das Anotações (21/12/2026, o dono: "deixa no estilo popup"): aberta ou fechada, e a última página vista, que volta
// aberta ao reabrir. Um estado só do navegador, para o botão do topo e a janela (montada uma vez na casca) falarem entre si.
import { useSyncExternalStore } from 'react';

let aberta = false;
let ultima = '';
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };

export const janelaDasAnotacoes = {
  abrir() { if (!aberta) { aberta = true; avisar(); } },
  fechar() { if (aberta) { aberta = false; avisar(); } },
  alternar() { aberta = !aberta; avisar(); },
  /** a página que estava aberta (para reabrir nela) */
  ultima: () => ultima,
  guardarUltima(id: string) { ultima = id; },
};

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export function useJanelaDasAnotacoesAberta(): boolean {
  return useSyncExternalStore(assinar, () => aberta, () => false);
}
