// As notificações de hoje no popup da foto de perfil (Vitor, 11/12/2026: "deixa as notificacoes de hoje"): as mesmas linhas da
// central, só as do dia. Monta os ViewModels do Início só com o popup aberto.
import { abrirCentralDeNotificacoes, abrirTarefaDaNotificacao, mudarPopupDoPerfil } from '../../casca/mesa/estadoDoPopup';
import { ListaDeNotificacoes } from './partes/NotificacoesDoInicio';
import { useInicio } from './useInicio';
import { useInicioNovo } from './useInicioNovo';

export function NotificacoesDeHoje() {
  const vm = { ...useInicioNovo(), abrir: abrirTarefaDaNotificacao };
  const mural = useInicio();
  return <ListaDeNotificacoes vm={vm} mural={mural} podeMexer={false} hojeNoPerfil={{ fechar: () => mudarPopupDoPerfil(false), abrirCentral: abrirCentralDeNotificacoes }} />;
}
