// O horário do escritório para o cliente (28/12/2026): o do site da contabilidade, com o almoço, e os feriados do calendário do
// nads (os nacionais e os de Taiobeiras). Diz se está aberto agora e quando abre. Sempre no relógio de Brasília.
import { areaCliente as ac } from '@nads/core';

const MIN = 60000, DIA_MIN = 1440;
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const h = (hora: number, min = 0) => hora * 60 + min;
export const HORARIOS = [
  { dias: 'Segunda a sexta', horas: '7h30 às 11h e 13h às 18h', de: 1, ate: 5, turnos: [[h(7, 30), h(11)], [h(13), h(18)]] },
];

const horaDita = (m: number) => Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '');

/** os turnos de um dia (a data já no relógio de Brasília, lida em UTC); vazio no fim de semana e no feriado */
function turnosDoDia(d: Date): number[][] {
  const linha = HORARIOS.find(x => d.getUTCDay() >= x.de && d.getUTCDay() <= x.ate);
  const iso = d.toISOString().slice(0, 10);
  if (!linha || ac.ehFeriado(iso, 'municipal')) return [];
  const f = ac.feriadoDoDia(iso);
  if (f?.tipo !== 'meio-expediente') return linha.turnos;
  const [hora, min] = (f.ate || '13:00').split(':').map(Number);
  const teto = h(hora, min);
  return linha.turnos.filter(([ini]) => ini < teto).map(([ini, fim]) => [ini, Math.min(fim, teto)]);
}

/** Aberto ou fechado agora, com a próxima mudança; `linha` = o horário de hoje na lista (-1 no fim de semana). */
export function situacaoDoEscritorio(agora: Date): { aberto: boolean; titulo: string; depois: string; linha: number } {
  const aqui = new Date(agora.getTime() - 180 * MIN);
  const minuto = aqui.getUTCHours() * 60 + aqui.getUTCMinutes();
  const linha = HORARIOS.findIndex(x => aqui.getUTCDay() >= x.de && aqui.getUTCDay() <= x.ate);
  const hoje = turnosDoDia(aqui);
  const atual = hoje.find(([ini, fim]) => minuto >= ini && minuto < fim);
  if (atual) return { aberto: true, titulo: 'Aberto agora', depois: 'fecha às ' + horaDita(atual[1]), linha };
  const mais = hoje.find(([ini]) => ini > minuto);
  if (mais) return { aberto: false, titulo: 'Fechado agora', depois: 'abre às ' + horaDita(mais[0]), linha };
  for (let k = 1; k <= 14; k++) {
    const d = new Date(aqui.getTime() + k * DIA_MIN * MIN);
    const t = turnosDoDia(d);
    if (t.length) return { aberto: false, titulo: 'Fechado agora', depois: 'abre ' + (k === 1 ? 'amanhã' : SEMANA[d.getUTCDay()]) + ' às ' + horaDita(t[0][0]), linha };
  }
  return { aberto: false, titulo: 'Fechado agora', depois: '', linha };
}

/** onde fica: o mesmo do site da contabilidade (sites/contabilidade/index.html) */
export const ESCRITORIO = {
  rua: 'Travessa Martinho Rêgo, 30', cidade: 'Centro, Taiobeiras, MG',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Nilma+Contabilidade+Travessa+Martinho+R%C3%AAgo+30+Taiobeiras+MG',
};
