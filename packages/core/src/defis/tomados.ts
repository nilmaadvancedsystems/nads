// Os serviços tomados do Fiscal (08/12/2026: "Serviços tomados da 481 nao puxou"; "O honorario de algumas empresas nao ta
// puxando"). O robô manda uma soma por mês da escrituração: [AAAA-MM, valor, 1 = nota do próprio escritório (o honorário)].
import type { ApuracaoDaDefis } from './apurar';

export type LinhaDoTomado = [mes: string, valor: number, doEscritorio: number];

const centavos = (n: number) => Math.round(n * 100) / 100;

/**
 * O honorário: vale o maior no ano, o das notas ou o do contábil (o contábil pode estar atrasado). Os outros serviços: as
 * notas só valem quando o contábil do ano não tem nenhum, porque ele reparte as mesmas notas em internet, manutenção etc.
 */
export function comOsTomados(a: ApuracaoDaDefis, tomados: readonly LinhaDoTomado[]): ApuracaoDaDefis {
  const porMes = (doEscritorio: number) => a.meses.map((_, i) => centavos(tomados.filter(([mes, , e]) => e === doEscritorio && mes === a.ano + '-' + String(i + 1).padStart(2, '0')).reduce((s, l) => s + l[1], 0)));
  const soma = (l: readonly number[]) => centavos(l.reduce((s, v) => s + v, 0));
  const honorarios = porMes(1), outros = porMes(0);
  const trocarHonorarios = soma(honorarios) > soma(a.meses.map(m => m.honorarios));
  const trocarOutros = soma(outros) > 0 && !a.meses.some(m => m.servicosTomados);
  if (!trocarHonorarios && !trocarOutros) return a;
  return {
    ...a,
    meses: a.meses.map((m, i) => ({ ...m, ...(trocarHonorarios ? { honorarios: honorarios[i] } : {}), ...(trocarOutros ? { servicosTomados: outros[i] } : {}) })),
    mesesSemDados: a.mesesSemDados.filter(m => { const i = Number(m.slice(5)) - 1; return !(trocarHonorarios && honorarios[i]) && !(trocarOutros && outros[i]); }),
    contabil: trocarOutros ? { ...a.contabil, entradas: { ...a.contabil.entradas, servico: soma(outros) } } : a.contabil,
  };
}
