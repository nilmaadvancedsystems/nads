// O que se digita na tela da DEFIS (08/12/2026: "cria o lugar pra digitar aluguel e parcelamento na tela"): quase nenhuma
// empresa tem o aluguel e o parcelamento no Alterdata. defisDigitado/{codigo}_{ano}, um valor por coluna e mês; o mês sem
// valor digitado fica com o do Alterdata.
import type { ApuracaoDaDefis, ColunaDaDre } from './apurar';
import { CELULAS_DIGITAVEIS } from './planilha';

export const COLECAO_DO_DIGITADO = 'defisDigitado';
export const COLUNAS_DIGITADAS = ['aluguel', 'parcelamento'] as const satisfies readonly ColunaDaDre[];
export type ColunaDigitada = (typeof COLUNAS_DIGITADAS)[number];
/** por coluna, o mês ("01" a "12") e o valor; e as células digitadas direto na planilha ("aba!endereço", 09/12/2026) */
export type DigitadoDaDefis = Record<ColunaDigitada, Record<string, number>> & { celulas: Record<string, number | string> };
/** quantas células digitadas cabem num documento (a regra do banco confere o mesmo) */
export const MAXIMO_DE_CELULAS = 400;

export const mesDaDefis = (i: number) => String(i + 1).padStart(2, '0');

/** Lê o que veio do banco (ou da tela): só mês e valor que servem. */
export function lerDigitado(d: unknown): DigitadoDaDefis {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  const coluna = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {})
    .filter(([mes, n]) => /^(0[1-9]|1[0-2])$/.test(mes) && typeof n === 'number' && Number.isFinite(n) && n > 0)) as Record<string, number>;
  const celulas = Object.fromEntries(Object.entries(o.celulas && typeof o.celulas === 'object' ? o.celulas : {})
    .filter(([c, v]) => CELULAS_DIGITAVEIS.has(c) && ((typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 120)))
    .slice(0, MAXIMO_DE_CELULAS)) as Record<string, number | string>;
  return { aluguel: coluna(o.aluguel), parcelamento: coluna(o.parcelamento), celulas };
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
