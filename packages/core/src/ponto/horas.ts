// Horas em minutos e datas AAAA-MM-DD, sem fuso.

export const DIA = 1440;

/** "07:30", "0730", "160:05", "-02:30". */
export function minutosDe(texto: string): number | null {
  const t = texto.trim();
  const m = /^(-?)(\d{1,4}):(\d{2})$/.exec(t) ?? /^(-?)(\d{1,2})(\d{2})$/.exec(t);
  if (!m || Number(m[3]) > 59) return null;
  const v = Number(m[2]) * 60 + Number(m[3]);
  return m[1] ? -v : v;
}

/** Hora digitada numa batida: de 00:00 a 23:59. */
export function horaDoDia(texto: string): number | null {
  const v = minutosDe(texto);
  return v !== null && v >= 0 && v < DIA ? v : null;
}

/** Duração: 160:05, -02:30. */
export function duracao(min: number): string {
  const a = Math.abs(Math.round(min));
  return `${min < 0 ? '-' : ''}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

/** Hora do relógio (a madrugada seguinte volta a 00:00). */
export const horaCerta = (min: number): string => duracao(((min % DIA) + DIA) % DIA);

const utc = (data: string): number => Date.UTC(Number(data.slice(0, 4)), Number(data.slice(5, 7)) - 1, Number(data.slice(8, 10)));

export const somarDias = (data: string, n: number): string => new Date(utc(data) + n * 86400000).toISOString().slice(0, 10);
export const diasEntre = (a: string, b: string): number => Math.round((utc(b) - utc(a)) / 86400000);
/** 0 = segunda … 6 = domingo. */
export const diaDaSemana = (data: string): number => (new Date(utc(data)).getUTCDay() + 6) % 7;
export const ultimoDiaDoMes = (mes: string): string => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);

export function diasDoPeriodo(inicio: string, fim: string): string[] {
  const n = diasEntre(inicio, fim);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => somarDias(inicio, i));
}

export const dataBr = (d: string): string => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
export const noPeriodo = (d: string, p: { inicio: string; fim: string }): boolean => d >= p.inicio && d <= p.fim;
