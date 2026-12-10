// A central de notificações em janela (Vitor, 10/12/2026: "coloca isso em uma popup, a central de notificacoes"; a novidade
// 'notificacoes-no-perfil', só no modo dev): a mesma lista das Notificações do Início (os filtros, os comunicados, as reuniões,
// as cobranças e as dúvidas), aberta pelo sino ao lado da foto em qualquer tela. Monta os ViewModels do Início só enquanto aberta.
import { Icone, MenuSuspenso, useJanela } from '@nads/ui';
import { useRef, useSyncExternalStore } from 'react';
import { escolherSom, ouvirSom, SONS, somEscolhido } from '../../casca/mesa/alertaDaMesa';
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
          <h3>Notificações</h3>
          <EscolhaDoSom />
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

/** A lista de barulhos (Vitor, 10/12/2026: "faz uma lista de barulhos de notificacoes para o usuario escolher"): clicar ouve e escolhe. */
function EscolhaDoSom() {
  const atual = useSyncExternalStore(ouvirSom, somEscolhido);
  const nome = SONS.find(x => x.id === atual)?.nome || 'Campainha';
  return (
    <MenuSuspenso icone="sino" className="btn btn-ghost central-notif-som" direita largura={280} titulo="O som das notificações"
      rotulo={<>Som: {nome}</>}
      conteudo={() => (
        <div className="notif-filtro-caixa">
          <span className="notif-filtro-rotulo">Som das notificações</span>
          {SONS.map(x => (
            <button key={x.id} type="button" className="notif-filtro-opcao notif-som-opcao" aria-pressed={atual === x.id} onClick={() => escolherSom(x.id)} title={x.id === 'mudo' ? undefined : 'Ouvir e escolher'}>
              <Icone nome={x.id === 'mudo' ? 'x' : 'play'} width={13} height={13} />
              <span><b>{x.nome}</b><small>{x.descricao}</small></span>
              {atual === x.id && <Icone nome="check" />}
            </button>
          ))}
        </div>
      )} />
  );
}
