// A próxima de cada tarefa recorrente concluída (Vitor, 18/11/2026: "ao criar a tarefa, colocar ela recorrente"): quem criou a
// tarefa, com o Início aberto, cria a próxima (a regra do banco só deixa criar em nome de quem está logado). A próxima leva a
// série (28/12/2026: duas com o mesmo título viravam uma, e a renomeada saía em dobro); as de antes, sem série, são reconhecidas
// pelo título, responsável, clientes e a âncora seguinte. Uma vez por chave. Para todos desde 18/11/2026.
import { tarefas } from '@nads/core';
import { useEffect } from 'react';
import { useTarefasDelegadas } from '../../dados/repo';

// as já vistas, uma lista só para o aplicativo: a central de notificações monta o Início de novo por cima, e a próxima não sai duas vezes
const feitas = new Set<string>();

/** título, quem faz, clientes e âncora: o que identifica a ocorrência sem série */
const chaveSemSerie = (t: tarefas.delegadas.TarefaDelegada, ancora: string) =>
  [t.titulo, t.responsavel.uid, t.clientes.map(c => c.codigo ?? c.nome).sort().join(','), ancora].join('|');

export function useRecorrentes() {
  const repo = useTarefasDelegadas();
  const uid = repo.eu()?.uid || '';
  const { carregadas, tarefas: lista } = repo.lista();
  useEffect(() => {
    if (!carregadas || !uid) return;
    const minhas = lista.filter(t => t.criadaPor.uid === uid);
    const proximas = minhas.flatMap(t => {
      if (t.status !== 'concluida' || !t.recorrencia) return [];
      const r = tarefas.delegadas.rascunhoDaProxima(t);
      return r?.recorrencia ? [{ t, r, recorrencia: r.recorrencia }] : [];
    });
    // as próximas esperadas: a que é exatamente de uma série não vale para outra
    const esperadas = new Set(proximas.map(p => chaveSemSerie(p.t, p.recorrencia.ancora)));
    for (const { t, r, recorrencia: { ancora, serie } } of proximas) {
      const propria = t.recorrencia!.serie;
      const igual = chaveSemSerie(t, ancora);
      const chave = propria ? propria + '|' + ancora : igual;
      if (feitas.has(chave)) continue;
      const jaTem = minhas.some(x => {
        if (x.recorrencia?.ancora !== ancora) return false;
        if (x.recorrencia.serie === serie) return true;
        const dela = chaveSemSerie(x, ancora);
        if (!propria && dela === igual) return true;
        if (x.recorrencia.serie) return false;
        // a de antes: igual, ou a de mesmo título que foi repassada (não é exatamente a de nenhuma outra)
        return dela === igual || (x.titulo === t.titulo && !esperadas.has(dela));
      });
      feitas.add(chave);
      if (jaTem) continue;
      const semSerie = { ...r, recorrencia: { ...r.recorrencia! } };
      delete semSerie.recorrencia.serie;
      repo.criar(r, [])
        // enquanto a regra do banco no ar não aceitar a série, cria do jeito antigo
        .catch(() => repo.criar(semSerie, []))
        .catch((e: unknown) => { console.warn('[nads] não criei a próxima da recorrente', t.titulo, e instanceof Error ? e.message : e); });
    }
  }, [carregadas, uid, lista, repo]);
}
