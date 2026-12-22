// O aviso na tela e a notificação do computador do que antes não avisava (22/12/2026: "quero que tudo que tenha notificacao caia e
// funcione"): a cobrança da tarefa para quem faz; a resposta e o pedido de mais tempo para quem cobrou; os documentos enviados e os
// contestados; a reunião nova, remarcada ou cancelada; e a pedida, para quem aprova. Uma vez por acontecimento e nunca para quem fez. Os já avisados ficam neste
// navegador, por pessoa; na primeira vez, os que existem ficam como vistos (como no useCorreioDeTarefas). A linha no sino é a do
// Início (useInicioNovo); aqui só o que passa na tela.
import { tarefas } from '@nads/core';
import { useRetorno, type NomeIcone } from '@nads/ui';
import { useEffect } from 'react';
import { useNovidade } from '../../../comum/novidades';
import { useReunioes, useTarefasDelegadas } from '../dados/repo';
import { notificar } from './mesa/alertaDaMesa';
import { useNivelDoInicio } from '../telas/inicio/useReunioesDoInicio';
import { abrirCentralDeNotificacoes, abrirTarefaDaNotificacao } from './mesa/estadoDoPopup';

const d = tarefas.delegadas;
const r = tarefas.reunioes;

export interface EventoDoAviso { id: string; icone: NomeIcone; titulo: string; texto: string; /** a tarefa que o clique abre; sem ela, a central */ tarefa?: string }

const curto = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 100 ? t.slice(0, 100) + '…' : t; };
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** As cobranças, o que voltou delas e os documentos enviados ou contestados que são novidade para a pessoa. */
export function eventosDasTarefas(lista: readonly tarefas.delegadas.TarefaDelegada[], uid: string, agora: Date, comCobranca = true): EventoDoAviso[] {
  if (!uid) return [];
  const iso = agora.toISOString();
  const desde = new Date(agora.getTime() - d.DIAS_DA_COBRANCA * 864e5).toISOString();
  const cobradas = !comCobranca ? [] : d.cobrancasNoSino(lista, uid, iso).filter(c => c.aberta).map(c => ({
    id: c.tarefa.id + '|' + c.nota.em + '|cobranca', icone: 'sino' as const, tarefa: c.tarefa.id,
    titulo: c.nota.por + ' cobrou uma atualização', texto: '"' + curto(c.tarefa.titulo) + '": ' + curto(c.nota.texto),
  }));
  const voltaram = !comCobranca ? [] : d.retornosNoSino(lista, uid, iso).map(c => ({
    id: c.tarefa.id + '|' + c.nota.em + '|' + c.nota.tipo, icone: c.nota.tipo === 'adiamento' ? 'clock' as const : 'checkCircle' as const, tarefa: c.tarefa.id,
    titulo: c.nota.por + (c.nota.tipo === 'adiamento' ? ' pediu mais ' + (c.nota.minutos || 0) + ' minutos' : ' respondeu à sua cobrança'),
    texto: '"' + curto(c.tarefa.titulo) + '": ' + curto(c.nota.texto),
  }));
  // o pedido novo já sai no aviso da tarefa nova (useCorreioDeTarefas)
  const documentos = lista.filter(t => d.emAberto(t) && t.criadaPor.uid !== t.responsavel.uid).flatMap((t): EventoDoAviso[] => {
    const { estado, em } = d.passoDosDocumentos(t);
    if (em < desde) return [];
    const evento = (titulo: string) => [{ id: t.id + '|' + em + '|' + estado, icone: 'clipe' as const, tarefa: t.id, titulo, texto: '"' + curto(t.titulo) + '"' }];
    if (estado === 'enviada' && t.criadaPor.uid === uid) return evento(t.responsavel.nome + ' enviou os documentos');
    if (estado === 'contestada' && t.responsavel.uid === uid) return evento(t.criadaPor.nome + ' contestou os documentos');
    return [];
  });
  return [...cobradas, ...voltaram, ...documentos];
}

const FEZ = { nova: 'marcou uma reunião', remarcada: 'remarcou a reunião', cancelada: 'cancelou a reunião', recusada: 'recusou a reunião', pedida: 'pediu uma reunião' };

/** As reuniões novas, remarcadas e canceladas (e as pedidas, para quem aprova) que são novidade para a pessoa. */
export function eventosDasReunioes(lista: readonly tarefas.reunioes.Reuniao[], eu: { uid: string; nome: string }, agora: Date, aprova = false): EventoDoAviso[] {
  return r.avisosDasReunioes(lista, eu, agora, aprova).map(({ reuniao: x, nota, tipo }) => ({
    id: x.id + '|' + nota.em + '|' + tipo, icone: 'calendar' as const,
    titulo: nota.por + ' ' + (nota.texto.startsWith('Aprovou') ? 'aprovou a reunião' : FEZ[tipo]), texto: '"' + curto(x.titulo) + '" · ' + quando(x.quando) + (tipo === 'pedida' ? '. Espera a sua decisão.' : ''),
  }));
}

function avisados(chave: string): string[] | null {
  try {
    const v = localStorage.getItem(chave);
    if (v == null) return null;
    const lista: unknown = JSON.parse(v);
    return Array.isArray(lista) ? lista.map(String) : [];
  } catch { return []; }
}
function guardar(chave: string, ids: string[]) {
  try { localStorage.setItem(chave, JSON.stringify(ids.slice(-300))); } catch { /* avisa de novo na próxima */ }
}

/** Avisa uma vez cada evento novo; vários de uma vez saem num aviso só, que abre a central. */
export function useAvisarUmaVez(assunto: string, uid: string, carregado: boolean, eventos: readonly EventoDoAviso[], varios: string) {
  const { aviso } = useRetorno();
  const marca = uid && carregado ? uid + ':' + eventos.map(e => e.id).join(',') : '';
  useEffect(() => {
    if (!marca) return;
    const chave = 'nads-' + assunto + '-avisadas:' + uid;
    const ja = avisados(chave);
    if (ja === null) { guardar(chave, eventos.map(e => e.id)); return; }
    const novos = eventos.filter(e => !ja.includes(e.id));
    if (!novos.length) return;
    guardar(chave, [...ja, ...novos.map(e => e.id)]);
    const um = novos.length === 1 ? novos[0] : null;
    const titulo = um ? um.titulo : novos.length + ' ' + varios;
    const texto = um ? um.texto : novos.slice(0, 3).map(e => e.titulo).join(' · ') + '. Veja nas Notificações.';
    aviso({ tom: 'info', icone: um ? um.icone : 'sino', titulo, texto });
    notificar(um ? um.id : assunto, titulo, texto, () => (um?.tarefa ? abrirTarefaDaNotificacao(um.tarefa) : abrirCentralDeNotificacoes()));
  // os ids (e quem está) dizem tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
}

export function useAvisoDasTarefas() {
  const repo = useTarefasDelegadas();
  const comCobranca = useNovidade('cobranca-no-sino');
  const uid = repo.eu()?.uid || '';
  const { carregadas, tarefas: lista } = repo.lista();
  useAvisarUmaVez('cobrancas', uid, carregadas, eventosDasTarefas(lista, uid, new Date(), comCobranca), 'avisos das suas tarefas');
}

export function useAvisoDasReunioes() {
  const eu = useTarefasDelegadas().eu();
  const aprova = r.papelPeloNivel(useNivelDoInicio()) === 'aprova';
  const { carregadas, reunioes } = useReunioes().lista();
  useAvisarUmaVez('reunioes', eu?.uid || '', carregadas, eu ? eventosDasReunioes(reunioes, eu, new Date(), aprova) : [], 'avisos de reuniões');
}
