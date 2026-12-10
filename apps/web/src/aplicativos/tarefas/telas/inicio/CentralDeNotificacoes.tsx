// A central de notificações em janela (Vitor, 10/12/2026: "coloca isso em uma popup, a central de notificacoes"; a novidade
// 'notificacoes-no-perfil', só no modo dev): a mesma lista das Notificações do Início (os filtros, os comunicados, as reuniões,
// as cobranças e as dúvidas), aberta pelo sino ao lado da foto em qualquer tela. Monta os ViewModels do Início só enquanto aberta.
import { Icone, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { fecharCentralDeNotificacoes, useCentralDeNotificacoesAberta } from '../../casca/mesa/estadoDoPopup';
import { NotificacoesDoInicio } from './partes/NotificacoesDoInicio';
import { useInicio } from './useInicio';
import { useInicioNovo } from './useInicioNovo';

export function CentralDeNotificacoes() {
  const aberta = useCentralDeNotificacoesAberta();
  return aberta ? <JanelaDaCentral /> : null;
}

function JanelaDaCentral() {
  const vm = useInicioNovo();
  const mural = useInicio();
  const caixa = useRef<HTMLDivElement>(null);
  useJanela(caixa, fecharCentralDeNotificacoes);
  return createPortal(
    <div className="modal-overlay" onPointerDown={e => { if (e.target === e.currentTarget) fecharCentralDeNotificacoes(); }}>
      <div ref={caixa} className="modal central-notif" role="dialog" aria-modal="true" aria-label="Notificações">
        <header className="central-notif-topo">
          <h3><Icone nome="sino" />Notificações</h3>
          <button type="button" className="btn btn-ghost btn-icone" onClick={fecharCentralDeNotificacoes} aria-label="Fechar"><Icone nome="x" /></button>
        </header>
        <div className="central-notif-corpo">
          <NotificacoesDoInicio vm={vm} mural={mural} podeMexer={vm.reunioesVm.papel === 'aprova'} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
