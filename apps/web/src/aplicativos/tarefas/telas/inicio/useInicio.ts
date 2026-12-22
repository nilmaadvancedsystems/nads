// ViewModel do Início da Tarefas: o mural de avisos (o admin e o diretor escrevem, fixam e apagam; todos leem).
import { tarefas as t, usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { useAvisos, useTarefasDelegadas, useTesteDoInicio } from '../../dados/repo';
import { useOperador, type Operador } from '../../casca/operador';
import { useMuralLido } from '../../casca/useMuralNovo';

/** vendoOMural: só a tela que mostra o mural passa true; o sino, a central e o popup da foto só leem a lista. */
export function useInicio(vendoOMural = false) {
  const op = useOperador().operador as Operador;
  const meuUid = useTarefasDelegadas().eu()?.uid || '';
  const { toast, aviso, modal } = useRetorno();
  const repo = useAvisos();
  const [dev] = useModoDesenvolvedor();
  const teste = useTesteDoInicio();
  const [texto, setTexto] = useState('');
  const [publicando, setPublicando] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  const agora = new Date();
  const escreve = op.admin || usuarios.nivelDeDiretor(op.nivel);
  const mural = repo.lista();
  // abriu o Início: os avisos do mural ficam lidos (o número da gaveta some; 06/11/2026)
  useMuralLido(vendoOMural && mural.carregados ? mural.avisos.map(x => x.id) : null);


  return {
    nome: op.nome.split(/[ .]/)[0],
    /** o ⚡ do modo desenvolvedor: tarefas e avisos fictícios, só nesta sessão */
    dev,
    teste,
    // o mural
    carregandoAvisos: !mural.carregados,
    // só os avisos para a pessoa (13/11/2026: o aviso para um setor ou para algumas pessoas); quem escreve no mural vê todos
    avisos: t.ordenarAvisos(mural.avisos.filter(x => escreve || t.avisoParaMim(x, { uid: meuUid, departamento: op.departamento }))).map(x => ({ ...x, quando: t.quandoFoi(x.em, agora), quandoCompleto: new Date(x.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) })),
    escreve,
    novoAberto, abrirNovo: () => setNovoAberto(true), fecharNovo: () => setNovoAberto(false),
    texto, setTexto,
    faltam: t.MAIOR_AVISO - t.limparAviso(texto).length,
    podePublicar: !publicando && !t.problemaDoAviso(texto),
    publicando,
    async publicar() {
      const problema = t.problemaDoAviso(texto);
      if (problema) { aviso({ tom: 'erro', titulo: problema }); return; }
      setPublicando(true);
      try { await repo.publicar(texto, op.nome); setTexto(''); setNovoAberto(false); toast('Aviso publicado.'); }
      catch (e) { aviso({ tom: 'erro', titulo: 'O aviso não foi publicado', texto: e instanceof Error ? e.message : String(e) }); }
      finally { setPublicando(false); }
    },
    async fixar(id: string, fixado: boolean) {
      try { await repo.fixar(id, fixado); toast(fixado ? 'Aviso fixado no alto.' : 'Aviso solto.'); }
      catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para mudar o aviso', texto: e instanceof Error ? e.message : String(e) }); }
    },
    async apagar(id: string) {
      const ok = await modal({ icone: 'alert', titulo: 'Excluir o aviso?', texto: 'Ele sai do mural de todo o escritório.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      try { await repo.apagar(id); toast('Aviso excluído.'); }
      catch (e) { aviso({ tom: 'erro', titulo: 'O aviso não foi excluído', texto: e instanceof Error ? e.message : String(e) }); }
    },
  };
}
