// A janela das Anotações (21/12/2026, o dono: "deixa no estilo popup"): aberta ou fechada, e a página que ela mostra ao abrir
// (a última vista, a escolhida no mini popup do botão, ou uma nova). Um estado só do navegador, para o botão do topo e a janela
// (montada uma vez na casca) falarem entre si.
import { anotacoes as an } from '@nads/core';
import { useSyncExternalStore } from 'react';

let aberta = false;
let ultima = '';
let nova: an.PaginaDeRascunho | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };

export const janelaDasAnotacoes = {
  abrir() { if (!aberta) { aberta = true; avisar(); } },
  fechar() { if (aberta) { aberta = false; avisar(); } },
  /** abre a janela já nesta página (a escolhida no mini popup do botão) */
  abrirNa(id: string) { ultima = id; nova = null; aberta = true; avisar(); },
  /** abre a janela numa página nova, com o cursor no título (o "Nova nota" do mini popup); a página já nasce aqui, para a
   *  janela começar nela sem esperar efeito nenhum */
  abrirNova() { nova = an.novaPagina(); ultima = nova.id; aberta = true; avisar(); },
  /** a página que estava aberta (para reabrir nela) */
  ultima: () => ultima,
  guardarUltima(id: string) { ultima = id; },
  /** a página nova pedida, se houver (ler não consome: o React pode chamar duas vezes) */
  paginaNova: () => nova,
  /** a janela já gravou a página nova */
  esquecerNova() { nova = null; },
};

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export function useJanelaDasAnotacoesAberta(): boolean {
  return useSyncExternalStore(assinar, () => aberta, () => false);
}
