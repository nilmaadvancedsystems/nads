// A foto de perfil é obrigatória (Vitor, 16/12/2026: "coloca foto de perfil obrigatoria do nads... uma notificacao permanente
// enquanto eles nao colocarem nao vai sair"; "Coloca uma popup fixa"): quem está sem foto vê a janela fixa (LembreteDaFoto) e
// tem a linha nas Notificações até pôr a foto. Segue a novidade 'lembrete-da-foto'; o exemplo é o 'foto-aviso' do ⚡ Dados de teste.
import { usePopupSozinho } from '../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../comum/novidades';
import { useAcesso } from '../dados/repo';
import { fecharCentralDeNotificacoes } from './mesa/estadoDoPopup';
import { usePopupDeTeste } from './popupsDeTeste';

// a linha das Notificações: a janela da foto já está aberta por cima, só fecha a central
export function abrirLembreteDaFoto(): void { fecharCentralDeNotificacoes(); }

/** A pessoa que entrou ainda não tem foto (ou o exemplo do Dados de teste está ligado). */
export function useFaltaFoto(): boolean {
  const ligado = useNovidade('lembrete-da-foto');
  const sozinho = usePopupSozinho();
  const exemplo = usePopupDeTeste() === 'foto-aviso';
  const acesso = useAcesso();
  // só depois de a equipe carregar: antes disso ninguém tem foto e o aviso piscaria para todos
  const semFoto = acesso.equipe().carregada && !acesso.minhaFoto();
  return exemplo || (ligado && sozinho && semFoto);
}
