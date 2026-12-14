// A central de notificações em janela (Vitor, 10/12/2026: "coloca isso em uma popup, a central de notificacoes"; a novidade
// 'notificacoes-no-perfil', só no modo dev): a mesma lista das Notificações do Início (os filtros, os comunicados, as reuniões,
// as cobranças e as dúvidas), aberta pelo sino ao lado da foto em qualquer tela. Monta os ViewModels do Início só enquanto aberta.
import { Icone, Interruptor, MenuSuspenso, useJanela } from '@nads/ui';
import { useRef, useSyncExternalStore } from 'react';
import { desligarSom, escolherSom, ouvirSom, SONS, somDesligado, somEscolhido } from '../../casca/mesa/alertaDaMesa';
import { createPortal } from 'react-dom';
import { alternarReinfDeTeste, apagarReinfDeTeste, useReinfDeTesteLigados } from '../../casca/reinfDeTeste';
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
 * O ⚡ Dados de teste na central (Vitor, 10/12/2026: "coloca aqui os dados teste"): só o que aparece nas notificações, um tipo
 * de notificação por item (Vitor, 14/12/2026: "DADOS TESTE DEIXE SOMENTE TUDO RELACIONADO A AQUELA TELA, nao quero dados teste do
 * programa todo"); as janelas (os avisos prontos, o Chama) ficam no ⚡ do Início, onde abrem. Nada vai para o banco.
 */
function DadosDeTesteDaCentral({ teste: t }: { teste: ReturnType<typeof useInicio>['teste'] }) {
  const certSimulado = useCertificadoDeTeste();
  const op = useOperador().operador;
  const chamarNaMesa = useNovidade('chamar-na-mesa');
  const duvidas = useDuvidasDeExemplo();
  const temDuvidas = duvidas.recebidas.length > 0;
  const reinf = useReinfDeTesteLigados();
  const cobrarReinf = useNovidade('cobrar-reinf');
  return (
    <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline btn-sm central-notif-teste" direita largura={300} titulo="Modo desenvolvedor · nada vai para o banco"
      itens={[
        { rotulo: 'Tudo de exemplo', icone: 'zap', marcado: t.tarefas && t.avisos, onClick: () => { const ligar = !(t.tarefas && t.avisos); t.ligar('tarefas', ligar); t.ligar('avisos', ligar); } },
        'separador',
        { rotulo: 'Tarefas: atualizações, cobranças, lembretes e documentos', icone: 'checklist', marcado: t.tarefas, onClick: () => t.ligar('tarefas', !t.tarefas) },
        { rotulo: 'Avisos e reuniões', icone: 'alert', marcado: t.avisos, onClick: () => t.ligar('avisos', !t.avisos) },
        ...(chamarNaMesa ? [{ rotulo: 'Dúvida da Clara com print (Chama)', icone: 'mao' as const, marcado: temDuvidas, onClick: () => {
          if (temDuvidas) apagarDuvidasDeExemplo(); else criarDuvidasDeExemplo({ uid: 'eu', nome: op?.nome || 'Você' });
        } }] : []),
        // a REINF (14/12/2026): o lembrete do sistema, a cobrança do DP e a transmitida
        ...(cobrarReinf ? [
          'separador' as const,
          { rotulo: 'REINF: lembrete, faltam 2 dias', icone: 'sino' as const, marcado: reinf.includes('lembrete'), onClick: () => alternarReinfDeTeste('lembrete') },
          { rotulo: 'REINF: lembrete, último dia', icone: 'sino' as const, marcado: reinf.includes('ultimo-dia'), onClick: () => alternarReinfDeTeste('ultimo-dia') },
          { rotulo: 'REINF: Sávio (DP) cobrando a 40 – MADEIREIRA', icone: 'sino' as const, marcado: reinf.includes('cobrada'), onClick: () => alternarReinfDeTeste('cobrada') },
          { rotulo: 'REINF: Gustavo.S transmitiu (o retorno de quem cobrou)', icone: 'checkCircle' as const, marcado: reinf.includes('transmitida'), onClick: () => alternarReinfDeTeste('transmitida') },
        ] : []),
        'separador',
        ...itensDoCertificadoDeTeste(certSimulado),
        'separador',
        { rotulo: 'Apagar os dados de teste', icone: 'x', desabilitado: !t.tarefas && !t.avisos && !temDuvidas && certSimulado == null && !reinf.length, onClick: () => { t.ligar('tarefas', false); t.ligar('avisos', false); apagarDuvidasDeExemplo(); simularCertificado(null); apagarReinfDeTeste(); } },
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
