// A escolha de uma nota fora do comum (17/12/2026, NB-06: valor diferente, sentido oposto, parcela já paga…): em vez da caixa nativa
// do navegador (window.confirm, fora do visual do nads e bloqueada em alguns navegadores), a janela pede a confirmação dentro dela.
// Aqui só a decisão, sem a tela: sem problema, grava; com problema, não grava e pede a confirmação.

export interface ConfirmacaoDaNota<T> { escolha: T; problemas: readonly string[] }

/** o clique (ou o Enter) numa nota: o que gravar agora e o que pedir para confirmar (nunca os dois) */
export function aoEscolherNota<T>(escolha: T, problemas: readonly string[]): { gravar: T | null; confirmar: ConfirmacaoDaNota<T> | null } {
  return problemas.length ? { gravar: null, confirmar: { escolha, problemas } } : { gravar: escolha, confirmar: null };
}
