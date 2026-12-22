// Os avisos das tarefas cobradas e das reuniões num componente sem tela, montado uma vez na CascaTarefas (como o AvisoDaReinf): o
// que muda no banco redesenha só este, não o cabeçalho, o menu e a tela aberta.
import { useAvisoDasReunioes, useAvisoDasTarefas } from './useAvisosDaEquipe';

export function AvisosDaEquipe() {
  useAvisoDasTarefas();
  useAvisoDasReunioes();
  return null;
}
