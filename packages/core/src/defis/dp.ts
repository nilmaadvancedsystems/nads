// Os totais do DP para a DEFIS (07/12/2026: "pode ler o dp nao tem problema"): muita empresa não tem a folha no contábil.
// defisDp/{codigo}_{ano} = { formato, codigo, ano, geradoEm, origem, versao, json }, gravado pelo robô da noite: só a soma da
// empresa por mês, nada por pessoa. Fica num documento à parte do Fiscal para a regra de leitura poder ser outra.
import type { ApuracaoDaDefis, ColunaDaDre } from './apurar';

export const FORMATO_DO_DP = 'nads-defis-dp';
export const COLECAO_DO_DP = 'defisDp';

const TIPOS = ['salario', 'decimo13', 'ferias', 'rescisao', 'prolabore', 'autonomo', 'irrf', 'gps', 'fgts'] as const satisfies readonly ColunaDaDre[];
export type TipoDoDp = (typeof TIPOS)[number];

export interface TotaisDoDp {
  /** o mês do pagamento (na guia, o seguinte ao da competência), o tipo e o valor */
  folha: [string, TipoDoDp, number][];
  empregados: { inicio: number; fim: number } | null;
}

/** Lê o json do documento; fora do formato combinado, recusa inteiro. */
export function lerTotaisDoDp(json: string): TotaisDoDp {
  const o = JSON.parse(json) as { folha?: unknown; empregados?: { inicio?: unknown; fim?: unknown } | null };
  const serve = (l: unknown) => Array.isArray(l) && l.length === 3 && /^\d{4}-(0[1-9]|1[0-2])$/.test(String(l[0])) && (TIPOS as readonly unknown[]).includes(l[1]) && typeof l[2] === 'number' && Number.isFinite(l[2]);
  if (!Array.isArray(o.folha) || !o.folha.every(serve)) throw new Error('os totais do DP vieram fora do formato');
  const e = o.empregados;
  return { folha: o.folha as TotaisDoDp['folha'], empregados: e && typeof e.inicio === 'number' && typeof e.fim === 'number' ? { inicio: e.inicio, fim: e.fim } : null };
}

/** A apuração com a folha e as guias do DP no lugar das do contábil. A coluna que o DP não tem no ano fica como estava. */
export function comODp(a: ApuracaoDaDefis, dp: TotaisDoDp): ApuracaoDaDefis {
  const doAno = dp.folha.filter(([mes]) => mes.startsWith(a.ano + '-'));
  const tem = new Set<string>(doAno.filter(([, , v]) => v).map(([, tipo]) => tipo));
  // o mês que o contábil ainda não lançou fica fora da comparação: o DP do ano inteiro passava do contábil de meio ano
  const semGps = (i: number) => !a.meses[i].gps && a.mesesSemLancamento.includes(a.ano + '-' + String(i + 1).padStart(2, '0'));
  const doDp = doAno.reduce((s, [mes, tipo, v]) => s + (tipo === 'gps' && !semGps(Number(mes.slice(5)) - 1) ? v : 0), 0);
  // o GPS do DP não tem a parte da empresa (Anexo IV e fora do Simples): se o contábil do ano é maior, vale o contábil
  if (doDp < a.meses.reduce((s, m) => s + m.gps, 0)) tem.delete('gps');
  // …mas nos meses que ele ainda não lançou, o do DP é melhor que nada (30/12/2026)
  const gpsQueFalta = (i: number) => !tem.has('gps') && semGps(i);
  if (!tem.size && !doAno.some(([mes, tipo]) => tipo === 'gps' && gpsQueFalta(Number(mes.slice(5)) - 1))) return a;
  const meses = a.meses.map((m, i) => {
    const novo = { ...m };
    for (const tipo of TIPOS) {
      // a guia não fica negativa: o salário-família que passa do INSS vira crédito, não pagamento
      if (tem.has(tipo) || (tipo === 'gps' && gpsQueFalta(i))) novo[tipo] = Math.max(0, doAno.filter(([mes, t]) => t === tipo && Number(mes.slice(5)) === i + 1).reduce((s, [, , v]) => s + Math.round(v * 100), 0)) / 100;
    }
    return novo;
  });
  const comFolha = new Set(doAno.map(([mes]) => mes));
  return { ...a, meses, mesesSemDados: a.mesesSemDados.filter(m => !comFolha.has(m)), previstos: a.previstos.filter(p => !tem.has(p.split(':')[0])) };
}
