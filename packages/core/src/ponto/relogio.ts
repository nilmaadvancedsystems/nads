// O arquivo do relógio de ponto (o "Logs Comparecimento" do pendrive) e a importação dele nos meses.
import { diaNaEscala, escalaDoDia } from './folha';
import { DIA, diasDoPeriodo, horaDoDia, noPeriodo, somarDias } from './horas';
import { mesVazio, type CadastroDoPonto, type MesDoPonto, type PeriodoDoPonto } from './tipos';

export interface BatidaDoRelogio { funcionario: string; data: string; minuto: number }
export interface LeituraDoRelogio extends PeriodoDoPonto { batidas: BatidaDoRelogio[]; linhasRuins: number }

/** Cada linha: número, nome, departamento, "AAAA-MM-DD HH:MM:SS", relógio. */
export function lerRelogio(texto: string): LeituraDoRelogio {
  const batidas: BatidaDoRelogio[] = [];
  let linhasRuins = 0;
  for (const linha of texto.split(/\r?\n/)) {
    if (!linha.trim()) continue;
    const id = /^\s*(\d+)\t/.exec(linha), quando = /(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(linha);
    const minuto = quando ? horaDoDia(quando[2] ?? '') : null;
    if (id && quando?.[1] && minuto !== null) batidas.push({ funcionario: String(Number(id[1])), data: quando[1], minuto });
    else if (/\d/.test(linha)) linhasRuins++;
  }
  const datas = batidas.map((b) => b.data).sort();
  return { batidas, linhasRuins, inicio: datas[0] ?? '', fim: datas.at(-1) ?? '' };
}

/**
 * normal: junta as batidas novas e mantém o que o escritório ajustou. remover: junta e tira os ajustes do período.
 * apagar: no período, ficam só as batidas do arquivo.
 */
export type ModoDeImportar = 'normal' | 'remover' | 'apagar';
export interface PedidoDeImportacao extends PeriodoDoPonto { modo: ModoDeImportar; funcionarios: readonly string[] }

/** A batida antes da virada é do dia anterior, quando nele havia trabalho que passa da meia-noite. */
function noDiaCerto(b: BatidaDoRelogio, c: CadastroDoPonto): BatidaDoRelogio {
  const f = c.funcionarios.find((x) => x.id === b.funcionario), ontem = somarDias(b.data, -1);
  const escala = f && escalaDoDia(c, f, ontem);
  if (!escala) return b;
  const dia = diaNaEscala(escala, ontem);
  const virada = dia.tipo === 'horario' ? (c.horarios.find((h) => h.id === dia.horario)?.virada ?? 0) : escala.tipo === 'livre' || dia.tipo === 'carga' ? escala.virada : 0;
  return b.minuto < virada ? { ...b, data: ontem, minuto: b.minuto + DIA } : b;
}

export const mesesDoPeriodo = (p: PeriodoDoPonto): string[] => [...new Set(diasDoPeriodo(p.inicio, p.fim).map((d) => d.slice(0, 7)))];
/** Os meses que a importação pode mudar (a virada pode levar a batida para a véspera). */
export const mesesDaImportacao = (p: PeriodoDoPonto): string[] => mesesDoPeriodo({ inicio: somarDias(p.inicio, -1), fim: p.fim });

/** Devolve só os meses que mudaram. `meses` precisa trazer todos os de `mesesDaImportacao` já gravados. */
export function importarBatidas(meses: Readonly<Record<string, MesDoPonto>>, c: CadastroDoPonto, leitura: LeituraDoRelogio, p: PedidoDeImportacao): { meses: Record<string, MesDoPonto>; novas: number } {
  const r: Record<string, MesDoPonto> = {};
  const mes = (data: string): MesDoPonto => (r[data.slice(0, 7)] ??= structuredClone(meses[data.slice(0, 7)] ?? mesVazio()));
  const dias = diasDoPeriodo(p.inicio, p.fim);
  if (p.modo !== 'normal') for (const data of dias) for (const f of p.funcionarios) {
    delete mes(data).ajustes[f]?.[data];
    if (p.modo === 'apagar') delete mes(data).batidas[f]?.[data];
  }
  let novas = 0;
  for (const original of leitura.batidas) {
    if (!p.funcionarios.includes(original.funcionario) || !noPeriodo(original.data, p)) continue;
    const b = noDiaCerto(original, c);
    const lista = ((mes(b.data).batidas[b.funcionario] ??= {})[b.data] ??= []);
    if (lista.includes(b.minuto)) continue;
    lista.push(b.minuto);
    lista.sort((x, y) => x - y);
    novas++;
  }
  return { meses: r, novas };
}
