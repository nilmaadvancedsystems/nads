// Lê a planilha Gerador de Escala de Trabalho já preenchida (08/12/2026) e devolve a equipe: os horários, os empregados,
// os ajustes e os feriados a mais. Tudo no navegador: o arquivo não sai do computador de quem abriu.
import * as XLSX from 'xlsx';
import { limparEquipe, novoId, type AjusteDoDia, type CodigoDoDia, type Equipe } from './equipe';
import { somarDias } from './jornadaDeTrabalho';
import { feriadosNacionais } from './mes';

type Linha = unknown[];
const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const txt = (v: unknown) => (v == null ? '' : String(v).trim());
const simples = (v: unknown) => txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** o número de série do Excel em aaaa-mm-dd */
const data = (v: unknown) => (typeof v === 'number' && v > 20000 && v < 80000 ? new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10) : '');
/** a fração do dia em hh:mm */
function hora(v: unknown): string {
  if (typeof v !== 'number') return /^\d{1,2}:\d{2}/.test(txt(v)) ? txt(v).split(':').slice(0, 2).map(x => x.padStart(2, '0')).join(':') : '';
  const m = Math.round((v % 1) * 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function lerPlanilhaDaEquipe(buf: ArrayBuffer): { equipe: Equipe; mes: string } | { erro: string } {
  let livro: XLSX.WorkBook;
  try { livro = XLSX.read(buf, { type: 'array' }); } catch { return { erro: 'Não deu para ler este arquivo. Ele precisa ser a planilha em Excel (.xlsx).' }; }
  const aba = (nome: string): Linha[] => {
    const n = livro.SheetNames.find(x => simples(x) === nome);
    return n ? XLSX.utils.sheet_to_json<Linha>(livro.Sheets[n], { header: 1, raw: true, defval: null, range: 0 }) : [];
  };
  const empregados = aba('empregados');
  const hs = aba('horarios');
  if (!empregados.length || !hs.length) return { erro: 'Esta não é a planilha Gerador de Escala de Trabalho: faltam as abas Empregados e Horários.' };

  const idDoCodigo = new Map<string, string>();
  const horarios = hs.slice(5).filter(l => txt(l[0]) && [2, 3, 4, 5].some(i => l[i] != null)).map(l => {
    const id = novoId();
    idDoCodigo.set(simples(l[0]), id);
    const [a, b, c, d] = [2, 3, 4, 5].map(i => (l[i] == null ? '' : hora(l[i])));
    // sem intervalo, a planilha só tem a entrada e a saída
    return { id, nome: (txt(l[0]) + (txt(l[1]) ? ' · ' + txt(l[1]) : '')).slice(0, 40), h: !b && !c ? [a, d, '', ''] : [a, b, c, d] };
  });
  const horario = (v: unknown) => idDoCodigo.get(simples(v)) || '';

  const ajustes = new Map<string, Record<string, AjusteDoDia>>();
  for (const l of aba('ajustes').slice(5)) {
    const de = data(l[1]);
    const cod = txt(l[3]).toUpperCase();
    if (!txt(l[0]) || !de || !cod) continue;
    const h = horario(cod);
    const a: AjusteDoDia | null = h ? { c: 'T', horario: h } : ['T', 'F', 'FER', 'FE', 'L', 'A'].includes(cod) ? { c: cod as CodigoDoDia } : null;
    if (!a) continue;
    const da = ajustes.get(simples(l[0])) || {};
    const ate = data(l[2]) || de;
    for (let d = de, n = 0; d <= ate && n < 800; d = somarDias(d, 1), n++) da[d] = a;
    ajustes.set(simples(l[0]), da);
  }

  const dia = (v: unknown, senao: number) => { const i = DIAS.indexOf(simples(v).slice(0, 3)); return i < 0 ? senao : i; };
  const pessoas = empregados.slice(5).filter(l => txt(l[1])).map(l => {
    const folga1 = dia(l[11], 5);
    return {
      id: novoId(), nome: txt(l[1]), funcao: txt(l[2]), sexo: txt(l[3]).toUpperCase(), admissao: data(l[4]), desligamento: data(l[5]),
      semana: horario(l[6]), sabado: horario(l[7]), domingo: horario(l[8]), trabalhaDomingo: simples(l[9]) === 's', trabalhaFeriado: simples(l[10]) === 's',
      folga1, folga2: dia(l[12], (folga1 + 3) % 6), grupo: Number(l[13]) || 1, ajustes: ajustes.get(simples(l[1])) || {},
    };
  });
  if (!pessoas.length) return { erro: 'A aba Empregados está vazia.' };

  const feriados: Record<string, string> = {};
  for (const l of aba('feriados').slice(5)) {
    const d = data(l[0]);
    if (d && !feriadosNacionais(Number(d.slice(0, 4)))[d]) feriados[d] = txt(l[1]);
  }
  const config = aba('configuracao');
  const equipe = limparEquipe({ empresa: txt(config[4]?.[2]), atividade: txt(config[5]?.[2]), ramo: simples(config[6]?.[2]) === 'comercio' ? 'comercio' : 'demais', horarios, feriados, pessoas }) as Equipe;
  const escala = aba('escala');
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const m = MESES.indexOf(simples(escala[0]?.[1]));
  const ano = Number(escala[0]?.[8]);
  return { equipe, mes: m >= 0 && ano > 2000 ? ano + '-' + String(m + 1).padStart(2, '0') : '' };
}
