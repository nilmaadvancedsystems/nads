// A folha do período de um funcionário: o horário de cada dia, a conta do dia, o DSR e os totais.
import { comAjustes, contaDaCarga, contaDoDescanso, contaDoHorario, contaLivre, encaixar, minutosNoturnos, type ContaDoDia, type ItemDoDia, type TipoDeItem } from './dia';
import { diaDaSemana, diasDoPeriodo, diasEntre, noPeriodo } from './horas';
import type { AjusteDoDia, CadastroDoPonto, DefinicaoDoPonto, DiaDaEscala, EscalaDoPonto, FuncionarioDoPonto, HorarioDoPonto, LancamentoDoBanco, MesDoPonto, TipoDeDia } from './tipos';

export type SituacaoDoDia = 'trabalho' | 'sabado' | 'domingo' | 'folga' | 'feriado' | 'ferias' | 'afastado' | 'livre' | 'fora' | 'aberto';
export interface ExtraPorPercentual { per: number; minutos: number }

export interface DiaDaFolha {
  data: string;
  situacao: SituacaoDoDia;
  /** Nome do feriado, da justificativa do afastamento ou do horário. */
  nome: string;
  previsto: HorarioDoPonto | null;
  carga: number;
  /** Como veio do relógio. */
  originais: number[];
  marcas: (number | null)[];
  ajuste: AjusteDoDia | null;
  trabalhadas: number;
  abonadas: number;
  /** Descontos e extras já sem o que foi para o banco de horas. */
  descontos: number;
  extras: number;
  perExtra: ExtraPorPercentual[];
  banco: number;
  itens: ItemDoDia[];
  noturno: number;
  dsr: { minutos: number; pago: boolean } | null;
  incompleto: boolean;
  /** Mais batidas que o horário prevê. */
  sobrando: boolean;
}

export interface TotaisDaFolha {
  trabalhadas: number; abonadas: number; descontos: number; extras: number;
  porTipo: Record<TipoDeItem, number>;
  perExtra: ExtraPorPercentual[];
  noturno: number;
  dsrPago: number; dsrDescontado: number; diasDsrPago: number; diasDsrDescontado: number;
  diasFalta: number;
  bancoPeriodo: number; bancoGeral: number;
  incompletos: number;
}

export interface FolhaDePonto { funcionario: FuncionarioDoPonto; inicio: string; fim: string; dias: DiaDaFolha[]; totais: TotaisDaFolha }

export interface EntradaDaFolha {
  cadastro: CadastroDoPonto;
  funcionario: FuncionarioDoPonto;
  inicio: string;
  fim: string;
  mes: (mes: string) => MesDoPonto | undefined;
  banco: readonly LancamentoDoBanco[];
}

const FOLGA: DiaDaEscala = { tipo: 'folga' };
const DESCANSOS: readonly SituacaoDoDia[] = ['sabado', 'domingo', 'folga', 'feriado'];
export const ehDescanso = (s: SituacaoDoDia): boolean => DESCANSOS.includes(s);

export function diaNaEscala(e: EscalaDoPonto, data: string): DiaDaEscala {
  if (e.tipo === 'livre') return FOLGA;
  if (e.tipo !== 'ciclica') return e.semana[diaDaSemana(data)] ?? FOLGA;
  const total = e.ciclo.reduce((s, c) => s + c.dias, 0);
  if (!total || !e.inicio) return FOLGA;
  let i = ((diasEntre(e.inicio, data) % total) + total) % total;
  for (const c of e.ciclo) {
    if (i < c.dias) return c.dia;
    i -= c.dias;
  }
  return FOLGA;
}

/** Horas previstas de um horário, com o intervalo pago. */
export function cargaDoHorario(h: HorarioDoPonto): number {
  const pago = h.intervaloPago.reduce((s, p, i) => s + (p && h.pontos[i * 2 + 2] !== undefined ? (h.pontos[i * 2 + 2] ?? 0) - (h.pontos[i * 2 + 1] ?? 0) : 0), 0);
  return h.pontos.reduce((s, p, i) => s + (i % 2 ? p : -p), 0) + pago;
}

export function cargaDoDia(dia: DiaDaEscala, horarios: readonly HorarioDoPonto[]): number {
  if (dia.tipo === 'carga') return dia.minutos;
  const h = dia.tipo === 'horario' ? horarios.find((x) => x.id === dia.horario) : undefined;
  return h ? cargaDoHorario(h) : 0;
}

export function definicaoDoDia(c: CadastroDoPonto, f: FuncionarioDoPonto, data: string): DefinicaoDoPonto | undefined {
  const id = f.definicoesPorPeriodo.find((p) => noPeriodo(data, p))?.definicao ?? f.definicao;
  return c.definicoes.find((d) => d.id === id) ?? c.definicoes[0];
}

export const escalaDoDia = (c: CadastroDoPonto, f: FuncionarioDoPonto, data: string): EscalaDoPonto | undefined =>
  c.escalas.find((e) => e.id === (f.trocasDeEscala.find((t) => noPeriodo(data, t))?.escala ?? f.escala));

function situar({ cadastro: c, funcionario: f }: EntradaDaFolha, data: string, ajuste: AjusteDoDia | undefined, temBatida: boolean) {
  const escala = escalaDoDia(c, f, data), semana = diaDaSemana(data);
  const trocado: DiaDaEscala | null = ajuste?.horario ? { tipo: 'horario', horario: ajuste.horario } : ajuste?.carga !== undefined ? { tipo: 'carga', minutos: ajuste.carga } : null;
  const dia = trocado ?? (escala ? diaNaEscala(escala, data) : FOLGA);
  const horario = dia.tipo === 'horario' ? c.horarios.find((h) => h.id === dia.horario) ?? null : null;
  const r = { escala, horario, carga: cargaDoDia(dia, c.horarios) };
  const eh = (situacao: SituacaoDoDia, nome = '') => ({ ...r, situacao, nome });
  if ((f.admissao && data < f.admissao) || (f.rescisao && data > f.rescisao)) return eh('fora');
  if (f.ferias.some((p) => noPeriodo(data, p))) return eh('ferias', 'Férias');
  if (ajuste?.incluir) return eh(ajuste.incluir, ajuste.incluir === 'feriado' ? 'Feriado' : 'Folga');
  const livre = escala?.tipo === 'livre' && !trocado ? escala.livre : null;
  const feriado = c.feriados.find((x) => x.data === data);
  if (feriado && f.folgaNoFeriado && !trocado && (!livre || livre.feriado)) return eh('feriado', feriado.nome);
  const aberto = data > c.importadoAte && !temBatida && !ajuste;
  if (livre) return eh(semana === 6 && livre.domingo ? 'domingo' : semana === 5 && livre.sabado ? 'sabado' : aberto ? 'aberto' : 'livre');
  if (dia.tipo === 'folga') return eh(escala?.tipo === 'ciclica' ? 'folga' : semana === 6 ? 'domingo' : semana === 5 ? 'sabado' : 'folga');
  const afastado = f.afastamentos.find((a) => noPeriodo(data, a));
  if (afastado && !temBatida) return eh('afastado', c.justificativas.find((j) => j.id === afastado.justificativa)?.nome ?? 'Afastado');
  return eh(aberto ? 'aberto' : 'trabalho', horario?.nome ?? 'Carga do dia');
}

function contaDe(situacao: SituacaoDoDia, horario: HorarioDoPonto | null, carga: number, marcas: readonly (number | null)[], f: FuncionarioDoPonto, def: DefinicaoDoPonto, ajustadas: boolean): ContaDoDia {
  if (situacao === 'livre') return contaLivre(marcas);
  if (situacao !== 'trabalho') return contaDoDescanso(marcas);
  if (!horario) return contaDaCarga(marcas, carga, def);
  if (ajustadas) return contaDoHorario(marcas, horario, def, f.intervaloFlexivel);
  const batidas = marcas.filter((x) => x !== null);
  const [a, b] = batidas;
  const automatico = f.intervalo === 'automatico' && batidas.length === 2 && horario.pontos.length > 2 && a !== undefined && b !== undefined;
  return contaDoHorario(automatico ? [a, ...horario.pontos.slice(1, -1), b] : encaixar(batidas, horario.pontos), horario, def, f.intervaloFlexivel);
}

function dividirExtra(minutos: number, def: DefinicaoDoPonto, s: SituacaoDoDia, fixo: number | undefined): ExtraPorPercentual[] {
  if (minutos <= 0) return [];
  if (fixo !== undefined) return [{ per: fixo, minutos }];
  const tipo: TipoDeDia = s === 'sabado' || s === 'domingo' || s === 'feriado' || s === 'folga' ? s : 'util';
  const f = def.faixas[tipo];
  if (f.ate === null || minutos <= f.ate) return [{ per: f.per1, minutos }];
  return [{ per: f.per1, minutos: f.ate }, { per: f.per2, minutos: minutos - f.ate }].filter((x) => x.minutos > 0);
}

function montarDia(e: EntradaDaFolha, data: string): DiaDaFolha {
  const { cadastro: c, funcionario: f } = e;
  const mes = e.mes(data.slice(0, 7)), ajuste = mes?.ajustes[f.id]?.[data], originais = mes?.batidas[f.id]?.[data] ?? [];
  const { escala, situacao, nome, horario, carga } = situar(e, data, ajuste, originais.length > 0);
  const def = definicaoDoDia(c, f, data), marcas = ajuste?.marcas ?? originais;
  const base: DiaDaFolha = {
    data, situacao, nome, previsto: situacao === 'trabalho' ? horario : null, carga, originais, marcas, ajuste: ajuste ?? null,
    trabalhadas: 0, abonadas: 0, descontos: 0, extras: 0, perExtra: [], banco: 0, itens: [], noturno: 0, dsr: null, incompleto: false, sobrando: false,
  };
  if (!def || situacao === 'fora' || situacao === 'aberto' || situacao === 'ferias') return base;
  if (situacao === 'afastado') return { ...base, abonadas: carga };
  const r = comAjustes(contaDe(situacao, horario, carga, marcas, f, def, !!ajuste?.marcas), ajuste, c.justificativas);
  const doBanco = e.banco.filter((l) => l.funcionario === f.id && l.data === data);
  const noBanco = (origem: string) => doBanco.reduce((s, l) => s + (l.origem === origem ? Math.abs(l.minutos) : 0), 0);
  const total = (extra: boolean) => r.itens.reduce((s, i) => s + ((i.tipo === 'extra') === extra ? i.minutos : 0), 0);
  const extras = Math.max(0, total(true) - noBanco('extra'));
  return {
    ...base, marcas: r.marcas, trabalhadas: r.trabalhadas, abonadas: r.abonadas, itens: r.itens, incompleto: r.incompleto, extras,
    descontos: Math.max(0, total(false) - noBanco('desconto')), banco: doBanco.reduce((s, l) => s + l.minutos, 0),
    perExtra: dividirExtra(extras, def, situacao, ajuste?.perExtra),
    noturno: escala?.tipo === 'livre' && !escala.livre.noturno ? 0 : minutosNoturnos(r.marcas, def),
    sobrando: def.pausas === 'posicao' && situacao === 'trabalho' && !!horario && r.marcas.length > horario.pontos.length,
  };
}

/** Falta na semana tira o descanso seguinte, e o feriado até o próximo dia de trabalho. A conta começa no início do período, como no Expert. */
function aplicarDsr(e: EntradaDaFolha, dias: DiaDaFolha[]): void {
  let faltas = 0, virou = false;
  for (const d of dias) {
    const def = definicaoDoDia(e.cadastro, e.funcionario, d.data);
    if (!def) continue;
    if (!ehDescanso(d.situacao)) {
      if (virou) { faltas = 0; virou = false; }
      const noBanco = e.banco.some((l) => l.funcionario === e.funcionario.id && l.data === d.data && l.origem === 'desconto');
      if (!noBanco) faltas += d.itens.reduce((s, i) => s + (i.tipo === 'falta' ? i.minutos : 0), 0);
      continue;
    }
    if (diaDaSemana(d.data) === 6) virou = true;
    const ciclica = d.situacao === 'folga' && escalaDoDia(e.cadastro, e.funcionario, d.data)?.tipo === 'ciclica';
    const paga = d.situacao === 'feriado' ? e.funcionario.feriadoComoDsr : !ciclica || !!escalaDoDia(e.cadastro, e.funcionario, d.data)?.pagaDsr;
    const minutos = paga ? def.dsr[d.situacao as keyof DefinicaoDoPonto['dsr']] : 0;
    if (!minutos) continue;
    d.dsr = { minutos, pago: d.ajuste?.dsr ? d.ajuste.dsr === 'pagar' : !(def.descontaDsr && faltas > def.tolDsr) };
  }
}

/** O que ainda está no banco (sem o que já foi pago ou zerado), até o dia `ate`. */
export const saldoDoBanco = (banco: readonly LancamentoDoBanco[], funcionario: string, ate = '9999'): number =>
  banco.reduce((s, l) => s + (l.funcionario === funcionario && !l.liquidado && l.data <= ate ? l.minutos : 0), 0);

export function somarPorPercentual(lista: readonly ExtraPorPercentual[]): ExtraPorPercentual[] {
  const m = new Map<number, number>();
  for (const x of lista) m.set(x.per, (m.get(x.per) ?? 0) + x.minutos);
  return [...m].map(([per, minutos]) => ({ per, minutos })).sort((a, b) => a.per - b.per);
}

function extrasDoPeriodo(dias: readonly DiaDaFolha[], mensal: DefinicaoDoPonto['mensal'] | undefined): ExtraPorPercentual[] {
  if (!mensal) return somarPorPercentual(dias.flatMap((d) => d.perExtra));
  const separado = (d: DiaDaFolha) => d.ajuste?.perExtra !== undefined || (d.situacao === 'feriado' ? mensal.separarFeriado : ehDescanso(d.situacao) && mensal.separarFolga);
  let resta = dias.reduce((s, d) => s + (separado(d) ? 0 : d.extras), 0);
  const faixas = mensal.faixas.map((f) => {
    const minutos = f.ate === null ? resta : Math.min(resta, f.ate);
    resta -= minutos;
    return { per: f.per, minutos };
  });
  return somarPorPercentual([...dias.filter(separado).flatMap((d) => d.perExtra), ...faixas.filter((f) => f.minutos > 0)]);
}

export function montarFolha(e: EntradaDaFolha): FolhaDePonto {
  const dias = diasDoPeriodo(e.inicio, e.fim).map((d) => montarDia(e, d));
  aplicarDsr(e, dias);
  const soma = (v: (d: DiaDaFolha) => number) => dias.reduce((s, d) => s + v(d), 0);
  const tipo = (t: TipoDeItem) => soma((d) => d.itens.reduce((s, i) => s + (i.tipo === t ? i.minutos : 0), 0));
  const dsr = (pago: boolean, dia: number) => soma((d) => (d.dsr?.pago === pago ? dia || d.dsr.minutos : 0));
  const meu = e.banco.filter((l) => l.funcionario === e.funcionario.id);
  return {
    funcionario: e.funcionario, inicio: e.inicio, fim: e.fim, dias,
    totais: {
      trabalhadas: soma((d) => d.trabalhadas), abonadas: soma((d) => d.abonadas), extras: soma((d) => d.extras),
      descontos: soma((d) => d.descontos) + dsr(false, 0), // o descanso perdido entra no total, como no Expert
      porTipo: { atraso: tipo('atraso'), saida: tipo('saida'), falta: tipo('falta'), pausa: tipo('pausa') },
      perExtra: extrasDoPeriodo(dias, definicaoDoDia(e.cadastro, e.funcionario, e.fim)?.mensal), noturno: soma((d) => d.noturno),
      dsrPago: dsr(true, 0), dsrDescontado: dsr(false, 0), diasDsrPago: dsr(true, 1), diasDsrDescontado: dsr(false, 1),
      diasFalta: soma((d) => (d.situacao === 'trabalho' && d.descontos > 0 && d.marcas.every((x) => x === null) ? 1 : 0)),
      bancoPeriodo: meu.reduce((s, l) => s + (noPeriodo(l.data, e) ? l.minutos : 0), 0), bancoGeral: saldoDoBanco(meu, e.funcionario.id, e.fim),
      incompletos: soma((d) => (d.incompleto ? 1 : 0)),
    },
  };
}
