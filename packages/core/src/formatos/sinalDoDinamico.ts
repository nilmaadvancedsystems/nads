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

const MUITAS = 30;   // até aqui, todas as combinações (em duas metades)

/**
 * O mesmo que o sinaisQueFecham para até 30 contas: as combinações de cada metade, casadas pela soma. Com 18 de limite, a 55
 * (22/12/2026: 20 clientes, 7 com o sinal contrário ao dos outros) ficava sem resposta e os 7 devedores apareciam credores.
 */
function sinaisEmDuasMetades(alvo: readonly number[], partes: readonly (readonly number[])[]): (1 | -1)[] | null {
  const n = partes.length;
  if (n <= 12) return sinaisQueFecham(alvo, partes);
  if (n > MUITAS) return null;
  // as colunas num número só (com pesos), para procurar; quem confere é a soma de cada coluna
  const pesos = alvo.map((_, c) => 1 + ((c * 0.6180339887) % 1));
  const num = (v: readonly number[]) => pesos.reduce((t, p, c) => t + p * (v[c] || 0), 0);
  const folga = FOLGA * pesos.reduce((t, p) => t + p, 0);
  const metade = n >> 1;
  const combinar = (de: number, ate: number) => {
    let lista = [{ soma: 0, mascara: 0, trocas: 0 }];
    for (let i = de; i < ate; i++) {
      const x = num(partes[i]);
      lista = lista.flatMap(l => [{ ...l, soma: l.soma + x }, { soma: l.soma - x, mascara: l.mascara | (1 << (i - de)), trocas: l.trocas + 1 }]);
    }
    return lista;
  };
  const uma = combinar(0, metade), outra = combinar(metade, n).sort((x, y) => x.soma - y.soma);
  const total = num(alvo);
  let melhor: { sinais: (1 | -1)[]; trocas: number } | null = null;
  for (const u of uma) {
    const falta = total - u.soma;
    let ini = 0, fim = outra.length;
    while (ini < fim) { const m = (ini + fim) >> 1; if (outra[m].soma < falta - folga) ini = m + 1; else fim = m; }
    for (let k = ini; k < outra.length && outra[k].soma <= falta + folga; k++) {
      const trocas = u.trocas + outra[k].trocas;
      if (melhor && trocas >= melhor.trocas) continue;
      const sinais = partes.map((_, i) => ((i < metade ? u.mascara >> i : outra[k].mascara >> (i - metade)) & 1 ? -1 : 1) as 1 | -1);
      if (erroDaSoma(alvo, partes, sinais) <= FOLGA) melhor = { sinais, trocas };
    }
  }
  return melhor ? melhor.sinais : null;
}

/**
 * Os sinais que não têm outro jeito: na coluna em que o grupo é a soma dos valores sem sinal, todas as contas estão do lado
 * dele (nenhum cliente credor no mês). As achadas saem da conta e as outras colunas são vistas de novo. 0 = não deu para saber.
 */
function sinaisForcados(alvo: readonly number[], partes: readonly (readonly number[])[]): (1 | -1 | 0)[] {
  const sinais = partes.map(() => 0 as 1 | -1 | 0);
  for (let mudou = true; mudou;) {
    mudou = false;
    for (let c = 0; c < alvo.length; c++) {
      let resto = alvo[c] || 0, semSinal = 0;
      partes.forEach((p, i) => { if (sinais[i]) resto -= sinais[i] * (p[c] || 0); else semSinal += Math.abs(p[c] || 0); });
      if (semSinal <= FOLGA || Math.abs(Math.abs(resto) - semSinal) > FOLGA) continue;
      partes.forEach((p, i) => {
        if (sinais[i] || Math.abs(p[c] || 0) <= FOLGA) return;
        sinais[i] = (p[c] > 0) === (resto > 0) ? 1 : -1;
        mudou = true;
      });
    }
  }
  return sinais;
}

/**
 * Os sinais das contas de um grupo (os clientes podem ser centenas): primeiro as que não têm outro jeito; as que sobram, por
 * todas as combinações ou, se ainda são muitas, com todas no mesmo sinal, testando só as que têm valor apenas nas colunas que
 * não fecharam. null = não fecha.
 */
function sinaisDeMuitas(alvo: readonly number[], partes: readonly (readonly number[])[]): (1 | -1)[] | null {
  const forcados = sinaisForcados(alvo, partes);
  const soltas = partes.map((_, i) => i).filter(i => !forcados[i]);
  const resto = alvo.map((x, c) => partes.reduce((t, p, i) => t - forcados[i] * (p[c] || 0), x || 0));
  const s = sinaisDasSoltas(resto, soltas.map(i => partes[i]));
  if (!s) return null;
  const sinais = forcados.map(f => f || 1) as (1 | -1)[];
  soltas.forEach((i, k) => { sinais[i] = s[k]; });
  return erroDaSoma(alvo, partes, sinais) <= FOLGA ? sinais : null;
}

const MUITAS_CONTAS = 400;   // até aqui, procura até 4 contas do lado errado (as contas crescem ao quadrado)

/**
 * Muitas contas novas, cada uma com o sinal do cadastro dela (30/12/2026, a 292: 50 clientes sem saldo anterior, com a primeira
 * nota em novembro, apareciam credores): começa com todas do lado do grupo (cliente devedor) e procura o menor número de contas
 * do outro lado, até 4, que fecha a soma em todas as colunas. Dois jeitos com o mesmo número de contas = não dá para saber (null).
 */
function sinaisComPoucasDoOutroLado(alvo: readonly number[], partes: readonly (readonly number[])[]): (1 | -1)[] | null {
  const n = partes.length;
  if (n > MUITAS_CONTAS) return null;
  const cent = (x: number) => Math.round((x || 0) * 100);
  const lado = alvo.map(x => ((x || 0) < 0 ? -1 : 1));
  const base = partes.map(p => (p.reduce((t, x, c) => t + lado[c] * (x || 0), 0) < 0 ? -1 : 1) as 1 | -1);
  // quanto cada conta tira da soma quando passa para o outro lado
  const troca = partes.map((p, i) => alvo.map((_, c) => 2 * base[i] * cent(p[c])));
  const sobra = alvo.map((x, c) => partes.reduce((t, p, i) => t + base[i] * cent(p[c]), 0) - cent(x || 0));
  const chave = (v: readonly number[]) => v.join('|');
  const menos = (a: readonly number[], b: readonly number[]) => a.map((x, c) => x - b[c]);
  const comTrocas = (quais: readonly number[]) => {
    const s = base.slice();
    for (const i of quais) s[i] = -s[i] as 1 | -1;
    return s;
  };
  if (sobra.every(x => x === 0)) return base;
  const deUma = new Map<string, number[]>();
  troca.forEach((t, i) => { const k = chave(t); deUma.set(k, [...(deUma.get(k) || []), i]); });
  /** o único jeito, null quando há mais de um, undefined quando não há nenhum */
  const unico = (achados: readonly number[][]) => {
    const jeitos = new Map(achados.map(a => { const o = [...a].sort((x, y) => x - y); return [o.join(','), o] as const; }));
    return jeitos.size === 0 ? undefined : jeitos.size === 1 ? comTrocas([...jeitos.values()][0]) : null;
  };
  const uma = unico((deUma.get(chave(sobra)) || []).map(i => [i]));
  if (uma !== undefined) return uma;
  const duas = unico(troca.flatMap((t, i) => (deUma.get(chave(menos(sobra, t))) || []).filter(j => j > i).map(j => [i, j])));
  if (duas !== undefined) return duas;
  // três e quatro: os pares, casados com uma conta ou com outro par
  const pares = new Map<string, [number, number][]>();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const k = chave(troca[i].map((x, c) => x + troca[j][c]));
    const l = pares.get(k);
    if (l) l.push([i, j]); else pares.set(k, [[i, j]]);
  }
  const tres = unico(troca.flatMap((t, i) => (pares.get(chave(menos(sobra, t))) || []).filter(p => !p.includes(i)).map(p => [i, ...p])));
  if (tres !== undefined) return tres;
  const quatro: number[][] = [];
  for (const [k, ps] of pares) {
    const outro = pares.get(chave(menos(sobra, k.split('|').map(Number))));
    if (outro) for (const p of ps) for (const q of outro) if (p[1] < q[0] || (p[0] < q[0] && !q.includes(p[1]))) quatro.push([...p, ...q]);
  }
  return unico(quatro) ?? null;
}

function sinaisDasSoltas(alvo: readonly number[], partes: readonly (readonly number[])[]): (1 | -1)[] | null {
  if (partes.length <= MUITAS) return sinaisEmDuasMetades(alvo, partes);
  const poucas = sinaisComPoucasDoOutroLado(alvo, partes);
  if (poucas) return poucas;
  const colunas = alvo.map((_, c) => c);
  const soma = colunas.map(c => partes.reduce((t, p) => t + (p[c] || 0), 0));
  const fora = (base: 1 | -1) => colunas.filter(c => Math.abs((alvo[c] || 0) - base * soma[c]) > FOLGA);
  for (const base of ([1, -1] as const).slice().sort((a, b) => fora(a).length - fora(b).length)) {
    const abertas = new Set(fora(base));
    const candidatas = partes.map((_, i) => i).filter(i => colunas.every(c => abertas.has(c) || Math.abs(partes[i][c] || 0) < 0.005));
    const resto = colunas.map(c => base * ((alvo[c] || 0) - base * (soma[c] - candidatas.reduce((t, i) => t + (partes[i][c] || 0), 0))));
    const s = sinaisEmDuasMetades(resto, candidatas.map(i => partes[i]));
    if (!s) continue;
    const sinais = partes.map(() => base as 1 | -1);
    candidatas.forEach((i, k) => { sinais[i] = (s[k] * base) as 1 | -1; });
    return sinais;
  }
  return null;
}

/**
 * O grupo que não fecha de jeito nenhum: as contas ficam como vieram, todas com o mesmo sinal (o do grupo), sem trocar uma ou
 * outra: o credor de verdade continua aparecendo. Só vira o contrário quando a soma chega bem mais perto do grupo assim.
 */
function sinalDoGrupoAberto(alvo: readonly number[], partes: readonly (readonly number[])[], doGrupo: 1 | -1): 1 | -1 {
  const erro = (s: number) => alvo.reduce((t, x, c) => t + Math.abs((x || 0) - s * partes.reduce((a, p) => a + (p[c] || 0), 0)), 0);
  return erro(-doGrupo) < erro(doGrupo) / 2 ? (-doGrupo as 1 | -1) : doGrupo;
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
 * O grupo que não fecha não estraga os outros (22/12/2026: uma diferença num fornecedor deixava os clientes devedores como
 * credores): só as contas dele ficam como vieram (sinalDoGrupoAberto). No alto que não fecha, os jeitos de sempre.
 * null = as somas já batem (os jeitos de sempre, sinalDoDinamico) ou falta o Ativo para saber o lado.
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
  const deSempre = sinalDosGrupos(linhas);
  const sTopo = sinaisQueFecham(zero, topo.map(i => v[i]), fixos) ?? topo.map(i => deSempre(cla[i]));
  const sinal = new Map<number, 1 | -1>();
  const fila: number[] = [];
  topo.forEach((i, k) => { sinal.set(i, sTopo[k]); fila.push(i); });
  while (fila.length) {
    const i = fila.shift()!;
    const fs = filhos[i];
    if (!fs.length) continue;
    const alvo = v[i].map(x => x * sinal.get(i)!);
    const comValor = fs.filter(temValor);
    const partes = comValor.map(f => v[f]);
    const s = sinaisDeMuitas(alvo, partes) ?? partes.map(() => sinalDoGrupoAberto(alvo, partes, sinal.get(i)!));
    fs.forEach(f => { sinal.set(f, temValor(f) ? s[comValor.indexOf(f)] : 1); fila.push(f); });
  }
  cla.forEach((c, i) => { if (!sinal.has(i) && indice.has(c)) sinal.set(i, sinal.get(indice.get(c)!) ?? 1); });
  return sinal;
}

/** O sinal pelo jeito do dinâmico inteiro (o de sempre, pela natureza ou invertido), sem olhar conta por conta. */
function sinalDosGrupos(linhas: readonly LinhaDoSinal[]): (classificacao: string) => 1 | -1 {
  if (dinamicoInvertido(linhas)) return () => -1;
  if (!dinamicoPelaNatureza(linhas)) return () => 1;
  const receitas = grupoDasReceitas(linhas);
  return classificacao => (credoraPelaNatureza(classificacao, receitas) ? -1 : 1);
}

/** Por quanto multiplicar o saldo de cada conta para ficar no de sempre (devedor +, credor −). */
export function sinalDoDinamico(linhas: readonly LinhaDoSinal[]): (classificacao: string, linha?: number) => 1 | -1 {
  const porConta = sinalPorConta(linhas);
  return porConta ? (_, linha) => porConta.get(linha ?? -1) ?? 1 : sinalDosGrupos(linhas);
}
