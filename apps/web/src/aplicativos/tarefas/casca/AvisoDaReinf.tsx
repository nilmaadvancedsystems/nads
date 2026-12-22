// O aviso da REINF num componente sem tela, montado uma vez na CascaTarefas: o useAvisoDaReinf redesenha quem o chama a cada
// etapa que qualquer pessoa marca, e na casca isso redesenhava o cabeçalho, o menu e a tela aberta.
import { useAvisoDaReinf } from './reinfNasNotificacoes';

export function AvisoDaReinf() {
  useAvisoDaReinf();
  return null;
}
