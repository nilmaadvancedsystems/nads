// O expediente da equipe no WhatsApp: o horário de cada dia e os feriados (22/12/2026: o robô não conhecia feriado, e no Natal
// diria que a equipe estava atendendo). Os feriados são os do calendário do nads (tarefas/regras: os nacionais e o decreto de
// Taiobeiras): no feriado não há expediente; no meio expediente (24 e 31/12) vai até a hora do decreto; o ponto facultativo é
// dia normal, como no resto do nads. Só a lógica. Os dias chegam em ms já no relógio de Brasília (o instante menos 3 h).
import { ehFeriado } from '../tarefas/regras/diasUteis';
import { feriadoDoDia } from '../tarefas/regras/feriados';

export interface Expediente { inicio: string; fim: string }

/** o horário de cada dia de trabalho (1 = segunda ... 5 = sexta; 11/12/2026, o dono: das 7h30 às 18h, e "sexta 17:30") */
export const HORARIO_DA_EQUIPE: Readonly<Record<number, Expediente>> = {
  1: { inicio: '7h30', fim: '18h' }, 2: { inicio: '7h30', fim: '18h' }, 3: { inicio: '7h30', fim: '18h' }, 4: { inicio: '7h30', fim: '18h' },
  5: { inicio: '7h30', fim: '17h30' },
};

const DIA_MS = 86400000;
/** "7h30" → 450 */
export const minutosDe = (h: string): number => { const [hora, min] = h.split('h'); return Number(hora) * 60 + Number(min || 0); };
/** '13:00' → '13h' */
const horaCurta = (h: string): string => h.replace(':', 'h').replace(/h00$/, 'h');
const isoDoDia = (dia: number): string => new Date(dia).toISOString().slice(0, 10);
const meioExpediente = (iso: string) => { const f = feriadoDoDia(iso); return f && f.tipo === 'meio-expediente' ? { nome: f.nome, ate: horaCurta(f.ate || '13:00') } : null; };

/** O expediente do dia; null no fim de semana e no feriado. */
export function expedienteDoDia(dia: number): Expediente | null {
  const h = HORARIO_DA_EQUIPE[new Date(dia).getUTCDay()];
  const iso = isoDoDia(dia);
  if (!h || ehFeriado(iso, 'municipal')) return null;
  const meio = meioExpediente(iso);
  return meio ? { inicio: h.inicio, fim: meio.ate } : h;
}

/** "Hoje é feriado (Natal)", "Hoje o expediente é só até as 11h (Véspera de Natal)"; '' no dia comum. */
export function diaEspecial(dia: number): string {
  const iso = isoDoDia(dia);
  const nome = feriadoDoDia(iso)?.nome;
  if (ehFeriado(iso, 'municipal')) return 'Hoje é feriado' + (nome ? ' (' + nome + ')' : '');
  const meio = HORARIO_DA_EQUIPE[new Date(dia).getUTCDay()] ? meioExpediente(iso) : null;
  return meio ? 'Hoje o expediente é só até as ' + meio.ate + ' (' + meio.nome + ')' : '';
}

/** Para a IA: os dias de semana diferentes, de hoje a 7 dias (" Nos próximos dias: 24/12 só até as 11h; 25/12 é feriado, sem expediente."). */
export function feriadosPertoPorExtenso(dia: number): string {
  const itens: string[] = [];
  for (let k = 0; k <= 7; k++) {
    const d = dia + k * DIA_MS;
    if (!HORARIO_DA_EQUIPE[new Date(d).getUTCDay()]) continue;
    const iso = isoDoDia(d);
    const data = iso.slice(8) + '/' + iso.slice(5, 7);
    const meio = meioExpediente(iso);
    if (!expedienteDoDia(d)) itens.push(data + ' é feriado, sem expediente');
    else if (meio) itens.push(data + ' só até as ' + meio.ate);
  }
  return itens.length ? ' Nos próximos dias: ' + itens.join('; ') + '.' : '';
}
