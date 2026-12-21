// A janela do WhatsApp em qualquer tela do nads (19/12/2026: "quero que o whatsapp ... saia de um módulo e vire um popup"):
// quem quiser abri-la chama abrirWhatsapp, sem importar a tela. O detail do evento é o PedidoDoWhatsapp: o id da conversa, o
// número (com DDD) ou '' (só abre a janela), e a empresa quando quem chama já sabe. O pedido feito antes de a janela estar
// montada (o link antigo do módulo) fica guardado e ela o pega.
import { robos } from '@nads/core';

/** o evento que abre a janela do WhatsApp (o detail é o PedidoDoWhatsapp) */
export const ABRIR_A_CONVERSA = 'zap-abrir-conversa';

/** 19/12/2026: a empresa vai junto, para a conversa ainda não carregada abrir já com o nome e o código (e não em branco) */
export type PedidoDoWhatsapp = { pedido: string; empresa?: string; codigo?: string; nome?: string };

// 19/12/2026: o pedido guardado vale alguns segundos (o tempo de a janela montar); o antigo não abre a janela sozinho mais tarde
const VALIDADE_DO_PEDIDO_MS = 15000;
let pendente: { p: PedidoDoWhatsapp; em: number } | null = null;

/** Abre a janela do WhatsApp; com o id da conversa ou um número, já nela (e a empresa, se quem chama sabe). */
export function abrirWhatsapp(conversaOuNumero = '', de: Omit<PedidoDoWhatsapp, 'pedido'> = {}): void {
  const p: PedidoDoWhatsapp = { ...de, pedido: conversaOuNumero };
  pendente = { p, em: Date.now() };
  window.dispatchEvent(new CustomEvent<PedidoDoWhatsapp>(ABRIR_A_CONVERSA, { detail: p }));
}

/** o pedido que ninguém atendeu ainda (null = nenhum); pegar apaga */
export function pegarPedidoDoWhatsapp(): PedidoDoWhatsapp | null {
  const p = pendente;
  pendente = null;
  return p && Date.now() - p.em < VALIDADE_DO_PEDIDO_MS ? p.p : null;
}

/**
 * Os números de quem pediu na tarefa que o robô abriu pelo WhatsApp (19/12/2026), do pedido mais novo para o mais velho e sem
 * repetir. Só as linhas do robô contam: "O cliente pediu ajuda ... (38) 99999-8888" e o "— Novo pedido ... —" quando traz o
 * número de quem pediu de novo; um telefone que o cliente escreveu nas "Últimas mensagens" não vira botão.
 */
export function numerosDaTarefaDoZap(descricao: string): string[] {
  const achados: string[] = [];
  for (const linha of String(descricao || '').split('\n')) {
    if (!/^…?(O cliente pediu ajuda|— Novo pedido)/.test(linha.trim())) continue;
    const n = robos.numeroDoWhatsapp(/\(\d{2}\) \d{4,5}-\d{4}/.exec(linha)?.[0]);
    if (n) achados.push(n);
  }
  const vistos = new Set<string>();
  return achados.reverse().filter(n => { const id = robos.idDaConversa(n); if (vistos.has(id)) return false; vistos.add(id); return true; });
}
