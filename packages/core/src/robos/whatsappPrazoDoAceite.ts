// O prazo de aceite da transferência (21/12/2026, o dono aprovou): passado para a fila do setor, se ninguém aceitar em 30 min
// de expediente (fora do horário da equipe o relógio para), o responsável do setor é avisado; sem aceite em mais 30 min, o
// atendimento volta para quem transferiu. Só a lógica: robo/whatsapp.js confere no laço dos encerramentos (a mesma consulta).
import { HORA_DO_ALMOCO, temAlmoco } from '../usuarios/regras/status';
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import { expedienteDoDia, minutosDe } from './whatsappExpediente';
import type { AtendimentoComProtocolo } from './whatsappProtocolo';

export const PRAZO_DO_ACEITE_MS = 30 * 60000;
const DIA_MS = 86400000;
const BRASILIA_MS = 3 * 3600000;

/** Quanto do intervalo cai dentro do horário da equipe, sem o almoço (whatsappExpediente.ts: sem os feriados, no relógio de Brasília). */
export function msDeExpediente(desde: number, ate: number): number {
  if (!Number.isFinite(desde) || !Number.isFinite(ate) || ate <= desde) return 0;
  let total = 0;
  for (let dia = Math.floor((desde - BRASILIA_MS) / DIA_MS) * DIA_MS; dia < ate - BRASILIA_MS; dia += DIA_MS) {
    const h = expedienteDoDia(dia);
    if (!h) continue;
    const inicio = dia + minutosDe(h.inicio) * 60000 + BRASILIA_MS, fim = dia + minutosDe(h.fim) * 60000 + BRASILIA_MS;
    const dentro = (de: number, a: number) => Math.max(0, Math.min(a, ate) - Math.max(de, desde));
    const almoco = temAlmoco(new Date(dia).toISOString().slice(0, 10)) ? dentro(dia + HORA_DO_ALMOCO.de * 60000 + BRASILIA_MS, dia + HORA_DO_ALMOCO.ate * 60000 + BRASILIA_MS) : 0;
    total += dentro(inicio, fim) - almoco;
  }
  return total;
}

/**
 * O que fazer com o atendimento passado para a fila e ainda sem aceite: 'cobrar' (30 min de expediente: avisar o responsável
 * do setor), 'devolver' (mais 30 min depois do aviso: volta para quem transferiu) ou null (nada).
 */
export function prazoDoAceite(a: AtendimentoComProtocolo | null | undefined, agora: number): 'cobrar' | 'devolver' | null {
  if (!a || a.status !== 'aberto' || a.aceitoPor) return null;
  // a Sona chamar de novo não muda o prazo
  const passos = a.passos.filter(p => p.tipo !== 'chamado');
  const n = passos.length;
  const ultimo = passos[n - 1];
  if (!ultimo) return null;
  if (ultimo.tipo === 'encaminhado' && ultimo.fila) return msDeExpediente(Date.parse(ultimo.em), agora) >= PRAZO_DO_ACEITE_MS ? 'cobrar' : null;
  const antes = passos[n - 2];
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
