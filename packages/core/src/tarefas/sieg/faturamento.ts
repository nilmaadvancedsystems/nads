// O faturamento dos clientes (Heverton, 20/10/2026: "relação de faturamento dos clientes"; o usuário decidiu em
// 21/10/2026: é a receita de cada cliente). Uma linha por cliente, com o faturamento de cada mês do período, o total e a
// variação do último mês contra o anterior, e de onde veio cada número. A fonte, na ordem combinada:
//   1. o PGDAS-D (a receita bruta declarada à Receita): o extrato que o robô do e-CAC baixa (25/11/2026, tarefas.pgdas;
//      o dono: o PGDAS-D é o faturamento fiel do Simples); no Presumido e no Real, não há, e vale o SIEG;
//   2. as notas emitidas no SIEG: siegSaidas/{codigo}_{AAAA-MM}, a soma das NF-e, NFC-e e NFS-e emitidas no mês, sem
//      as canceladas (o robô grava quando a etapa do Fiscal pede; a NFS-e entrou em 27/11/2026, pelo total que o robô
//      grava junto: a Zelo, 602, só emite nota de serviço e vinha zerada);
//   Entre as duas, desde 30/12/2026, o backup do Alterdata (as notas escrituradas; doAlterdata.ts tem a ordem inteira).
//   3. o SINTEGRA e o balancete: não ficam no banco por mês (fica de fora).
// Sem dado, a célula fica vazia: nada é inventado.
import type { NotasSieg, SaidasSieg } from './index';
import { FONTE_ALTERDATA, FONTE_ALTERDATA_CURTA, receitaDoMes, type ReceitaDoAlterdata } from './doAlterdata';
import { ehMultaJuros } from './multaJuros';
import { faturamentoSoPeloPgdas, FONTE_RECEITA, FONTE_RECEITA_CURTA, type PgdasDaEmpresa } from '../pgdas/resumo';

export type PeriodoDoFaturamento = 'mes' | 'ano' | '12m';
export const PERIODOS_DO_FATURAMENTO: readonly { valor: PeriodoDoFaturamento; rotulo: string }[] = [
  { valor: 'mes', rotulo: 'Mês' }, { valor: 'ano', rotulo: 'Ano' }, { valor: '12m', rotulo: 'Últimos 12 meses' },
];

/** de onde veio o número */
export const FONTE_SIEG = 'SIEG · NF-e/NFC-e/NFS-e emitidas';
export const FONTE_SIEG_CURTA = 'SIEG';

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** as competências do período (da mais antiga para a mais nova): o mês; o ano inteiro (até o mês escolhido); os 12 meses até ele */
export function competenciasDoPeriodo(periodo: PeriodoDoFaturamento, competencia: string): string[] {
  const m = /^(\d{4})-(\d{2})$/.exec(competencia);
  if (!m) return [];
  const ano = Number(m[1]), mes = Number(m[2]);
  if (periodo === 'mes') return [competencia];
  if (periodo === 'ano') return Array.from({ length: mes }, (_, i) => ano + '-' + doisDigitos(i + 1));
  return Array.from({ length: 12 }, (_, i) => { const d = new Date(ano, mes - 12 + i, 1); return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1); });
}

/** o faturamento do mês pelas saídas do SIEG (null = o robô não trouxe o mês) */
export function faturamentoDasSaidas(s: SaidasSieg | null | undefined): number | null {
  if (!s) return null;
  return Math.round((s.series.reduce((t, x) => t + (Number(x.valor) || 0), 0) + (Number(s.servicos?.valor) || 0)) * 100) / 100;
}

export interface ValorDoFaturamento { valor: number; fonte: string }
export interface EmpresaDoFaturamento { codigo: number; nome: string; regime: string }
export interface LinhaDoFaturamento extends EmpresaDoFaturamento {
  /** por competência: o valor e a fonte, ou null (sem dado) */
  meses: Record<string, ValorDoFaturamento | null>;
  /** a soma dos meses com dado (null = nenhum mês com dado) */
  total: number | null;
  /** o último mês com dado contra o mês anterior a ele (em %; null = sem os dois) */
  variacao: number | null;
  /** as fontes usadas na linha */
  fontes: string[];
}

/** as linhas do relatório (pelo código; as sem dado em nenhum mês ficam, vazias, a não ser com soComDado) */
/**
 * pgdasDe (25/11/2026): o PGDAS-D da empresa que o robô do e-CAC trouxe. O mês com ele vale pela receita declarada; no
 * Simples (faturamentoSoPeloPgdas), o mês sem ele não cai para o SIEG. alterdataDe (30/12/2026): as vendas escrituradas, pelo
 * backup; valem mais que o SIEG, em todos os regimes.
 */
export function linhasDoFaturamento(empresas: readonly EmpresaDoFaturamento[], competencias: readonly string[],
  saidasDoMes: (competencia: string) => ReadonlyMap<string, SaidasSieg>, soComDado = false,
  pgdasDe?: (codigo: number) => PgdasDaEmpresa | null | undefined,
  alterdataDe?: (codigo: number) => ReceitaDoAlterdata | null | undefined, hoje = new Date()): LinhaDoFaturamento[] {
  return empresas.map(e => {
    const meses: Record<string, ValorDoFaturamento | null> = {};
    const pg = pgdasDe ? pgdasDe(e.codigo) : null;
    const semSieg = faturamentoSoPeloPgdas(e.regime, pg);
    const escriturado = alterdataDe?.(e.codigo);
    for (const c of competencias) {
      meses[c] = receitaDoMes({ competencia: c, hoje, declarada: pg?.meses[c]?.receita, semSieg, alterdata: escriturado?.[c], sieg: faturamentoDasSaidas(saidasDoMes(c).get(String(e.codigo))) });
    }
    const comDado = competencias.filter(c => meses[c]);
    const total = comDado.length ? Math.round(comDado.reduce((t, c) => t + (meses[c] as ValorDoFaturamento).valor, 0) * 100) / 100 : null;
    const ultimo = comDado[comDado.length - 1];
    const i = ultimo ? competencias.indexOf(ultimo) : -1;
    const anterior = i > 0 ? meses[competencias[i - 1]] : null;
    const variacao = ultimo && anterior && anterior.valor > 0 ? Math.round((((meses[ultimo] as ValorDoFaturamento).valor - anterior.valor) / anterior.valor) * 1000) / 10 : null;
    const usadas = new Set(comDado.map(c => (meses[c] as ValorDoFaturamento).fonte));
    const fontes = [usadas.has(FONTE_RECEITA_CURTA) && FONTE_RECEITA, usadas.has(FONTE_ALTERDATA_CURTA) && FONTE_ALTERDATA, usadas.has(FONTE_SIEG_CURTA) && FONTE_SIEG].filter((x): x is string => !!x);
    return { ...e, meses, total, variacao, fontes };
  }).filter(l => !soComDado || l.total != null)
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.codigo - b.codigo);
}

// ---------- o faturamento detalhado de um cliente (22/10/2026: "quando eu clique no cliente abra um faturamento detalhado") ----------

/** um mês do detalhe: a NF-e e a NFC-e separadas, quantas notas, quantas canceladas, o total e a variação */
export interface MesDoDetalhe {
  competencia: string;
  nfe: number | null; nfce: number | null;
  /** as notas de serviço (NFS-e) do mês, quando o robô gravou (27/11/2026) */
  nfse: number | null;
  notas: number; canceladas: number;
  total: number | null;
  /** contra o mês anterior com dado (em %) */
  variacao: number | null;
  /** de onde veio o total (30/12/2026): Receita, Alterdata ou SIEG */
  fonte?: string;
}

const doisCentavos = (v: number) => Math.round(v * 100) / 100;

/** os meses do cliente pelas saídas do SIEG (modelo 55 = NF-e, 65 = NFC-e; o valor já vem sem as canceladas) */
export function mesesDoDetalhe(competencias: readonly string[], saidasDoMes: (competencia: string) => SaidasSieg | null | undefined): MesDoDetalhe[] {
  let anterior: number | null = null;
  return competencias.map(c => {
    const s = saidasDoMes(c);
    if (!s) { return { competencia: c, nfe: null, nfce: null, nfse: null, notas: 0, canceladas: 0, total: null, variacao: null }; }
    const soma = (modelo: string) => { const ss = s.series.filter(x => String(x.modelo) === modelo); return ss.length ? doisCentavos(ss.reduce((t, x) => t + (Number(x.valor) || 0), 0)) : null; };
    const canceladas = s.series.reduce((t, x) => t + x.canceladas.length, 0);
    const notas = s.series.reduce((t, x) => t + x.numeros.length, 0) - canceladas + (Number(s.servicos?.notas) || 0);
    const total = faturamentoDasSaidas(s);
    const variacao = total != null && anterior != null && anterior > 0 ? Math.round(((total - anterior) / anterior) * 1000) / 10 : null;
    if (total != null) anterior = total;
    return { competencia: c, nfe: soma('55'), nfce: soma('65'), nfse: s.servicos ? doisCentavos(Number(s.servicos.valor) || 0) : null, notas, canceladas, total, variacao };
  });
}

/** as notas emitidas do mês (o "Baixar XMLs"): para quem vendeu e por CFOP, sem as canceladas */
export interface ResumoDasEmitidas {
  quantidade: number; canceladas: number; valor: number;
  porCliente: { nome: string; doc: string; valor: number; notas: number }[];
  porCfop: { cfop: string; valor: number }[];
}

/**
 * A nota de venda do faturamento: a NF-e, a NFC-e e a NFS-e (02/12/2026: "o relatório de faturamento do PGDAS não tem os
 * clientes que mais compraram"; a Zelo, 602, só emite NFS-e e a lista de compradores ficava vazia). Na NFS-e, o comprador é
 * quem tomou o serviço (o destinatário do resumo); o CT-e fica de fora.
 */
export const notaDeVenda = (x: Pick<NotasSieg['emitidas'][number], 'tipo'>): boolean => x.tipo === 'NF-e' || x.tipo === 'NFC-e' || x.tipo === 'NFS-e';
/** A NFS-e não tem CFOP: no "Por CFOP" ela entra neste grupo */
export const CFOP_DO_SERVICO = 'Serviços (NFS-e)';

export function resumoDasEmitidas(n: NotasSieg): ResumoDasEmitidas {
  // a nota de entrada que a própria empresa emite é compra, não venda (28/12/2026)
  const vendas = n.emitidas.filter(x => notaDeVenda(x) && !x.entrada && !ehMultaJuros(x));
  const validas = vendas.filter(x => !x.cancelada);
  const clientes = new Map<string, { nome: string; doc: string; valor: number; notas: number }>();
  const cfops = new Map<string, number>();
  for (const x of validas) {
    const doc = String(x.destinatario?.doc || '');
    const nome = String(x.destinatario?.nome || '').trim() || 'Consumidor (sem identificação)';
    const k = doc || nome;
    const c = clientes.get(k) || { nome, doc, valor: 0, notas: 0 };
    c.valor += x.valor || 0; c.notas++;
    clientes.set(k, c);
    if (x.tipo === 'NFS-e') cfops.set(CFOP_DO_SERVICO, (cfops.get(CFOP_DO_SERVICO) || 0) + (x.valor || 0));
    else if (x.itens?.length) for (const i of x.itens) cfops.set(i.cfop || '—', (cfops.get(i.cfop || '—') || 0) + (i.valor || 0));
    else cfops.set(x.cfop || '—', (cfops.get(x.cfop || '—') || 0) + (x.valor || 0));
  }
  return {
    quantidade: validas.length,
    canceladas: vendas.length - validas.length,
    valor: doisCentavos(validas.reduce((t, x) => t + (x.valor || 0), 0)),
    porCliente: [...clientes.values()].map(c => ({ ...c, valor: doisCentavos(c.valor) })).sort((a, b) => b.valor - a.valor),
    porCfop: [...cfops.entries()].map(([cfop, valor]) => ({ cfop, valor: doisCentavos(valor) })).sort((a, b) => b.valor - a.valor),
  };
}

/** "set/26" */
export function mesCurto(c: string): string {
  const NOMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const m = /^(\d{4})-(\d{2})$/.exec(c);
  return m ? NOMES[Number(m[2]) - 1] + '/' + m[1].slice(2) : c;
}

/** a planilha: cód., cliente, regime, um mês por coluna, o total, a variação e a fonte */
export function planilhaDoFaturamento(linhas: readonly LinhaDoFaturamento[], competencias: readonly string[]): { cabecalho: string[]; linhas: (string | number | null)[][] } {
  return {
    cabecalho: ['Cód.', 'Cliente', 'Regime', ...competencias.map(mesCurto), 'Total', 'Variação (%)', 'Fonte'],
    linhas: linhas.map(l => [l.codigo, l.nome, l.regime, ...competencias.map(c => l.meses[c]?.valor ?? null), l.total, l.variacao, l.fontes.join('; ')]),
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const brl = (n: number | null) => (n == null ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** o documento para imprimir (A4 deitado; o cabeçalho da tabela se repete em cada página) */
export function htmlDoFaturamento(p: { titulo: string; linhas: readonly LinhaDoFaturamento[]; competencias: readonly string[] }): string {
  const cs = p.competencias;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(p.titulo)}</title>
<style>
  @page{size:A4 landscape;margin:8mm}
  :root{color-scheme:light}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#fff}
  body{font-family:"Segoe UI",Arial,sans-serif;color:#000;font-size:7.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  h1{font-size:13pt;margin:0 0 1mm}
  p{margin:0 0 3mm;color:#444}
  table{width:100%;border-collapse:collapse}
  thead{display:table-header-group}
  tr{break-inside:avoid;page-break-inside:avoid}
  th{background:#000;color:#fff;font-weight:700;padding:1mm;text-align:right}
  th.t{text-align:left}
  td{border-bottom:.2mm solid #999;padding:.8mm 1mm;text-align:right;white-space:nowrap}
  td.t{text-align:left;max-width:70mm;overflow:hidden;text-overflow:ellipsis}
  td.total{font-weight:700}
</style></head><body>
<h1>${esc(p.titulo)}</h1>
<p>Fonte: ${esc(FONTE_RECEITA)} (a receita declarada) quando o robô do e-CAC já trouxe o extrato do Simples; nos outros, ${esc(FONTE_ALTERDATA)}, pelo backup; e, no mês ainda sem escrituração, ${esc(FONTE_SIEG)} (sem as canceladas). Célula vazia: o mês não tem dado no nads.</p>
<table><thead><tr><th class="t">Cód.</th><th class="t">Cliente</th><th class="t">Regime</th>${cs.map(c => `<th>${esc(mesCurto(c))}</th>`).join('')}<th>Total</th><th>Var. %</th></tr></thead>
<tbody>${p.linhas.map(l => `<tr><td class="t">${l.codigo}</td><td class="t">${esc(l.nome)}</td><td class="t">${esc(l.regime)}</td>${cs.map(c => `<td>${brl(l.meses[c]?.valor ?? null)}</td>`).join('')}<td class="total">${brl(l.total)}</td><td>${l.variacao == null ? '' : String(l.variacao).replace('.', ',')}</td></tr>`).join('')}</tbody></table>
</body></html>`;
}

/**
 * A curva ABC dos compradores (23/10/2026, o painel do faturamento detalhado: "procura referências… e usa como base"):
 * do maior ao menor, o acumulado em % do total; A até 80%, B até 95%, C o resto (o que passa da linha entra na classe
 * dela). E a concentração: quanto o maior e os 5 maiores pesam.
 */
export type ClasseAbc = 'A' | 'B' | 'C';
export interface CurvaAbc<T> {
  linhas: (T & { pct: number; acumulado: number; classe: ClasseAbc })[];
  porClasse: Record<ClasseAbc, { clientes: number; valor: number; pct: number }>;
  maior: number;
  cinco: number;
}
export function curvaAbc<T extends { valor: number }>(itens: readonly T[]): CurvaAbc<T> {
  const total = itens.reduce((s, x) => s + Math.round(x.valor * 100), 0) / 100;
  const ordem = [...itens].sort((a, b) => b.valor - a.valor);
  let antes = 0;
  const linhas = ordem.map(x => {
    const pct = total ? (x.valor / total) * 100 : 0;
    const classe: ClasseAbc = antes < 80 ? 'A' : antes < 95 ? 'B' : 'C';
    antes += pct;
    return { ...x, pct: Math.round(pct * 10) / 10, acumulado: Math.round(antes * 10) / 10, classe };
  });
  const porClasse = { A: { clientes: 0, valor: 0, pct: 0 }, B: { clientes: 0, valor: 0, pct: 0 }, C: { clientes: 0, valor: 0, pct: 0 } };
  for (const l of linhas) { const c = porClasse[l.classe]; c.clientes++; c.valor = Math.round((c.valor + l.valor) * 100) / 100; }
  for (const c of Object.values(porClasse)) c.pct = total ? Math.round((c.valor / total) * 1000) / 10 : 0;
  const soma = (n: number) => (total ? Math.round((ordem.slice(0, n).reduce((s, x) => s + x.valor, 0) / total) * 1000) / 10 : 0);
  return { linhas, porClasse, maior: soma(1), cinco: soma(5) };
}

// ---------- a Receita contra o SIEG no faturamento detalhado (25/11/2026) ----------

export interface MesNaReceita {
  competencia: string;
  /** a receita declarada no PGDAS-D (null = o robô ainda não trouxe o mês) */
  receita: number | null;
  /** a soma das NF-e e NFC-e do SIEG (null = sem as saídas do mês) */
  notas: number | null;
  /** receita − notas, quando há os dois */
  diferenca: number | null;
}

/**
 * Os meses do detalhe com o número que vale (25/11/2026, o PGDAS-D; 30/12/2026, o Alterdata; a ordem é a de receitaDoMes) e a
 * variação refeita. A NF-e, a NFC-e e as notas continuam do SIEG.
 */
export function mesesComAReceita(meses: readonly MesDoDetalhe[], de: { pgdas?: PgdasDaEmpresa | null; regime?: string | null; alterdata?: ReceitaDoAlterdata | null; hoje: Date }): MesDoDetalhe[] {
  const semSieg = faturamentoSoPeloPgdas(de.regime, de.pgdas);
  let anterior: number | null = null;
  return meses.map(m => {
    const r = receitaDoMes({ competencia: m.competencia, hoje: de.hoje, declarada: de.pgdas?.meses[m.competencia]?.receita, semSieg, alterdata: de.alterdata?.[m.competencia], sieg: m.total });
    const total = r ? r.valor : null;
    const variacao = total != null && anterior != null && anterior > 0 ? Math.round(((total - anterior) / anterior) * 1000) / 10 : null;
    if (total != null) anterior = total;
    return { ...m, total, variacao, ...(r ? { fonte: r.fonte } : {}) };
  });
}

/** os meses do período com a receita do PGDAS-D ao lado das notas do SIEG; null = a empresa não tem nada da Receita */
export function mesesNaReceita(meses: readonly MesDoDetalhe[], pgdas: PgdasDaEmpresa | null | undefined): MesNaReceita[] | null {
  if (!pgdas) return null;
  const linhas = meses.map(m => {
    const r = pgdas.meses[m.competencia];
    const receita = r ? r.receita : null;
    return { competencia: m.competencia, receita, notas: m.total, diferenca: receita != null && m.total != null ? doisCentavos(receita - m.total) : null };
  });
  return linhas.some(l => l.receita != null) ? linhas : null;
}
