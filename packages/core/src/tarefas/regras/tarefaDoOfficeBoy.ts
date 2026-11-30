// As Solicitações viram tarefas (30/11/2026, o dono: "remove isso do módulo de entregas, e coloca a função dela para se adaptar
// nas tarefas do app tarefas, quero que notifique para o office boy"). O que o robô faz com as tarefas, só a lógica:
//   - o aviso no celular da tarefa nova (para toda a equipe: a tarefa que outra pessoa delegou; a do próprio e a do robô, não);
//   - a parada da Rota que nasceu da tarefa (tarefaId): confirmada, a tarefa se conclui; não realizada, fica o motivo no histórico;
//   - o recado da página do cliente (pedidosDoPortal) vira tarefa do office boy, no lugar da solicitação.
import { nova, noHistorico, type Nota, type Pessoa, type Status, type TarefaDelegada } from './delegadas';

const ROBO: Pessoa = { uid: 'robo', nome: 'Robô' };
const texto = (v: unknown) => (v == null ? '' : String(v));

/** O aviso no celular da tarefa nova: para quem é e o que dizer (null = sem aviso). */
export function avisoDaTarefaNova(t: Pick<TarefaDelegada, 'titulo' | 'criadaPor' | 'responsavel' | 'clientes' | 'status'>): { uid: string; titulo: string; corpo: string } | null {
  const uid = texto(t.responsavel?.uid);
  // a que a pessoa criou para ela mesma não precisa; a do robô já avisa por conta própria (WhatsApp, documento vencendo)
  if (!uid || uid === ROBO.uid || uid === t.criadaPor?.uid || t.criadaPor?.uid === ROBO.uid) return null;
  if (t.status === 'concluida' || t.status === 'cancelada') return null;
  const empresa = (t.clientes || []).map(c => c.nome).filter(Boolean).slice(0, 2).join(', ');
  return {
    uid,
    titulo: 'Tarefa nova de ' + (texto(t.criadaPor?.nome) || 'alguém da equipe'),
    corpo: (texto(t.titulo) + (empresa ? ' · ' + empresa : '')).slice(0, 150),
  };
}

/** A parada como o robô lê de entregas/{id} (só o que importa aqui). */
export interface ParadaDaTarefa { status: string; recebedor?: string; motivoFalha?: string; entregadoPorNome?: string }

/**
 * O que muda na tarefa quando a parada dela é confirmada ou não realizada (null = nada: a tarefa já fechada, ou a parada
 * ainda na rota). Confirmada, a tarefa se conclui; não realizada, o motivo entra no histórico e a tarefa segue aberta.
 */
export function mudancaPelaParada(t: Pick<TarefaDelegada, 'status' | 'historico'>, p: ParadaDaTarefa, em: string):
  { status?: Status; concluidaEm?: string; atualizadaEm: string; historico: Nota[] } | null {
  if (t.status === 'concluida' || t.status === 'cancelada') return null;
  const por = texto(p.entregadoPorNome) || 'Rota';
  if (p.status === 'confirmada') {
    const linha = { por, em, texto: 'Concluiu pela Rota: parada confirmada' + (texto(p.recebedor).trim() ? ' (recebeu ' + texto(p.recebedor).trim() + ')' : '') };
    return { status: 'concluida', concluidaEm: em, atualizadaEm: em, historico: noHistorico(t.historico || [], [linha]) };
  }
  if (p.status === 'falha') {
    const linha = { por, em, texto: 'Entrega não realizada na Rota' + (texto(p.motivoFalha).trim() ? ': ' + texto(p.motivoFalha).trim() : '') };
    return { atualizadaEm: em, historico: noHistorico(t.historico || [], [linha]) };
  }
  return null;
}

/** Quem recebe as tarefas do office boy: o primeiro ativo com o papel office_boy, pelo nome (null = ninguém). */
export function officeBoyDaEquipe(equipe: readonly { uid: string; nome?: unknown; roles?: unknown; ativo?: unknown }[]): Pessoa | null {
  const ob = equipe
    .filter(u => u.ativo !== false && texto(u.nome).trim() && Array.isArray(u.roles) && u.roles.includes('office_boy'))
    .sort((a, b) => texto(a.nome).localeCompare(texto(b.nome), 'pt-BR'))[0];
  return ob ? { uid: ob.uid, nome: texto(ob.nome).trim() } : null;
}

/** Os assuntos do recado da página do cliente (os mesmos do robo/pedidos-do-portal.js). */
export const ASSUNTOS_DO_RECADO: Record<string, string> = {
  'segunda-via': 'Segunda via de guia',
  'buscar-documento': 'Buscar documento no cliente',
  duvida: 'Dúvida do cliente',
  outro: 'Recado do cliente',
};

/** O id da tarefa do recado (o mesmo recado, a mesma tarefa: o robô que tenta de novo não duplica). */
export const idDaTarefaDoRecado = (pedidoId: string) => 'recado-' + texto(pedidoId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);

/** O recado vira a tarefa do office boy (criada pelo "Robô"), com a empresa vinculada e o texto do cliente nos Detalhes. */
export function tarefaDoRecado(pedido: { id: string; assunto?: unknown; texto?: unknown }, cliente: { codigo: number | null; nome: string }, officeBoy: Pessoa,
  o: { numero: number; em: string }): TarefaDelegada {
  const assunto = ASSUNTOS_DO_RECADO[texto(pedido.assunto)] || ASSUNTOS_DO_RECADO.outro;
  const recado = texto(pedido.texto).trim().slice(0, 2000);
  return nova({
    titulo: (assunto + ' — ' + cliente.nome).slice(0, 120),
    descricao: (recado ? 'O cliente escreveu pela página dele: "' + recado + '"' : 'Recado sem texto, pela página do cliente.'),
    clientes: [{ codigo: cliente.codigo, nome: cliente.nome }], prioridade: 'normal', prazo: '', prazoHora: '', status: 'pendente', responsavel: officeBoy,
  }, { id: idDaTarefaDoRecado(pedido.id), numero: o.numero, por: ROBO, em: o.em });
}

/** O recado pede uma parada na Rota (só o "Buscar documento no cliente"). */
export const recadoVaiParaARota = (assunto: unknown) => texto(assunto) === 'buscar-documento';
