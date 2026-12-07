// O cálculo de um dia. Com a definição 'posicao', dá o mesmo resultado do Expert Ponto.
import { DIA } from './horas';
import type { AjusteDoDia, DefinicaoDoPonto, HorarioDoPonto, JustificativaDoPonto } from './tipos';

export type TipoDeItem = 'atraso' | 'saida' | 'falta' | 'pausa';
type Marcas = readonly (number | null)[];

/** Um desconto ou uma hora extra, preso à batida que o causou. `certo`: a hora que zeraria o item. */
export interface ItemDoDia { tipo: TipoDeItem | 'extra'; posicao: number; minutos: number; certo: number }

export interface ContaDoDia {
  /** As batidas na posição em que foram lidas (nulo = faltou). */
  marcas: (number | null)[];
  trabalhadas: number;
  itens: ItemDoDia[];
  incompleto: boolean;
}

function pares(m: Marcas): { posicao: number; ini: number; fim: number }[] {
  const r = [];
  for (let i = 0; i + 1 < m.length; i += 2) {
    const ini = m[i], fim = m[i + 1];
    if (ini != null && fim != null && fim > ini) r.push({ posicao: i + 1, ini, fim });
  }
  return r;
}

const somaDosPares = (m: Marcas): number => pares(m).reduce((s, p) => s + p.fim - p.ini, 0);
const impar = (m: Marcas): boolean => m.filter((x) => x !== null).length % 2 === 1;

/** Minutos no horário noturno, já com a hora reduzida (52,5 min = 1 h). */
export function minutosNoturnos(m: Marcas, { noturno: { inicio, fim, hora } }: DefinicaoDoPonto): number {
  const janelas: [number, number][] = inicio > fim ? [[0, fim], [inicio, DIA + fim]] : [[inicio, fim], [DIA + inicio, DIA + fim]];
  let soma = 0;
  for (const p of pares(m)) for (const [a, b] of janelas) soma += Math.max(0, Math.min(p.fim, b) - Math.max(p.ini, a));
  return hora > 0 ? Math.round((soma * 60) / hora) : soma;
}

/** Põe cada batida no seu lugar: a primeira vai para o horário mais perto, as outras em seguida; a última pode ir para a saída final. */
export function encaixar(batidas: readonly number[], pontos: readonly number[]): (number | null)[] {
  const n = pontos.length;
  const perto = (b: number) => pontos.reduce((melhor, p, i) => (Math.abs(p - b) < Math.abs((pontos[melhor] ?? 0) - b) ? i : melhor), 0);
  const r: (number | null)[] = Array.from({ length: n }, () => null);
  let lugar = -1;
  batidas.forEach((b, i) => {
    lugar = i === 0 ? perto(b) : lugar + 1;
    if (i > 0 && i === batidas.length - 1 && lugar < n - 1 && perto(b) === n - 1) lugar = n - 1;
    r[lugar] = b;
  });
  return r;
}

/** Com mais batidas que o previsto, separa os intervalos do horário das pausas. Devolve onde cada pausa começa. */
function acharPausas(m: Marcas, pontos: readonly number[]): number[] {
  const sobra = (m.length - pontos.length) / 2;
  if (sobra <= 0 || m.length % 2 || m.some((x) => x === null)) return [];
  const vaos = Array.from({ length: m.length / 2 - 1 }, (_, i) => i * 2 + 1);
  let melhor: number[] = [], menor = Infinity;
  const testar = (de: number, fora: number[]): void => {
    if (fora.length === sobra) {
      const fica = m.filter((_, i) => !fora.includes(i) && !fora.includes(i - 1));
      const custo = fica.slice(1, -1).reduce<number>((s, v, i) => s + Math.abs((v ?? 0) - (pontos[i + 1] ?? 0)), 0);
      if (custo < menor) { menor = custo; melhor = fora; }
      return;
    }
    vaos.slice(de).forEach((v, k) => testar(de + k + 1, [...fora, v]));
  };
  testar(0, []);
  return melhor;
}

function tolerar(itens: ItemDoDia[], def: DefinicaoDoPonto): ItemDoDia[] {
  const soma = (l: ItemDoDia[]) => l.reduce((s, i) => s + i.minutos, 0);
  if (def.tolClt) return itens.every((i) => i.minutos <= 5) && soma(itens) <= 10 ? [] : itens;
  const tol = (i: ItemDoDia) => {
    const lista = i.tipo === 'atraso' ? def.tolEntrada : def.tolSaida;
    return i.tipo === 'extra' ? def.tolExtra : (lista[Math.min(3, Math.floor(i.posicao / 2))] ?? 0);
  };
  const passa = (l: ItemDoDia[], doDia: boolean) => (doDia ? (soma(l) > Math.max(0, ...l.map(tol)) ? l : []) : l.filter((i) => i.minutos > tol(i)));
  return [...passa(itens.filter((i) => i.tipo !== 'extra'), def.atrasoDiario), ...passa(itens.filter((i) => i.tipo === 'extra'), def.extraDiario)];
}

/** Dia com horário marcado. `marcas` já encaixadas (ou vindas do ajuste). */
export function contaDoHorario(marcas: Marcas, horario: HorarioDoPonto, def: DefinicaoDoPonto, flexivel: boolean): ContaDoDia {
  const esp = horario.pontos, n = esp.length, saidaFinal = esp[n - 1] ?? 0;
  const pausas = def.pausas === 'reconhecer' ? acharPausas(marcas, esp) : [];
  const indices = marcas.map((_, i) => i).filter((i) => !pausas.includes(i) && !pausas.includes(i - 1));
  const m = indices.map((i) => marcas[i] ?? null);
  const pos = (i: number) => indices[i] ?? i;
  const brutos: ItemDoDia[] = [];
  const periodos: { b: number; f: number; itens: ItemDoDia[] }[] = [];
  for (let e = 0; e < n; e += 2) {
    const s = e + 1, me = m[e] ?? null, ms = m[s] ?? null, antes = m[e - 1] ?? null, ultimo = s === n - 1;
    // intervalo flexível: a volta esperada é a saída mais o tamanho do intervalo
    const b = e === 0 || !flexivel || antes === null ? (esp[e] ?? 0) : antes + (esp[e] ?? 0) - (esp[e - 1] ?? 0);
    const f = ultimo || !flexivel || ms === null ? (esp[s] ?? 0) : ms;
    const itens: ItemDoDia[] = [];
    const por = (tipo: ItemDoDia['tipo'], i: number, minutos: number, certo: number) => { if (minutos > 0) itens.push({ tipo, posicao: pos(i), minutos, certo }); };
    if (me !== null) {
      por('atraso', e, ms === null ? Math.min(me, f) - b : me - b, b);
      if (ms !== null) por('extra', e, b - me, b);
    }
    if (ms !== null && (ultimo || !flexivel)) {
      por('saida', s, me === null ? f - Math.max(ms, b) : f - ms, f);
      por('extra', s, ms - f, f);
    }
    brutos.push(...itens);
    periodos.push({ b, f, itens });
  }
  // o par que passa do previsto só vale depois da saída final
  for (const p of pares(m)) {
    const minutos = p.fim - Math.max(p.ini, saidaFinal);
    if (p.posicao >= n && minutos > 0) brutos.push({ tipo: 'extra', posicao: pos(p.posicao), minutos, certo: saidaFinal });
  }
  const itens = tolerar(brutos, def).map((i) => i);
  let trabalhadas = 0;
  periodos.forEach((p, k) => {
    const desconto = p.itens.reduce((t, x) => t + (x.tipo !== 'extra' && itens.includes(x) ? x.minutos : 0), 0);
    const resta = Math.max(0, p.f - p.b - desconto);
    const e = m[k * 2] ?? null, s = m[k * 2 + 1] ?? null;
    if (e === null || s === null) {
      if (resta > 0) itens.push({ tipo: 'falta', posicao: pos(e === null ? k * 2 : k * 2 + 1), minutos: resta, certo: e === null ? p.b : p.f });
      return;
    }
    trabalhadas += resta;
    if (horario.intervaloPago[k] && (m[k * 2 + 2] ?? null) !== null) trabalhadas += (esp[k * 2 + 2] ?? 0) - (esp[k * 2 + 1] ?? 0);
  });
  for (const i of pausas) {
    const ini = marcas[i] ?? 0, fim = marcas[i + 1] ?? 0;
    const dentro = Math.max(0, Math.min(fim, saidaFinal) - ini);
    if (dentro > 0) {
      itens.push({ tipo: 'pausa', posicao: i + 1, minutos: dentro, certo: ini });
      trabalhadas = Math.max(0, trabalhadas - dentro);
    }
    let depois = fim - Math.max(ini, saidaFinal);
    for (const x of itens) if (x.tipo === 'extra' && depois > 0 && x.posicao > i) { const t = Math.min(depois, x.minutos); x.minutos -= t; depois -= t; }
  }
  const cheias = m.slice(0, n).filter((x) => x !== null).length;
  return { marcas: [...marcas], trabalhadas, itens: itens.filter((i) => i.minutos > 0), incompleto: cheias > 0 && (cheias < n || impar(marcas)) };
}

/** Dia só com carga (escala flexível): vale a soma das horas. */
export function contaDaCarga(marcas: Marcas, carga: number, def: DefinicaoDoPonto): ContaDoDia {
  const soma = somaDosPares(marcas), posicao = Math.max(0, marcas.length - 1), certo = (marcas[posicao] ?? 0) + carga - soma;
  if (soma === 0) return { marcas: [...marcas], trabalhadas: 0, incompleto: impar(marcas), itens: carga > 0 ? [{ tipo: 'falta', posicao: 0, minutos: carga, certo: 0 }] : [] };
  const itens = tolerar(soma === carga ? [] : [{ tipo: soma < carga ? 'saida' : 'extra', posicao, minutos: Math.abs(carga - soma), certo }], def);
  return { marcas: [...marcas], trabalhadas: carga - itens.reduce((t, i) => t + (i.tipo === 'extra' ? 0 : i.minutos), 0), itens, incompleto: impar(marcas) };
}

/** Descanso trabalhado: tudo é hora extra, por par de batidas. */
export const contaDoDescanso = (marcas: Marcas): ContaDoDia => ({
  marcas: [...marcas], trabalhadas: 0, incompleto: impar(marcas),
  itens: pares(marcas).map((p) => ({ tipo: 'extra', posicao: p.posicao, minutos: p.fim - p.ini, certo: p.ini })),
});

/** Escala livre: só soma as horas. */
export const contaLivre = (marcas: Marcas): ContaDoDia => ({ marcas: [...marcas], trabalhadas: somaDosPares(marcas), itens: [], incompleto: impar(marcas) });

/** O abono completou a batida: os minutos saem das trabalhadas e aparecem como abonados. */
export function comAjustes(conta: ContaDoDia, ajuste: AjusteDoDia | undefined, justificativas: readonly JustificativaDoPonto[]): ContaDoDia & { abonadas: number } {
  const conta1 = (id: string) => justificativas.find((j) => j.id === id)?.conta === 'trabalhada';
  const abonadas = (ajuste?.abonos ?? []).reduce((s, a) => s + (conta1(a.justificativa) ? 0 : a.minutos), 0);
  const fora = new Set((ajuste?.semExtra ?? []).map((p) => Math.floor(p / 2)));
  return {
    ...conta, abonadas, trabalhadas: Math.max(0, conta.trabalhadas - abonadas),
    itens: conta.itens.filter((i) => i.tipo !== 'extra' || !fora.has(Math.floor(i.posicao / 2))),
  };
}
