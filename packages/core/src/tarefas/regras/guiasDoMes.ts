// Duas ou mais guias da mesma competência (28/12/2026), no FGTS (mensal e rescisória) e no INSS (um DARF de cada verba):
// somam quando cobrem pessoas ou códigos diferentes. A guia igual (o mesmo conteúdo com outro número) conta uma vez. Quando
// uma repete parte da outra, não dá para saber se é complementar ou substituta: não soma, e a tela avisa.

export interface GuiasDoMes<G> {
  /** as que entram na conta (em dúvida, só a primeira) */
  somam: G[];
  emDuvida: boolean;
  /** o que a pessoa precisa saber ('' = nada) */
  aviso: string;
}

/** cobre: as pessoas (FGTS) ou os códigos (INSS) da guia; retrato: o conteúdo, para achar a guia igual */
export function guiasDoMes<G extends { numero: string }>(mes: string, doMes: readonly G[], cobre: (g: G) => string[], retrato: (g: G) => string): GuiasDoMes<G> {
  if (doMes.length < 2) return { somam: [...doMes], emDuvida: false, aviso: '' };
  const unicas = doMes.filter((g, i) => doMes.findIndex(x => retrato(x) === retrato(g)) === i);
  const vistos = new Set<string>();
  let emDuvida = false;
  for (const g of unicas.length > 1 ? unicas : []) {
    const chaves = new Set(cobre(g));
    if (!chaves.size || [...chaves].some(k => vistos.has(k))) emDuvida = true;
    for (const k of chaves) vistos.add(k);
  }
  const ref = mes.slice(5, 7) + '/' + mes.slice(0, 4);
  const numeros = (gs: readonly G[]) => gs.map(g => g.numero).join(', ');
  const aviso = emDuvida
    ? 'Guias de ' + ref + ' (' + numeros(doMes) + '): uma repete parte da outra e não dá para saber se é complementar ou se substitui. Nada foi somado nem sugerido neste mês: confira, tire as guias e importe só as que valem.'
    : unicas.length < doMes.length
      ? 'Guias de ' + ref + ' (' + numeros(doMes) + '): há guia repetida (o mesmo conteúdo com outro número), contada uma vez só. Confira.'
      : '';
  return { somam: emDuvida ? unicas.slice(0, 1) : unicas, emDuvida, aviso };
}
