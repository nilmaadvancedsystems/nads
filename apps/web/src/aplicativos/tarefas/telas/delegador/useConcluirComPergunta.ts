// "Mais algo que eu deva saber?" ao concluir (Vitor, 18/11/2026): a pergunta e a observação para quem criou (o campo em
// perguntaAoConcluir.tsx). Para todos desde 18/11/2026.
import { robos, tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { createElement } from 'react';
import { useTarefasDelegadas } from '../../dados/repo';
import { CampoDaObservacao } from './perguntaAoConcluir';

/**
 * Devolve o concluir com a pergunta: true = concluiu (com ou sem observação); false = a pessoa desistiu (fica como estava).
 * salvar: o que marca a tarefa concluída (cada tela tem o seu jeito de gravar e de avisar).
 */
export function useConcluirComPergunta() {
  const { modal } = useRetorno();
  const repo = useTarefasDelegadas();
  const uid = repo.eu()?.uid || '';
  return async (t: Pick<tarefas.delegadas.TarefaDelegada, 'id' | 'criadaPor'>, salvar: () => Promise<unknown>): Promise<boolean> => {
    // a tarefa que veio do WhatsApp (30/11/2026, "a resposta da tarefa volta ao cliente"): pergunta o que responder; o texto
    // vai como parecer com o prefixo, e o robô manda ao cliente pelo WhatsApp depois de concluída
    if (robos.ehTarefaDoWhatsapp(t.id)) {
      let texto = '';
      const r = await modal<'mandar' | 'sem' | null>({
        icone: 'mensagem', titulo: 'O que responder ao cliente?', texto: 'Vai pelo WhatsApp do robô, com o seu primeiro nome, logo depois de concluir.',
        corpo: createElement(CampoDaObservacao, { onMudar: (v: string) => { texto = v; }, rotulo: 'A resposta ao cliente', exemplo: 'Ex.: Conferimos o INSS de outubro: subiu porque entrou um funcionário novo. Está certo.', maximo: tarefas.delegadas.MAIOR_PARECER - robos.PREFIXO_DA_RESPOSTA_AO_CLIENTE.length }),
        botoes: [{ rotulo: 'Cancelar', valor: null, variante: 'btn-outline' }, { rotulo: 'Concluir sem responder', valor: 'sem', variante: 'btn-outline' }, { rotulo: 'Concluir e mandar', valor: 'mandar', variante: 'btn-primary' }],
      });
      if (!r) return false;
      if (r === 'mandar' && texto.trim()) await repo.comentar(t.id, robos.PREFIXO_DA_RESPOSTA_AO_CLIENTE + texto.trim());
      await salvar();
      return true;
    }
    if (!uid || t.criadaPor.uid === uid) { await salvar(); return true; }
    const quem = t.criadaPor.nome.split(' ')[0];
    const r = await modal<'nao' | 'sim' | null>({
      icone: 'mensagem', titulo: 'Mais algo que ' + quem + ' deva saber?', texto: 'Se tiver, mande uma observação junto com a conclusão.',
      botoes: [{ rotulo: 'Cancelar', valor: null, variante: 'btn-outline' }, { rotulo: 'Não, concluir', valor: 'nao', variante: 'btn-outline' }, { rotulo: 'Sim', valor: 'sim', variante: 'btn-primary' }],
    });
    if (!r) return false;
    if (r === 'sim') {
      let texto = '';
      const ok = await modal<boolean>({
        icone: 'mensagem', titulo: 'O que ' + quem + ' deve saber?', texto: 'Vai para ' + t.criadaPor.nome + ' junto com a conclusão.', corpo: createElement(CampoDaObservacao, { onMudar: (v: string) => { texto = v; } }),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Concluir e enviar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      if (texto.trim()) await repo.comentar(t.id, texto.trim());
    }
    await salvar();
    return true;
  };
}
