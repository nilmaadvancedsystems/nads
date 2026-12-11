// A central de notificações em janela (Vitor, 10/12/2026: "coloca isso em uma popup, a central de notificacoes"; a novidade
// 'notificacoes-no-perfil', só no modo dev): a mesma lista das Notificações do Início (os filtros, os comunicados, as reuniões,
// as cobranças e as dúvidas), aberta pelo sino ao lado da foto em qualquer tela. Monta os ViewModels do Início só enquanto aberta.
import { Icone, Interruptor, MenuSuspenso, useJanela } from '@nads/ui';
import { useRef, useSyncExternalStore } from 'react';
import { desligarSom, escolherSom, ouvirSom, SONS, somDesligado, somEscolhido } from '../../casca/mesa/alertaDaMesa';
import { createPortal } from 'react-dom';
import { abrirPopupDeTeste } from '../../casca/popupsDeTeste';
import { itensDoCertificadoDeTeste, simularCertificado, useCertificadoDeTeste } from '../../casca/certificadosDoResponsavel';
import { abrirTarefaDaNotificacao, fecharCentralDeNotificacoes, fecharTarefaDaNotificacao, useCentralDeNotificacoesAberta, useTarefaDaNotificacao } from '../../casca/mesa/estadoDoPopup';
import { TarefaAbertaNova } from '../delegador/TarefaAbertaNova';
import { NotificacoesDoInicio } from './partes/NotificacoesDoInicio';
import { useInicio } from './useInicio';
import { useInicioNovo } from './useInicioNovo';
import { useOperador } from '../../casca/operador';
import { useNovidade } from '../../../../comum/novidades';
import { apagarDuvidasDeExemplo, criarDuvidasDeExemplo, useDuvidasDeExemplo } from '../../casca/mesa/duvidasDeExemplo';

export function CentralDeNotificacoes() {
  const aberta = useCentralDeNotificacoesAberta();
  const tarefa = useTarefaDaNotificacao();
  const saida = useRef<((depois: () => void) => void) | null>(null);
  // a tarefa abre por cima das notificações; fechando, volta para elas
  return (
    <>
      {aberta && <JanelaDaCentral />}
      {tarefa && createPortal(<TarefaAbertaNova key={tarefa} alvo={tarefa} voltar={fecharTarefaDaNotificacao} criada={fecharTarefaDaNotificacao} saida={saida} />, document.body)}
    </>
  );
}

function JanelaDaCentral() {
  const vm = { ...useInicioNovo(), abrir: abrirTarefaDaNotificacao };
  const mural = useInicio();
  const caixa = useRef<HTMLDivElement>(null);
  useJanela(caixa, fecharCentralDeNotificacoes);
  return createPortal(
    <div className="modal-overlay" onPointerDown={e => { if (e.target === e.currentTarget) fecharCentralDeNotificacoes(); }}>
      <div ref={caixa} className="modal central-notif" role="dialog" aria-modal="true" aria-label="Notificações">
        <header className="central-notif-topo">
          <h3>Notificações</h3>
          {mural.dev && <DadosDeTesteDaCentral teste={mural.teste} />}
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
 * O ⚡ Dados de teste na central (Vitor, 10/12/2026: "coloca aqui os dados teste"): só o que aparece nas notificações; nada vai
 * para o banco.
 */
function DadosDeTesteDaCentral({ teste: t }: { teste: ReturnType<typeof useInicio>['teste'] }) {
  const certSimulado = useCertificadoDeTeste();
  const op = useOperador().operador;
  const chamarNaMesa = useNovidade('chamar-na-mesa');
  const duvidas = useDuvidasDeExemplo();
  const temDuvidas = duvidas.recebidas.length > 0;
  return (
    <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline btn-sm central-notif-teste" direita largura={300} titulo="Modo desenvolvedor · nada vai para o banco"
      itens={[
        { rotulo: 'Tudo de exemplo', icone: 'zap', marcado: t.tarefas && t.avisos, onClick: () => { const ligar = !(t.tarefas && t.avisos); t.ligar('tarefas', ligar); t.ligar('avisos', ligar); } },
        'separador',
        { rotulo: 'Cobranças, lembretes e documentos (tarefas de exemplo)', icone: 'checklist', marcado: t.tarefas, onClick: () => t.ligar('tarefas', !t.tarefas) },
        { rotulo: 'Avisos e reuniões de exemplo', icone: 'alert', marcado: t.avisos, onClick: () => t.ligar('avisos', !t.avisos) },
        ...(chamarNaMesa ? [{ rotulo: 'Dúvida da Clara com print', icone: 'mao' as const, marcado: temDuvidas, onClick: () => {
          if (temDuvidas) apagarDuvidasDeExemplo(); else criarDuvidasDeExemplo({ uid: 'eu', nome: op?.nome || 'Você' });
        } }] : []),
        'separador',
        // os avisos (10/12/2026: "os avisos tbm deixa na area de teste"): a janela do Recebido
        { rotulo: 'Popup: aviso pedindo o Recebido', icone: 'alert', onClick: () => abrirPopupDeTeste('confirmar-aviso') },
        // os avisos prontos, cada um com a sua corujinha animada (10/12/2026)
        { rotulo: 'Popup: aviso pronto, celular', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-celular') },
        { rotulo: 'Popup: aviso pronto, redes sociais', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-redes') },
        { rotulo: 'Popup: aviso pronto, tempo do café', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-cafe') },
        { rotulo: 'Popup: aviso pronto, café com até 2 pessoas', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-cafe2') },
        { rotulo: 'Popup: aviso pronto, horário de expediente', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-horario') },
        { rotulo: 'Popup: aviso pronto, atrasos', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-atraso') },
        { rotulo: 'Popup: aviso pronto, banheiro feminino interditado', icone: 'lampada', onClick: () => abrirPopupDeTeste('modelo-banheiro') },
        { rotulo: 'Popup: apresentação do Chama', icone: 'mao', onClick: () => abrirPopupDeTeste('modelo-chama') },
        'separador',
        ...itensDoCertificadoDeTeste(certSimulado),
        'separador',
        { rotulo: 'Apagar os dados de teste', icone: 'x', desabilitado: !t.tarefas && !t.avisos && !temDuvidas && certSimulado == null, onClick: () => { t.ligar('tarefas', false); t.ligar('avisos', false); apagarDuvidasDeExemplo(); simularCertificado(null); } },
      ]} />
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
