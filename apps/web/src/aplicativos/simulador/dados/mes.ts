// O mês no Simulador de jornada (04/12/2026: "o cliente queria poder fazer mensal"). Cada dia do mês começa com o horário
// da semana padrão (a aba Semana) e pode ser mudado só ele; os feriados nacionais já vêm marcados (o da cidade, a pessoa
// marca no dia). O mês é conferido semana a semana (de segunda a domingo) com as mesmas regras e, a mais, o que só o mês
// mostra: os dias seguidos sem folga (no máximo 6) e os domingos seguidos de trabalho (no comércio, folga no domingo pelo
// menos 1 vez a cada 3 semanas). Cada semana conta no mês em que cai a quinta-feira dela. Só contas, sem tela e sem banco.
import {
  conferirSemana, custoDasExtras, DIA_EM_BRANCO, horas, somarDias,
  type Aviso, type CustoDaSemana, type Fase, type Horarios, type SemanaConferida, type TipoDoDia,
} from './jornadaDeTrabalho';

/** o dia mudado no mês (o que não está aqui segue a semana padrão) */
export interface DiaDoMes { h: Horarios; t: TipoDoDia }
export type DiasMudados = Record<string, DiaDoMes>;

// ——— os feriados nacionais ———

/** o domingo de Páscoa (o cálculo de Meeus/Jones/Butcher) */
export function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return ano + '-' + String(mes).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
}

/** os feriados nacionais do ano (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023 e a Paixão de Cristo); data → nome */
export function feriadosNacionais(ano: number): Record<string, string> {
  const f: Record<string, string> = {
    [ano + '-01-01']: 'Confraternização Universal',
    [somarDias(pascoa(ano), -2)]: 'Paixão de Cristo',
    [ano + '-04-21']: 'Tiradentes',
    [ano + '-05-01']: 'Dia do Trabalho',
    [ano + '-09-07']: 'Independência',
    [ano + '-10-12']: 'Nossa Senhora Aparecida',
    [ano + '-11-02']: 'Finados',
    [ano + '-11-15']: 'Proclamação da República',
    [ano + '-12-25']: 'Natal',
  };
  if (ano >= 2024) f[ano + '-11-20'] = 'Consciência Negra';
  return f;
}

// ——— as semanas do mês ———

/** as semanas (de segunda a domingo) que tocam o mês 'aaaa-mm' */
export function semanasDoMes(mes: string): string[][] {
  const primeiro = mes + '-01';
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1);
  const segunda = somarDias(primeiro, -((d.getDay() + 6) % 7));
  const semanas: string[][] = [];
  for (let s = segunda; s.slice(0, 7) <= mes; s = somarDias(s, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(s, i)));
    if (semanas.length > 6) break;
  }
  return semanas;
}

export interface DiaMontado {
  data: string;
  h: Horarios;
  t: TipoDoDia;
  /** é do mês escolhido (os de fora completam a primeira e a última semana) */
  noMes: boolean;
  /** foi mudado à mão (não é a semana padrão) */
  mudado: boolean;
  feriado?: string;
}

/** a semana padrão do mês: o dia marcado como folga na semana vem em branco (os horários dele ficam guardados na semana) */
export const padraoDoMes = (dias: readonly Horarios[], tipos: readonly TipoDoDia[]): Horarios[] => dias.map((h, i) => (tipos[i] === 'folga' ? DIA_EM_BRANCO : h));

/** o dia: o mudado à mão ou o da semana padrão (o feriado nacional já marcado) */
export function montarDia(data: string, mes: string, padrao: readonly Horarios[], mudados: DiasMudados): DiaMontado {
  const dow = (new Date(Number(data.slice(0, 4)), Number(data.slice(5, 7)) - 1, Number(data.slice(8, 10))).getDay() + 6) % 7;
  const feriado = feriadosNacionais(Number(data.slice(0, 4)))[data];
  const m = mudados[data];
  if (m) return { data, h: m.h, t: m.t, noMes: data.startsWith(mes), mudado: true, feriado };
  // no feriado nacional, o padrão é não trabalhar (em branco): a pessoa lança o horário se a empresa abre
  return { data, h: feriado ? DIA_EM_BRANCO : padrao[dow] || DIA_EM_BRANCO, t: feriado ? 'feriado' : 'normal', noMes: data.startsWith(mes), mudado: false, feriado };
}

export interface SemanaDoMes {
  dias: DiaMontado[];
  conferida: SemanaConferida;
  custo: CustoDaSemana;
  /** a semana conta neste mês (a quinta-feira dela é do mês) */
  contaNoMes: boolean;
}

export interface MesConferido {
  mes: string;
  semanas: SemanaDoMes[];
  /** os minutos trabalhados nos dias do mês */
  totalNoMes: number;
  /** os minutos extras das semanas do mês */
  extrasNoMes: number;
  custoNoMes: number;
  /** as folgas (dias em branco que não são férias, feriado nem atestado) nos dias do mês */
  folgasNoMes: number;
  /** a maior sequência de dias de trabalho sem folga (olhando também os dias de fora que completam as semanas) */
  maiorSequencia: number;
  /** a maior sequência de domingos trabalhados */
  domingosSeguidos: number;
  avisos: Aviso[];
}

export function conferirMes(mes: string, padrao: readonly Horarios[], mudados: DiasMudados, fase: Fase, acordo: boolean, salario: number): MesConferido {
  const semanas: SemanaDoMes[] = semanasDoMes(mes).map(datas => {
    const dias = datas.map(d => montarDia(d, mes, padrao, mudados));
    const conferida = conferirSemana(dias.map(d => d.h), fase, acordo, dias.map(d => d.t));
    return { dias, conferida, custo: custoDasExtras(conferida, salario, acordo), contaNoMes: datas[3].startsWith(mes) };
  });
  const todos = semanas.flatMap(s => s.dias.map((d, i) => ({ d, c: s.conferida.dias[i] })));
  const doMes = todos.filter(x => x.d.noMes);
  const totalNoMes = doMes.reduce((t, x) => t + x.c.total, 0);
  const contam = semanas.filter(s => s.contaNoMes);
  const extrasNoMes = contam.reduce((t, s) => t + s.custo.extrasNaSemana, 0);
  const custoNoMes = salario > 0 ? (extrasNoMes / 60) * (salario / (fase * 5)) * 1.5 : 0;
  const folgasNoMes = doMes.filter(x => x.c.descanso).length;

  // os dias seguidos de trabalho: férias, feriado e atestado não somam, mas também não zeram (não são folga)
  let seq = 0, maiorSequencia = 0;
  for (const x of todos) {
    if (x.c.descanso) seq = 0;
    else if (x.c.total > 0) { seq++; maiorSequencia = Math.max(maiorSequencia, seq); }
  }
  let dom = 0, domingosSeguidos = 0;
  for (const s of semanas) {
    if (s.conferida.dias[6].total > 0) { dom++; domingosSeguidos = Math.max(domingosSeguidos, dom); } else dom = 0;
  }

  const avisos: Aviso[] = [];
  if (maiorSequencia > 6) {
    avisos.push({ tom: 'bad', selo: 'Muitos dias seguidos', texto: maiorSequencia + ' dias seguidos de trabalho sem folga.', porque: 'A folga semanal não pode passar do 7º dia: depois de 6 dias de trabalho vem pelo menos 1 de descanso.', artigo: 'CLT, art. 67; TST, OJ 410' });
  }
  if (domingosSeguidos >= 3) {
    avisos.push({ tom: 'warn', selo: 'Domingos seguidos', texto: domingosSeguidos + ' domingos seguidos de trabalho.', porque: 'No comércio, a folga precisa cair no domingo pelo menos 1 vez a cada 3 semanas.', artigo: 'Lei 10.101/2000, art. 6º' });
  }
  // a média de folgas do mês (com acordo, a EC 141 aceita compensar: média de 2 por semana no mês)
  const exigidasNoMes = contam.reduce((t, s) => t + s.conferida.descansosExigidos, 0);
  const folgasDasSemanas = contam.reduce((t, s) => t + s.conferida.descansos, 0);
  if (folgasDasSemanas < exigidasNoMes) {
    avisos.push({ tom: 'warn', selo: 'Folgas no mês', texto: folgasDasSemanas + ' folgas nas semanas do mês; a regra de ' + fase + 'h pede ' + exigidasNoMes + '.', porque: fase === 44 ? 'Cada semana precisa de pelo menos 1 dia de descanso.' : 'A EC 141 garante 2 folgas por semana; com acordo coletivo, vale a média de 2 por semana no mês.', artigo: fase === 44 ? 'CLT, art. 67' : 'EC 141' });
  }
  const semanasAcima = contam.filter(s => s.conferida.saldo < 0).length;
  if (semanasAcima) {
    avisos.push({ tom: acordo ? 'warn' : 'bad', selo: 'Semanas acima', texto: (semanasAcima === 1 ? '1 semana passa' : semanasAcima + ' semanas passam') + ' do limite: ' + horas(extrasNoMes) + ' extras no mês.', porque: acordo ? 'Com banco de horas, o excesso precisa ser compensado; se não for, é hora extra.' : 'O que passa do limite da semana é hora extra, paga com pelo menos 50% a mais.', artigo: 'CF, art. 7º, XIII e XVI' });
  }
  if (!avisos.length && totalNoMes > 0) {
    avisos.push({ tom: 'ok', selo: 'Mês dentro da regra', texto: 'O mês cabe nas ' + fase + 'h por semana, com as folgas exigidas.', porque: 'Os avisos de cada dia aparecem no calendário.' });
  }
  return { mes, semanas, totalNoMes, extrasNoMes, custoNoMes, folgasNoMes, maiorSequencia, domingosSeguidos, avisos };
}

const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** '2026-12' → 'dezembro de 2026' */
export function nomeDoMes(mes: string): string {
  return NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1] + ' de ' + mes.slice(0, 4);
}
