// O que o escritório faz num dia da folha. Cada função devolve o ajuste novo do dia; as batidas do relógio não mudam.
import type { ItemDoDia } from './dia';
import type { DiaDaFolha } from './folha';
import type { AjusteDoDia, JustificativaDoPonto, LancamentoDoBanco } from './tipos';

const preencher = <T>(lista: readonly (T | null)[], n: number): (T | null)[] => Array.from({ length: Math.max(n, lista.length) }, (_, i) => lista[i] ?? null);

/** Tira os campos vazios; sem nada, devolve nulo (o dia volta a ser só o do relógio). */
export function limparAjuste(a: AjusteDoDia): AjusteDoDia | null {
  const r = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length))) as AjusteDoDia;
  if (!r.marcas) delete r.siglas;
  return Object.keys(r).length ? r : null;
}

/** O lançamento do banco que já levou este item. */
export const lancamentoDoItem = (banco: readonly LancamentoDoBanco[], funcionario: string, data: string, i: ItemDoDia): LancamentoDoBanco | undefined =>
  banco.find((l) => l.funcionario === funcionario && l.data === data && l.origem === (i.tipo === 'extra' ? 'extra' : 'desconto') && Math.floor(l.posicao / 2) === Math.floor(i.posicao / 2) && Math.abs(l.minutos) === i.minutos);

/**
 * O mesmo, para a folha: sem o lançamento exato, o deste lugar que sobrou com outros minutos (o dia foi corrigido depois do
 * envio). O que é de outro item do dia não conta: o atraso e a saída do mesmo par têm a mesma origem. Se o lugar mudou com as
 * batidas, vale quando só há um item e um lançamento sem par, e o lançamento não foi pago.
 */
export function lancamentoNoDia(banco: readonly LancamentoDoBanco[], funcionario: string, dia: Pick<DiaDaFolha, 'data' | 'itens'>, i: ItemDoDia): LancamentoDoBanco | undefined {
  const exato = lancamentoDoItem(banco, funcionario, dia.data, i);
  if (exato) return exato;
  const origem = (x: ItemDoDia) => (x.tipo === 'extra' ? 'extra' : 'desconto');
  const irmaos = dia.itens.filter((x) => origem(x) === origem(i));
  const usados = irmaos.map((x) => lancamentoDoItem(banco, funcionario, dia.data, x));
  const sobraram = banco.filter((l) => l.funcionario === funcionario && l.data === dia.data && l.origem === origem(i) && !usados.includes(l));
  const noLugar = sobraram.find((l) => l.posicao === i.posicao);
  if (noLugar) return noLugar;
  const [unico] = sobraram;
  return sobraram.length === 1 && unico && !unico.liquidado && usados.filter((l) => !l).length === 1 ? unico : undefined;
}

/** Abona descontos: a batida fica na hora certa, com a sigla, e os minutos entram como abonados (ou trabalhados, pela justificativa). */
export function abonar(dia: DiaDaFolha, itens: readonly ItemDoDia[], j: JustificativaDoPonto): AjusteDoDia {
  const pontos = dia.previsto?.pontos ?? [];
  let marcas = preencher(dia.marcas, pontos.length);
  let siglas = preencher(dia.ajuste?.siglas ?? [], marcas.length);
  const abonos = [...(dia.ajuste?.abonos ?? [])];
  const por = (i: number, v: number) => { marcas[i] = v; siglas[i] = j.sigla; };
  // as pausas saem por último e de trás para a frente: tirar uma muda o lugar das seguintes
  const ordem = [...itens].sort((a, b) => Number(a.tipo === 'pausa') - Number(b.tipo === 'pausa') || (a.tipo === 'pausa' ? b.posicao - a.posicao : a.posicao - b.posicao));
  for (const i of ordem) {
    if (i.tipo === 'extra') continue;
    if (i.tipo === 'pausa') {
      const fora = (_: unknown, k: number) => k !== i.posicao && k !== i.posicao - 1;
      marcas = marcas.filter(fora);
      siglas = siglas.filter(fora);
    } else if (i.tipo === 'falta' && !dia.previsto) {
      por(0, 480);
      por(1, 480 + i.minutos);
    } else {
      const saida = i.posicao + 1;
      por(i.posicao, i.certo);
      if (i.tipo === 'falta' && i.posicao % 2 === 0 && marcas[saida] == null) por(saida, pontos[saida] ?? i.certo + i.minutos);
    }
    abonos.push({ posicao: i.posicao, minutos: i.minutos, justificativa: j.id });
  }
  return { ...dia.ajuste, marcas, siglas, abonos };
}

/** Troca as batidas do dia. A justificativa marca com a sigla só as que mudaram. */
export function editarMarcas(dia: DiaDaFolha, novas: readonly (number | null)[], sigla: string): AjusteDoDia {
  const marcas = [...novas];
  while (marcas.length && marcas.at(-1) === null) marcas.pop();
  const antes = dia.ajuste?.siglas ?? [];
  const siglas = marcas.map((m, i) => (m === (dia.marcas[i] ?? null) ? (antes[i] ?? null) : m === null ? null : sigla || null));
  // mudar a hora desfaz o abono daquela batida
  const abonos = dia.ajuste?.abonos?.filter((a) => (marcas[a.posicao] ?? null) === (dia.marcas[a.posicao] ?? null));
  return { ...dia.ajuste, marcas, siglas, abonos: abonos ?? [] };
}

/** A hora extra deste par deixa de contar, ou volta. */
export function alternarExtra(dia: DiaDaFolha, posicao: number): AjusteDoDia {
  const par = Math.floor(posicao / 2), atual = dia.ajuste?.semExtra ?? [];
  const semExtra = atual.some((p) => Math.floor(p / 2) === par) ? atual.filter((p) => Math.floor(p / 2) !== par) : [...atual, posicao];
  return { ...dia.ajuste, semExtra };
}

/** O item vai inteiro para o banco de horas. */
export const enviarAoBanco = (funcionario: string, data: string, i: ItemDoDia, id: string, por: string): LancamentoDoBanco => ({
  id, funcionario, data, minutos: i.tipo === 'extra' ? i.minutos : -i.minutos, origem: i.tipo === 'extra' ? 'extra' : 'desconto',
  posicao: i.posicao, justificativa: '', anotacao: '', liquidado: false, por,
});

/** A calculadora: soma e subtrai horas ("08:00 + 01:30 - 00:15"). Nulo se não der para ler. */
export function calcularHoras(texto: string): number | null {
  const t = texto.replace(/\s+/g, '');
  if (!/^[+-]?\d{1,4}:[0-5]\d([+-]\d{1,4}:[0-5]\d)*$/.test(t)) return null;
  return [...t.matchAll(/([+-]?)(\d+):(\d\d)/g)].reduce((s, m) => s + (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])), 0);
}
