// As regras do Simulador de jornada, a página aberta para os clientes (02/12/2026: o dono trouxe o simulador da EC 141,
// "sobe como link pro nads, quero que melhore e deixe o mais didatico possivel e com a cara do nads"; "quero que seja um
// pagina separada do nads, e para mandar aos clientes"). Só contas, sem tela e sem banco: a soma do dia e da
// semana, o intervalo (CLT, art. 71), o descanso entre jornadas (art. 66), as 8h + 2h extras do dia (art. 59), a escala
// 12x36 (art. 59-A) e as fases da EC 141 (fim da escala 6x1: 44h até 14/12/2026, 42h com 5x2 até 14/12/2027, 40h depois).
// Cada aviso diz o que aconteceu, o porquê numa frase de quem não é advogado e o artigo.

/** O limite semanal de cada fase da EC 141, em horas. */
export type Fase = 44 | 42 | 40;

/** O primeiro dia de cada fase (contado da promulgação em 16/10/2026: 60 dias e mais 12 meses). */
export const INICIO_DAS_42H = '2026-12-15';
export const INICIO_DAS_40H = '2027-12-15';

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
  { horas: 44, periodo: 'Até 14/12/2026', nome: 'Regra anterior', descansos: 1, resumo: 'Até 8h por dia e 44h por semana, com 1 dia de descanso. É a escala 6x1 de hoje.' },
  { horas: 42, periodo: 'De 15/12/2026 a 14/12/2027', nome: 'Transição', descansos: 2, resumo: 'Até 42h por semana e 2 dias de descanso remunerado (a 5x2), um deles de preferência no domingo.' },
  { horas: 40, periodo: 'A partir de 15/12/2027', nome: 'Regra final', descansos: 2, resumo: 'Até 40h por semana, mantidos os 2 dias de descanso e o limite de 8h por dia.' },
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
  limite: number;
  saldo: number;
  descansos: number;
  descansosExigidos: number;
  trabalhados: number;
  /** os avisos da semana (o limite semanal e os descansos) */
  avisos: Aviso[];
  /** a mesma semana nas três fases: cabe ou não */
  porFase: ComparacaoDaFase[];
}

export function conferirSemana(semana: readonly Horarios[], fase: Fase, acordo: boolean): SemanaConferida {
  const dias = semana.slice(0, 7).map(h => conferirDia(h, acordo));
  while (dias.length < 7) dias.push(conferirDia(DIA_EM_BRANCO, acordo));

  // o descanso entre uma jornada e a outra (art. 66); na 12x36, as 36h depois do plantão (art. 59-A)
  for (let i = 1; i < 7; i++) {
    const a = dias[i - 1];
    const b = dias[i];
    if (a.descanso || b.descanso || a.fim == null || b.inicio == null) continue;
    const descanso = 1440 - a.fim + b.inicio;
    if (a.total > 600) b.avisos.push({ tom: 'bad', selo: 'Sem as 36h', texto: 'Trabalho no dia seguinte a um plantão de ' + horas(a.total) + '.', porque: 'Na escala 12x36, depois das 12h de plantão vêm 36h seguidas de descanso.', artigo: 'CLT, art. 59-A' });
    else if (descanso < 660) b.avisos.push({ tom: 'bad', selo: 'Descanso curto', texto: 'Só ' + horas(Math.max(0, descanso)) + ' de descanso desde a saída do dia anterior.', porque: 'Entre o fim de um dia de trabalho e o começo do outro, a pessoa precisa de pelo menos 11h seguidas de descanso.', artigo: 'CLT, art. 66' });
  }
  if (!dias[6].descanso) {
    dias[6].avisos.push({ tom: 'info', selo: 'Domingo', texto: 'Trabalho no domingo.', porque: fase === 44 ? 'O descanso semanal deve cair, de preferência, no domingo.' : 'Na nova regra, um dos 2 dias de descanso deve cair, de preferência, no domingo.', artigo: 'CLT, art. 67; EC 141' });
  }

  const total = dias.reduce((s, d) => s + d.total, 0);
  const limite = fase * 60;
  const descansos = dias.filter(d => d.descanso).length;
  const exigidos = descansosExigidos(fase);
  const avisos: Aviso[] = [];

  if (total > limite) {
    const passa = horas(total - limite);
    if (acordo) avisos.push({ tom: 'warn', selo: 'Acima de ' + fase + 'h', texto: 'A semana passa de ' + fase + 'h em ' + passa + '.', porque: 'Com banco de horas ou compensação no acordo, o excesso precisa ser compensado em outra semana. Se não for, é hora extra.', artigo: 'CLT, art. 59, § 2º' });
    else avisos.push({ tom: 'bad', selo: 'Acima de ' + fase + 'h', texto: 'A semana passa de ' + fase + 'h em ' + passa + '.', porque: 'Tudo o que passa do limite da semana é hora extra e é pago com pelo menos 50% a mais.', artigo: 'CF, art. 7º, XIII e XVI; EC 141' });
  }
  if (descansos === 0) {
    avisos.push({ tom: 'bad', selo: 'Sem descanso', texto: 'Nenhum dia de descanso na semana.', porque: 'Todo empregado tem direito a pelo menos um dia inteiro de descanso remunerado por semana.', artigo: 'CF, art. 7º, XV; CLT, art. 67' });
  } else if (descansos < exigidos) {
    avisos.push({ tom: acordo ? 'info' : 'warn', selo: 'Falta descanso', texto: 'Só ' + descansos + ' dia de descanso; a fase de ' + fase + 'h pede ' + exigidos + '.', porque: 'A EC 141 garante 2 dias de descanso por semana. Só dá para compensar com acordo ou convenção coletiva: média de 2 por semana no mês e pelo menos 1 a cada 7 dias.', artigo: 'EC 141' });
  }
  if (!avisos.length && total > 0) {
    avisos.push({ tom: 'ok', selo: 'Dentro da regra', texto: 'A semana cabe nas ' + fase + 'h e tem os dias de descanso exigidos.', porque: 'Os avisos de cada dia, se houver, aparecem logo abaixo.' });
  }

  const porFase = FASES.map(f => ({ fase: f.horas, saldo: f.horas * 60 - total, descansosExigidos: f.descansos, descansosOk: descansos >= f.descansos }));

  return { dias, fase, total, limite, saldo: limite - total, descansos, descansosExigidos: exigidos, trabalhados: 7 - descansos, avisos, porFase };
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
