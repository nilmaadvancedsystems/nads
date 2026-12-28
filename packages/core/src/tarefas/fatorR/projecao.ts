// A Projeção do Fator R (26/11/2026: a planilha "PROJEÇÃO FATOR R 6.0" do Fiscal no nads, Fiscal › Ferramentas). A planilha:
//   - aba FOLHA: o faturamento e a folha de cada mês (os passados digitados; os da projeção vindos da aba PROJEÇÃO);
//   - aba PROJEÇÃO: o Fator R de hoje (FS12 ÷ RBT12 dos 12 meses fechados) e 12 projeções, cada uma com a receita e a folha
//     do mês digitadas, a RBT12 e a FS12 da janela de 12 meses, o "Fator R" do mês (folha ÷ receita do mês) e o "Fator R
//     (RBT12 X FS12)" em destaque.
// No nads cada mês tem a sua linha (a receita e a folha pelo mês do fato gerador). A receita do Fator R é a dos 12 meses
// antes do PA (RBT12). A folha entra com defasagem (o dono, 27/11/2026: "folha 2027 cai 3 meses depois do fato gerador,
// 2026 2 meses", contando o mês do fato gerador; corrigido no mesmo dia: "a folha cadastrada tá um mês atrás do que
// deveria"): no PA de 2026 (e antes) o FS12 vai até o mês antes do PA; de 2027 em diante, até 2 meses antes. É a planilha:
// o "banco de dados" (PA 11/2026) soma a folha de 11/2025 a 10/2026, e a "Projeção 1 (jan/27)", de 12/2025 a 11/2026.
// Na virada de 2026 para 2027 a janela da folha fica parada um mês (12/2026 e 01/2027 usam a mesma).
// Acrescentados a pedido do dono (26/11/2026): o Anexo de cada PA (III a partir de 28%, senão V) e a folha que falta nos
// 12 meses para chegar a 28%.
// A receita do mês por anexo (o dono, 28/12/2026: "separando os valores tributados no anexo IV e no anexo III" e
// "tem serviço que tributa em fator r e tem uns que não, no extrato detalha isso"): o serviço sujeito ao fator r à parte do
// que é sempre do Anexo III e do Anexo IV. Só mostra: a RBT12 do Fator R segue com a receita toda. Vem das atividades do extrato do PRÓPRIO mês; os meses que um extrato só lista como anteriores não têm a divisão.
import { FATOR_R_MINIMO } from '../sieg/calculadora';
import { anexoDaAtividade, sujeitaAoFatorR } from '../sieg/extratoPgdas';
import type { Anexo } from '../sieg/simples';
import type { AtividadeDoExtrato } from '../pgdas/extrato';

/** de onde veio o número do mês: o PGDAS-D do robô, o PDF do extrato subido na tela ou digitado */
export type FonteDoValor = 'pgdas' | 'pdf' | 'digitado';
/** doPgdas: o valor do PGDAS-D do robô, quando o digitado está por cima dele (03/12/2026) */
export interface ValorDoMes { valor: number; fonte: FonteDoValor; doPgdas?: number }
/** o mês como a projeção usa: a receita bruta e a folha (salários, pró-labore, FGTS e CPP); null = sem o número */
export interface MesDoFatorR {
  receita: ValorDoMes | null;
  folha: ValorDoMes | null;
  /** as atividades do extrato do próprio mês e a receita declarada nele; sem = o mês não tem o extrato dele */
  declarado?: { receita: number; atividades: readonly AtividadeDoExtrato[] };
}

/** a receita declarada do mês, separada pelo anexo em que cada atividade foi tributada */
export interface ReceitaPorAnexo {
  /** a dos serviços sujeitos ao fator r (no III ou no V, conforme ele) */
  fatorR: number;
  /** o anexo em que a do fator r foi tributada; null = sem receita dela ou o extrato não deixa saber */
  anexoDoFatorR: Anexo | null;
  /** Anexo III sem depender do fator r */
  III: number;
  IV: number;
  /** o que não é nenhum dos três: o anexo (ou null, quando o extrato não deixa saber) e o valor */
  outros: { anexo: Anexo | null; valor: number }[];
}
export type MesesDoFatorR = Readonly<Record<string, MesDoFatorR>>;

export interface FatorRDoPa {
  /** o período de apuração, 'aaaa-mm' */
  pa: string;
  /** a janela da receita: os 12 meses antes do PA */
  de: string;
  ate: string;
  /** a janela da folha: 12 meses, o último "defasagem" meses antes do PA */
  folhaDe: string;
  folhaAte: string;
  /** quantos meses antes do PA termina a janela da folha (1 até 2026, 2 de 2027 em diante) */
  defasagem: number;
  rbt12: number;
  fs12: number;
  /** quantos dos 12 meses têm o número (menos de 12 = a conta está incompleta) */
  mesesComReceita: number;
  mesesComFolha: number;
  /** FS12 ÷ RBT12 em %, truncado em 2 casas (27,996% fica no V); null sem receita na janela */
  fator: number | null;
  anexo: 'III' | 'V' | null;
  /** quanto falta de folha nos 12 meses para chegar a 28% (0 quando já chegou); null sem receita */
  folhaQueFalta: number | null;
}

export interface LinhaDoFatorR extends FatorRDoPa {
  competencia: string;
  receita: ValorDoMes | null;
  /**
   * a folha que entra neste PA (27/11/2026, o dono: "a folha deveria estar um mês para baixo em 2026 e 2 em 2027"): a da
   * competência folhaCompetencia, 1 mês antes do PA em 2026 e 2 meses antes de 2027 em diante; null quando não tem número
   */
  folha: ValorDoMes | null;
  /** a competência da folha da linha; null na virada (o PA 01/2027 não ganha folha nova: a de 11/2026 entrou em 12/2026) */
  folhaCompetencia: string | null;
  /** a receita do mês por anexo, pelo extrato do próprio mês; null = sem o extrato dele */
  porAnexo: ReceitaPorAnexo | null;
  /** a linha "Fator R:" da planilha: a folha da linha ÷ a receita do mês, em % (truncado em 2 casas) */
  fatorDoMes: number | null;
}

/** 28%, em % */
export const FATOR_R_EM_PCT = Math.round(FATOR_R_MINIMO * 10000) / 100;

const centavos = (v: number) => Math.round(v * 100) / 100;
const truncar = (v: number, casas: number) => { const x = Number((Math.abs(v) * 10 ** casas).toPrecision(15)); return (Math.sign(v) * Math.trunc(x)) / 10 ** casas; };
const paraCima = (v: number) => Math.ceil(Number((v * 100).toPrecision(15))) / 100;
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 'aaaa-mm' mais n meses (n pode ser negativo) */
export function somarMeses(c: string, n: number): string {
  const [a, m] = c.split('-').map(Number);
  const i = a * 12 + (m - 1) + n;
  return Math.floor(i / 12) + '-' + String((i % 12) + 1).padStart(2, '0');
}

/** de 'de' até 'ate', mês a mês (as duas pontas entram) */
export function competenciasEntre(de: string, ate: string): string[] {
  if (!COMPETENCIA.test(de) || !COMPETENCIA.test(ate) || de > ate) return [];
  const out: string[] = [];
  for (let c = de; c <= ate && out.length < 600; c = somarMeses(c, 1)) out.push(c);
  return out;
}

/**
 * Quantos meses antes do PA termina a janela da folha, pelo ano do PA (o dono, 27/11/2026): de 2027 em diante, 2 (a folha
 * "cai 3 meses depois do fato gerador"); em 2026 e antes, 1 ("cai 2 meses depois": a folha dos 12 meses antes do PA).
 */
export function defasagemDaFolha(pa: string): number {
  return Number(String(pa).slice(0, 4)) >= 2027 ? 2 : 1;
}

/** O Fator R de um PA: a receita dos 12 meses antes dele e a folha dos 12 meses que terminam "defasagem" meses antes. */
export function fatorRDoPa(meses: MesesDoFatorR, pa: string): FatorRDoPa {
  const de = somarMeses(pa, -12), ate = somarMeses(pa, -1);
  const defasagem = defasagemDaFolha(pa);
  const folhaDe = somarMeses(pa, -11 - defasagem), folhaAte = somarMeses(pa, -defasagem);
  const receitas = competenciasEntre(de, ate).map(c => meses[c]?.receita?.valor).filter((v): v is number => typeof v === 'number');
  const folhas = competenciasEntre(folhaDe, folhaAte).map(c => meses[c]?.folha?.valor).filter((v): v is number => typeof v === 'number');
  const rbt12 = centavos(receitas.reduce((s, v) => s + v, 0));
  const fs12 = centavos(folhas.reduce((s, v) => s + v, 0));
  const fator = rbt12 > 0 ? truncar((fs12 / rbt12) * 100, 2) : null;
  return {
    pa, de, ate, folhaDe, folhaAte, defasagem, rbt12, fs12, mesesComReceita: receitas.length, mesesComFolha: folhas.length,
    fator, anexo: fator == null ? null : fator >= FATOR_R_EM_PCT ? 'III' : 'V',
    folhaQueFalta: rbt12 > 0 ? Math.max(0, centavos(paraCima(FATOR_R_MINIMO * rbt12) - fs12)) : null,
  };
}

/**
 * A competência da folha que entra pela primeira vez no FS12 deste PA: a do mês antes do PA em 2026 (e antes), a de 2 meses
 * antes de 2027 em diante. Na virada a janela fica parada um mês: o PA 01/2027 não ganha folha nova (null).
 */
export function folhaQueEntraNoPa(pa: string): string | null {
  const c = somarMeses(pa, -defasagemDaFolha(pa));
  const doAnterior = somarMeses(somarMeses(pa, -1), -defasagemDaFolha(somarMeses(pa, -1)));
  return c === doAnterior ? null : c;
}

/**
 * A receita do mês por anexo. O anexo é o que o extrato indica na atividade; na sujeita ao fator r sem ele, vale o Anexo do
 * PA pela conta (`doPa`). O que as atividades não cobrem da receita declarada fica em outros, sem anexo: a soma fecha sempre.
 */
export function receitaPorAnexo(declarado: MesDoFatorR['declarado'], doPa: 'III' | 'V' | null): ReceitaPorAnexo | null {
  if (!declarado?.atividades.length) return null;
  const soma = new Map<Anexo | null, number>();
  const por = (a: Anexo | null, v: number) => soma.set(a, centavos((soma.get(a) ?? 0) + v));
  let total = 0, fatorR = 0;
  let anexoDoFatorR: Anexo | null = null;
  for (const a of declarado.atividades) {
    const anexo = a.anexo ?? anexoDaAtividade(a.descricao, null, doPa);
    if (sujeitaAoFatorR(a.descricao)) { fatorR = centavos(fatorR + a.receita); anexoDoFatorR = anexo; } else por(anexo, a.receita);
    total += a.receita;
  }
  const resto = centavos(declarado.receita - total);
  if (resto > 0.02) por(null, resto);
  const outros = (['I', 'II', 'V', null] as const).flatMap(anexo => (soma.get(anexo) ? [{ anexo, valor: soma.get(anexo) as number }] : []));
  return { fatorR, anexoDoFatorR, III: soma.get('III') ?? 0, IV: soma.get('IV') ?? 0, outros };
}

/** As linhas da projeção, de 'de' até 'ate': a receita do mês, a folha que entra no PA, o fator do mês e o Fator R do PA. */
export function linhasDoFatorR(meses: MesesDoFatorR, de: string, ate: string): LinhaDoFatorR[] {
  return competenciasEntre(de, ate).map(c => {
    const receita = meses[c]?.receita ?? null;
    const folhaCompetencia = folhaQueEntraNoPa(c);
    const folha = folhaCompetencia ? meses[folhaCompetencia]?.folha ?? null : null;
    const doPa = fatorRDoPa(meses, c);
    return {
      ...doPa, competencia: c, receita, folha, folhaCompetencia, porAnexo: receitaPorAnexo(meses[c]?.declarado, doPa.anexo),
      fatorDoMes: receita && receita.valor > 0 && folha ? truncar((folha.valor / receita.valor) * 100, 2) : null,
    };
  });
}
