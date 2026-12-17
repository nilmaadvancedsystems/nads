// O ponto batido no nads (17/12/2026, para quem trabalha meio período e não usa o relógio): cada batida guarda só a hora do
// servidor. Aqui ela vira a hora do relógio (no fuso de Brasília) e entra na folha junto das batidas do pendrive.
import { mesesDoPeriodo, importarBatidas, type BatidaDoRelogio } from './relogio';
import { mesVazio, type CadastroDoPonto, type MesDoPonto } from './tipos';
import { chaveDoNome } from '../usuarios/regras/login';

/**
 * Quem pode bater o ponto pelo nads (17/12/2026, o dono: "apenas para felipe e gustavo", o Gustavo.S): o nome do login (o do
 * Felipe é "Felipe Souza"; o nome sozinho não bate). Mais alguém: é só pôr o nome aqui. Além disso, o Diretor liga a pessoa ao funcionário do Ponto.
 */
export const QUEM_BATE_PELO_NADS: readonly string[] = ['Felipe Souza', 'Gustavo.S'];

/** A pessoa (o nome do login, sem ligar para maiúsculas e acentos) pode bater o ponto pelo nads? */
export const podeBaterPeloNads = (nome: string | null | undefined): boolean =>
  !!nome && QUEM_BATE_PELO_NADS.some(n => chaveDoNome(n) === chaveDoNome(nome));

/** Uma batida feita no nads. `em`: a hora do servidor, em ISO. */
export interface BatidaDoNads { funcionario: string; em: string }

const FUSO = 'America/Sao_Paulo';
const partes = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** A data (AAAA-MM-DD) e o minuto do dia, no horário de Brasília. */
export function horaDeBrasilia(em: string | Date): { data: string; minuto: number } {
  const p = Object.fromEntries(partes.formatToParts(typeof em === 'string' ? new Date(em) : em).map(x => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, minuto: Number(p.hour) * 60 + Number(p.minute) };
}

export const batidaDoNadsNoRelogio = (b: BatidaDoNads): BatidaDoRelogio => ({ funcionario: b.funcionario, ...horaDeBrasilia(b.em) });

/**
 * Junta as batidas do nads nos meses, como se viessem do relógio (a batida antes da virada vai para o dia anterior).
 * Devolve todos os meses pedidos; os que não mudaram voltam como estavam.
 */
export function juntarBatidasDoNads(meses: Readonly<Record<string, MesDoPonto>>, c: CadastroDoPonto, batidas: readonly BatidaDoNads[]): Record<string, MesDoPonto> {
  if (!batidas.length) return { ...meses };
  const lidas = batidas.map(batidaDoNadsNoRelogio), datas = lidas.map(b => b.data).sort();
  const inicio = datas[0] ?? '', fim = datas.at(-1) ?? '';
  // a virada pode levar a batida para a véspera, que pode ser do mês anterior
  const base = { ...meses };
  for (const m of mesesDoPeriodo({ inicio, fim })) base[m] ??= mesVazio();
  const { meses: novos } = importarBatidas(base, c, { batidas: lidas, linhasRuins: 0, inicio, fim }, { inicio, fim, modo: 'normal', funcionarios: [...new Set(lidas.map(b => b.funcionario))] });
  return { ...meses, ...novos };
}

/** O que a próxima batida do dia é: entrada com um número par de batidas, saída com ímpar. */
export const proximaBatida = (doDia: number): 'entrada' | 'saida' => (doDia % 2 ? 'saida' : 'entrada');
