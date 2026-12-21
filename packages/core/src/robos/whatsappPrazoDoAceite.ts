// O prazo de aceite da transferência (21/12/2026, o dono aprovou): passado para a fila do setor, se ninguém aceitar em 30 min
// de expediente (fora do horário da equipe o relógio para), o responsável do setor é avisado; sem aceite em mais 30 min, o
// atendimento volta para quem transferiu. Só a lógica: robo/whatsapp.js confere no laço dos encerramentos (a mesma consulta).
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import { HORARIO_DA_EQUIPE } from './whatsappAtendimento';
import type { AtendimentoComProtocolo } from './whatsappProtocolo';

export const PRAZO_DO_ACEITE_MS = 30 * 60000;
const DIA_MS = 86400000;
const BRASILIA_MS = 3 * 3600000;
/** "7h30" → 450 */
const minutos = (h: string): number => { const [hora, min] = h.split('h'); return Number(hora) * 60 + Number(min || 0); };

/** Quanto do intervalo cai dentro do horário da equipe (HORARIO_DA_EQUIPE, no relógio de Brasília). */
export function msDeExpediente(desde: number, ate: number): number {
  if (!Number.isFinite(desde) || !Number.isFinite(ate) || ate <= desde) return 0;
  let total = 0;
  for (let dia = Math.floor((desde - BRASILIA_MS) / DIA_MS) * DIA_MS; dia < ate - BRASILIA_MS; dia += DIA_MS) {
    const h = HORARIO_DA_EQUIPE[new Date(dia).getUTCDay()];
    if (!h) continue;
    const inicio = dia + minutos(h.inicio) * 60000 + BRASILIA_MS, fim = dia + minutos(h.fim) * 60000 + BRASILIA_MS;
    total += Math.max(0, Math.min(fim, ate) - Math.max(inicio, desde));
  }
  return total;
}

/**
 * O que fazer com o atendimento passado para a fila e ainda sem aceite: 'cobrar' (30 min de expediente: avisar o responsável
 * do setor), 'devolver' (mais 30 min depois do aviso: volta para quem transferiu) ou null (nada).
 */
export function prazoDoAceite(a: AtendimentoComProtocolo | null | undefined, agora: number): 'cobrar' | 'devolver' | null {
  if (!a || a.status !== 'aberto' || a.aceitoPor) return null;
  const n = a.passos.length;
  const ultimo = a.passos[n - 1];
  if (!ultimo) return null;
  if (ultimo.tipo === 'encaminhado' && ultimo.fila) return msDeExpediente(Date.parse(ultimo.em), agora) >= PRAZO_DO_ACEITE_MS ? 'cobrar' : null;
  const antes = a.passos[n - 2];
  if (ultimo.tipo === 'cobrado' && antes && antes.tipo === 'encaminhado' && antes.fila) return msDeExpediente(Date.parse(ultimo.em), agora) >= PRAZO_DO_ACEITE_MS ? 'devolver' : null;
  return null;
}

const doSetor = (p: PessoaDaEquipe, s: SetorQueResponde) => p.departamento === s || (Array.isArray(p.roles) && p.roles.includes(s));

/** O responsável do setor (quem é Diretor ou dono nele); vazio = ninguém, e o aviso vai aos admins. */
export function chefesDoSetor(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde): string[] {
  return equipe.filter(p => p.ativo !== false && p.nome && doSetor(p, setor) && (p.nivel === 'diretor' || p.nivel === 'dono')).map(p => p.uid);
}

/** A fila do setor (a transferência sem pessoa): todos do setor; sem ninguém nele, um Diretor. */
export function filaDoSetor(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde): string[] {
  const ativos = equipe.filter(p => p.ativo !== false && p.nome);
  const todos = ativos.filter(p => doSetor(p, setor)).map(p => p.uid);
  if (todos.length) return todos;
  const diretor = ativos.find(p => p.nivel === 'diretor' || p.nivel === 'dono');
  return diretor ? [diretor.uid] : [];
}
