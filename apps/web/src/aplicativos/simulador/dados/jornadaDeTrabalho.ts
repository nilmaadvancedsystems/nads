// As regras do Simulador de jornada, a página aberta para os clientes (02/12/2026: o dono trouxe o simulador da EC 141,
// "sobe como link pro nads, quero que melhore e deixe o mais didatico possivel e com a cara do nads"; "quero que seja um
// pagina separada do nads, e para mandar aos clientes"). Só contas, sem tela e sem banco: a soma do dia e da
// semana, o intervalo (CLT, art. 71), o descanso entre jornadas (art. 66), as 8h + 2h extras do dia (art. 59), a escala
// 12x36 (art. 59-A) e as fases da EC 141 (fim da escala 6x1: 44h até 15/12/2026, 42h com 5x2 até 15/12/2027, 40h depois).
// Cada aviso diz o que aconteceu, o porquê numa frase de quem não é advogado e o artigo.

/** O limite semanal de cada fase da EC 141, em horas. */
export type Fase = 44 | 42 | 40;

/** O primeiro dia de cada fase (02/12/2026: "muda os dias de 15 para 16 em todos os dias"). */
export const INICIO_DAS_42H = '2026-12-16';
export const INICIO_DAS_40H = '2027-12-16';

export interface InfoDaFase {
  horas: Fase;
  /** o período, por extenso */
  periodo: string;
  nome: string;
  /** os dias de descanso exigidos por semana */
  descansos: number;
  /** o que muda, numa frase */
  resumo: string;
}

export const FASES: readonly InfoDaFase[] = [
  { horas: 44, periodo: 'Até 15/12/2026', nome: 'Regra anterior', descansos: 1, resumo: 'Até 8h por dia e 44h por semana, com 1 dia de descanso. É a escala 6x1 de hoje.' },
  { horas: 42, periodo: 'De 16/12/2026 a 15/12/2027', nome: 'Transição', descansos: 2, resumo: 'Até 42h por semana e 2 dias de descanso remunerado (a 5x2), um deles de preferência no domingo.' },
  { horas: 40, periodo: 'A partir de 16/12/2027', nome: 'Regra final', descansos: 2, resumo: 'Até 40h por semana, mantidos os 2 dias de descanso e o limite de 8h por dia.' },
];

/** A fase que vale numa data (aaaa-mm-dd). */
export function faseDaData(iso: string): Fase {
  if (iso < INICIO_DAS_42H) return 44;
  if (iso < INICIO_DAS_40H) return 42;
  return 40;
}

export function descansosExigidos(fase: Fase): number {
  return fase === 44 ? 1 : 2;
}

// ——— horas ———

/** Os quatro horários de um dia: entrada, saída para o intervalo, volta do intervalo e saída ('' = em branco). */
export type Horarios = readonly [string, string, string, string];

export const DIA_EM_BRANCO: Horarios = ['', '', '', ''];

/** "08:30" em minutos (510); em branco ou inválido, null. */
export function minutos(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/**
 * O que a pessoa digitou no campo de hora, arrumado (02/12/2026: "melhora essa selecao deixa a pessoa digitar"): "8" →
 * "08:00", "830" → "08:30", "0800" → "08:00", "8:5" → "08:05", "17h30" → "17:30". Em branco, ''; hora que não existe, null.
 */
export function arrumarHora(texto: string): string | null {
  const t = texto.trim();
  if (!t) return '';
  const separado = /^(\d{1,2})\s*[:hH.]\s*(\d{0,2})$/.exec(t);
  let h: number;
  let m: number;
  if (separado) {
    h = Number(separado[1]);
    m = separado[2] ? Number(separado[2]) : 0;
  } else {
    if (!/^\d{1,4}$/.test(t)) return null;
    if (t.length <= 2) { h = Number(t); m = 0; }
    else if (t.length === 3) { h = Number(t[0]); m = Number(t.slice(1)); }
    else { h = Number(t.slice(0, 2)); m = Number(t.slice(2)); }
  }
  if (h > 23 || m > 59) return null;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

/** Os minutos entre dois horários; se a saída é menor que a entrada, virou a meia-noite. */
export function duracao(de: number, ate: number): number {
  const d = ate - de;
  return d < 0 ? d + 1440 : d;
}

/** 510 → "8h30"; -60 → "-1h00". */
export function horas(min: number): string {
  const sinal = min < 0 ? '-' : '';
  const m = Math.abs(Math.round(min));
  return sinal + Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0');
}

// ——— datas ———

function lerIso(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}
function escreverIso(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
export function hojeIso(agora = new Date()): string {
  return escreverIso(agora);
}
/** A segunda-feira da semana da data. */
export function segundaDaSemana(iso: string): string {
  const d = lerIso(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return escreverIso(d);
}
export function somarDias(iso: string, n: number): string {
  const d = lerIso(iso);
  d.setDate(d.getDate() + n);
  return escreverIso(d);
}
/** aaaa-mm-dd → dd/mm/aaaa */
export function dataBr(iso: string): string {
  return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
}
/** dd/mm/aaaa → aaaa-mm-dd (null se a data não existe) */
export function dataIso(br: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!m) return null;
  const iso = m[3] + '-' + m[2] + '-' + m[1];
  return escreverIso(lerIso(iso)) === iso ? iso : null;
}

export const DIAS_DA_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const;

// ——— a conferência ———

/** bad = contra a lei; warn = pede atenção (hora extra, por exemplo); info = depende de acordo ou é só lembrete; ok = tudo certo. */
export type Tom = 'bad' | 'warn' | 'info' | 'ok';

export interface Aviso {
  tom: Tom;
  /** o nome curto, no selo */
  selo: string;
  /** o que aconteceu, com os números */
  texto: string;
  /** o porquê, em uma frase simples */
  porque: string;
  /** a lei */
  artigo?: string;
}

export interface DiaConferido {
  /** os minutos trabalhados */
  total: number;
  /** os minutos de intervalo (null quando não teve) */
  intervalo: number | null;
  /** o início e o fim da jornada em minutos desde a meia-noite do dia (o fim passa de 1440 se virou a noite) */
  inicio: number | null;
  fim: number | null;
  /** nenhum horário que conte: dia de descanso */
  descanso: boolean;
  avisos: Aviso[];
}

export function conferirDia(h: Horarios, acordo: boolean): DiaConferido {
  const v = h.map(minutos);
  const p1 = v[0] != null && v[1] != null ? duracao(v[0], v[1]) : 0;
  const p2 = v[2] != null && v[3] != null ? duracao(v[2], v[3]) : 0;
  const total = p1 + p2;
  const avisos: Aviso[] = [];

  if ((v[0] != null) !== (v[1] != null) || (v[2] != null) !== (v[3] != null)) {
    avisos.push({ tom: 'info', selo: 'Incompleto', texto: 'Falta a entrada ou a saída de um dos períodos.', porque: 'Sem os dois horários, o período não entra na soma do dia.' });
  }

  const intervalo = p1 > 0 && p2 > 0 && v[1] != null && v[2] != null ? duracao(v[1], v[2]) : null;

  // o intervalo para descanso e refeição (CLT, art. 71)
  if (total > 360) {
    if (intervalo == null) avisos.push({ tom: 'bad', selo: 'Sem intervalo', texto: horas(total) + ' de trabalho sem parar.', porque: 'Quem trabalha mais de 6h no dia tem direito a pelo menos 1h de pausa para descanso e refeição.', artigo: 'CLT, art. 71' });
    else if (intervalo < 60) avisos.push({ tom: 'bad', selo: 'Intervalo curto', texto: 'Intervalo de ' + horas(intervalo) + ' num dia de ' + horas(total) + '.', porque: 'Acima de 6h de trabalho, a pausa mínima é de 1h. O que faltar é pago como hora extra.', artigo: 'CLT, art. 71, § 4º' });
  } else if (total > 240) {
    if (intervalo == null) avisos.push({ tom: 'warn', selo: 'Sem pausa', texto: horas(total) + ' de trabalho sem pausa.', porque: 'Entre 4h e 6h de trabalho, a pessoa tem direito a uma pausa de 15 minutos.', artigo: 'CLT, art. 71, § 1º' });
    else if (intervalo < 15) avisos.push({ tom: 'warn', selo: 'Pausa curta', texto: 'Pausa de ' + horas(intervalo) + '.', porque: 'Entre 4h e 6h de trabalho, a pausa mínima é de 15 minutos.', artigo: 'CLT, art. 71, § 1º' });
  }
  if (intervalo != null && intervalo > 120) {
    avisos.push({ tom: acordo ? 'info' : 'warn', selo: 'Intervalo longo', texto: 'Intervalo de ' + horas(intervalo) + '.', porque: 'A pausa pode passar de 2h só se estiver escrito em acordo com o empregado ou na convenção coletiva.', artigo: 'CLT, art. 71' });
  }

  // o limite do dia: 8h e no máximo 2h extras (art. 59); 12h só na 12x36 com acordo (art. 59-A)
  if (total > 600) {
    if (acordo && total <= 720) avisos.push({ tom: 'info', selo: 'Plantão 12h', texto: horas(total) + ' no dia.', porque: 'Mais de 10h no dia só vale na escala 12x36 prevista em acordo ou convenção, com 36h de descanso logo depois.', artigo: 'CLT, art. 59-A' });
    else avisos.push({ tom: 'bad', selo: 'Passa de 10h', texto: horas(total) + ' no dia.', porque: 'O dia normal é de 8h e só cabem mais 2h extras. Passou disso, a empresa corre risco de multa.', artigo: 'CLT, art. 59' });
  } else if (total > 480) {
    if (acordo) avisos.push({ tom: 'info', selo: 'Acima de 8h', texto: horas(total - 480) + ' além das 8h.', porque: 'Pode, se o acordo ou a convenção compensar essas horas em outro dia (banco de horas). Se não compensar, é hora extra.', artigo: 'CLT, art. 59, § 2º' });
    else avisos.push({ tom: 'warn', selo: 'Hora extra', texto: horas(total - 480) + ' além das 8h.', porque: 'O que passa de 8h no dia é hora extra e é pago com pelo menos 50% a mais.', artigo: 'CLT, art. 59; CF, art. 7º, XVI' });
  }

  let inicio: number | null = null;
  let fim: number | null = null;
  if (p1 > 0 && v[0] != null) { inicio = v[0]; fim = v[0] + p1 + (p2 > 0 && intervalo != null ? intervalo + p2 : 0); }
  else if (p2 > 0 && v[2] != null) { inicio = v[2]; fim = v[2] + p2; }

  return { total, intervalo, inicio, fim, descanso: total === 0, avisos };
}

// ——— o tipo do dia (04/12/2026: "possibilidade de ferias"; o dono escolheu "Marcar dia de férias") ———

/**
 * normal: com horários é dia de trabalho, em branco é folga. ferias e atestado: o dia não tem horário, não conta como
 * folga e o limite da semana cai na proporção. feriado: em branco faz o mesmo; com horário, é feriado trabalhado.
 * folga (07/12/2026: "faltou colocar dia de folga"): o dia de descanso, sem horário; conta como folga e não mexe no limite.
 */
export type TipoDoDia = 'normal' | 'folga' | 'ferias' | 'feriado' | 'atestado';

export const TIPOS_DO_DIA: readonly { valor: TipoDoDia; rotulo: string }[] = [
  { valor: 'normal', rotulo: 'Dia normal' },
  { valor: 'folga', rotulo: 'Folga' },
  { valor: 'ferias', rotulo: 'Férias' },
  { valor: 'feriado', rotulo: 'Feriado' },
  { valor: 'atestado', rotulo: 'Atestado' },
];

export const SEMANA_NORMAL: readonly TipoDoDia[] = ['normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal'];

/** os dias de trabalho da semana em cada fase (o limite do dia "médio": 44h em 6 dias, 42h e 40h em 5) */
export function diasDeTrabalhoDaFase(fase: Fase): number {
  return 7 - descansosExigidos(fase);
}

export interface ComparacaoDaFase {
  fase: Fase;
  /** o que sobra até o limite (negativo = passou) */
  saldo: number;
  descansosExigidos: number;
  descansosOk: boolean;
}

export interface SemanaConferida {
  dias: DiaConferido[];
  fase: Fase;
  /** em minutos */
  total: number;
  /** o limite da semana já com o desconto dos dias de férias, feriado e atestado */
  limite: number;
  /** o limite cheio da fase e o que saiu dele pelos dias abonados */
  limiteCheio: number;
  descontoDoLimite: number;
  /** os dias de férias, feriado (sem trabalho) e atestado */
  abonados: number;
  saldo: number;
  descansos: number;
  descansosExigidos: number;
  trabalhados: number;
  /** os avisos da semana (o limite semanal e os descansos) */
  avisos: Aviso[];
  /** a mesma semana nas três fases: cabe ou não */
  porFase: ComparacaoDaFase[];
}

const ABONADO = new Set<TipoDoDia>(['ferias', 'atestado']);
/** o dia que não tem horário: folga, férias e atestado */
export const semHorario = (t: TipoDoDia): boolean => t === 'folga' || ABONADO.has(t);

export function conferirSemana(semana: readonly Horarios[], fase: Fase, acordo: boolean, tipos: readonly TipoDoDia[] = SEMANA_NORMAL): SemanaConferida {
  const tipo = (i: number): TipoDoDia => tipos[i] || 'normal';
  const dias = Array.from({ length: 7 }, (_, i) => conferirDia(semHorario(tipo(i)) ? DIA_EM_BRANCO : semana[i] || DIA_EM_BRANCO, acordo));
  // o dia abonado (férias, atestado, feriado sem trabalho): não é folga da semana
  const abonado = dias.map((d, i) => ABONADO.has(tipo(i)) || (tipo(i) === 'feriado' && d.descanso));
  abonado.forEach((a, i) => {
    if (!a) return;
    dias[i].descanso = false;
    dias[i].avisos = [];
  });
  dias.forEach((d, i) => {
    if (tipo(i) === 'feriado' && !d.descanso && !abonado[i]) {
      d.avisos.push({ tom: 'warn', selo: 'Feriado trabalhado', texto: horas(d.total) + ' de trabalho no feriado.', porque: 'O trabalho no feriado é pago em dobro, a não ser que a empresa dê outra folga no lugar.', artigo: 'Lei 605/1949, art. 9º' });
    }
  });

  // o descanso entre uma jornada e a outra (art. 66); na 12x36, as 36h depois do plantão (art. 59-A)
  for (let i = 1; i < 7; i++) {
    const a = dias[i - 1];
    const b = dias[i];
    if (a.total === 0 || b.total === 0 || a.fim == null || b.inicio == null) continue;
    const descanso = 1440 - a.fim + b.inicio;
    if (a.total > 600) b.avisos.push({ tom: 'bad', selo: 'Sem as 36h', texto: 'Trabalho no dia seguinte a um plantão de ' + horas(a.total) + '.', porque: 'Na escala 12x36, depois das 12h de plantão vêm 36h seguidas de descanso.', artigo: 'CLT, art. 59-A' });
    else if (descanso < 660) b.avisos.push({ tom: 'bad', selo: 'Descanso curto', texto: 'Só ' + horas(Math.max(0, descanso)) + ' de descanso desde a saída do dia anterior.', porque: 'Entre o fim de um dia de trabalho e o começo do outro, a pessoa precisa de pelo menos 11h seguidas de descanso.', artigo: 'CLT, art. 66' });
  }
  if (dias[6].total > 0) {
    dias[6].avisos.push({ tom: 'info', selo: 'Domingo', texto: 'Trabalho no domingo.', porque: fase === 44 ? 'O descanso semanal deve cair, de preferência, no domingo.' : 'Na nova regra, um dos 2 dias de descanso deve cair, de preferência, no domingo.', artigo: 'CLT, art. 67; EC 141' });
  }

  const total = dias.reduce((s, d) => s + d.total, 0);
  const abonados = abonado.filter(Boolean).length;
  const limiteCheio = fase * 60;
  // o limite cai na proporção dos dias abonados: 44h em 6 dias = 7h20 por dia; 42h em 5 = 8h24; 40h em 5 = 8h
  const descontoDoLimite = Math.min(limiteCheio, Math.round((limiteCheio / diasDeTrabalhoDaFase(fase)) * abonados));
  const limite = limiteCheio - descontoDoLimite;
  const descansos = dias.filter(d => d.descanso).length;
  // a semana com férias ou atestado não precisa de mais folga do que os dias que sobram
  const exigidos = Math.min(descansosExigidos(fase), Math.max(0, 7 - abonados - 1));
  const avisos: Aviso[] = [];

  if (total > limite) {
    const passa = horas(total - limite);
    const alvo = abonados ? horas(limite) + ' (' + fase + 'h menos os dias abonados)' : fase + 'h';
    const selo = 'Acima de ' + (abonados ? horas(limite) : fase + 'h');
    if (acordo) avisos.push({ tom: 'warn', selo, texto: 'A semana passa de ' + alvo + ' em ' + passa + '.', porque: 'Com banco de horas ou compensação no acordo, o excesso precisa ser compensado em outra semana. Se não for, é hora extra.', artigo: 'CLT, art. 59, § 2º' });
    else avisos.push({ tom: 'bad', selo, texto: 'A semana passa de ' + alvo + ' em ' + passa + '.', porque: 'Tudo o que passa do limite da semana é hora extra e é pago com pelo menos 50% a mais.', artigo: 'CF, art. 7º, XIII e XVI; EC 141' });
  }
  if (exigidos > 0 && descansos === 0) {
    avisos.push({ tom: 'bad', selo: 'Sem descanso', texto: 'Nenhum dia de descanso na semana.', porque: 'Todo empregado tem direito a pelo menos um dia inteiro de descanso remunerado por semana.', artigo: 'CF, art. 7º, XV; CLT, art. 67' });
  } else if (descansos < exigidos) {
    avisos.push({ tom: acordo ? 'info' : 'warn', selo: 'Falta descanso', texto: 'Só ' + descansos + ' dia de descanso; a fase de ' + fase + 'h pede ' + exigidos + '.', porque: 'A EC 141 garante 2 dias de descanso por semana. Só dá para compensar com acordo ou convenção coletiva: média de 2 por semana no mês e pelo menos 1 a cada 7 dias.', artigo: 'EC 141' });
  }
  if (!avisos.length && total > 0) {
    avisos.push({ tom: 'ok', selo: 'Dentro da regra', texto: 'A semana cabe nas ' + (abonados ? horas(limite) : fase + 'h') + ' e tem os dias de descanso exigidos.', porque: 'Os avisos de cada dia, se houver, aparecem logo abaixo.' });
  }

  const porFase = FASES.map(f => {
    const lim = f.horas * 60 - Math.min(f.horas * 60, Math.round((f.horas * 60 / diasDeTrabalhoDaFase(f.horas)) * abonados));
    const exig = Math.min(f.descansos, Math.max(0, 7 - abonados - 1));
    return { fase: f.horas, saldo: lim - total, descansosExigidos: exig, descansosOk: descansos >= exig };
  });

  return { dias, fase, total, limite, limiteCheio, descontoDoLimite, abonados, saldo: limite - total, descansos, descansosExigidos: exigidos, trabalhados: dias.filter(d => d.total > 0).length, avisos, porFase };
}

// ——— o custo das horas extras (04/12/2026: "Custo das horas extras") ———

/** semanas por mês, na média do ano (52 ÷ 12) */
export const SEMANAS_POR_MES = 52 / 12;

/** o divisor do salário-hora de cada fase: as horas da semana × 5 (220 com 44h, 210 com 42h, 200 com 40h; TST, Súmula 431) */
export function divisorDaFase(fase: Fase): number {
  return fase * 5;
}

export interface CustoDaSemana {
  /** o salário ÷ o divisor */
  valorDaHora: number;
  /** a hora extra, com 50% a mais */
  valorDaHoraExtra: number;
  /** os minutos extras da semana: o que passa do limite da semana ou, sem acordo, de 8h no dia (o maior dos dois) */
  extrasNaSemana: number;
  extrasNoMes: number;
  /** o custo das horas extras no mês, sem os reflexos (DSR, férias, 13º e FGTS) */
  custoNoMes: number;
}

export function custoDasExtras(semana: SemanaConferida, salario: number, acordo: boolean): CustoDaSemana {
  const valorDaHora = salario > 0 ? salario / divisorDaFase(semana.fase) : 0;
  const daSemana = Math.max(0, semana.total - semana.limite);
  const doDia = acordo ? 0 : semana.dias.reduce((s, d) => s + Math.max(0, Math.min(d.total, 600) - 480), 0);
  const extrasNaSemana = Math.max(daSemana, doDia);
  const extrasNoMes = extrasNaSemana * SEMANAS_POR_MES;
  return { valorDaHora, valorDaHoraExtra: valorDaHora * 1.5, extrasNaSemana, extrasNoMes, custoNoMes: (extrasNoMes / 60) * valorDaHora * 1.5 };
}

/** R$ 1.234,56 */
export function reais(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// ——— antes e depois (04/12/2026: "Comparar antes e depois") ———

/** o que mudar na escala para caber na fase: as horas a tirar e as folgas a dar (só a sugestão; a pessoa decide como) */
export function oQueMudar(semana: SemanaConferida): string[] {
  const mudar: string[] = [];
  if (semana.saldo < 0) {
    const tirar = -semana.saldo;
    const porDia = semana.trabalhados ? Math.ceil(tirar / semana.trabalhados) : tirar;
    mudar.push('Tirar ' + horas(tirar) + ' da semana' + (semana.trabalhados > 1 ? ' (cerca de ' + horas(porDia) + ' por dia trabalhado)' : '') + '.');
  }
  const faltam = semana.descansosExigidos - semana.descansos;
  if (faltam > 0) mudar.push('Dar mais ' + faltam + (faltam === 1 ? ' dia' : ' dias') + ' de folga na semana.');
  const longos = semana.dias.filter(d => d.total > 480).length;
  if (longos && semana.fase !== 44) mudar.push(longos === 1 ? '1 dia passa de 8h: só com acordo ou convenção.' : longos + ' dias passam de 8h: só com acordo ou convenção.');
  return mudar;
}

// ——— exemplos prontos ———

export interface ExemploDeEscala {
  id: string;
  nome: string;
  explicacao: string;
  dias: Horarios[];
  /** a escala só existe com acordo ou convenção (a 12x36) */
  acordo: boolean;
}

const COMERCIAL: Horarios = ['08:00', '12:00', '13:00', '17:00'];
const FOLGA = DIA_EM_BRANCO;

export const EXEMPLOS: readonly ExemploDeEscala[] = [
  { id: '6x1-44', nome: '6x1 de 44h (a escala de hoje)', explicacao: 'Segunda a sexta das 8h às 17h, sábado das 8h às 12h e domingo de folga.', acordo: false,
    dias: [COMERCIAL, COMERCIAL, COMERCIAL, COMERCIAL, COMERCIAL, ['08:00', '12:00', '', ''], FOLGA] },
  { id: '5x2-42', nome: '5x2 de 42h (a transição)', explicacao: 'Segunda a sexta das 8h às 17h24, com sábado e domingo de folga. Os 24 minutos acima das 8h pedem acordo ou convenção, que a EC 141 permite na transição.', acordo: true,
    dias: [...Array.from({ length: 5 }, (): Horarios => ['08:00', '12:00', '13:00', '17:24']), FOLGA, FOLGA] },
  { id: '5x2-40', nome: '5x2 de 40h (a regra final)', explicacao: 'Segunda a sexta das 8h às 17h, com sábado e domingo de folga.', acordo: false,
    dias: [COMERCIAL, COMERCIAL, COMERCIAL, COMERCIAL, COMERCIAL, FOLGA, FOLGA] },
  { id: '12x36', nome: '12x36 (plantão)', explicacao: 'Plantões das 7h às 19h, com 1h de intervalo, dia sim, dia não. Só vale com acordo ou convenção coletiva.', acordo: true,
    dias: [['07:00', '12:00', '13:00', '19:00'], FOLGA, ['07:00', '12:00', '13:00', '19:00'], FOLGA, ['07:00', '12:00', '13:00', '19:00'], FOLGA, ['07:00', '12:00', '13:00', '19:00']] },
];
