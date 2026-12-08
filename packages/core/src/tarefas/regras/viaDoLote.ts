// Por onde vai cada cliente do lote do DP (08/12/2026: "cade a opcao de whatsapp no dp?" e "Sim, coloca"): a pessoa escolhe
// e-mail ou WhatsApp na revisão; sem escolha, vale a Entrega do cliente nas Configurações do DP (com a chave do WhatsApp
// ligada). A escolha fica nos arquivos do cliente (escolha.via); se vierem diferentes, vale o e-mail. O robô faz a mesma
// conta (robo/lote-dp.js, viaDoGrupo). Só a lógica.

export type ViaDoLote = 'email' | 'whatsapp';

/** A escolha gravada no arquivo ('' = não escolheu). */
export const viaEscolhida = (v: unknown): ViaDoLote | '' => (v === 'email' || v === 'whatsapp' ? v : '');

export function viaDoLote(escolhidas: readonly (ViaDoLote | '' | undefined)[], entrega: string, whatsappLigado: boolean): ViaDoLote {
  if (escolhidas.includes('email')) return 'email';
  if (escolhidas.includes('whatsapp')) return 'whatsapp';
  return whatsappLigado && /whats/i.test(entrega) ? 'whatsapp' : 'email';
}
