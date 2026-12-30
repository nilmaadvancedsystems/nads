// A próxima de cada tarefa recorrente concluída (Vitor, 18/11/2026: "ao criar a tarefa, colocar ela recorrente"): quem criou a
// tarefa, com o Início aberto, cria a próxima (a regra do banco só deixa criar em nome de quem está logado). A próxima leva a
// série (28/12/2026: duas com o mesmo título viravam uma, e a renomeada saía em dobro); as de antes, sem série, são reconhecidas
// pelo título, responsável, clientes e a âncora seguinte (tarefas.delegadas.proximasDasRecorrentes). Uma vez por chave. Para todos desde 18/11/2026.
import { tarefas } from '@nads/core';
import { useEffect } from 'react';
import { useTarefasDelegadas } from '../../dados/repo';

// as já vistas, uma lista só para o aplicativo: a central de notificações monta o Início de novo por cima, e a próxima não sai duas vezes
const feitas = new Set<string>();

/** Cria a próxima no banco: com o id fixo, a segunda aba não cria outra. */
export function criarAProxima(repo: Pick<ReturnType<typeof useTarefasDelegadas>, 'criar'>, r: tarefas.delegadas.Rascunho, id?: string): Promise<string> {
  const semSerie = { ...r, recorrencia: { ...r.recorrencia! } };
  delete semSerie.recorrencia.serie;
  // enquanto a regra do banco no ar não aceitar a série, cria do jeito antigo
  return repo.criar(r, [], id).catch(() => repo.criar(semSerie, [], id));
}

export function useRecorrentes() {
  const repo = useTarefasDelegadas();
  const uid = repo.eu()?.uid || '';
  const { carregadas, tarefas: lista } = repo.lista();
  useEffect(() => {
    if (!carregadas || !uid) return;
    for (const { t, r, chave, id, jaTem } of tarefas.delegadas.proximasDasRecorrentes(lista.filter(x => x.criadaPor.uid === uid))) {
      if (feitas.has(chave)) continue;
      feitas.add(chave);
      if (jaTem) continue;
      criarAProxima(repo, r, id)
        .catch((e: unknown) => { console.warn('[nads] não criei a próxima da recorrente', t.titulo, e instanceof Error ? e.message : e); });
    }
  }, [carregadas, uid, lista, repo]);
}
