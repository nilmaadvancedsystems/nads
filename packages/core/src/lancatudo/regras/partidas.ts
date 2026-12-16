// As partidas da linha (16/12/2026, o "Associar conta contábil" do Mister Contador): juros, multa, desconto e tarifa ao lado
// do principal. O principal é o que sobra do valor do banco: numa saída, juros, multa e tarifa fizeram sair mais e o desconto
// fez sair menos; numa entrada, juros e multa fizeram entrar mais, e desconto e tarifa fizeram entrar menos.
import type { PartidaDaLinha, TipoDaPartida } from '../tipos';

export const TIPOS_DE_PARTIDA: readonly TipoDaPartida[] = ['juros', 'multa', 'desconto', 'tarifa'];

/** +1: a partida soma ao valor do banco (do mesmo lado do principal); −1: abate (do lado contrário). */
export function sinalDaPartida(tipo: TipoDaPartida, entrada: boolean): 1 | -1 {
  if (tipo === 'desconto') return -1;
  if (tipo === 'tarifa') return entrada ? -1 : 1;
  return 1;
}

/** O principal em centavos (positivo): o valor do banco menos o que as partidas somaram, mais o que abateram. */
export function valorDoPrincipal(valorDoBanco: number, partidas: readonly PartidaDaLinha[] | undefined): number {
  const entrada = valorDoBanco > 0;
  return Math.abs(valorDoBanco) - (partidas || []).reduce((s, p) => s + sinalDaPartida(p.tipo, entrada) * p.valor, 0);
}

/** O que está errado nas partidas (sem conta, sem valor, ou o principal não fica positivo); null = certas. */
export function problemaDasPartidas(valorDoBanco: number, partidas: readonly PartidaDaLinha[] | undefined): string | null {
  for (const p of partidas || []) {
    if (!p.conta.trim()) return 'Falta a conta d' + (p.tipo === 'multa' || p.tipo === 'tarifa' ? 'a ' : 'o ') + p.tipo + '.';
    if (!(p.valor > 0)) return 'Falta o valor d' + (p.tipo === 'multa' || p.tipo === 'tarifa' ? 'a ' : 'o ') + p.tipo + '.';
  }
  if (valorDoPrincipal(valorDoBanco, partidas) <= 0) return 'As partidas passam do valor do banco: o principal ficaria zerado ou negativo.';
  return null;
}
