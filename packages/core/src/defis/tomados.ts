// Os serviços tomados do Fiscal (08/12/2026: "Serviços tomados da 481 nao puxou"; "O honorario de algumas empresas nao ta
// puxando"). O robô manda uma soma por mês da escrituração: [AAAA-MM, valor, 1 = nota do próprio escritório (o honorário)].
import type { ApuracaoDaDefis, ColunaDaDre } from './apurar';

export type LinhaDoTomado = [mes: string, valor: number, doEscritorio: number];

const centavos = (n: number) => Math.round(n * 100) / 100;
const soma = (l: readonly number[]) => centavos(l.reduce((s, v) => s + v, 0));
/** onde o contábil também lança nota de serviço (a manutenção, o provedor, a locação) */
const OUTROS_LUGARES = ['outros', 'internet', 'telefone', 'aluguel', 'tarifa'] as const satisfies readonly ColunaDaDre[];

/**
 * As notas e o contábil são os mesmos serviços: nunca se somam. Em cada mês vale o maior, porque o contábil costuma estar
 * atrasado ou pela metade. Nos serviços tomados, a nota só vence quando o que falta no contábil não cabe nas outras
 * despesas dele: cabendo, ela já deve estar lançada lá (acertado contra uma planilha preenchida à mão, 08/12/2026).
 */
export function comOsTomados(a: ApuracaoDaDefis, tomados: readonly LinhaDoTomado[]): ApuracaoDaDefis {
  const porMes = (doEscritorio: number) => a.meses.map((_, i) => soma(tomados.filter(([mes, , e]) => e === doEscritorio && mes === a.ano + '-' + String(i + 1).padStart(2, '0')).map(l => l[1])));
  const notasDoEscritorio = porMes(1), notas = porMes(0);
  const lancado = a.meses.map(m => m.servicosTomados);
  const noutroLugar = a.meses.map(m => soma(OUTROS_LUGARES.map(id => Math.max(0, m[id]))));
  const falta = (nota: number, contabil: number, outro: number) => nota > contabil + outro;
  // o contábil parado no meio do ano: a comparação é só até o último mês lançado; dali em diante, valem as notas (30/12/2026)
  const ultimo = a.meses.reduce((u, _, i) => (a.mesesSemLancamento.includes(a.ano + '-' + String(i + 1).padStart(2, '0')) ? u : i), -1);
  const ate = (l: readonly number[]) => soma(l.slice(0, ultimo + 1));
  // faltando no ano inteiro, valem só as notas: o contábil pode ter a mesma nota noutro mês
  const soNotas = falta(ate(notas), ate(lancado), ate(noutroLugar));
  const honorarios = a.meses.map((m, i) => Math.max(m.honorarios, notasDoEscritorio[i]));
  // o contábil com mais que as notas no ano não está atrasado: fica como está
  const contabilBasta = ate(lancado) >= ate(notas);
  const servicosTomados = lancado.map((v, i) => (i > ultimo ? Math.max(v, notas[i]) : !contabilBasta && (soNotas || falta(notas[i], v, noutroLugar[i])) ? notas[i] : v));
  const mudou = servicosTomados.some((v, i) => v !== lancado[i]);
  if (!mudou && honorarios.every((v, i) => v === a.meses[i].honorarios)) return a;
  return {
    ...a,
    meses: a.meses.map((m, i) => ({ ...m, honorarios: honorarios[i], servicosTomados: servicosTomados[i] })),
    mesesSemDados: a.mesesSemDados.filter(m => { const i = Number(m.slice(5)) - 1; return !honorarios[i] && !servicosTomados[i]; }),
    contabil: mudou ? { ...a.contabil, entradas: { ...a.contabil.entradas, servico: soma(servicosTomados) } } : a.contabil,
  };
}
