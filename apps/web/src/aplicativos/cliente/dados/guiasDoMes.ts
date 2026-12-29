// As regras curtas das guias a pagar (a tela de Guias e o total do Início). 16/11/2026 ("muita informação"): cada guia diz só
// quando vence, numa frase curta. 28/12/2026 (as três telas repensadas): uma lista só, por urgência, em vez do mês.
import { areaCliente as ac } from '@nads/core';
import { guiasDoMomento } from './visaoGeral';

const ORDEM: Record<string, number> = { vencida: 0, 'vence hoje': 1, 'a vencer': 2 };

/** As guias a pagar: as que vencem deste mês em diante, a vencida primeiro e depois pela data; com o total e quantas venceram. */
export function guiasAPagar(guias: readonly ac.GuiaDoCliente[], hoje: Date): { guias: ac.GuiaDoCliente[]; total: number; vencidas: number } {
  const todas = guiasDoMomento([...guias], hoje).filter(g => g.situacao in ORDEM)
    .map(g => ({ g, v: ac.dataDoVencimento(g.vencimento)?.getTime() ?? Infinity }))
    .sort((a, b) => ORDEM[a.g.situacao] - ORDEM[b.g.situacao] || a.v - b.v).map(x => x.g);
  return { guias: todas, total: todas.reduce((s, g) => s + g.valor, 0), vencidas: todas.filter(g => g.situacao === 'vencida').length };
}

export type GrupoAPagar = 'vencidas' | 'semana' | 'depois' | 'outros';
/** Os quadros da tela de Guias (29/12/2026, "ficou confuso"): os dois primeiros somam o total do alto; o honorário e o parcelamento ficam à parte. */
export type QuadroDaLista = 'vencidas' | 'avencer' | 'outros';
export const QUADROS_DA_LISTA: { id: QuadroDaLista; rotulo: string }[] = [
  { id: 'vencidas', rotulo: 'Vencidas' }, { id: 'avencer', rotulo: 'A vencer' }, { id: 'outros', rotulo: 'Honorários e parcelamentos' },
];

/** Em que grupo da lista entra, pelo vencimento ('dd/mm/aaaa'). O honorário e o parcelamento nunca aparecem como vencidos (a Área
 *  não sabe se foram pagos): com a data passada, ficam em 'outros'. */
export function grupoAPagar(vencimento: string, hoje: Date, ehGuia: boolean): GrupoAPagar {
  const v = ac.dataDoVencimento(vencimento);
  if (!v) return ehGuia ? 'depois' : 'outros';
  const dias = Math.round((new Date(v.getFullYear(), v.getMonth(), v.getDate()).getTime() - new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime()) / 864e5);
  return dias < 0 ? (ehGuia ? 'vencidas' : 'outros') : dias <= 7 ? 'semana' : 'depois';
}

/** O pedido de uma vez das guias novas de todas as vencidas. */
export const tituloDasGuiasNovas = (guias: readonly ac.GuiaDoCliente[]) =>
  'Guias novas: ' + guias.map(g => ac.rotuloDaGuia(g) + ' (competência ' + g.competencia.slice(5, 7) + '/' + g.competencia.slice(0, 4) + ')').join('; ');

/**
 * A frase de cada guia a pagar (16/11/2026, "muita informação"): só a data, sem o "daqui a N dias". `tom` pinta a frase
 * da vencida e da que vence hoje. A data que não deu para ler fica na situação.
 */
export function quandoVence(situacao: string, vencimento: string): { texto: string; tom: '' | 'vencida' | 'hoje' } {
  const data = vencimento.slice(0, 5);
  const temData = /^\d\d\/\d\d$/.test(data);
  if (situacao === 'vencida') return { texto: temData ? 'Venceu ' + data : 'Vencida', tom: 'vencida' };
  if (situacao === 'vence hoje') return { texto: 'Vence hoje', tom: 'hoje' };
  return { texto: temData ? 'Vence ' + data : 'A pagar', tom: '' };
}

/** Uma guia que o escritório já enviou, para consultar quando não há nada a pagar. */
export interface GuiaEnviada { id: string; tipo: ac.GuiaDoCliente['tipo']; nome: string; /** 'mm/aaaa' */ ref: string; valor: number; /** de onde sai o PDF */ origem: 'guia' | 'documento' }

/**
 * As últimas guias enviadas (28/12/2026; o dono, sobre o cartão vazio: "melhora isso"): as que têm PDF, da competência mais
 * nova para a mais antiga, até o mês dado. Não diz se foi paga (a Área não sabe). O DAS que veio só do PGDAS-D fica de fora.
 */
export function ultimasGuias(emitidas: readonly ac.GuiaDoQuadro[], ateOMes: string, limite: number): GuiaEnviada[] {
  return emitidas.filter(g => (g.documento || (g.id && g.temPdf)) && g.competencia <= ateOMes)
    .sort((a, b) => b.competencia.localeCompare(a.competencia) || b.valor - a.valor)
    .slice(0, limite)
    .map(g => ({
      id: (g.documento || g.id) as string, tipo: g.tipo, nome: ac.rotuloDaGuia(g),
      ref: g.competencia.slice(5, 7) + '/' + g.competencia.slice(0, 4), valor: g.valor, origem: g.documento ? 'documento' : 'guia',
    }));
}

/** as dos dois meses mais novos; se juntas passam de 6, só as do mais novo, para a lista ficar curta (29/12/2026) */
export function doisUltimosMeses(guias: GuiaEnviada[]): GuiaEnviada[] {
  const refs = [...new Set(guias.map(g => g.ref))].slice(0, 2);
  const duas = guias.filter(g => refs.includes(g.ref));
  return duas.length > 6 ? duas.filter(g => g.ref === refs[0]) : duas;
}
