// O faturamento pelo backup do Alterdata (30/12/2026: "os relatórios de faturamento que era pra puxar via backup não tá
// vindo"; "quero isso para todas as empresas"). O robô da madrugada já grava as vendas escrituradas de cada empresa para a
// DEFIS (defisFiscal/{código}_{ano}): daqui sai a receita de cada mês, com a mesma conta da DEFIS (as vendas menos as
// devoluções, mais os serviços). Conferido em 30/12/2026: bateu com o PGDAS-D em todos os meses em que havia os dois.
//
// Qual número vale no mês, nesta ordem:
//   1. a receita declarada no PGDAS-D;
//   2. o Alterdata, no mês com venda ou serviço escriturado;
//   3. as notas do SIEG (o Simples que já tem o PGDAS-D nunca cai para elas).
// O mês ainda em escrituração (até o dia 20 do mês seguinte, o vencimento do DAS) fica com o maior entre o Alterdata e o SIEG:
// a nota chega ao SIEG antes de ser lançada.
import { tipoDoCfop } from '../../defis/fiscal';
import { fiscalDosTotais, type TotaisDoFiscal } from '../../defis/totais';

export const FONTE_ALTERDATA = 'Alterdata (as notas escrituradas)';
export const FONTE_ALTERDATA_CURTA = 'Alterdata';
const RECEITA = 'Receita', SIEG = 'SIEG';

/** 'aaaa-mm' → a receita do mês; o mês sem venda nem serviço escriturado não aparece */
export type ReceitaDoAlterdata = Readonly<Record<string, number>>;

/** Os anos a ler para cobrir estes meses: só dezembro de um ano já vem no documento do ano seguinte. */
export function anosDosMeses(competencias: readonly string[]): number[] {
  const anos = [...new Set(competencias.map(c => Number(c.slice(0, 4))))].sort();
  return anos.filter(a => !anos.includes(a + 1) || competencias.some(c => c.startsWith(a + '-') && !c.endsWith('-12')));
}

/** A receita dos meses de um documento: dezembro do ano anterior e o ano. */
export function receitaDoAlterdata(ano: number, t: TotaisDoFiscal): Record<string, number> {
  const comVenda = new Set([
    ...t.saidas.filter(([, cfop]) => { const c = tipoDoCfop(cfop); return c.sentido === 'saida' && (c.tipo === 'venda' || c.tipo === 'servico'); }).map(([mes]) => mes),
    ...t.servicos.map(([mes]) => mes),
  ]);
  const { fiscal, dezembroAnterior } = fiscalDosTotais(ano, t);
  const r: Record<string, number> = {};
  const por = (mes: string, comercio: number, servico: number) => { if (comVenda.has(mes)) r[mes] = Math.max(0, Math.round((comercio + servico) * 100) / 100); };
  por(ano - 1 + '-12', dezembroAnterior.comercio, dezembroAnterior.servico);
  fiscal.faturamento.comercio.forEach((v, i) => por(ano + '-' + String(i + 1).padStart(2, '0'), v, fiscal.faturamento.servico[i]));
  return r;
}

/** Junta os anos de uma empresa: em dezembro, que vem em dois documentos, vale o do próprio ano. */
export function juntarAnosDoAlterdata(anos: readonly { ano: number; totais: TotaisDoFiscal }[]): Record<string, number> {
  return Object.assign({}, ...[...anos].sort((a, b) => b.ano - a.ano).map(x => receitaDoAlterdata(x.ano, x.totais)));
}

/** O mês ainda em escrituração: até o dia 20 do mês seguinte. */
export function mesEmEscrituracao(competencia: string, hoje: Date): boolean {
  return hoje < new Date(Number(competencia.slice(0, 4)), Number(competencia.slice(5, 7)), 21);
}

/** O número que vale no mês e de onde ele veio; null = sem dado em lugar nenhum. */
export function receitaDoMes(m: {
  competencia: string; hoje: Date;
  /** a do PGDAS-D */ declarada?: number | null;
  /** o Simples que já tem o PGDAS-D: não cai para o SIEG */ semSieg?: boolean;
  alterdata?: number | null; sieg?: number | null;
}): { valor: number; fonte: string } | null {
  if (m.declarada != null) return { valor: m.declarada, fonte: RECEITA };
  const sieg = m.semSieg ? null : m.sieg ?? null;
  if (m.alterdata != null && !(sieg != null && sieg > m.alterdata && mesEmEscrituracao(m.competencia, m.hoje))) return { valor: m.alterdata, fonte: FONTE_ALTERDATA_CURTA };
  return sieg == null ? null : { valor: sieg, fonte: SIEG };
}
