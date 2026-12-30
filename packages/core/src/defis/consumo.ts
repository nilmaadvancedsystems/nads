// A conta de luz e a de telefone ou internet pelas notas do Fiscal (30/12/2026: "contas de agua energia e afins em
// empresas que nao tem contabil"; "separa por cfop"). Só nos meses em que não há balancete: onde há, a conta já está lançada
// no contábil. A água não tem CFOP próprio: lançada em 1556, continua em uso e consumo.
import type { ApuracaoDaDefis, ColunaDaDre } from './apurar';
import type { TotaisDoFiscal } from './totais';

/** 1303 e afins: a internet (Vitor, 01/10/2026, na conferência do Contábil) */
const POR_CFOP: readonly [ColunaDaDre, RegExp][] = [['energia', /^[123]25[2-7]$/], ['internet', /^[123]30[2-6]$/]];

/** `semContabil`: os meses (AAAA-MM) sem balancete, antes de a folha, o DAS e as notas os preencherem. */
export function comAsContasDeConsumo(a: ApuracaoDaDefis, entradas: TotaisDoFiscal['entradas'], semContabil: readonly string[]): ApuracaoDaDefis {
  const somas = new Map<string, Partial<Record<ColunaDaDre, number>>>();
  for (const [mes, cfop, , valor] of entradas) {
    const coluna = POR_CFOP.find(([, re]) => re.test(cfop))?.[0];
    if (!coluna || !semContabil.includes(mes)) continue;
    const m = somas.get(mes) ?? {};
    m[coluna] = Math.round(((m[coluna] ?? 0) + valor) * 100) / 100;
    somas.set(mes, m);
  }
  if (!somas.size) return a;
  return {
    ...a,
    meses: a.meses.map((m, i) => ({ ...m, ...somas.get(a.ano + '-' + String(i + 1).padStart(2, '0')) })),
    mesesSemDados: a.mesesSemDados.filter(m => !somas.has(m)),
  };
}
