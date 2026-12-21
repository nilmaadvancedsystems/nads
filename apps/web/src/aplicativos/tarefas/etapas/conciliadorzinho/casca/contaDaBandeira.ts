// A conta contábil de cada bandeira, pelo nome no plano da empresa (Vitor, 21/12/2026: "Conta contabil da bandeira, ja tem no
// balancete, ja puxa isso de uma vez"): o plano é o do balancete da Conferência e o dinâmico da tarefa (usePlanoDaEmpresa). Só a
// conta analítica que casa com o nome da bandeira; a de taxa ou despesa fica de fora. Mais de uma: a do Ativo (o cartão a
// receber; na 429 a "Getnet Adm. Cartões" está no Ativo e no Passivo), depois a "a receber", se sobrar só uma; senão, nenhuma
// (a pessoa informa na tela, como antes).
import type { conciliadorzinho as cz } from '@nads/core';

const PELO_NOME: Record<cz.IdBandeira, RegExp> = {
  cielo: /\bcielo\b/,
  rede: /\brede(card)?\b/,
  getnet: /\bget ?net\b/,
  stone: /\bstone\b/,
  pagbank: /\bpag ?(bank|seguro)\b/,
};
const FORA = /\b(taxas?|tarifas?|despesas?|aluguel)\b|antecipac/;
const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface ContaDoPlano { codigo: string; nome: string; /** do Ativo (undefined = não se sabe) */ ativo?: boolean }

export function contaDaBandeira(b: cz.IdBandeira, plano: readonly ContaDoPlano[]): ContaDoPlano | null {
  let achadas = plano.filter(c => PELO_NOME[b].test(sem(c.nome)) && !FORA.test(sem(c.nome)));
  if (achadas.length > 1 && achadas.some(c => c.ativo)) achadas = achadas.filter(c => c.ativo !== false);
  if (achadas.length === 1) return achadas[0];
  const aReceber = achadas.filter(c => /receber/.test(sem(c.nome)));
  return aReceber.length === 1 ? aReceber[0] : null;
}
