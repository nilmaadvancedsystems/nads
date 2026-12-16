// O sinal do balancete dinâmico do Alterdata ("Saldo por mês") vem de dois jeitos (Vitor, 28/10/2026: "os fornecedores
// estão credores corretamente, corrija esse bug"):
//  - o de sempre: devedor positivo, credor negativo em todas as contas (o da 292);
//  - pela natureza: no Passivo (2…) e nas Receitas o credor vem positivo e o devedor negativo; no Ativo e nos Custos e
//    Despesas, o devedor positivo (o da Brasão, 250). Aí o fornecedor credor (o certo) parecia devedor;
//  - tudo invertido: devedor negativo e credor positivo em todas as contas (o da 183; Vitor, 09/11/2026: "tá puxando sinal
//    trocado"). O Ativo negativo denuncia: era tomado como pela natureza e ficava tudo negativo, com as despesas credoras.
// O nads trabalha no de sempre: na leitura, o pela natureza tem o sinal do Passivo e das Receitas trocado; o invertido, o de tudo.
// No plano do Alterdata, 3 = Receitas e 4 = Custos e Despesas (30/10/2026: o 4 era tomado como Receita, e o dinâmico
// de sempre com despesa, o 4 positivo, virava "pela natureza" e trocava o sinal do Passivo e das despesas). O grupo das
// Receitas é o de cima (sem ponto) chamado "Receita(s)…"; sem ele, o 3.
import { normalizarTexto } from './index';

/** O grupo das Receitas no plano: a conta de cima (sem ponto) com o nome "Receita(s)…"; sem ela, o 3 do Alterdata. */
export function grupoDasReceitas(linhas: readonly { classificacao: string; descricao?: string }[]): string {
  const g = linhas.find(l => { const c = l.classificacao.trim(); return !!c && !c.includes('.') && /^receitas?\b/.test(normalizarTexto(l.descricao)); });
  return g ? g.classificacao.trim() : '3';
}

/** As contas que, no dinâmico pela natureza, vêm com o credor positivo: Passivo (2…) e Receitas (3…, ou o grupo delas). */
export function credoraPelaNatureza(classificacao: string, receitas = '3'): boolean {
  const c = classificacao.trim();
  return ['2', receitas].some(g => c === g || c.startsWith(g + '.'));
}

interface LinhaDoSinal { classificacao: string; descricao?: string; valores: readonly number[] }

/** A soma de um grupo: a conta de cima dele ou, sem ela, as do nível logo abaixo. */
function somaDoGrupo(linhas: readonly LinhaDoSinal[], g: string): number {
  const doGrupo = linhas.filter(l => l.classificacao.trim() === g || l.classificacao.trim().startsWith(g + '.'));
  const topo = doGrupo.filter(l => l.classificacao.trim() === g);
  return (topo.length ? topo : doGrupo.filter(l => l.classificacao.trim().split('.').length === 2))
    .reduce((t, l) => t + l.valores.reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0), 0);
}

/**
 * O dinâmico veio pela natureza? Pelas Receitas (3…), que são sempre credoras: positivas = pela natureza. Sem Receita com
 * saldo, pelo Passivo (2…): a soma das contas de cima (as sem ponto ou, sem elas, todas) positiva = pela natureza. Os
 * Custos e Despesas (4…) não dizem nada: são devedores (positivos) nos dois jeitos.
 * `valores` = os saldos da linha (o anterior e os meses); `descricao` acha o grupo das Receitas (grupoDasReceitas).
 */
export function dinamicoPelaNatureza(linhas: readonly LinhaDoSinal[]): boolean {
  const receita = somaDoGrupo(linhas, grupoDasReceitas(linhas));
  if (Math.abs(receita) >= 0.005) return receita > 0;
  return somaDoGrupo(linhas, '2') > 0.005;
}

/** O dinâmico veio com tudo invertido? Pelo Ativo (o grupo 1), que é sempre devedor: negativo só aqui. */
export function dinamicoInvertido(linhas: readonly LinhaDoSinal[]): boolean {
  return somaDoGrupo(linhas, '1') < -0.005;
}

const FOLGA = 0.05;   // centavos de arredondamento na soma de cada grupo

/** A maior diferença, entre as colunas, de `alvo` e a soma de `partes` multiplicadas pelos sinais. */
function erroDaSoma(alvo: readonly number[], partes: readonly (readonly number[])[], sinais: readonly number[]): number {
  let pior = 0;
  for (let c = 0; c < alvo.length; c++) {
    let t = 0;
    for (let i = 0; i < partes.length; i++) t += sinais[i] * (partes[i][c] || 0);
    pior = Math.max(pior, Math.abs((alvo[c] || 0) - t));
  }
  return pior;
}

/** Os sinais (±1) das partes que fazem a soma bater com o alvo em todas as colunas; os de menos trocas primeiro; null = nenhum. */
function sinaisQueFecham(alvo: readonly number[], partes: readonly (readonly number[])[], fixos: readonly (1 | -1 | 0)[] = []): (1 | -1)[] | null {
  const n = partes.length;
  if (n > 18) return null;
  const uns = (k: number) => { let c = 0; while (k) { c += k & 1; k >>= 1; } return c; };
  const mascaras = Array.from({ length: 1 << n }, (_, k) => k).sort((x, y) => uns(x) - uns(y));
  for (const k of mascaras) {
    const sinais = partes.map((_, i) => ((k >> i) & 1 ? -1 : 1) as 1 | -1);
    if (fixos.some((f, i) => f && f !== sinais[i])) continue;
    if (erroDaSoma(alvo, partes, sinais) <= FOLGA) return sinais;
  }
  return null;
}

/**
 * Os sinais de um grupo com contas demais para testar todas as combinações (os clientes de um grupo): parte de todas com o
 * mesmo sinal e testa só as que têm valor apenas nas colunas que não fecharam. null = não fecha.
 */
function sinaisDeMuitas(alvo: readonly number[], partes: readonly (readonly number[])[]): (1 | -1)[] | null {
  if (partes.length <= 18) return sinaisQueFecham(alvo, partes);
  const colunas = alvo.map((_, c) => c);
  const soma = colunas.map(c => partes.reduce((t, p) => t + (p[c] || 0), 0));
  const fora = (base: 1 | -1) => colunas.filter(c => Math.abs((alvo[c] || 0) - base * soma[c]) > FOLGA);
  for (const base of ([1, -1] as const).slice().sort((a, b) => fora(a).length - fora(b).length)) {
    const abertas = new Set(fora(base));
    const candidatas = partes.map((_, i) => i).filter(i => colunas.every(c => abertas.has(c) || Math.abs(partes[i][c] || 0) < 0.005));
    const resto = colunas.map(c => base * ((alvo[c] || 0) - base * (soma[c] - candidatas.reduce((t, i) => t + (partes[i][c] || 0), 0))));
    const s = sinaisQueFecham(resto, candidatas.map(i => partes[i]));
    if (!s) continue;
    const sinais = partes.map(() => base as 1 | -1);
    candidatas.forEach((i, k) => { sinais[i] = (s[k] * base) as 1 | -1; });
    return sinais;
  }
  return null;
}

/**
 * O dinâmico com o sinal de cada conta pela natureza cadastrada nela (10/12/2026, a 49: o dinâmico de hoje veio com a Energia
 * Elétrica −6.994,85, o Estoque e o Imobilizado negativos e os fornecedores positivos; o de ontem e o balancete do período
 * dão D). O valor está certo, o sinal é o de cada conta, sem regra de grupo: aí a conta de cima deixa de ser a soma das de
 * baixo com o sinal que veio. Os sinais se acham pela própria planilha: de cima para baixo, os de cada conta que fazem a soma das
 * de baixo bater com a de cima em todas as colunas; no alto, o Ativo devedor (positivo) e os grupos de cima somando zero.
 * A resposta é pela posição da linha, não pela classificação: os clientes têm todos a mesma e podem vir cada um com um sinal
 * (16/12/2026, a 450: os grupos com o devedor negativo, os clientes positivos e a CATUAI negativa; só o primeiro entrava na
 * soma, nada fechava e os clientes devedores apareciam credores).
 * null = as somas já batem (os jeitos de sempre, sinalDoDinamico) ou não dá para achar um jeito só que feche tudo.
 */
export function sinalPorConta(linhas: readonly LinhaDoSinal[]): Map<number, 1 | -1> | null {
  const cla = linhas.map(l => l.classificacao.trim());
  const indice = new Map<string, number>();
  cla.forEach((c, i) => { if (c && !indice.has(c)) indice.set(c, i); });
  const pai = cla.map(c => {
    const p = c.split('.');
    for (let k = p.length - 1; k > 0; k--) { const j = indice.get(p.slice(0, k).join('.')); if (j !== undefined) return j; }
    return -1;
  });
  const filhos = cla.map(() => [] as number[]);
  const topo: number[] = [];
  // a classificação repetida numa conta com outras embaixo é a mesma conta duas vezes (vale a primeira); sem nada embaixo,
  // são contas diferentes (os clientes) e todas entram na soma
  const temFilhos = new Set(pai.filter(j => j >= 0));
  cla.forEach((c, i) => { if (!c || (indice.get(c) !== i && temFilhos.has(indice.get(c)!))) return; if (pai[i] >= 0) filhos[pai[i]].push(i); else topo.push(i); });
  const v = linhas.map(l => l.valores.map(x => (Number.isFinite(x) ? x : 0)));
  const temValor = (i: number) => v[i].some(x => Math.abs(x) >= 0.005);
  // as somas já batem com o sinal que veio: não é este caso
  const comFilhos = cla.map((_, i) => i).filter(i => filhos[i].length);
  if (!comFilhos.length || comFilhos.every(i => erroDaSoma(v[i], filhos[i].map(f => v[f]), filhos[i].map(() => 1)) <= FOLGA)) return null;
  // no alto: o Ativo (1) devedor e os grupos de cima somando zero
  const ativo = topo.findIndex(i => cla[i] === '1');
  if (ativo < 0 || topo.length > 12) return null;
  const somaAtivo = v[topo[ativo]].reduce((a, x) => a + x, 0);
  const fixos = topo.map((_, k) => (k === ativo ? (somaAtivo < 0 ? -1 : 1) : 0) as 1 | -1 | 0);
  const zero = v[0].map(() => 0);
  const sTopo = sinaisQueFecham(zero, topo.map(i => v[i]), fixos);
  if (!sTopo) return null;
  const sinal = new Map<number, 1 | -1>();
  const fila: number[] = [];
  topo.forEach((i, k) => { sinal.set(i, sTopo[k]); fila.push(i); });
  while (fila.length) {
    const i = fila.shift()!;
    const fs = filhos[i];
    if (!fs.length) continue;
    const alvo = v[i].map(x => x * sinal.get(i)!);
    const comValor = fs.filter(temValor);
    const s = sinaisDeMuitas(alvo, comValor.map(f => v[f]));
    if (!s) return null;
    fs.forEach(f => { sinal.set(f, temValor(f) ? s[comValor.indexOf(f)] : 1); fila.push(f); });
  }
  cla.forEach((c, i) => { if (!sinal.has(i) && indice.has(c)) sinal.set(i, sinal.get(indice.get(c)!) ?? 1); });
  return sinal;
}

/** Por quanto multiplicar o saldo de cada conta para ficar no de sempre (devedor +, credor −). */
export function sinalDoDinamico(linhas: readonly LinhaDoSinal[]): (classificacao: string, linha?: number) => 1 | -1 {
  const porConta = sinalPorConta(linhas);
  if (porConta) return (_, linha) => porConta.get(linha ?? -1) ?? 1;
  if (dinamicoInvertido(linhas)) return () => -1;
  if (!dinamicoPelaNatureza(linhas)) return () => 1;
  const receitas = grupoDasReceitas(linhas);
  return classificacao => (credoraPelaNatureza(classificacao, receitas) ? -1 : 1);
}
