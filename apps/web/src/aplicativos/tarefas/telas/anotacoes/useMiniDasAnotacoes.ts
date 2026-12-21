// ViewModel do mini popup do botão das Anotações (21/12/2026, o dono: "voce clica, abre um minipop up pra voce cria uma nova nota
// ou seleciona uma"): a Nova nota, a busca e as notas mexidas por último. Escolher abre a janela grande já na nota. Só existe
// com o popup aberto (as notas só são lidas aí).
import { anotacoes as an } from '@nads/core';
import { useMemo, useState } from 'react';
import { useAnotacoes } from '../../dados/repo';
import { janelaDasAnotacoes } from './estadoDaJanela';

/** quantas notas o mini popup mostra (as outras, pela busca ou na janela) */
export const RECENTES = 8;

export function useMiniDasAnotacoes(fechar: () => void) {
  const repo = useAnotacoes();
  const { carregadas, lista, erro } = repo.paginas();
  const [busca, setBusca] = useState('');
  const achadas = useMemo(() => an.buscarPaginas(lista, busca), [lista, busca]);
  const [marcada, setMarcada] = useState(0);
  // o item 0 é a Nova nota; os outros, as notas na ordem da lista
  const notas = achadas.slice(0, RECENTES);
  const total = notas.length + 1;
  const escolher = (k: number) => {
    fechar();
    if (k <= 0) janelaDasAnotacoes.abrirNova();
    else janelaDasAnotacoes.abrirNa(notas[k - 1].id);
  };
  return {
    carregadas, erro, busca,
    setBusca: (t: string) => { setBusca(t); setMarcada(0); },
    notas: notas.map(p => ({ id: p.id, icone: p.icone || '', nome: an.nomeDaPagina(p), semTitulo: !p.titulo.trim(), atualizadoEm: p.atualizadoEm, tarefas: an.contarTarefas(p.blocos) })),
    mais: Math.max(0, achadas.length - RECENTES),
    marcada: Math.min(marcada, total - 1),
    marcar: setMarcada,
    escolher,
    /** setas, Enter e Esc no campo de busca */
    tecla(t: string) {
      if (t === 'ArrowDown') { setMarcada(m => (Math.min(m, total - 1) + 1) % total); return true; }
      if (t === 'ArrowUp') { setMarcada(m => (Math.min(m, total - 1) + total - 1) % total); return true; }
      if (t === 'Enter') { escolher(Math.min(marcada, total - 1)); return true; }
      if (t === 'Escape') { fechar(); return true; }
      return false;
    },
    /** o "Abrir as anotações" do pé: a janela na última nota vista */
    abrirTudo() { fechar(); janelaDasAnotacoes.abrir(); },
  };
}

export type VmDoMini = ReturnType<typeof useMiniDasAnotacoes>;
