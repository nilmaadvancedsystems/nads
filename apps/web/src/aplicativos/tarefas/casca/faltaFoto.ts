// A foto de perfil é obrigatória (Vitor, 16/12/2026: "coloca foto de perfil obrigatoria do nads... uma notificacao permanente
// enquanto eles nao colocarem nao vai sair"; "Coloca uma popup fixa"): quem está sem foto vê a janela fixa (LembreteDaFoto) e
// tem a linha nas Notificações até pôr a foto. Segue a novidade 'lembrete-da-foto'; o exemplo é o 'foto-aviso' do ⚡ Dados de teste.
import { usePopupSozinho } from '../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../comum/novidades';
import { useAcesso } from '../dados/repo';
import { useEffect, useState } from 'react';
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
  // com os dados de exemplo a foto não fica: não abre sozinha (16/12/2026: "toda vez aparecendo esses avisos")
  const semFoto = ligado && sozinho && !acesso.exemplos && acesso.faltaMinhaFoto();
  // só depois de 2,5 s sem foto: o cadastro guardado no navegador pode ser o de antes da foto, e a janela não pode piscar
  // nem voltar para quem já colocou ("cuidado pra nao repetir")
  const [firme, setFirme] = useState(false);
  useEffect(() => {
    if (!semFoto) { setFirme(false); return; }
    const t = setTimeout(() => setFirme(true), 2500);
    return () => clearTimeout(t);
  }, [semFoto]);
  return exemplo || (semFoto && firme);
}
