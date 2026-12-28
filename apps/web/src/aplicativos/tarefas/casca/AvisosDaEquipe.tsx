// Os avisos das tarefas cobradas e das reuniões num componente sem tela, montado uma vez na CascaTarefas (como o AvisoDaReinf): o
// que muda no banco redesenha só este, não o cabeçalho, o menu e a tela aberta.
import { useAvisoDosFeedbacks } from './feedbacksNasNotificacoes';
import { useAvisoDasReunioes, useAvisoDasTarefas, useAvisoDosLembretesEAtualizacoes } from './useAvisosDaEquipe';

export function AvisosDaEquipe() {
  useAvisoDasTarefas();
  useAvisoDasReunioes();
  useAvisoDosLembretesEAtualizacoes();
  useAvisoDosFeedbacks();
  return null;
}
