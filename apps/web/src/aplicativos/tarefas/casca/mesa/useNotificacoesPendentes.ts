// O número do sino ao lado da foto de perfil.
import { tarefas } from '@nads/core';
import { useAcesso, useAvisos, useTarefasDelegadas } from '../../dados/repo';
import { useFaltaFoto } from '../faltaFoto';
import { useOperador } from '../operador';
import { useLidasDaCaixa } from './lidasDaCaixa';

/**
 * O número do sino ao lado da foto (Vitor, 10/12/2026: "um botao de notificacoes do lado esquerdo do perfil, que se tiver numero
 * x de notificacao, aparece no botao"): o que espera a pessoa — os comunicados que pedem o
 * Recebido e ela ainda não marcou, e a foto de perfil que falta (obrigatória, 16/12/2026).
 */
export function useNotificacoesPendentes(): number {
  const lidas = useLidasDaCaixa(useTarefasDelegadas().eu()?.uid || '');
  const { operador } = useOperador();
  const acesso = useAcesso();
  const mural = useAvisos().lista();
  const faltaFoto = useFaltaFoto() ? 1 : 0;
  const uid = acesso.equipe().lista.find(u => !!operador?.email && (u.email || '').toLowerCase() === operador.email.toLowerCase())?.uid || ''; // pela conta, nunca pelo nome
  if (!uid) return faltaFoto;
  const receber = mural.avisos.filter(a => !!a.pedeConfirmacao && !lidas.has('a' + a.id) && a.porUid !== uid && !tarefas.recebeu(a, uid) && tarefas.avisoParaMim(a, { uid, departamento: operador?.departamento })).length;
  return receber + faltaFoto;
}
