// A foto de perfil é obrigatória (Vitor, 16/12/2026: "coloca foto de perfil obrigatoria do nads, para os usuarios que estao sem
// foto, uma notificacao permanente enquanto eles nao colocarem nao vai sair"): quem está sem foto tem a faixa no alto e a linha
// nas Notificações (que conta no sino) até pôr a foto. Segue a novidade 'lembrete-da-foto'; o exemplo é o 'foto-aviso' do
// ⚡ Dados de teste.
import { useSyncExternalStore } from 'react';
import { usePopupSozinho } from '../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../comum/novidades';
import { useAcesso } from '../dados/repo';
import { fecharCentralDeNotificacoes } from './mesa/estadoDoPopup';
import { usePopupDeTeste } from './popupsDeTeste';

// o pedido de abrir a janela da foto (a faixa, a linha das Notificações): quem desenha é o LembreteDaFoto
let pedido = false;
const ouvintes = new Set<() => void>();
const mudar = (v: boolean) => { pedido = v; for (const f of ouvintes) f(); };
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

export function abrirLembreteDaFoto(): void { fecharCentralDeNotificacoes(); mudar(true); }
export function fecharLembreteDaFoto(): void { mudar(false); }
export function useLembreteDaFotoPedido(): boolean { return useSyncExternalStore(assinar, () => pedido, () => false); }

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
