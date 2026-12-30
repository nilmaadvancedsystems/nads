// O DAS apurado no Alterdata e o IRPJ que vai dentro dele (07/12/2026: "o irpj e percentual dos socios tem no alterdata"). O
// robô manda uma linha por competência e anexo: [AAAA-MM, DAS, IRPJ ou null, anexo ou "", RBT12]. O IRPJ vem calculado só
// quando a conta dele refaz o DAS do mês; sem ele, sabendo o anexo, sai daqui a parte da faixa (estimativa, em laranja).
import type { ApuracaoDaDefis } from './apurar';

export type Anexo = 'I' | 'II' | 'III' | 'IV' | 'V' | '';
export type LinhaDoDas = [competencia: string, das: number, irpj: number | null, anexo: Anexo, rbt12: number];
export const ANEXOS: readonly string[] = ['I', 'II', 'III', 'IV', 'V', ''];

/** a parte do IRPJ no DAS (LC 123/2006, as tabelas de partilha), da 1ª à 6ª faixa, em % */
const PARTE_DO_IRPJ: Record<Exclude<Anexo, ''>, readonly number[]> = {
  I: [5.5, 5.5, 5.5, 5.5, 5.5, 13.5],
  II: [5.5, 5.5, 5.5, 5.5, 5.5, 8.5],
  III: [4, 4, 4, 4, 4, 35],
  IV: [18.8, 19.8, 20.8, 17.8, 18.8, 53.5],
  V: [25, 23, 24, 21, 23, 35],
};
/** até quanto de receita em 12 meses vai cada faixa */
const FAIXAS = [180_000, 360_000, 720_000, 1_800_000, 3_600_000];

const faixaDe = (rbt12: number) => { const i = FAIXAS.findIndex(ate => rbt12 <= ate); return i < 0 ? 5 : i; };
const centavos = (n: number) => Math.round(n * 100) / 100;

export interface IrpjDaDefis {
  /** de janeiro a dezembro do PAGAMENTO (a competência é o mês anterior); null = não deu para saber */
  meses: ({ comercio: number; servico: number; estimado: boolean } | null)[];
}

/** O IRPJ de cada mês, dividido entre os quadros do comércio (8%) e do serviço (32%). `faturamento`: por competência, de
 *  dezembro do ano anterior a novembro. */
export function irpjDoDas(ano: number, das: readonly LinhaDoDas[], faturamento: readonly { comercio: number; servico: number }[]): IrpjDaDefis {
  return {
    meses: Array.from({ length: 12 }, (_, i) => {
      const competencia = i ? ano + '-' + String(i).padStart(2, '0') : ano - 1 + '-12';
      const linhas = das.filter(l => l[0] === competencia);
      if (!linhas.length || linhas.some(([, valor, irpj, anexo]) => valor && irpj == null && !anexo)) return null;
      const partes = linhas.map(([, valor, irpj, anexo, rbt12]) => ({
        deServico: anexo === 'III' || anexo === 'IV' || anexo === 'V',
        estimado: !!valor && irpj == null,
        irpj: irpj ?? (anexo ? centavos(valor * PARTE_DO_IRPJ[anexo][faixaDe(rbt12)] / 100) : 0),
      }));
      const soma = (l: typeof partes) => centavos(l.reduce((s, p) => s + p.irpj, 0));
      const total = soma(partes);
      const estimado = partes.some(p => p.estimado);
      const deServico = partes.filter(p => p.deServico);
      const f = faturamento[i] ?? { comercio: 0, servico: 0 };
      // com os dois tipos de anexo no mês, cada um no seu quadro; com um só, na proporção do faturamento. O transporte de carga
      // é Anexo III, mas fica nos 8%: sem outro serviço no mês, tudo vai para o comércio (30/12/2026)
      const soTransporte = f.comercio > 0 && f.servico <= 0;
      if (deServico.length && deServico.length < partes.length && !soTransporte) return { comercio: centavos(total - soma(deServico)), servico: soma(deServico), estimado };
      const base = Math.max(0, f.comercio) + Math.max(0, f.servico);
      const servico = base ? centavos(total * Math.max(0, f.servico) / base) : deServico.length ? total : 0;
      return { comercio: centavos(total - servico), servico, estimado };
    }),
  };
}

/**
 * O DAS apurado no Alterdata, no mês seguinte ao da competência (em laranja), em cada mês que o contábil deixou vazio: muita
 * empresa só apura (e janeiro, que paga dezembro, ficava em branco) ou pula meses. Conferido em 40 empresas (30/12/2026): onde
 * os dois têm o mês, os valores são os mesmos. Fica vazio o que foi pago com atraso, junto da guia de um mês seguinte.
 */
export function comODas(a: ApuracaoDaDefis, das: readonly LinhaDoDas[]): ApuracaoDaDefis {
  const doFiscal = a.meses.map((_, i) => {
    const competencia = i ? a.ano + '-' + String(i).padStart(2, '0') : a.ano - 1 + '-12';
    return centavos(das.filter(l => l[0] === competencia).reduce((s, l) => s + l[1], 0));
  });
  /** o que o contábil pagou num mês além da guia dele (o valor só apurado não é pagamento) */
  const sobra = a.meses.map((m, i) => (doFiscal[i] && !a.previstos.includes('das:' + i) ? Math.max(0, m.das - doFiscal[i]) : 0));
  // num mês sem guia própria (sem faturamento no mês anterior), só o valor da guia atrasada com a multa e os juros dela
  const ultima = das.reduce((u, l) => (l[0] > u ? l[0] : u), '');
  const soAtrasada = (j: number, valor: number) => j > 0 && !doFiscal[j] && a.ano + '-' + String(j).padStart(2, '0') <= ultima && !a.previstos.includes('das:' + j)
    && a.meses[j].das >= valor * 0.95 && a.meses[j].das <= valor * 1.3;
  const previstos = [...a.previstos];
  const comDas = new Set<string>();
  const usados = new Set<number>();
  const meses = a.meses.map((m, i) => {
    const valor = doFiscal[i];
    if (m.das || !valor) return m;
    const pagoDepois = sobra.findIndex((v, j) => j > i && (v >= valor * 0.95 || (!usados.has(j) && soAtrasada(j, valor))));
    if (pagoDepois >= 0) { usados.add(pagoDepois); sobra[pagoDepois] = Math.max(0, sobra[pagoDepois] - valor); return m; }
    previstos.push('das:' + i);
    comDas.add(a.ano + '-' + String(i + 1).padStart(2, '0'));
    return { ...m, das: valor };
  });
  return comDas.size ? { ...a, meses, previstos, mesesSemDados: a.mesesSemDados.filter(m => !comDas.has(m)) } : a;
}
