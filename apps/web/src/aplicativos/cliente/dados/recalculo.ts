// O pedido de recalcular guias vencidas (29/12/2026): a data de cada uma e o texto que chega ao escritório.
export interface ItemDoRecalculo { nome: string; /** 'mm/aaaa' */ ref: string; valor: string; /** 'dd/mm/aaaa' */ data: string }

/** Por que a data não serve ('' = serve): tem de existir no calendário e ser de hoje em diante. `hoje` é 'aaaa-mm-dd'. */
export function erroDaData(data: string, hoje: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data);
  const d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
  if (!m || !d || d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return 'Escreva o dia como DD/MM/AAAA';
  return m[3] + '-' + m[2] + '-' + m[1] < hoje ? 'Escolha de hoje em diante' : '';
}

export const textoDoRecalculo = (itens: readonly ItemDoRecalculo[]) =>
  'Recalcular ' + (itens.length === 1 ? 'guia' : 'guias') + '\n\n' + itens.map(i => i.nome + ', competência ' + i.ref + ', ' + i.valor + ', para pagar em ' + i.data).join('\n');

/** As guias do texto que textoDoRecalculo escreveu; [] = não é um pedido de recálculo. */
export function recalculoDoTexto(texto: string): ItemDoRecalculo[] {
  const [titulo, ...linhas] = texto.split('\n');
  if (!/^Recalcular guias?$/.test(titulo.trim())) return [];
  return linhas.flatMap(l => {
    const m = /^(.+), competência (.+?), (R\$.+), para pagar em (\d{2}\/\d{2}\/\d{4})$/.exec(l.trim());
    return m ? [{ nome: m[1], ref: m[2], valor: m[3], data: m[4] }] : [];
  });
}
