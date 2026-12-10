// o ⚡ do modo desenvolvedor no Início, como nas telas das etapas: marcar põe os exemplos na tela; nada vai para o banco
// (13/11/2026: "SEMPRE desenvolver formas de preenchimento de dados ficticios para meu teste"). E a saudação simulada: o turno,
// a segunda-feira, o aniversário e o "Outra frase" ("No ⚡ Dados de teste, uma opção para simular hora, dia e aniversário").
import { FelizNadstal, forcarNeveDaGaveta, MenuSuspenso, useRetorno } from '@nads/ui';
import { useCallback, useState } from 'react';
import type { useInicio } from './useInicio';
import { simularSaudacao, useSaudacaoSimulada } from './saudacaoSimulada';
import { useNovidade } from '../../../../comum/novidades';
import { simularEmailPrincipal } from '../../casca/simulacaoDoEmailPrincipal';
import { abrirPopupDeTeste } from '../../casca/popupsDeTeste';
import { useOperador } from '../../casca/operador';
import { useNaEquipe } from './useNaEquipe';
import { useTesteDaMesaNoInicio } from '../../casca/mesa/useMesaDoTreino';
import { testarAviso } from '../../casca/mesa/alertaDaMesa';
import { apagarDuvidasDeExemplo, criarDuvidasDeExemplo, useDuvidasDeExemplo } from '../../casca/mesa/duvidasDeExemplo';

export function DadosDeTesteDoInicio({ teste: t }: { teste: ReturnType<typeof useInicio>['teste'] }) {
  const s = useSaudacaoSimulada();
  // o "Agir como" (26/11/2026: simular os dois lados do requerer documentos): a equipe de verdade, para o pedido chegar a quem foi
  // escolhido; só com as tarefas de exemplo ligadas
  const op = useOperador().operador;
  const agindo = t.agindo;
  const turno = (x: 'manha' | 'tarde' | 'noite') => () => simularSaudacao({ turno: s.turno === x ? undefined : x, troca: 0 });
  // a tela do Feliz NADStal (Vitor, 01/12/2026: "coloca isso no dados teste"), com o nome curto do "Boa tarde Vitor!"
  const { aviso, toast } = useRetorno();
  const [nadstal, setNadstal] = useState(false);
  // o sexo da pessoa (o "um"/"uma" da carta), do cadastro dela em Usuários: pela conta (o e-mail), nunca pelo nome
  const eu = useNaEquipe(op?.email);
  // o Chamar na mesa (10/12/2026): o teste de duas abas, numa o júnior chama e na outra o supervisor recebe
  const mesa = useTesteDaMesaNoInicio();
  const chamarNaMesa = useNovidade('chamar-na-mesa');
  const duvidasDeExemplo = useDuvidasDeExemplo();
  const temDuvidas = duvidasDeExemplo.recebidas.length > 0;
  const fecharNadstal = useCallback(() => setNadstal(false), []);
  return (
    <>
    {nadstal && <FelizNadstal apelido={op?.nome.split(' ')[0]} sexo={eu?.sexo ?? null} onFechar={fecharNadstal} />}
    <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline" direita largura={280} titulo="Modo desenvolvedor · nada vai para o banco"
      itens={[
        // tudo de uma vez (Vitor, 13/11/2026: "Coloca mais dados de teste, de notificações e tudo")
        { rotulo: 'Tudo de exemplo', icone: 'zap', marcado: t.tarefas && t.avisos, onClick: () => { const ligar = !(t.tarefas && t.avisos); t.ligar('tarefas', ligar); t.ligar('avisos', ligar); } },
        'separador',
        { rotulo: 'Tarefas de exemplo', icone: 'checklist', marcado: t.tarefas, onClick: () => t.ligar('tarefas', !t.tarefas) },
        { rotulo: 'Avisos de exemplo', icone: 'alert', marcado: t.avisos, onClick: () => t.ligar('avisos', !t.avisos) },
        'separador',
        { rotulo: 'Saudação: manhã', icone: 'sun', marcado: s.turno === 'manha', onClick: turno('manha') },
        { rotulo: 'Saudação: tarde', icone: 'sun', marcado: s.turno === 'tarde', onClick: turno('tarde') },
        { rotulo: 'Saudação: noite', icone: 'moon', marcado: s.turno === 'noite', onClick: turno('noite') },
        { rotulo: 'Saudação: segunda-feira', icone: 'calendar', marcado: !!s.segunda, onClick: () => simularSaudacao({ segunda: !s.segunda, sexta: false, feriado: false, troca: 0 }) },
        { rotulo: 'Saudação: sexta-feira', icone: 'calendar', marcado: !!s.sexta, onClick: () => simularSaudacao({ sexta: !s.sexta, segunda: false, feriado: false, troca: 0 }) },
        { rotulo: 'Saudação: semana com feriado', icone: 'calendar', marcado: !!s.feriado, onClick: () => simularSaudacao({ feriado: !s.feriado, segunda: false, sexta: false, troca: 0 }) },
        { rotulo: 'Saudação: mês do aniversário', icone: 'trofeu', marcado: s.aniversario === 'mes', onClick: () => simularSaudacao({ aniversario: s.aniversario === 'mes' ? undefined : 'mes', troca: 0 }) },
        { rotulo: 'Saudação: dia do aniversário', icone: 'trofeu', marcado: s.aniversario === 'dia', onClick: () => simularSaudacao({ aniversario: s.aniversario === 'dia' ? undefined : 'dia', troca: 0 }) },
        { rotulo: 'Saudação: com apelido', icone: 'usuario', marcado: !!s.apelido, onClick: () => simularSaudacao({ apelido: !s.apelido, troca: 0 }) },
        { rotulo: 'Saudação: outra frase', icone: 'repeat', onClick: () => simularSaudacao({ troca: (s.troca || 0) + 1 }) },
        'separador',
        // as janelas que aparecem sozinhas no Início, uma por uma (Vitor, 10/12/2026: "deixa em dados teste todas as popups que
        // aparecem nessa tela de inicio, vamos migrar elas para notificacoes"); exemplos: os botões só fecham
        // os documentos nas Notificações (10/12/2026): liga as Tarefas de exemplo, que trazem o pedido, o envio e a resposta
        { rotulo: 'Notificações: documentos (pedido, envio e resposta)', icone: 'clipe', marcado: t.tarefas, onClick: () => t.ligar('tarefas', true) },
        { rotulo: 'Popup: cobrança de atualização', icone: 'sino', onClick: () => abrirPopupDeTeste('cobranca') },
        { rotulo: 'Popup: confirmar presença na reunião', icone: 'calendar', onClick: () => abrirPopupDeTeste('confirmar-reuniao') },
        { rotulo: 'Popup: aviso pedindo o Recebido', icone: 'alert', onClick: () => abrirPopupDeTeste('confirmar-aviso') },
        { rotulo: 'Popup: certificados vencendo', icone: 'alert', onClick: () => abrirPopupDeTeste('certificados') },
        { rotulo: 'Popup: e-mail pessoal obrigatório', icone: 'envelope', onClick: () => simularEmailPrincipal('so-nome') },
        { rotulo: 'Popup: Feliz NADStal', icone: 'zap', onClick: () => setNadstal(true) },
        // a neve da gaveta (1 em 10 aberturas): força a próxima, para ver sem abrir dez vezes
        { rotulo: 'Ver a neve da gaveta', icone: 'zap', onClick: () => { forcarNeveDaGaveta(); aviso({ tom: 'info', titulo: 'Neve da gaveta', texto: 'Abra o menu ☰ agora: a neve cai nesta abertura.' }); } },
        'separador',
        // o nível nas Notificações: o Sênior pede reunião, o Diretor aprova, os outros ficam com Delegar documentos e Nova tarefa
        { rotulo: 'Nível: Sênior', icone: 'usuario', marcado: s.nivel === 'senior', onClick: () => simularSaudacao({ nivel: s.nivel === 'senior' ? undefined : 'senior' }) },
        { rotulo: 'Nível: Diretor', icone: 'usuario', marcado: s.nivel === 'diretor', onClick: () => simularSaudacao({ nivel: s.nivel === 'diretor' ? undefined : 'diretor' }) },
        { rotulo: 'Nível: Pleno', icone: 'usuario', marcado: s.nivel === 'pleno', onClick: () => simularSaudacao({ nivel: s.nivel === 'pleno' ? undefined : 'pleno' }) },
        // a janela obrigatória do e-mail, como quem entra pelo nome@nilma.local vê ao atualizar (Vitor, 16/11/2026: "dEIXA AQUI,
        // PRA EU COLOCAR A POPUP OBRIGANDO O EMAIL"); simulação: não grava nada nem troca o login
        ...(chamarNaMesa ? [
          'separador' as const,
          { rotulo: 'Chamar na mesa: ouvir o som e ver a notificação', icone: 'sino' as const, onClick: () => void testarAviso().then(r => { if (r !== 'ok') toast(r === 'sem-permissao' ? 'Tocou o som. A notificação está bloqueada no navegador: libere no cadeado da barra de endereço.' : 'Tocou o som. Este navegador não mostra notificações.'); }) },
          // a Clara de exemplo no filtro Dúvidas das Notificações (só nesta aba, nada vai ao banco)
          { rotulo: 'Chamar na mesa: dúvida da Clara com print', icone: 'mao' as const, marcado: temDuvidas, onClick: () => {
            if (temDuvidas) { apagarDuvidasDeExemplo(); return; }
            criarDuvidasDeExemplo({ uid: 'eu', nome: op?.nome || 'Você' });
            toast('Veja em Notificações › Dúvidas (só nesta aba, nada vai ao banco).');
          } },
          { rotulo: 'Chamar na mesa: teste de duas abas', icone: 'mao' as const, marcado: mesa.ligado, onClick: () => mesa.ligar(!mesa.ligado) },
          ...(mesa.ligado ? [
            { rotulo: 'Nesta aba: júnior (chama)', icone: 'usuario' as const, marcado: mesa.lado === 'junior', onClick: () => mesa.mudarLado('junior') },
            { rotulo: 'Nesta aba: supervisor (recebe)', icone: 'usuario' as const, marcado: mesa.lado === 'supervisor', onClick: () => mesa.mudarLado('supervisor') },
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
