// O que se digita na tela da DEFIS (08/12/2026: "cria o lugar pra digitar aluguel e parcelamento na tela"): quase nenhuma
// empresa tem o aluguel e o parcelamento no Alterdata. defisDigitado/{codigo}_{ano}, um valor por coluna e mês; o mês sem
// valor digitado fica com o do Alterdata.
import type { ApuracaoDaDefis, ColunaDaDre } from './apurar';

export const COLECAO_DO_DIGITADO = 'defisDigitado';
export const COLUNAS_DIGITADAS = ['aluguel', 'parcelamento'] as const satisfies readonly ColunaDaDre[];
export type ColunaDigitada = (typeof COLUNAS_DIGITADAS)[number];
/** por coluna, o mês ("01" a "12") e o valor */
export type DigitadoDaDefis = Record<ColunaDigitada, Record<string, number>>;

export const mesDaDefis = (i: number) => String(i + 1).padStart(2, '0');

/** Lê o que veio do banco (ou da tela): só mês e valor que servem. */
export function lerDigitado(d: unknown): DigitadoDaDefis {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  const coluna = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {})
    .filter(([mes, n]) => /^(0[1-9]|1[0-2])$/.test(mes) && typeof n === 'number' && Number.isFinite(n) && n > 0)) as Record<string, number>;
  return { aluguel: coluna(o.aluguel), parcelamento: coluna(o.parcelamento) };
}

/** A apuração com o digitado no lugar do que o Alterdata tem no mês. */
export function comODigitado(a: ApuracaoDaDefis, d: DigitadoDaDefis): ApuracaoDaDefis {
  const doMes = (i: number) => Object.fromEntries(COLUNAS_DIGITADAS.flatMap(c => (d[c][mesDaDefis(i)] ? [[c, d[c][mesDaDefis(i)]]] : [])));
  return {
    ...a,
    meses: a.meses.map((m, i) => ({ ...m, ...doMes(i) })),
    mesesSemDados: a.mesesSemDados.filter(m => !COLUNAS_DIGITADAS.some(c => d[c][m.slice(5)])),
  };
}
