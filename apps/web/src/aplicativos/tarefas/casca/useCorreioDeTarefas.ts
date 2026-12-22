// O correio do delegador de tarefas (28/10/2026: "vai aparecer um correio ao lado da engrenagem que vai mostrar que tem uma
// tarefa para ela"): quantas tarefas da pessoa estão em aberto (pendente ou em andamento) e o aviso, uma vez por tarefa,
// quando chega uma nova delegada por outra pessoa. As já avisadas ficam lembradas neste navegador, por pessoa; na primeira
// vez neste navegador, as que já estavam ficam como vistas (sem uma enxurrada de avisos).
import { tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useNovidade } from '../../../comum/novidades';
import { useEffect } from 'react';
import { useTarefasDelegadas } from '../dados/repo';

const d = tarefas.delegadas;
const CHAVE = 'nads-tarefas-delegadas-avisadas:';

/** As já avisadas desta pessoa (null = nunca guardou neste navegador). */
function avisadas(uid: string): string[] | null {
  try {
    const v = localStorage.getItem(CHAVE + uid);
    if (v == null) return null;
    const lista: unknown = JSON.parse(v);
    return Array.isArray(lista) ? lista.map(String) : [];
  } catch { return []; }
}
function guardar(uid: string, ids: string[]) {
  try { localStorage.setItem(CHAVE + uid, JSON.stringify(ids.slice(-300))); } catch { /* avisa de novo na próxima */ }
}

const curto = (s: string) => (s.length > 80 ? s.slice(0, 80) + '…' : s);

/**
 * A notificação do computador (27/11/2026: "não notifica no computador"): a do navegador, com a permissão que o Início já
 * pede. Sem a permissão (ou o navegador não deixando), fica só o aviso na tela.
 */
function notificar(titulo: string, texto: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const n = new Notification(titulo, { body: texto, tag: 'nads-tarefa' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* o navegador não deixou: fica o aviso na tela */ }
}

export function useCorreioDeTarefas() {
  const repo = useTarefasDelegadas();
  const { aviso } = useRetorno();
  const conjuntoMexe = useNovidade('conjunto-mexe');
  const uid = repo.eu()?.uid || '';
  const { carregadas, tarefas: lista, erro } = repo.lista();
  const minhas = uid ? d.daAba(lista, 'minhas', uid) : [];
  // as que outra pessoa delegou para mim (a que eu criei para mim mesmo não precisa de aviso)
  const recebidas = minhas.filter(t => t.criadaPor.uid !== uid);
  // as em que me marcaram só para ver (a tarefa em conjunto; 08/12/2026): o aviso uma vez, com a chave própria
  const marcadas = uid ? lista.filter(t => d.emAberto(t) && d.soVe(t, uid)) : [];
  const chaves = [...recebidas.map(t => t.id), ...marcadas.map(t => 'c:' + t.id)];
  // com o banco em erro a lista vem vazia: não conta como a primeira vez
  const marca = carregadas && !erro && uid ? uid + ':' + chaves.join(',') : '';
  useEffect(() => {
    if (!marca) return;
    const ja = avisadas(uid);
    if (ja === null) { guardar(uid, chaves); return; }
    const vistas = marcadas.filter(t => !ja.includes('c:' + t.id));
    if (vistas.length) {
      const titulo = vistas.length === 1 ? 'Tarefa em conjunto' : vistas.length + ' tarefas em conjunto';
      const texto = vistas.length === 1 ? vistas[0].criadaPor.nome + (conjuntoMexe ? ' incluiu você: "' : ' marcou você para ver: "') + curto(vistas[0].titulo) + '"' : (conjuntoMexe ? 'Incluíram você' : 'Marcaram você para ver') + '. Abra Minhas tarefas, no Início.';
      aviso({ tom: 'info', icone: 'equipe', titulo, texto });
      notificar(titulo, texto);
      guardar(uid, [...ja, ...vistas.map(t => 'c:' + t.id)]);
    }
    const novas = recebidas.filter(t => !ja.includes(t.id));
    if (!novas.length) return;
    const titulo = novas.length === 1 ? 'Tarefa nova para você' : novas.length + ' tarefas novas para você';
    const texto = novas.length === 1
      ? novas[0].criadaPor.nome + ' delegou: "' + curto(novas[0].titulo) + '"'
      : 'De ' + [...new Set(novas.map(t => t.criadaPor.nome))].join(', ') + '. Abra Minhas tarefas, no Início, para ver.';
    aviso({ tom: 'info', icone: 'caixaEntrada', titulo, texto });
    notificar(titulo, texto);
    guardar(uid, [...ja, ...vistas.map(t => 'c:' + t.id), ...novas.map(t => t.id)]);
  // os ids das recebidas (e quem está) dizem tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
  const emAberto = minhas.length;
  return {
    emAberto,
    titulo: 'Minhas tarefas (' + emAberto + ' em aberto)',
  };
}
