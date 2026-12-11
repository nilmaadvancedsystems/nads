// o ⚡ do modo desenvolvedor no Início, como nas telas das etapas: marcar põe os exemplos na tela; nada vai para o banco
// (13/11/2026: "SEMPRE desenvolver formas de preenchimento de dados ficticios para meu teste"). E a saudação simulada: o turno,
// a segunda-feira, o aniversário e o "Outra frase" ("No ⚡ Dados de teste, uma opção para simular hora, dia e aniversário").
import { MenuSuspenso, useRetorno } from '@nads/ui';
import type { useInicio } from './useInicio';
import { simularSaudacao, useSaudacaoSimulada } from './saudacaoSimulada';
import { useNovidade } from '../../../../comum/novidades';
import { abrirPopupDeTeste } from '../../casca/popupsDeTeste';
import { itensDoCertificadoDeTeste, useCertificadoDeTeste } from '../../casca/certificadosDoResponsavel';
import { useOperador } from '../../casca/operador';
import { useTesteDaMesaNoInicio } from '../../casca/mesa/useMesaDoTreino';
import { testarAviso } from '../../casca/mesa/alertaDaMesa';
import { apagarDuvidasDeExemplo, criarDuvidasDeExemplo, useDuvidasDeExemplo } from '../../casca/mesa/duvidasDeExemplo';

export function DadosDeTesteDoInicio({ teste: t }: { teste: ReturnType<typeof useInicio>['teste'] }) {
  const s = useSaudacaoSimulada();
  const certSimulado = useCertificadoDeTeste();
  // o "Agir como" (26/11/2026: simular os dois lados do requerer documentos): a equipe de verdade, para o pedido chegar a quem foi
  // escolhido; só com as tarefas de exemplo ligadas
  const op = useOperador().operador;
  const agindo = t.agindo;
  // sem os testes do Natal (o Feliz NADStal e a neve; Vitor, 10/12/2026: "pode remover os dados teste do natal do nads")
  const { toast } = useRetorno();
  // o Chamar na mesa (10/12/2026): o teste de duas abas, numa o júnior chama e na outra o supervisor recebe
  const mesa = useTesteDaMesaNoInicio();
  const chamarNaMesa = useNovidade('chamar-na-mesa');
  const duvidasDeExemplo = useDuvidasDeExemplo();
  const temDuvidas = duvidasDeExemplo.recebidas.length > 0;
  return (
    <>
    <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline" direita largura={280} titulo="Modo desenvolvedor · nada vai para o banco"
      itens={[
        // tudo de uma vez (Vitor, 13/11/2026: "Coloca mais dados de teste, de notificações e tudo")
        { rotulo: 'Tudo de exemplo', icone: 'zap', marcado: t.tarefas && t.avisos, onClick: () => { const ligar = !(t.tarefas && t.avisos); t.ligar('tarefas', ligar); t.ligar('avisos', ligar); } },
        'separador',
        { rotulo: 'Tarefas de exemplo', icone: 'checklist', marcado: t.tarefas, onClick: () => t.ligar('tarefas', !t.tarefas) },
        { rotulo: 'Avisos e reuniões de exemplo (também nos Meus avisos)', icone: 'alert', marcado: t.avisos, onClick: () => t.ligar('avisos', !t.avisos) },
        'separador',
        // as janelas que aparecem sozinhas no Início, uma por uma (Vitor, 10/12/2026: "deixa em dados teste todas as popups que
        // aparecem nessa tela de inicio, vamos migrar elas para notificacoes"); exemplos: os botões só fecham
        // os documentos nas Notificações (10/12/2026): liga as Tarefas de exemplo, que trazem o pedido, o envio e a resposta
        { rotulo: 'Notificações: documentos (pedido, envio e resposta)', icone: 'clipe', marcado: t.tarefas, onClick: () => t.ligar('tarefas', true) },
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
        // o comunicado fixado na tela inicial (10/12/2026): liga os avisos de exemplo, que trazem um fixado no Painel
        { rotulo: 'Comunicado fixado na tela inicial', icone: 'alfinete', marcado: t.avisos, onClick: () => t.ligar('avisos', !t.avisos) },
        { rotulo: 'Popup: lembrete da foto de perfil', icone: 'camera', onClick: () => abrirPopupDeTeste('foto') },
        'separador',
        // o certificado em cada marco (10/12/2026): as notificações e a janela juntas
        ...itensDoCertificadoDeTeste(certSimulado),
        'separador',
        ...(chamarNaMesa ? [
          'separador' as const,
          { rotulo: 'Chama: ouvir o som e ver a notificação', icone: 'sino' as const, onClick: () => void testarAviso().then(r => { if (r !== 'ok') toast(r === 'sem-permissao' ? 'Tocou o som. A notificação está bloqueada no navegador: libere no cadeado da barra de endereço.' : 'Tocou o som. Este navegador não mostra notificações.'); }) },
          // a Clara de exemplo no filtro Dúvidas das Notificações (só nesta aba, nada vai ao banco)
          { rotulo: 'Chama: dúvida da Clara com print', icone: 'mao' as const, marcado: temDuvidas, onClick: () => {
            if (temDuvidas) { apagarDuvidasDeExemplo(); return; }
            criarDuvidasDeExemplo({ uid: 'eu', nome: op?.nome || 'Você' });
            toast('Veja em Notificações › Dúvidas (só nesta aba, nada vai ao banco).');
          } },
          { rotulo: 'Chama: teste de duas abas', icone: 'mao' as const, marcado: mesa.ligado, onClick: () => mesa.ligar(!mesa.ligado) },
          ...(mesa.ligado ? [
            { rotulo: 'Nesta aba: quem chama', icone: 'usuario' as const, marcado: mesa.lado === 'junior', onClick: () => mesa.mudarLado('junior') },
            { rotulo: 'Nesta aba: quem atende', icone: 'usuario' as const, marcado: mesa.lado === 'supervisor', onClick: () => mesa.mudarLado('supervisor') },
            { rotulo: 'Apagar as chamadas de teste', icone: 'x' as const, onClick: mesa.limpar },
          ] : []),
        ] : []),
        ...(t.tarefas ? [
          'separador' as const,
          { rotulo: 'Agir como: eu' + (op ? ' (' + op.nome + ')' : ''), icone: 'usuario' as const, marcado: !agindo, onClick: () => t.agirComo(null) },
          ...t.equipe.filter(p => p.nome !== op?.nome).map(p => ({
            rotulo: 'Agir como: ' + p.nome, icone: 'usuario' as const, marcado: agindo?.uid === p.uid, onClick: () => t.agirComo(p),
          })),
        ] : []),
        'separador',
        { rotulo: 'Apagar os dados de teste', icone: 'x', desabilitado: !t.tarefas && !t.avisos && !Object.keys(s).length, onClick: () => { t.ligar('tarefas', false); t.ligar('avisos', false); simularSaudacao(null); } },
      ]} />
    </>
  );
}
