// O aviso na tela e a notificação do computador do que antes não avisava (22/12/2026: "quero que tudo que tenha notificacao caia e
// funcione"): a cobrança da tarefa para quem faz; a resposta e o pedido de mais tempo para quem cobrou; os documentos enviados e os
// contestados; a reunião nova, remarcada ou cancelada; a pedida, para quem
// aprova; o lembrete do prazo; e o que os outros mudaram nas tarefas da pessoa. Uma vez por acontecimento e nunca para quem fez. Os já avisados ficam neste
// navegador, por pessoa; na primeira vez, os que existem ficam como vistos (como no useCorreioDeTarefas). A linha no sino é a do
// Início (useInicioNovo); aqui só o que passa na tela.
import { tarefas } from '@nads/core';
import { useRetorno, type NomeIcone } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { useNovidade } from '../../../comum/novidades';
import { useReunioes, useTarefasDelegadas } from '../dados/repo';
import { notificar } from './mesa/alertaDaMesa';
import { agoraLocal, useRelogioDosLembretes } from './relogioDosLembretes';
import { useNivelDoInicio } from '../telas/inicio/useReunioesDoInicio';
import { abrirCentralDeNotificacoes, abrirFeedbacks, abrirTarefaDaNotificacao } from './mesa/estadoDoPopup';

const d = tarefas.delegadas;
const r = tarefas.reunioes;

export interface EventoDoAviso { id: string; icone: NomeIcone; titulo: string; texto: string; /** a tarefa que o clique abre; sem ela, a central */ tarefa?: string; /** o clique abre os Feedbacks */ feedback?: boolean }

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
/** Guarda os últimos: os ids vão do mais velho para o mais novo. */
function guardar(chave: string, ids: string[], quantos = 300) {
  try { localStorage.setItem(chave, JSON.stringify(ids.slice(-quantos))); } catch { /* avisa de novo na próxima */ }
}

/** O aviso na tela e a notificação do computador; vários de uma vez saem num só, que abre a central. fica: até a pessoa clicar. */
function anunciar(assunto: string, aviso: ReturnType<typeof useRetorno>['aviso'], novos: readonly EventoDoAviso[], varios: string, fica = true) {
  const um = novos.length === 1 ? novos[0] : null;
  const titulo = um ? um.titulo : novos.length + ' ' + varios;
  const texto = um ? um.texto : novos.slice(0, 3).map(e => e.titulo).join(' · ') + '. Veja nas Notificações.';
  aviso({ tom: 'info', icone: um ? um.icone : 'sino', titulo, texto });
  notificar(um ? um.id : assunto, titulo, texto, () => (um?.tarefa ? abrirTarefaDaNotificacao(um.tarefa) : um?.feedback ? abrirFeedbacks() : abrirCentralDeNotificacoes()), fica);
}
const chaveDo = (assunto: string, uid: string) => 'nads-' + assunto + '-avisadas:' + uid;

/** Avisa uma vez cada evento novo (os eventos vêm do mais novo para o mais velho). */
export function useAvisarUmaVez(assunto: string, uid: string, carregado: boolean, eventos: readonly EventoDoAviso[], varios: string) {
  const { aviso } = useRetorno();
  const marca = uid && carregado ? uid + ':' + eventos.map(e => e.id).join(',') : '';
  useEffect(() => {
    if (!marca) return;
    const chave = chaveDo(assunto, uid);
    const ja = avisados(chave);
    if (ja === null) { guardar(chave, eventos.map(e => e.id).reverse()); return; }
    const novos = eventos.filter(e => !ja.includes(e.id));
    if (!novos.length) return;
    guardar(chave, [...ja, ...novos.map(e => e.id).reverse()]);
    anunciar(assunto, aviso, novos, varios);
  // os ids (e quem está) dizem tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
}

/** Os lembretes do prazo que já tocaram (agora: 'aaaa-mm-ddThh:mm' local); mudou o prazo, é outro lembrete. */
export function eventosDosLembretes(lista: readonly tarefas.delegadas.TarefaDelegada[], uid: string, agora: Date): EventoDoAviso[] {
  const local = agoraLocal(agora);
  const desde = agoraLocal(new Date(agora.getTime() - 7 * 864e5));
  return d.lembretesQueTocaram(lista, uid, local).filter(x => x.em >= desde).map(({ tarefa: t, em }) => ({
    id: t.id + '|lembrete|' + em, icone: 'sino' as const, tarefa: t.id,
    titulo: d.atrasada(t, local.slice(0, 10), local.slice(11)) ? 'Prazo vencido' : 'Prazo chegando',
    texto: '"' + curto(t.titulo) + '" · O prazo é ' + (d.prazoComHora(t) || d.prazoParaTela(t.prazo)) + '.',
  }));
}

type Novidade = ReturnType<typeof d.novidadesDasTarefas>[number];
const idDaNovidade = (n: Novidade) => n.tarefa.id + '|' + n.nota.em + '|' + n.nota.por;

/** As mudanças juntas, um aviso por tarefa: "Clara concluiu "Folha"" e o resto do que ela fez embaixo. */
export function eventosDasAtualizacoes(novidades: readonly Novidade[]): EventoDoAviso[] {
  const porTarefa = new Map<string, Novidade[]>();
  for (const n of novidades) porTarefa.set(n.tarefa.id, [...(porTarefa.get(n.tarefa.id) || []), n]);
  return [...porTarefa.values()].map(ns => {
    const t = ns[0].tarefa, titulo = '"' + curto(t.titulo) + '"';
    const quem = [...new Set(ns.map(n => n.nota.por))];
    const textos = [...new Set(ns.map(n => n.nota.texto))];
    const base = { id: t.id + '|atualizacao', icone: 'checklist' as const, tarefa: t.id };
    if (quem.length > 1) return { ...base, titulo: ns.length + ' atualizações em ' + titulo, texto: 'De ' + quem.join(', ') + '.' };
    const f = tarefas.notificacao.fraseDaAtualizacao(textos, t.pareceres, quem[0]);
    return { ...base, titulo: [quem[0], f.acao, titulo, f.depois].filter(Boolean).join(' '), texto: curto([f.detalhe, ...f.outros].filter(Boolean).join(' · ')) || 'Veja nas Notificações.' };
  });
}

/** Quanto a tarefa precisa ficar quieta antes do aviso, e o máximo que ele espera: o que se faz em sequência sai junto. */
export const ESPERA_DA_ATUALIZACAO = 30_000;
export const MAIOR_ESPERA_DA_ATUALIZACAO = 120_000;

/** Avisa as mudanças das tarefas, juntas; as que ainda esperam não ficam guardadas: se a aba fechar, saem na próxima. */
export function useAvisarAtualizacoes(uid: string, carregado: boolean, novidades: readonly Novidade[]) {
  const { aviso } = useRetorno();
  const desde = useRef(0);
  const marca = uid && carregado ? uid + ':' + novidades.map(idDaNovidade).join(',') : '';
  useEffect(() => {
    if (!marca) return;
    const chave = chaveDo('atualizacoes', uid);
    const naoAvisadas = () => { const ja = new Set(avisados(chave)); return novidades.filter(n => !ja.has(idDaNovidade(n))); };
    if (avisados(chave) === null) { guardar(chave, [...new Set(novidades.map(idDaNovidade))].reverse(), 1000); return; }
    if (!naoAvisadas().length) { desde.current = 0; return; }
    desde.current ||= Date.now();
    const timer = window.setTimeout(() => {
      desde.current = 0;
      const novas = naoAvisadas();
      if (!novas.length) return;
      guardar(chave, [...(avisados(chave) || []), ...[...new Set(novas.map(idDaNovidade))].reverse()], 1000);
      // some sozinha: uma por tarefa, presa na tela até clicar, encheria o canto do computador
      anunciar('atualizacoes', aviso, eventosDasAtualizacoes(novas), 'tarefas atualizadas', false);
    }, Math.max(0, Math.min(ESPERA_DA_ATUALIZACAO, desde.current + MAIOR_ESPERA_DA_ATUALIZACAO - Date.now())));
    return () => window.clearTimeout(timer);
  // os ids (e quem está) dizem tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
}

export function useAvisoDasTarefas() {
  const repo = useTarefasDelegadas();
  const comCobranca = useNovidade('cobranca-no-sino');
  const uid = repo.eu()?.uid || '';
  const { carregadas, tarefas: lista, erro } = repo.lista();
  useAvisarUmaVez('cobrancas', uid, carregadas && !erro, eventosDasTarefas(lista, uid, new Date(), comCobranca), 'avisos das suas tarefas');
}

export function useAvisoDasReunioes() {
  const eu = useTarefasDelegadas().eu();
  const aprova = r.papelPeloNivel(useNivelDoInicio()) === 'aprova';
  const { carregadas, reunioes, erro } = useReunioes().lista();
  useAvisarUmaVez('reunioes', eu?.uid || '', carregadas && !erro, eu ? eventosDasReunioes(reunioes, eu, new Date(), aprova) : [], 'avisos de reuniões');
}

/** O lembrete do prazo na hora em que toca (com o relógio dele) e o que os outros fizeram nas tarefas da pessoa. */
export function useAvisoDosLembretesEAtualizacoes() {
  const repo = useTarefasDelegadas();
  const comLembrete = useNovidade('lembrete-do-prazo');
  const comAtualizacao = useNovidade('atualizacao-da-tarefa');
  const eu = repo.eu();
  const uid = eu?.uid || '';
  const { carregadas, tarefas: lista, erro } = repo.lista();
  useRelogioDosLembretes(lista, comLembrete ? uid : '');
  const agora = new Date();
  // com o banco em erro a lista vem vazia, e desligada a novidade também: nada disso conta como a primeira vez
  const certa = carregadas && !erro;
  useAvisarUmaVez('lembretes', uid, certa && comLembrete, comLembrete ? eventosDosLembretes(lista, uid, agora) : [], 'lembretes de prazo');
  useAvisarAtualizacoes(uid, certa && comAtualizacao, comAtualizacao ? d.novidadesDasTarefas(lista, uid, eu?.nome || '', agora.toISOString()) : []);
}
