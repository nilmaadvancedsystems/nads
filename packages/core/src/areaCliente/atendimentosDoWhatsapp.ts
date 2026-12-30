// Os atendimentos do WhatsApp em Solicitações (28/12/2026, a Sona com a Área do Cliente): o cliente vê o protocolo, o assunto, quem
// atende e a situação. A conversa fica no WhatsApp: daqui nunca sai o que foi escrito, o resumo para a equipe, a nota de passagem,
// o telefone nem o motivo de não ter concluído. O robô grava em areasCliente/{token}/resumo/atendimentos.
import type { AtendimentoComProtocolo } from '../robos/whatsappProtocolo';
import { autorDoEscritorio } from './chamados';

export type SituacaoDoAtendimento = 'recebido' | 'em andamento' | 'concluido' | 'sem resposta' | 'nao concluido' | 'trocado';

export interface AtendimentoNaArea {
  protocolo: string;
  codigo: number;
  empresa: string;
  setor: 'fiscal' | 'contabil' | 'dp';
  /** o primeiro nome de quem aceitou ('' = ninguém ainda) */
  quem: string;
  situacao: SituacaoDoAtendimento;
  abertoEm: string;
  atualizadoEm: string;
  encerradoEm?: string;
}

export const MAX_ATENDIMENTOS_NA_AREA = 30;

const SETORES = { fiscal: ['Guias e impostos', 'Fiscal'], contabil: ['Contabilidade', 'Contábil'], dp: ['Funcionários', 'Departamento pessoal'] } as const;
/** o assunto é o do setor: as palavras do cliente não saem do WhatsApp */
export const assuntoDoAtendimento = (setor: AtendimentoNaArea['setor']): string => SETORES[setor][0];
export const setorDoAtendimento = (setor: AtendimentoNaArea['setor']): string => SETORES[setor][1];
export const ROTULO_DO_ATENDIMENTO: Record<SituacaoDoAtendimento, string> = {
  recebido: 'Recebido', 'em andamento': 'Em andamento', concluido: 'Concluído', 'sem resposta': 'Encerrado sem resposta sua',
  'nao concluido': 'Encerrado sem concluir', trocado: 'Passou para outro atendimento',
};
export const atendimentoAberto = (s: SituacaoDoAtendimento): boolean => s === 'recebido' || s === 'em andamento';

/** O que o cliente vê do atendimento; null sem a empresa certa (não vai para a Área de ninguém). */
export function atendimentoNaArea(a: AtendimentoComProtocolo | null | undefined): AtendimentoNaArea | null {
  if (!a || !a.codigo || !/^\d{1,8}$/.test(a.codigo)) return null;
  const situacao: SituacaoDoAtendimento = a.status === 'aberto' ? (a.aceitoPor ? 'em andamento' : 'recebido')
    : a.resultado === 'nao-concluido' ? 'nao concluido' : a.motivo === 'sem-resposta' ? 'sem resposta' : a.motivo === 'troca' ? 'trocado' : a.motivo === 'cliente' ? 'nao concluido' : 'concluido';
  const ultimo = a.passos[a.passos.length - 1];
  return {
    protocolo: a.protocolo, codigo: Number(a.codigo), empresa: (a.empresa || '').slice(0, 120), setor: a.setor,
    quem: a.aceitoPor && a.aceitoPor.nome ? autorDoEscritorio(a.aceitoPor.nome) : '', situacao, abertoEm: a.abertoEm,
    atualizadoEm: a.encerradoEm || (ultimo && ultimo.em) || a.abertoEm, ...(a.encerradoEm ? { encerradoEm: a.encerradoEm } : {}),
  };
}

/** A lista do espelho com este atendimento no lugar (ou sem ele: `tirar`), do mais novo ao mais antigo. */
export function comAtendimento(itens: unknown, novo: AtendimentoNaArea, tirar = false): AtendimentoNaArea[] {
  const lista = lerAtendimentosNaArea(itens).filter(x => x.protocolo !== novo.protocolo);
  return (tirar ? lista : [novo, ...lista]).sort((x, y) => y.abertoEm.localeCompare(x.abertoEm)).slice(0, MAX_ATENDIMENTOS_NA_AREA);
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** O que veio do banco (qualquer coisa) → só os atendimentos bem formados, com os campos conhecidos. */
export function lerAtendimentosNaArea(v: unknown): AtendimentoNaArea[] {
  return (Array.isArray(v) ? v : []).flatMap((x): AtendimentoNaArea[] => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    if (!/^\d{4}-\d{6}$/.test(texto(o.protocolo, 20)) || !(texto(o.setor, 20) in SETORES) || !(texto(o.situacao, 20) in ROTULO_DO_ATENDIMENTO) || !texto(o.abertoEm, 40)) return [];
    return [{
      protocolo: texto(o.protocolo, 20), codigo: Number(o.codigo) || 0, empresa: texto(o.empresa, 120), setor: o.setor as AtendimentoNaArea['setor'], quem: texto(o.quem, 40),
      situacao: o.situacao as SituacaoDoAtendimento, abertoEm: texto(o.abertoEm, 40), atualizadoEm: texto(o.atualizadoEm, 40) || texto(o.abertoEm, 40),
      ...(texto(o.encerradoEm, 40) ? { encerradoEm: texto(o.encerradoEm, 40) } : {}),
    }];
  }).slice(0, MAX_ATENDIMENTOS_NA_AREA);
}
