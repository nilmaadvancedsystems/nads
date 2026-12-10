// A central de notificações em janela (Vitor, 10/12/2026: "coloca isso em uma popup, a central de notificacoes"; a novidade
// 'notificacoes-no-perfil', só no modo dev): a mesma lista das Notificações do Início (os filtros, os comunicados, as reuniões,
// as cobranças e as dúvidas), aberta pelo sino ao lado da foto em qualquer tela. Monta os ViewModels do Início só enquanto aberta.
import { Icone, Interruptor, MenuSuspenso, useJanela } from '@nads/ui';
import { useRef, useSyncExternalStore } from 'react';
import { desligarSom, escolherSom, ouvirSom, SONS, somDesligado, somEscolhido } from '../../casca/mesa/alertaDaMesa';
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

/**
 * As configurações das notificações, na engrenagem (Vitor, 10/12/2026: "tira as descricoes dos sons, deixa so eles, e coloca
 * configuracoes"): o som ligado ou desligado e a lista dos sons, só o nome (clicar ouve e escolhe).
 */
function EscolhaDoSom() {
  const atual = useSyncExternalStore(ouvirSom, somEscolhido);
  const desligado = useSyncExternalStore(ouvirSom, somDesligado);
  return (
    <MenuSuspenso icone="settings" semSeta className="btn btn-ghost btn-icone central-notif-config" direita largura={240} titulo="Configurações das notificações"
      rotulo=""
      conteudo={() => (
        <div className="notif-filtro-caixa">
          {/* a chave em lâmpada do pisca-pisca, também fora do Natal (Vitor, 10/12/2026: "usa aquela luzinha amarela do toggle de natal") */}
          <div className="notif-som-ligar toggle-lampada">
            <span>Som das notificações</span>
            <Interruptor semTexto ligado={!desligado} onMudar={() => desligarSom(!desligado)} rotulo="Som das notificações" />
          </div>
          {!desligado && <>
            <span className="notif-filtro-rotulo">Som</span>
            {SONS.map(x => (
              <button key={x.id} type="button" className="notif-filtro-opcao" aria-pressed={atual === x.id} onClick={() => escolherSom(x.id)} title="Ouvir e escolher">
                <span>{x.nome}</span>{atual === x.id && <Icone nome="check" />}
              </button>
            ))}
          </>}
        </div>
      )} />
  );
}
