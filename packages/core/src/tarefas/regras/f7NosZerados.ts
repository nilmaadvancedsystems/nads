// O "Dar F7 nos zerados" (09/12/2026, Vitor: "para essas contas, ao fazer o lançamento e finalizar a conta, voltar dando F7 nos
// zerados"). Numa conta de imposto ou obrigação a pagar (ICMS, PIS, COFINS, INSS, FGTS, honorários, lucros), os lançamentos de
// uma competência (a provisão, o pagamento, a multa ou o ajuste) que somam exatamente zero recebem a conciliação manual (F7). O que
// está em aberto fica sem F7.
//
// O casamento é pela competência do histórico ("ref. 03/2026", "<03/2026>"), a mesma do Replicar do ano anterior
// (competenciaDoHistorico). Uma competência que não zera ainda pode ter um par que zera: a provisão e o pagamento do mesmo valor.
//
// O robô não lê a grade da Consulta de Movimentos: ele marca TODAS as linhas que a consulta mostra e dá F7. Então cada grupo vai
// com uma pesquisa (a Localização avançada) e um período que mostram só as linhas dele. A pesquisa é conferida aqui, no razão: no
// período do grupo, as linhas que têm o texto da pesquisa (na data, no valor, na contrapartida ou no histórico) têm de ser
// exatamente as do grupo. Sem uma pesquisa assim, o grupo fica de fora, com o motivo.
import type { LancamentoDoRazao, RazaoDaConta } from './razao';
import { competenciaDoHistorico, valorDoLancamento } from './replicarDoAnoAnterior';

export interface GrupoZerado {
  /** 'aaaa-mm' da competência do histórico */
  competencia: string;
  linhas: LancamentoDoRazao[];
  /** o texto da Localização avançada que deixa só as linhas do grupo ('' = o mês inteiro, sem pesquisa) */
  pesquisa: string;
  /** os meses da consulta ('aaaa-mm'): do primeiro ao último lançamento do grupo */
  de: string;
  ate: string;
  /** sem uma pesquisa que isole o grupo: o F7 linha a linha (o robô pesquisa cada valor, abre até a linha da data e do lado, F7) */
  linhaALinha?: boolean;
  /** as outras linhas do grupo, já conciliadas (10/12/2026, o Vitor: "troca para conciliado", o pagamento de 19/06 da 21309 da 49):
   * as abertas não fecham sozinhas, mas com estas o grupo soma zero exato. Vão no pedido só para a fila conferir; nenhum F7 nelas */
  conciliadas?: LancamentoDoRazao[];
}

export interface ItemDoF7 { data: string; valor: string; lado: 'D' | 'C'; linha: number; pesquisa?: string; status: string }

/** A linha que pode levar o F7: o razão diz "Não conciliado" ou "Pendente" (09/12/2026: nenhum F7 numa linha já conciliada; sem a
 * coluna "Status conciliação" no razão, não se sabe, e não vai). */
export const abertaParaF7 = (l: LancamentoDoRazao) => !!l.conciliacao && !jaConciliada(l);

/** As linhas já conciliadas do grupo, como a fila confere o F7 de uma linha sozinha (10/12/2026). */
export function conciliadasDoF7(ls: readonly LancamentoDoRazao[]): { data: string; valor: string; lado: 'D' | 'C'; status: string }[] {
  return ls.filter(jaConciliada).map(l => ({ data: dataBR(l.data), valor: valorDoLancamento(Math.abs(l.valor)), lado: (l.valor < 0 ? 'D' : 'C') as 'D' | 'C', status: l.conciliacao as string }));
}

/** As linhas que a consulta com pesquisa mostra, como a fila confere antes de marcar todas e dar F7: cada uma com o status do razão.
 * Null se alguma já está conciliada (ou sem status). */
export function resumoDoF7(ls: readonly LancamentoDoRazao[]): { data: string; valor: string; lado: 'D' | 'C'; status: string }[] | null {
  if (!ls.length || !ls.every(abertaParaF7)) return null;
  return ls.map(l => ({ data: dataBR(l.data), valor: valorDoLancamento(Math.abs(l.valor)), lado: (l.valor < 0 ? 'D' : 'C') as 'D' | 'C', status: l.conciliacao as string }));
}

/** Os pedaços do histórico (2 a 5 palavras seguidas, os nomes) que podem ser pesquisados, do mais curto ao mais longo. */
function pedacosDoHistorico(h: string): string[] {
  const ps = h.split(/\s+/).filter(Boolean);
  const r: string[] = [];
  for (let n = 2; n <= 5; n++) for (let i = 0; i + n <= ps.length; i++) {
    const p = ps.slice(i, i + n).join(' ');
    if (/[A-Za-zÀ-ú]{4}/.test(p) && PESQUISA_DO_F7.test(p)) r.push(p);
  }
  // os nomes primeiro (sem números: a competência e o documento se repetem nas outras linhas)
  return r.map((p, i) => ({ p, i })).sort((a, b) => Number(/\d/.test(a.p)) - Number(/\d/.test(b.p)) || a.i - b.i).map(x => x.p);
}

/** As linhas do F7 linha a linha, como o robô recebe: a data (dd/mm/aaaa), o valor, o lado da conta e a linha a clicar entre as que a
 * pesquisa mostra na consulta de..ate (o robô dá UM clique nela, sem abrir: "um clique só", o Vitor, 09/12/2026). A pesquisa é o valor;
 * com o valor repetido no período (09/12/2026, a 49, a 21309: dois 202,56 em 30/09, e o clique na 2ª linha caiu na 1ª), um pedaço do
 * histórico (o nome) que deixa só ela, para o clique ser sempre na 1ª linha. Sem isso, a posição dela entre as do valor, na ordem
 * do razão. Null se alguma linha passar da 12ª. */
export function itensDoF7(ls: readonly LancamentoDoRazao[], razao: RazaoDaConta, de: string, ate: string): ItemDoF7[] | null {
  const r: ItemDoF7[] = [];
  for (const l of ls) {
    if (!abertaParaF7(l)) return null;
    const valor = valorDoLancamento(Math.abs(l.valor));
    const base = { data: dataBR(l.data), valor, lado: (l.valor < 0 ? 'D' : 'C') as 'D' | 'C', status: l.conciliacao as string };
    const doValor = linhasDaConsulta(razao, de, ate, valor);
    if (doValor.length === 1 && doValor[0] === l) { r.push({ ...base, linha: 1 }); continue; }
    const so = pedacosDoHistorico(l.historico).find(p => { const a = linhasDaConsulta(razao, de, ate, p); return a.length === 1 && a[0] === l; });
    if (so) { r.push({ ...base, linha: 1, pesquisa: so }); continue; }
    const linha = doValor.indexOf(l) + 1;
    if (linha < 1 || linha > 12) return null;
    r.push({ ...base, linha });
  }
  return r;
}

export interface F7NosZerados {
  /** os grupos que zeram e que a consulta isola: vão ao robô */
  grupos: GrupoZerado[];
  /** os que zeram mas ficam de fora, com o motivo (já conciliados, ou nenhuma pesquisa isola as linhas) */
  fora: (GrupoZerado & { motivo: string })[];
  /** quantos lançamentos ficam sem F7 (em aberto) */
  abertos: number;
}

const cent = (v: number) => Math.round(v * 100);
const mes = (data: string) => data.slice(0, 7);
const dataBR = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const baixo = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** o que a Localização avançada vê da linha: a data, o valor (com e sem o ponto do milhar), a contrapartida e o histórico */
const textoDaLinha = (l: LancamentoDoRazao) => baixo([dataBR(l.data), valorDoLancamento(Math.abs(l.valor)), valorDoLancamento(Math.abs(l.valor)).replace(/\./g, ''),
  l.contrapartida, l.nomeContrapartida, l.codigoHistorico, l.historico].join(' | '));
/** a pesquisa que o robô aceita (robo/alterdata-fila.js) */
export const PESQUISA_DO_F7 = /^[A-Za-zÀ-ú0-9 .,'/<>-]{1,60}$/;

/** "Conciliação manual", "Conciliado": a linha já tem o F7 (o "Não conciliado" e o "Pendente" não) */
export const jaConciliada = (l: LancamentoDoRazao) => !!l.conciliacao && /concilia/i.test(baixo(l.conciliacao)) && !/\bnao\b|pendente/.test(baixo(l.conciliacao));

/** As pesquisas que podem isolar o grupo, na ordem: o valor (todas as linhas com o mesmo), a competência como está escrita no
 * histórico ("<03/2026>", "ref. 03/2026") e o número do documento (o DAE, o DARF) que aparece em todas. */
function candidatas(g: LancamentoDoRazao[]): string[] {
  const r: string[] = [];
  const vs = new Set(g.map(l => cent(Math.abs(l.valor))));
  if (vs.size === 1) r.push(valorDoLancamento(Math.abs(g[0].valor)));
  const comum = (re: RegExp) => {
    const cada = g.map(l => new Set([...l.historico.matchAll(re)].map(m => m[0].trim())));
    return [...cada[0]].filter(x => cada.every(c => c.has(x)));
  };
  r.push(...comum(/<\s*\d{1,2}\s*\/\s*\d{4}\s*>/g), ...comum(/\bref\.?\s*\d{1,2}\s*\/\s*\d{4}\b/gi));
  r.push(...comum(/\d[\d.\-/]{7,}\d/g).filter(x => !/^\d{1,2}\/\d{4}$/.test(x)));
  return [...new Set(r)].filter(p => PESQUISA_DO_F7.test(p));
}

/** As linhas que a consulta mostra com a pesquisa nos meses de..ate ('aaaa-mm'; sem pesquisa, todas do período): o que o "conciliar"
 * do robô marca e concilia. */
export function linhasDaConsulta(razao: RazaoDaConta, de: string, ate: string, pesquisa = ''): LancamentoDoRazao[] {
  const q = baixo(pesquisa.trim());
  return razao.lancamentos.filter(l => mes(l.data) >= de && mes(l.data) <= ate && (!q || textoDaLinha(l).includes(q)));
}

/** A soma em centavos (0 = zera). */
export const somaEmCentavos = (ls: readonly LancamentoDoRazao[]) => ls.reduce((t, l) => t + cent(l.valor), 0);

/** A pesquisa que, no período do grupo, mostra só as linhas dele ('' se nenhuma). */
export function pesquisaQueIsola(grupo: readonly LancamentoDoRazao[], razao: RazaoDaConta): string {
  const de = grupo.reduce((a, l) => (mes(l.data) < a ? mes(l.data) : a), mes(grupo[0].data));
  const ate = grupo.reduce((a, l) => (mes(l.data) > a ? mes(l.data) : a), mes(grupo[0].data));
  const noPeriodo = razao.lancamentos.filter(l => mes(l.data) >= de && mes(l.data) <= ate);
  const dele = new Set(grupo);
  for (const p of candidatas([...grupo])) {
    const q = baixo(p);
    const achadas = noPeriodo.filter(l => textoDaLinha(l).includes(q));
    if (achadas.length === grupo.length && achadas.every(l => dele.has(l))) return p;
  }
  return '';
}

/** Os grupos que zeram no razão da conta. */
export function f7NosZerados(razao: RazaoDaConta): F7NosZerados {
  const porCompetencia = new Map<string, LancamentoDoRazao[]>();
  for (const l of razao.lancamentos) {
    const c = competenciaDoHistorico(l.historico);
    if (!c) continue;
    porCompetencia.set(c, [...(porCompetencia.get(c) || []), l]);
  }
  const zerados: { competencia: string; linhas: LancamentoDoRazao[] }[] = [];
  for (const [competencia, ls] of [...porCompetencia].sort(([a], [b]) => a.localeCompare(b))) {
    if (ls.length >= 2 && ls.reduce((t, l) => t + cent(l.valor), 0) === 0) { zerados.push({ competencia, linhas: ls }); continue; }
    // a competência não zera (o pagamento de outro mês com a mesma ref, a provisão sem pagamento): os pares provisão/pagamento do
    // mesmo valor, quando o valor aparece uma vez de cada lado
    const porValor = new Map<number, LancamentoDoRazao[]>();
    for (const l of ls) porValor.set(cent(Math.abs(l.valor)), [...(porValor.get(cent(Math.abs(l.valor))) || []), l]);
    for (const par of porValor.values()) {
      if (par.length === 2 && cent(par[0].valor) + cent(par[1].valor) === 0) zerados.push({ competencia, linhas: par });
    }
  }
  // o pagamento contra as provisões da DATA do mês dele (09/12/2026, a 49, a 21309: abril não zerava pela competência do histórico,
  // porque a provisão de 30/04 de 8,34 diz "<03/2026>" e a de 31/05 de 663,84 diz "<04/2026>", mas as provisões com data em 04 somam
  // exatamente o pagamento de 20/05 "ref <04/2026>"): o pagamento ref M (um lado só) contra todas as linhas não conciliadas do
  // outro lado com data em M, quando fecham exatos e a competência não zerou sozinha.
  const usadas = new Set(zerados.flatMap(z => z.linhas));
  for (const pg of razao.lancamentos) {
    const c = competenciaDoHistorico(pg.historico);
    if (!c || jaConciliada(pg) || usadas.has(pg) || mes(pg.data) <= c) continue;
    // as provisões já conciliadas contam (10/12/2026: o pagamento de 19/06 da 21309 da 49 ficou aberto, e as 7 provisões de 31/05, com
    // F7); o grupo só vai se a soma fechar exata, e o F7 só no que está aberto
    const provisoes = razao.lancamentos.filter(l => mes(l.data) === c && !usadas.has(l) && Math.sign(l.valor) === -Math.sign(pg.valor));
    if (!provisoes.length || provisoes.reduce((t, l) => t + cent(l.valor), cent(pg.valor)) !== 0) continue;
    if (razao.lancamentos.some(l => mes(l.data) === c && !jaConciliada(l) && !usadas.has(l) && Math.sign(l.valor) === Math.sign(pg.valor))) continue;
    zerados.push({ competencia: c, linhas: [...provisoes, pg] });
    for (const l of [...provisoes, pg]) usadas.add(l);
  }
  const grupos: GrupoZerado[] = [];
  const fora: F7NosZerados['fora'] = [];
  for (const z of zerados) {
    const todas = [...z.linhas].sort((a, b) => a.data.localeCompare(b.data));
    const g0: GrupoZerado = { ...z, linhas: todas, pesquisa: '', de: mes(todas[0].data), ate: mes(todas[todas.length - 1].data) };
    if (todas.every(jaConciliada)) { fora.push({ ...g0, motivo: 'já conciliado' }); continue; }
    // nenhum F7 numa linha já conciliada (09/12/2026, depois que o Vitor corrigiu à mão a 21309 da 49): vão só as abertas, e elas têm de
    // fechar sozinhas
    const linhas = todas.filter(abertaParaF7);
    const conciliadas = todas.filter(jaConciliada);
    // uma linha (ou mais) aberta e o resto do grupo já conciliado, o grupo inteiro somando zero exato (10/12/2026, o Vitor: "troca para
    // conciliado"): F7 só nas abertas, linha a linha; as conciliadas vão junto para a fila conferir a soma
    if (linhas.length >= 1 && conciliadas.length >= 1 && linhas.length + conciliadas.length === todas.length && somaEmCentavos(todas) === 0
      && somaEmCentavos(linhas) !== 0 && linhas.length <= 40 && itensDoF7(linhas, razao, g0.de, g0.ate)) {
      grupos.push({ ...g0, linhas, linhaALinha: true, conciliadas });
      continue;
    }
    if (linhas.length < todas.length && (linhas.length < 2 || somaEmCentavos(linhas) !== 0 || linhas.length + todas.filter(jaConciliada).length < todas.length)) {
      fora.push({ ...g0, motivo: linhas.length + todas.filter(jaConciliada).length < todas.length ? 'o razão não diz o status da conciliação' : 'parte já está conciliada e o resto não fecha sozinho' });
      continue;
    }
    const g: GrupoZerado = { ...g0, linhas };
    const pq = pesquisaQueIsola(linhas, razao);
    g.pesquisa = pq && resumoDoF7(linhasDaConsulta(razao, g.de, g.ate, pq)) ? pq : '';
    if (g.pesquisa) grupos.push(g);
    // nenhuma pesquisa isola: o F7 linha a linha (09/12/2026, o Vitor: "pesquisa valor por valor, seleciona o lançamento, aperta F7")
    else if (linhas.length <= 40 && itensDoF7(linhas, razao, g.de, g.ate)) grupos.push({ ...g, linhaALinha: true });
    else fora.push({ ...g, motivo: 'nenhuma pesquisa mostra só estes lançamentos, e linha a linha passa de 40 ou da 12ª linha da pesquisa' });
  }
  // o mês inteiro que zera (09/12/2026, a 49, a 21601 de 02 e 03: as vendas do dia não têm "ref.", só a compensação do fim do mês tem
  // "<02/2026>"): as linhas não conciliadas do mês somam exatamente zero; vai o período do mês, sem pesquisa (a consulta mostra o mês
  // todo, então só quando nenhuma linha do mês está conciliada). Os grupos de dentro do mês saem: o do mês cobre.
  const meses = [...new Set(razao.lancamentos.map(l => mes(l.data)))].sort();
  // As linhas de um grupo que passa do mês (a provisão de 09 com o pagamento de 20/10) não entram no mês (09/12/2026, a 49, a 21309: o
  // "10/2026 o mês inteiro" reusava o pagamento de 20/10, que é do grupo 09, contra as provisões de 10 ainda não pagas). Com uma
  // linha dessas no mês, o mês sem pesquisa não serve (a consulta mostraria ela também): o que sobra e zera vai linha a linha.
  const deOutroMes = new Set(grupos.filter(g => g.de !== g.ate).flatMap(g => g.linhas));
  for (const m of meses) {
    const doMes = razao.lancamentos.filter(l => mes(l.data) === m);
    const abertas = doMes.filter(l => !jaConciliada(l) && !deOutroMes.has(l));
    if (abertas.length < 2 || abertas.reduce((t, l) => t + cent(l.valor), 0) !== 0) continue;
    // o mês sem pesquisa marca todas as linhas: só se nenhuma está conciliada (nem é de outro grupo); senão, as abertas linha a linha
    const temDeOutro = doMes.some(l => deOutroMes.has(l) || !abertaParaF7(l));
    if (temDeOutro && (abertas.length > 40 || !itensDoF7(abertas, razao, m, m))) continue;
    for (let i = grupos.length - 1; i >= 0; i--) if (grupos[i].de === m && grupos[i].ate === m) grupos.splice(i, 1);
    grupos.push(temDeOutro ? { competencia: m, linhas: abertas, pesquisa: '', de: m, ate: m, linhaALinha: true } : { competencia: m, linhas: doMes, pesquisa: '', de: m, ate: m });
  }
  grupos.sort((a, b) => a.de.localeCompare(b.de) || a.competencia.localeCompare(b.competencia));
  const noF7 = new Set(grupos.flatMap(g => g.linhas));
  const conciliadas = new Set(fora.filter(f => f.motivo === 'já conciliado').flatMap(f => f.linhas));
  return { grupos, fora, abertos: razao.lancamentos.filter(l => !noF7.has(l) && !conciliadas.has(l)).length };
}
