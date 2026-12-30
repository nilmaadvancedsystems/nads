// ViewModel do Início novo (Vitor, 13/11/2026: "Quero fazer o tarefas nesse estilo… só quero o posicionamento das coisas e
// tudo com a UI do nads"; a novidade 'inicio-novo', aprovada para todos em 13/11/2026). As abas no alto ("O menu lateral é superior"):
// Painel, Minhas tarefas, Documentos e Notificações. O Painel tem os cartões do print: o calendário do mês (prazos e reuniões),
// as próximas tarefas, as delegadas por mim e as próximas reuniões. As Notificações são a
// comunicação da equipe ("Reuniões, avisos vai ficar fixado nessa pagina, links de estudos da legislação… sem chats"). A tarefa
// abre numa janela só, por cima de qualquer aba. As regras são do core (tarefas.agenda, tarefas.delegadas, o mural).
import { tarefas, usuarios } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAcesso, useAvisos, useTarefasDelegadas, useTesteDoInicio } from '../../dados/repo';
import { encolherAnexo } from '../../dados/encolherAnexo';
import type { ArquivoParaAnexar } from '../../dados/tarefasDelegadas';
import { useOperador, type Operador } from '../../casca/operador';
import { useToqueDoLembrete } from '../../casca/relogioDosLembretes';
import { useAgoraDoExpediente } from '../delegador/useAgoraDoExpediente';
import { abaDaUrl, ABAS_DO_INICIO, type AbaDoInicio } from './abasDoInicio';
import { useNivelDoInicio, useReunioesDoInicio } from './useReunioesDoInicio';
import { useRecorrentes } from './useRecorrentes';
import { useConcluirComPergunta } from '../delegador/useConcluirComPergunta';
import { useNovidade } from '../../../../comum/novidades';
import { empresaDoCertificado, fraseDoCertificado, marcoDoCertificado, useCertificadosDoResponsavel } from '../../casca/certificadosDoResponsavel';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { ALVO_RASCUNHO, useRascunhosDaTarefa } from '../delegador/rascunhosDaTarefa';

const d = tarefas.delegadas;
const ag = tarefas.agenda;
const fe = tarefas.feriados;

/** Uma pessoa com a foto (a do Entregas) ou as iniciais. */
export interface PessoaComFoto { uid: string; nome: string; foto: string | null; iniciais: string }

/**
 * as pílulas da busca (o print: "Add filters"), de cada aba (Vitor, 13/11/2026: "Se eu to na tela de documento, os filtros vão
 * ser só de documento"; "Da mesma forma para tarefas"): no Painel, as gerais; nas Tarefas, as de tarefa; nos Documentos, as de
 * documento; nas Notificações, as dos comunicados. Nas Tarefas e nos Documentos também o Cliente ("em ambos coloca um filtro
 * de cliente")
 */
/** o card da reunião que mudou nas últimas 24 h (24/11/2026); '' = o card de sempre */
type Mudanca = '' | 'cancelada' | 'remarcada' | 'finalizada';
type IdDoFiltro = 'atrasadas' | 'hoje' | 'urgentes' | 'delegadas' | 'documentos' | 'recebidos' | 'enviados' | 'pendentes' | 'concluidos' | 'avisos' | 'reunioes' | 'estudos' | 'fixados';
type Filtro = { id: IdDoFiltro; rotulo: string; icone: 'alert' | 'clock' | 'zap' | 'aviao' | 'clipe' | 'caixaEntrada' | 'checkCircle' | 'calendar' | 'lampada' | 'mapaPin' | 'alfinete' };
const DE_TAREFA: Filtro[] = [
  { id: 'atrasadas', rotulo: 'Atrasadas', icone: 'alert' },
  { id: 'hoje', rotulo: 'Para hoje', icone: 'clock' },
  { id: 'urgentes', rotulo: 'Urgentes', icone: 'zap' },
  { id: 'delegadas', rotulo: 'Delegadas por mim', icone: 'aviao' },
];
export const FILTROS_POR_ABA: Record<AbaDoInicio, Filtro[]> = {
  painel: [...DE_TAREFA, { id: 'documentos', rotulo: 'Documentos', icone: 'clipe' }],
  tarefas: DE_TAREFA,
  documentos: [
    { id: 'recebidos', rotulo: 'Recebidos', icone: 'caixaEntrada' },
    { id: 'enviados', rotulo: 'Enviados', icone: 'aviao' },
    { id: 'pendentes', rotulo: 'Pendentes', icone: 'clock' },
    { id: 'concluidos', rotulo: 'Concluídos', icone: 'checkCircle' },
  ],
  notificacoes: [
    { id: 'avisos', rotulo: 'Avisos', icone: 'alert' },
    { id: 'reunioes', rotulo: 'Reuniões', icone: 'calendar' },
    { id: 'estudos', rotulo: 'Estudos', icone: 'lampada' },
    { id: 'fixados', rotulo: 'Fixados', icone: 'alfinete' },
  ],
};
const PLACEHOLDER: Record<AbaDoInicio, string> = { painel: 'Buscar nas tarefas', tarefas: 'Buscar nas tarefas', documentos: 'Buscar nos documentos', notificacoes: 'Buscar nas notificações' };
/** o verbo da leva que é só checklist: "marcou 3 itens de", "desmarcou um item de", "comentou 2 itens de" */
function acaoDoChecklist(l: readonly { marcado: boolean | null }[]): string {
  const n = (x: number, um: string) => (x === 1 ? um + ' um item de' : um + ' ' + x + ' itens de');
  const marcou = l.filter(i => i.marcado).length, desmarcou = l.filter(i => i.marcado === false).length;
  return marcou ? n(marcou, 'marcou') : desmarcou ? n(desmarcou, 'desmarcou') : n(l.length, 'comentou');
}
/** as cobranças da mesma tarefa numa linha só (a mais nova fica; a lista já vem da mais nova para a mais velha) */
function juntarCobrancas<T extends { tarefa: string; icone: string; acao: string; linha2?: string; vezes: number }>(l: readonly T[]): T[] {
  const fora: T[] = [];
  for (const c of l) {
    const ja = c.icone === 'sino' ? fora.find(x => x.tarefa === c.tarefa && x.icone === 'sino') : undefined;
    if (!ja) fora.push({ ...c });
    else { ja.vezes++; ja.acao = 'cobrou de novo'; }
  }
  return fora.map(c => (c.vezes > 1 ? { ...c, linha2: 'Cobrou ' + c.vezes + ' vezes' + (c.linha2 ? ' · ' + c.linha2 : '') } : c));
}
const nomeDoCliente = (c: tarefas.delegadas.ClienteVinculado) => (c.codigo != null ? c.codigo + ' · ' : '') + c.nome;
/** a data e a hora da cobrança: "16/11/2026, 10:30" */
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** os dias do calendário mais os dias de reunião (cada reunião conta um) */
function somarDias(dias: Record<number, number>, mais: number[]): Record<number, number> {
  const r = { ...dias };
  for (const d of mais) r[d] = (r[d] || 0) + 1;
  return r;
}


export function useInicioNovo() {
  const op = useOperador().operador as Operador;
  // as reuniões das Notificações (o Sênior pede, o Diretor e o Dono decidem): também no Painel e no calendário
  const reunioes = useReunioesDoInicio();
  // a confirmação de presença só quando quem marcou pediu: em teste no modo desenvolvedor (18/11/2026)
  const [devPresenca] = useModoDesenvolvedor();
  const { toast, aviso } = useRetorno();
  const [params, setParams] = useSearchParams();
  const aba = abaDaUrl(params.get('aba'));
  const mudarAba = (a: AbaDoInicio) => setParams(p => { const n = new URLSearchParams(p); n.set('aba', a); return n; }, { replace: true });

  const repo = useTarefasDelegadas();
  // as tarefas recorrentes concluídas ganham a próxima (18/11/2026)
  useRecorrentes();
  const acesso = useAcesso();
  const docs = acesso.equipe().docs;
  const comFoto = (p: tarefas.delegadas.Pessoa): PessoaComFoto => ({ uid: p.uid, nome: p.nome, foto: String(docs[p.uid]?.fotoPerfil || '') || null, iniciais: usuarios.iniciais(p.nome) });
  const eu = repo.eu();
  const uid = eu?.uid || '';
  const rascunhos = useRascunhosDaTarefa(uid);
  const meuNome = eu?.nome || op.nome;
  const { carregadas, tarefas: todas } = repo.lista();
  const hoje = d.hojeIso();
  const agora = new Date().toTimeString().slice(0, 5);
  const relogio = useAgoraDoExpediente();
  const minhas = d.ordenar(d.daAba(todas, 'minhas', uid), hoje, agora);
  const delegadas = d.ordenar(d.daAba(todas, 'delegadas', uid), hoje, agora);
  const abertas = [...minhas, ...delegadas];

  // a busca do alto, uma só na tela (13/11/2026: "tem duas buscas na mesma tela… deixe uma só"), com as pílulas de cada aba e o
  // cliente; no Painel acha em todas as tarefas da pessoa; nas outras abas, filtra a própria lista
  const [busca, setBusca] = useState('');
  const [filtrosPorAba, setFiltrosPorAba] = useState<Partial<Record<AbaDoInicio, IdDoFiltro[]>>>({});
  const [clientePorAba, setClientePorAba] = useState<Partial<Record<AbaDoInicio, string>>>({});
  const filtros = filtrosPorAba[aba] || [];
  const cliente = clientePorAba[aba] || '';
  const passa = (t: tarefas.delegadas.TarefaDelegada) => (!cliente || t.clientes.some(c => nomeDoCliente(c) === cliente)) && filtros.every(f =>
    f === 'atrasadas' ? d.atrasada(t, hoje, agora) : f === 'hoje' ? t.prazo === hoje && d.emAberto(t) : f === 'urgentes' ? t.prioridade === 'urgente'
      : f === 'delegadas' ? t.criadaPor.uid === uid && t.responsavel.uid !== uid : f === 'documentos' ? d.pedeDocumentos(t)
        : f === 'recebidos' ? t.responsavel.uid === uid : f === 'enviados' ? t.criadaPor.uid === uid && t.responsavel.uid !== uid
          : f === 'pendentes' ? d.emAberto(t) : f === 'concluidos' ? !d.emAberto(t) : true);
  const buscando = !!busca.trim() || filtros.length > 0 || !!cliente;
  const achados = aba === 'painel' && buscando ? d.ordenar(d.buscar(todas.filter(passa), busca), hoje, agora).slice(0, 8) : [];
  const clientesDaAba = [...new Set((aba === 'documentos' ? todas.filter(d.pedeDocumentos) : todas).flatMap(t => t.clientes.map(nomeDoCliente)))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

  // a tarefa aberta (o id, 'nova' ou 'documentos'), por cima de qualquer aba
  const [aberta, setAberta] = useState<string | null>(null);

  // as Notificações: os comunicados da equipe (o mural), os fixados em cima
  const avisos = useAvisos();
  const mural = avisos.lista();
  const agoraIso = new Date();
  // nas Notificações, a busca e as pílulas filtram os comunicados
  const q = busca.trim().toLowerCase();
  const passaComunicado = (a: tarefas.AvisoDoEscritorio) => aba !== 'notificacoes' || ((!q || ((a.titulo || '') + ' ' + a.texto + ' ' + a.por).toLowerCase().includes(q)) && filtros.every(f =>
    f === 'avisos' ? !a.tipo || a.tipo === 'aviso' || a.tipo === 'geral' : f === 'reunioes' ? a.tipo === 'reuniao' : f === 'estudos' ? a.tipo === 'estudo' : f === 'fixados' ? !!a.fixado : true));
  // só os avisos para a pessoa (todos, o setor dela ou ela escolhida; o Diretor, o Dono e o admin veem todos)
  const veTodos = op.admin || reunioes.papel === 'aprova';
  const equipeComSetor = acesso.equipe().lista.filter(u => u.ativo).map(u => ({ uid: u.uid, nome: u.nome, departamento: u.departamento }));
  // os avisos que o admin publicou, numa janela (Vitor, 10/12/2026: "o adm ve os avisos que fez, tbm em uma popup"): quem já
  // marcou o Recebido e quem falta; com os Avisos de exemplo do ⚡, os da Nilma de exemplo contam como dele
  const avisosDeTeste = useTesteDoInicio().avisos;
  // a tela Avisos (10/12/2026: "faz uma tela que eu consigo acessar avisos ja colocados e que eu consiga criar um novo"): quem vê
  // todos (o admin, o Diretor) vê todos; os outros, os que publicaram
  const meusAvisos = tarefas.ordenarAvisos(mural.avisos.filter(a => a.tipo !== 'reuniao' && (veTodos || a.porUid === uid || (avisosDeTeste && a.porUid === 'exemplo-1'))))
    .map(a => ({
      id: a.id, titulo: a.titulo || a.texto.split('\n')[0].slice(0, 80), quandoFoi: tarefas.quandoFoi(a.em, agoraIso), por: a.porUid === uid ? 'Você' : a.por, texto: a.texto, fixado: !!a.fixado,
      destino: tarefas.rotuloDoDestino(a.para, usuarios.DEPARTAMENTOS) + (a.ate ? (tarefas.avisoValeEm(a, hoje) ? ' · fica até ' : ' · ficou até ') + a.ate.slice(8, 10) + '/' + a.ate.slice(5, 7) : ''), pedeRecebido: !!a.pedeConfirmacao,
      recebidos: (a.recebidos || []).map(r => r.nome), faltam: tarefas.faltaReceber(a, equipeComSetor).map(p => p.nome),
    }));
  // passou do "fica até", o aviso sai das notificações e do Painel (quem escreveu ainda o vê na tela Avisos)
  const paraMim = (a: tarefas.AvisoDoEscritorio) => tarefas.avisoValeEm(a, hoje) && (veTodos || tarefas.avisoParaMim(a, { uid, departamento: op.departamento }));
  // o aviso pronto é da direção: sem o nome de quem publicou, só a data e a hora (Vitor, 11/12/2026)
  const semNome = useNovidade('aviso-sem-nome');
  const comunicados = tarefas.ordenarAvisos(mural.avisos.filter(paraMim).filter(passaComunicado)).map(a => ({
    ...a,
    tipoRotulo: tarefas.rotuloDoTipoDoAviso(a),
    tituloNaLista: a.titulo || a.texto.split('\n')[0].slice(0, 80),
    por: semNome && a.modelo ? '' : a.por,
    quandoFoi: semNome && a.modelo ? tarefas.dataEHora(a.em) : tarefas.quandoFoi(a.em, agoraIso),
    reuniao: a.quando ? new Date(a.quando).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '',
    // o Recebido: a pessoa ainda precisa marcar? quem escreveu (e o Diretor) vê quem marcou e quem falta
    // no modo desenvolvedor, todo aviso pede o Recebido (Vitor, 18/11/2026: "todos vao ter confirmacao")
    precisaReceber: (devPresenca ? a.tipo !== 'reuniao' : !!a.pedeConfirmacao) && a.porUid !== uid && !tarefas.recebeu(a, uid) && tarefas.avisoParaMim(a, { uid, departamento: op.departamento }),
    jaRecebi: tarefas.recebeu(a, uid),
    acompanha: !!a.pedeConfirmacao && (a.porUid === uid || veTodos),
    faltaReceber: tarefas.faltaReceber(a, equipeComSetor).map(p => p.nome),
    destino: tarefas.rotuloDoDestino(a.para, usuarios.DEPARTAMENTOS),
  }));
  // o calendário: o mês mostrado e o dia escolhido (filtra as próximas tarefas)
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [dia, setDia] = useState<string | null>(null);
  const doDia = dia ? abertas.filter(t => t.prazo === dia) : minhas;
  const horaDe = (q: string) => (q.length >= 16 ? q.slice(11, 16) : '');
  // publicado para todos (18/11/2026: "pode publicar essa parte do inicio")
  const reunioesDoDia = !dia ? [] : [
    ...reunioes.proximas.filter(x => x.quando.startsWith(dia)).map(x => ({ id: x.id, titulo: x.titulo, hora: horaDe(x.quando), duracao: x.duracaoTexto, quando: x.quando })),
    ...comunicados.filter(c => c.tipo === 'reuniao' && (c.quando || '').startsWith(dia)).map(c => ({ id: c.id, titulo: c.tituloNaLista, hora: horaDe(c.quando || ''), duracao: '', quando: c.quando || '' })),
  ].sort((a, b) => a.quando.localeCompare(b.quando));

  // a pergunta "Mais algo que eu deva saber?" (18/11/2026)
  const concluirComPergunta = useConcluirComPergunta();
  const concluir = (t: tarefas.delegadas.TarefaDelegada) => {
    // concluir pelo círculo só quando a tarefa deixa: os documentos (o envio e o requerer) e as que não deixam abrem a janela
    if (d.pedeDocumentos(t) || !d.acoesDaTarefa(t, relogio).some(a => a.id === 'concluir')) { setAberta(t.id); return; }
    concluirComPergunta(t, () => repo.salvar(t.id, { status: 'concluida' })).then(ok => { if (ok) toast('Tarefa concluída.'); })
      .catch((e: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para concluir', texto: e instanceof Error ? e.message : String(e) }));
  };

  const [comunicado, setComunicado] = useState<string | null>(null);
  const agoraLocal = d.hojeIso() + 'T' + agora;

  // as cobranças que a pessoa recebeu, nas Notificações, e quem cobrou no Cobrada (a novidade 'cobranca-notificada'; 16/11/2026:
  // "faça aparecer em notificações que houve uma cobrança"); a busca vale para elas e qualquer pílula as esconde
  const cobrancaNotificada = useNovidade('cobranca-notificada');
  // no sino para todos desde 22/12/2026 (a 'cobranca-no-sino'), só as dos últimos 7 dias; a janela grande segue em teste
  const cobrancaNoSino = useNovidade('cobranca-no-sino');
  const recebidas = cobrancaNoSino ? d.cobrancasNoSino(todas, uid, agoraIso.toISOString()) : [];
  // e, para quem cobrou, o que voltou: o mais tempo pedido (com a justificativa) e a resposta (16/11/2026: "para quem cobrou
  // aparece que o usuario pediu + 5 +10 minutos")
  const retornos = cobrancaNoSino ? d.retornosNoSino(todas, uid, agoraIso.toISOString()) : [];
  // e o ok de quem cobrou na resposta (a novidade 'ok-na-resposta'; 24/11/2026: "que ela fique informada disso")
  const oks = useNovidade('ok-na-resposta') ? d.oksRecebidos(todas, uid) : [];
  const primeiro = (nome: string) => (nome || '').trim().split(/\s+/)[0] || 'Alguém';
  // as notificações ditas com clareza (a novidade 'notificacoes-claras', só no dev; Vitor, 14/12/2026: "Clara iniciou ATUALIZACAO
  // NADS"): o verbo de verdade, a 2ª linha com o detalhe útil (o parecer, a empresa, o prazo) e as repetidas juntas
  const claras = useNovidade('notificacoes-claras');
  /** a empresa e o prazo da tarefa, para a 2ª linha quando não há outro detalhe: "40 · MADEIREIRA MIRANDA +1 · prazo amanhã" */
  const ondeEQuando = (t: tarefas.delegadas.TarefaDelegada) => [
    t.clientes.length ? nomeDoCliente(t.clientes[0]) + (t.clientes.length > 1 ? ' +' + (t.clientes.length - 1) : '') : '',
    t.prazo ? 'prazo ' + (ag.prazoCurto(t.prazo, hoje) || d.prazoParaTela(t.prazo)) : '',
  ].filter(Boolean).join(' · ');
  const acaoClara = (c: { nota: { tipo?: string }; icone: string }) =>
    c.icone === 'sino' ? 'cobrou atualização em'
    : c.icone === 'check' ? 'deu ok na sua resposta em'
    : c.nota.tipo === 'adiamento' ? 'pediu mais ' + ((c.nota as { minutos?: number }).minutos || 0) + ' minutos em'
    : 'respondeu à sua cobrança em';
  const frasesCurtas = (c: { nota: { por: string; tipo?: string }; icone: string }) =>
    c.icone === 'sino' ? primeiro(c.nota.por) + ' cobrou atualização'
    : c.icone === 'check' ? primeiro(c.nota.por) + ' deu ok na sua resposta'
    : c.nota.tipo === 'adiamento' ? primeiro(c.nota.por) + ' pediu mais tempo'
    : primeiro(c.nota.por) + ' respondeu à cobrança';
  const cobrancasTodas = [
    ...recebidas.map(c => ({ tarefa: c.tarefa, nota: c.nota, pessoa: c.tarefa.criadaPor, aberta: c.aberta, icone: 'sino' as const, texto: c.nota.por + ' cobrou atualização da tarefa ' + c.tarefa.titulo })),
    ...retornos.map(c => ({
      tarefa: c.tarefa, nota: c.nota, pessoa: c.tarefa.responsavel, aberta: false, icone: c.nota.tipo === 'adiamento' ? 'clock' as const : 'checkCircle' as const,
      texto: c.nota.tipo === 'adiamento' ? c.nota.por + ' pediu mais ' + (c.nota.minutos || 0) + ' minutos na tarefa ' + c.tarefa.titulo + ': ' + c.nota.texto
        : c.nota.por + ' respondeu à cobrança da tarefa ' + c.tarefa.titulo + ': ' + c.nota.texto,
    })),
    ...oks.map(c => ({ tarefa: c.tarefa, nota: c.nota, pessoa: c.tarefa.criadaPor, aberta: false, icone: 'check' as const, texto: c.nota.por + ' viu a sua resposta na tarefa ' + c.tarefa.titulo + ' e deu ok' })),
  ].sort((a, b) => b.nota.em.localeCompare(a.nota.em))
    .filter(c => aba !== 'notificacoes' || (!filtros.length && (!q || (c.texto + ' ' + c.nota.por).toLowerCase().includes(q))))
    .map(c => ({
      id: c.tarefa.id + '|' + c.nota.em + '|' + (c.nota.tipo || ''), tarefa: c.tarefa.id, aberta: c.aberta, icone: c.icone, texto: c.texto,
      // a frase do sistema resumida (Vitor, 10/12/2026: "Clara respondeu a cobranca... Pronto. Nao precisa ter 1000 caracteres"):
      // só o primeiro nome e o que fez; a tarefa e a resposta ficam no texto inteiro, ao abrir
      curto: claras ? primeiro(c.nota.por) + ' ' + acaoClara(c) + ' ' + c.tarefa.titulo : frasesCurtas(c),
      // as partes da frase, para a caixa de entrada da central (10/12/2026: "tenta seguir essa logica de inbox"):
      // **Clara** respondeu à cobrança em **Tarefa**, e o que ela escreveu embaixo
      autor: c.nota.por, acao: claras ? acaoClara(c) : frasesCurtas(c).replace(/^\S+\s/, '') + ' em', objeto: c.tarefa.titulo,
      trecho: claras && c.icone === 'sino' ? String((c.nota as { texto?: string }).texto || '').trim() || (c.aberta ? 'Responda como está a tarefa.' : 'Você já respondeu.')
        : c.icone === 'sino' || c.icone === 'check' ? '' : String((c.nota as { texto?: string }).texto || ''),
      /** a 2ª linha do popup (só com as claras): o que escreveram, ou a empresa e o prazo */
      linha2: claras ? (c.icone === 'check' ? '' : String((c.nota as { texto?: string }).texto || '').trim()) || (c.icone === 'sino' && c.aberta ? 'Responda como está a tarefa' : ondeEQuando(c.tarefa)) : undefined,
      /** quantas vezes cobraram a mesma tarefa (as claras juntam numa linha só) */
      vezes: 1,
      quando: dataHora(c.nota.em), quandoFoi: tarefas.quandoFoi(c.nota.em, agoraIso),
      // a foto de quem cobrou ou respondeu (pelo uid da tarefa) e a hora, para a central de notificações (10/12/2026)
      em: c.nota.em, pessoa: comFoto(c.pessoa),
      // todos da tarefa (quem pediu e quem faz), as fotos lado a lado na central (10/12/2026)
      envolvidos: [c.tarefa.criadaPor, c.tarefa.responsavel].map(comFoto),
      // as empresas da tarefa: o filtro Empresa da central de notificações (10/12/2026)
      empresas: c.tarefa.clientes.map(nomeDoCliente),
    }));
  // as cobranças repetidas da mesma tarefa numa linha só, a mais nova (com as claras): "Savio cobrou de novo… · Cobrou 3 vezes"
  const cobrancas = claras ? juntarCobrancas(cobrancasTodas) : cobrancasTodas;
  // os certificados digitais nas Notificações (a novidade 'certificado-em-popup', só no dev; Vitor, 10/12/2026: "um mes para
  // vencer, notificacao, 15 dias para vencer, notificacoes, 7 dias para baixo, vc avisa todo dia"): os das empresas que a
  // pessoa cuida (o admin, todas); cada marco é uma notificação nova (na contagem e no vencido, uma por dia)
  const certLigado = useNovidade('certificado-em-popup');
  const certs = useCertificadosDoResponsavel(certLigado);
  const hojeIso = new Date().toISOString().slice(0, 10);
  const marcos = (certLigado ? certs.itens : []).flatMap(c => { const m = marcoDoCertificado(c, hojeIso); return m ? [{ c, m }] : []; });
  const linhaDoCertificado = ({ c, m }: (typeof marcos)[number]) => {
    const em = new Date(m.em + 'T08:00:00').toISOString();
    const f = claras ? fraseDoCertificado(c) : null;
    return { id: 'cert|' + m.chave, titulo: f ? f.titulo : m.titulo, curto: f ? f.titulo : m.titulo, texto: m.texto, trecho: m.texto, linha2: f?.linha2, atrasado: m.atrasado, vencido: c.dias < 0,
      quando: dataHora(em), em, empresas: [(c.codigo != null ? c.codigo + ' - ' : '') + c.empresa] };
  };
  // com as claras, os de hoje do mesmo assunto (os vencidos; os da contagem regressiva) numa linha só: "3 certificados vencidos"
  const grupoDoCertificado = (x: (typeof marcos)[number]) => (!claras || x.m.em !== hojeIso ? '' : x.c.dias < 0 ? 'vencidos' : 'vencendo');
  const certificados = [
    ...marcos.filter(x => !grupoDoCertificado(x) || marcos.filter(y => grupoDoCertificado(y) === grupoDoCertificado(x)).length === 1).map(linhaDoCertificado),
    ...(['vencidos', 'vencendo'] as const).flatMap(g => {
      const xs = marcos.filter(x => grupoDoCertificado(x) === g);
      if (xs.length < 2) return [];
      const em = new Date(hojeIso + 'T08:00:00').toISOString();
      const titulo = xs.length + ' certificados ' + g;
      const lista = xs.map(({ c }) => empresaDoCertificado(c) + ' (' + tarefas.notificacao.quandoOCertificadoVence(c.dias) + ')').join(' · ');
      return [{ id: 'cert|' + g + '|' + xs.map(x => x.m.chave).join(','), titulo, curto: titulo, texto: xs.map(x => x.m.texto).join(' '),
        trecho: lista + (g === 'vencidos' ? '. Anexe os novos.' : '. Já peça os novos aos clientes.'), linha2: lista,
        atrasado: xs.some(x => x.m.atrasado), vencido: g === 'vencidos', quando: dataHora(em), em,
        empresas: xs.map(({ c }) => (c.codigo != null ? c.codigo + ' - ' : '') + c.empresa) }];
    }),
  ].filter(x => aba !== 'notificacoes' || (!filtros.length && (!q || x.texto.toLowerCase().includes(q))));
  // os lembretes do prazo que já tocaram (a novidade 'lembrete-do-prazo', só no dev; Vitor, 10/12/2026: "adicionar lembrete, que vai
  // aparecer em notificacoes"): as tarefas abertas de quem faz, até concluir
  // redesenha na hora em que um lembrete toca (22/12/2026)
  useToqueDoLembrete();
  const lembreteLigado = useNovidade('lembrete-do-prazo');
  const lembretes = (lembreteLigado ? d.lembretesQueTocaram(todas, uid, agoraLocal) : [])
    .filter(x => aba !== 'notificacoes' || (!filtros.length && (!q || x.tarefa.titulo.toLowerCase().includes(q))))
    .map(x => {
      const prazo = d.prazoComHora(x.tarefa) || d.prazoParaTela(x.tarefa.prazo);
      const em = new Date(x.em).toISOString();
      return {
        id: x.tarefa.id + '|lembrete', tarefa: x.tarefa.id, titulo: x.tarefa.titulo,
        curto: claras ? (d.atrasada(x.tarefa, hoje, agora) ? 'Prazo vencido: ' : 'Prazo chegando: ') + x.tarefa.titulo : 'Lembrete: ' + x.tarefa.titulo,
        claro: claras, linha2: claras ? ['O prazo é ' + prazo, x.tarefa.clientes[0] ? nomeDoCliente(x.tarefa.clientes[0]) : ''].filter(Boolean).join(' · ') : undefined,
        texto: 'Lembrete da tarefa ' + x.tarefa.titulo + ': o prazo é ' + prazo + ' (' + d.rotuloDoLembrete(x.tarefa.lembreteMin || 0) + ')',
        trecho: 'O prazo é ' + prazo + (x.tarefa.prazoHora ? '' : ' (sem hora, às ' + d.HORA_DO_PRAZO_SEM_HORA + ')') + '.',
        quando: dataHora(em), em, pessoa: comFoto(x.tarefa.criadaPor),
        envolvidos: [x.tarefa.criadaPor, x.tarefa.responsavel].map(comFoto),
        empresas: x.tarefa.clientes.map(nomeDoCliente),
      };
    });
  // os documentos nas Notificações (só no dev; Vitor, 10/12/2026: "me pedindo um documento, me mandando um documento e respondendo
  // minha requisicao"): pediram para mim (falta enviar), mandaram para mim (falta confirmar) e responderam o que eu pedi (falta conferir)
  const docsNasNotificacoes = useNovidade('documentos-nas-notificacoes');
  const documentos = (!docsNasNotificacoes ? [] : todas.filter(t => d.pedeDocumentos(t) && t.status !== 'concluida' && t.status !== 'cancelada').flatMap((t): { t: tarefas.delegadas.TarefaDelegada; quem: { uid: string; nome: string }; icone: 'clipe' | 'download' | 'checkCircle'; acao: string; linha2: string; curto: string; em: string; estado: string }[] => {
    // o passo e a hora dele: o reenvio e a contestação são notificações novas (22/12/2026)
    const { estado, em } = d.passoDosDocumentos(t);
    if (t.responsavel.uid === uid && t.criadaPor.uid !== uid && estado === 'contestada')
      return [{ t, quem: t.criadaPor, icone: 'clipe' as const, acao: 'contestou os documentos de', linha2: 'Falta mandar', curto: primeiro(t.criadaPor.nome) + ' contestou os documentos', em, estado }];
    if (t.responsavel.uid === uid && t.criadaPor.uid !== uid && d.requerDocumentos(t) && t.entrega !== 'enviada')
      return [{ t, quem: t.criadaPor, icone: 'clipe' as const, acao: 'pediu documentos em', linha2: 'Para você enviar', curto: primeiro(t.criadaPor.nome) + ' pediu documentos', em, estado }];
    if (t.responsavel.uid === uid && t.criadaPor.uid !== uid && !d.requerDocumentos(t) && !d.recebimentoConfirmado(t))
      return [{ t, quem: t.criadaPor, icone: 'download' as const, acao: 'enviou documentos em', linha2: 'Para você conferir', curto: primeiro(t.criadaPor.nome) + ' enviou documentos', em, estado }];
    if (t.criadaPor.uid === uid && t.responsavel.uid !== uid && d.requerDocumentos(t) && t.entrega === 'enviada')
      return [{ t, quem: t.responsavel, icone: 'checkCircle' as const, acao: claras ? 'enviou os documentos de' : 'respondeu ao seu pedido em', linha2: 'Os que você pediu', curto: primeiro(t.responsavel.nome) + ' respondeu ao seu pedido', em, estado }];
    return [];
  }))
    .filter(x => aba !== 'notificacoes' || (!filtros.length && (!q || (x.t.titulo + ' ' + x.t.descricao + ' ' + x.quem.nome).toLowerCase().includes(q))))
    .sort((a, b) => b.em.localeCompare(a.em))
    .map(x => ({
      id: x.t.id + '|docs|' + x.estado + '|' + x.em, idAntigo: x.t.id + '|docs', tarefa: x.t.id, icone: x.icone, curto: x.curto, texto: x.curto + ': ' + x.t.descricao,
      autor: x.quem.nome, acao: x.acao, objeto: x.t.titulo, trecho: x.t.descricao,
      linha2: claras ? [x.linha2, ondeEQuando(x.t) || x.t.descricao.split('\n')[0]].filter(Boolean).join(' · ') : undefined,
      quando: dataHora(x.em), em: x.em, pessoa: comFoto(x.quem),
      envolvidos: [x.t.criadaPor, x.t.responsavel].map(comFoto),
      empresas: x.t.clientes.map(nomeDoCliente),
    }));
  // as atualizações das minhas tarefas feitas pelos outros (a novidade 'atualizacao-da-tarefa', só no dev; Vitor, 11/12/2026:
  // "notificar a pessoa sobre as atualizacoes daquela tarefa, destacando na aba de notificacoes"): uma por tarefa, a última leva;
  // mexeram de novo, volta como não lida
  const atualizacoesLigadas = useNovidade('atualizacao-da-tarefa');
  const comNovas = useNovidade('sino-da-caixa');
  const checklistNaNotificacao = useNovidade('checklist-na-notificacao');
  const atualizacoes = (atualizacoesLigadas ? d.atualizacoesDasTarefas(todas, uid, op.nome, agoraIso.toISOString(), comNovas) : [])
    .filter(x => aba !== 'notificacoes' || (!filtros.length && (!q || (x.tarefa.titulo + ' ' + x.por + ' ' + x.textos.join(' ')).toLowerCase().includes(q))))
    .map(x => {
      // com as claras, o verbo de verdade: "Clara iniciou ATUALIZAÇÃO NADS" (pelo histórico; nada muda no banco)
      // a tarefa que acabaram de me passar diz isso, e não "atualizou"
      const nova = comNovas && x.textos.includes('Criou a tarefa');
      const f = nova ? { acao: x.tarefa.responsavel.uid === uid ? 'te passou' : 'marcou você em', depois: '', outros: [] as string[], detalhe: x.tarefa.descricao.split('\n')[0] }
        // a conclusão e o que a pessoa escreveu saem com o texto para todos (Vitor, 30/12/2026); o resto, só com as claras
        : claras || tarefas.notificacao.dizOQueEscreveu(x.textos) ? tarefas.notificacao.fraseDaAtualizacao(x.textos, x.tarefa.pareceres, x.por) : null;
      // o checklist (só no dev, 17/12/2026): as contas marcadas com o check e a observação entre aspas, no lugar das linhas
      // "Marcou…" e "Observou em…"; se o verbo da frase veio do checklist, o detalhe (os nomes) não se repete embaixo
      const ck = checklistNaNotificacao && !nova ? tarefas.notificacao.checklistDaAtualizacao(x.textos) : null;
      const checklist = ck?.itens.length ? ck.itens : undefined;
      const semChecklist = (l: readonly string[]) => (checklist ? l.filter(y => !ck!.linhas.has(y)) : [...l]);
      const verboDoChecklist = !!checklist && !!f && x.textos.filter(y => !f.outros.includes(y)).every(y => ck!.linhas.has(y));
      const detalhe = verboDoChecklist ? '' : f?.detalhe || '';
      const feitos = semChecklist(f ? f.outros : x.textos);
      return {
      id: x.tarefa.id + '|atualizacao|' + x.em, tarefa: x.tarefa.id, por: x.por, titulo: x.tarefa.titulo, textos: x.textos,
      // o verbo pelo checklist: "marcou 3 itens de" (as observações vão entre aspas na lista); só observou, "comentou 2 itens de"
      acao: verboDoChecklist && checklist ? acaoDoChecklist(checklist) : f ? f.acao : 'atualizou', depois: f?.depois || '', feitos, detalhe, checklist,
      linha2: f || checklist ? [checklist ? tarefas.notificacao.checklistEmTexto(checklist) : '', detalhe, ...feitos].filter(Boolean).join(' · ') || ondeEQuando(x.tarefa) : undefined,
      curto: primeiro(x.por) + ' ' + (f ? f.acao + ' ' + x.tarefa.titulo + (f.depois ? ' ' + f.depois : '') : 'atualizou ' + x.tarefa.titulo),
      texto: x.por + ' atualizou a tarefa ' + x.tarefa.titulo + ': ' + x.textos.join(' · '),
      quando: dataHora(x.em), em: x.em, pessoa: x.pessoa ? comFoto(x.pessoa) : null,
      empresas: x.tarefa.clientes.map(nomeDoCliente),
      };
    });
  const dicaDoCobrada = (t: tarefas.delegadas.TarefaDelegada) => {
    const n = d.cobrancaAberta(t);
    return cobrancaNotificada && n ? d.dicaDaCobranca(n, dataHora(n.em)) : 'Cobraram uma atualização: abra a tarefa e responda';
  };

  return {
    /** quem está logado (o lido e o arquivado da central de notificações são por pessoa) */
    eu: uid,
    nome: op.nome.split(/[ .]/)[0],
    carregando: !carregadas,
    exemplos: repo.exemplos,
    aba, mudarAba,
    abas: ABAS_DO_INICIO.map(a => ({
      ...a, ativa: a.id === aba,
      qtd: a.id === 'tarefas' ? minhas.filter(t => !d.pedeDocumentos(t)).length : a.id === 'documentos' ? abertas.filter(d.pedeDocumentos).length : a.id === 'notificacoes' ? mural.avisos.length + recebidas.filter(c => c.aberta).length + atualizacoes.length : 0,
    })),
    // a tarefa aberta
    /** os rascunhos de tarefa da pessoa (o Salvar rascunho da tarefa nova; 04/12/2026) */
    rascunhos,
    abrirRascunho: (id: string) => setAberta(ALVO_RASCUNHO + id),
    aberta, abrir: (id: string) => setAberta(id), nova: () => setAberta('nova'), pedirDocumentos: () => setAberta('documentos'), fechar: () => setAberta(null),
    criada: (paraMim: boolean) => { setAberta(null); mudarAba(paraMim ? 'tarefas' : 'painel'); },

    // a busca do alto
    busca, setBusca,
    placeholder: PLACEHOLDER[aba],
    filtrosDaBusca: FILTROS_POR_ABA[aba].map(f => ({ ...f, ligado: filtros.includes(f.id) })),
    alternarFiltro: (id: IdDoFiltro) => setFiltrosPorAba(x => { const l = x[aba] || []; return { ...x, [aba]: l.includes(id) ? l.filter(y => y !== id) : [...l, id] }; }),
    /** o filtro do cliente (nas Tarefas e nos Documentos) */
    comCliente: aba === 'tarefas' || aba === 'documentos',
    cliente, clientes: clientesDaAba,
    escolherCliente: (c: string) => setClientePorAba(x => ({ ...x, [aba]: c })),
    limparBusca: () => { setBusca(''); setFiltrosPorAba(x => ({ ...x, [aba]: [] })); setClientePorAba(x => ({ ...x, [aba]: '' })); },
    buscando,
    /** quantos filtros ligados (a marca ao lado da busca) */
    quantosFiltros: filtros.length + (cliente ? 1 : 0),
    /** a busca e as pílulas valendo na lista das Tarefas e dos Documentos */
    filtrarLista: passa,
    achados: achados.map(t => ({
      id: t.id, titulo: t.titulo, feita: !d.emAberto(t),
      detalhe: [t.clientes[0] ? (t.clientes[0].codigo != null ? t.clientes[0].codigo + ' · ' : '') + t.clientes[0].nome : '', d.rotuloDaPrioridade(t.prioridade), ag.prazoCurto(t.prazo, hoje)].filter(Boolean).join(' · '),
    })),

    // o Painel
    calendario: {
      mes, setMes, hoje, dia,
      escolher: (x: string | null) => { setDia(x); if (x) setMes(x.slice(0, 7)); },
      // os dias com prazo de tarefa e os dias com reunião (das Notificações)
      marcados: somarDias(ag.diasComPrazo(abertas, mes), [
        ...comunicados.filter(c => c.tipo === 'reuniao' && c.quando?.startsWith(mes + '-')).map(c => Number(c.quando!.slice(8, 10))),
        ...reunioes.proximas.filter(x => x.quando.startsWith(mes + '-')).map(x => Number(x.quando.slice(8, 10))),
      ]),
      // os feriados e os pontos facultativos do mês (o Decreto 4068/2026 de Taiobeiras; 15/11/2026: "Atualiza o calendário com essas datas")
      feriados: Object.fromEntries(fe.feriadosDoMes(mes).map(f => [Number(f.data.slice(8, 10)), { dica: fe.dicaDoFeriado(f), tipo: f.tipo }])),
      /** a lista embaixo do calendário: "20 · São Sebastião · Feriado"; só os de hoje em diante (16/11/2026: "os feriados que já
       * passaram, pode tirar da parte inferior"; no calendário eles continuam marcados) */
      feriadosDoMes: fe.feriadosDoMes(mes).filter(f => f.data >= hoje).map(f => ({ data: f.data, dia: f.data.slice(8, 10), nome: f.nome, rotulo: fe.rotuloDoFeriado(f), tipo: f.tipo, passou: false })),
    },
    proximas: {
      titulo: dia ? 'Prazo em ' + d.prazoParaTela(dia) : 'Minhas tarefas',
      total: dia ? doDia.length + reunioesDoDia.length : minhas.length,
      /**
       * as reuniões do dia escolhido, em primeiro e destacadas (Vitor, 18/11/2026: "essa reuniao ao selecionar o dia apareca na
       * caixa de prazos destacada e em primeiro"): as marcadas (aprovadas ou remarcadas) e os comunicados de reunião
       */
      reunioes: reunioesDoDia,
      linhas: doDia.slice(0, 6).map(t => ({
        id: t.id, titulo: t.titulo, prazo: ag.prazoCurto(t.prazo, hoje) || 'Sem prazo', atrasada: d.atrasada(t, hoje, agora),
        /** "código – cliente", com a tarefa embaixo, como nas delegadas (27/11/2026: "Minhas tarefas, podeira mostrar a empresa e a tarefa embaixo") */
        cliente: t.clientes[0] ? (t.clientes[0].codigo != null ? t.clientes[0].codigo + ' – ' : '') + t.clientes[0].nome + (t.clientes.length > 1 ? ' +' + (t.clientes.length - 1) : '') : '',
        /** delegada por outra pessoa: a foto dela no lugar da caixinha (27/11/2026: "quando for delegada para mim, ao inves do check, coloca o icone/foto de perfil da pessoa") */
        delegadaPor: t.criadaPor.uid !== uid ? comFoto(t.criadaPor) : null,
        concluir: () => concluir(t),
        /** quem faz foi cobrado e ainda não respondeu (o sino; 13/11/2026) */
        cobrada: d.deveResponderCobranca(t, uid),
        /** ao passar o mouse no Cobrada: quem cobrou e quando */
        dicaDaCobranca: dicaDoCobrada(t),
      })),
    },
    /** a tarefa em conjunto (08/12/2026): as em aberto em que a pessoa só foi marcada para ver, embaixo das minhas (sem dia escolhido) */
    emConjunto: dia ? [] : d.ordenar(todas.filter(t => d.emAberto(t) && d.soVe(t, uid)), hoje, agora).slice(0, 4).map(t => ({
      id: t.id, titulo: t.titulo, de: comFoto(t.criadaPor), dica: d.dicaDoConjunto(t), prazo: ag.prazoCurto(t.prazo, hoje) || 'Sem prazo', atrasada: d.atrasada(t, hoje, agora),
      cliente: t.clientes[0] ? (t.clientes[0].codigo != null ? t.clientes[0].codigo + ' – ' : '') + t.clientes[0].nome + (t.clientes.length > 1 ? ' +' + (t.clientes.length - 1) : '') : '',
    })),
    /**
     * As delegadas por mim (Vitor, 13/11/2026): a foto de quem faz, "código – cliente" e, embaixo, a tarefa. A cápsula: Pendente
     * em cinza, Visualizada em amarelo, Em andamento como sempre, com o cronômetro (horas e minutos trabalhados) embaixo.
     */
    delegadasPorMim: delegadas.slice(0, 5).map(t => {
      const c = t.clientes[0];
      const pendente = d.situacaoNoHorario(t, relogio).status === 'pendente';
      const vista = pendente && !!t.visualizadaEm && t.responsavel.uid !== t.criadaPor.uid;
      return {
        id: t.id, titulo: t.titulo, responsavel: comFoto(t.responsavel),
        cliente: c ? (c.codigo != null ? c.codigo + ' – ' : '') + c.nome + (t.clientes.length > 1 ? ' +' + (t.clientes.length - 1) : '') : '',
        status: vista ? { rotulo: 'Visualizada', tom: 'warn' as const }
          : pendente ? { rotulo: 'Pendente', tom: 'neutral' as const }
          : { rotulo: d.rotuloNoHorario(t, relogio), tom: d.tomDoStatus(d.situacaoNoHorario(t, relogio).status) },
        /** em andamento ou pausada: os minutos trabalhados até "agora" (o cronômetro da tela pede de minuto em minuto) */
        minutos: t.status === 'andamento' || t.status === 'pausada' ? (agora: Date) => d.minutosTrabalhados(t, agora) : null,
        /** o relógio pisca enquanto está em andamento; pausada, para (Vitor, 13/11/2026: "em progresso o icone fica piscando, se ela pausar, para de piscar") */
        // pela situação de agora, não pela do banco: na pausa do intervalo (o banco segue Em andamento) o relógio para e fica cinza
        // (Vitor, 13/11/2026: "pausadas, para de piscar e fica cinza o reloginho")
        andando: d.situacaoNoHorario(t, relogio).status === 'andamento',
        /** o sino (13/11/2026): cobrar uma atualização, ou a cobrança esperando a resposta */
        cobranca: d.podeCobrar(t, uid) ? 'cobrar' as const : d.cobrancaAberta(t) ? 'esperando' as const : null,
        cobrar: () => repo.cobrar(t.id, '').then(() => toast('Cobrança enviada para ' + t.responsavel.nome + '.'))
          .catch((e: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para cobrar', texto: e instanceof Error ? e.message : String(e) })),
        /** o Pausar / Retomar de quem delegou, ao lado da pílula (Vitor, 03/12/2026): grava o status como o botão de quem faz */
        pausa: (() => {
          const a = d.pausaDeQuemDelegou(t, uid, relogio);
          return a && {
            id: a.id, rotulo: a.rotulo,
            fazer: () => repo.salvar(t.id, { status: a.status }).then(() => toast(a.id === 'pausar' ? 'Tarefa pausada.' : 'Tarefa retomada.'))
              .catch((e: unknown) => aviso({ tom: 'erro', titulo: a.id === 'pausar' ? 'Não deu para pausar' : 'Não deu para retomar', texto: e instanceof Error ? e.message : String(e) })),
          };
        })(),
      };
    }),
    /**
     * os avisos (os que não são reunião) nos cards do Painel, junto das reuniões (Vitor, 18/11/2026: "deixa so os cards, tanto de
     * aviso quanto de reuniao"): os fixados e os que esperam o Recebido, na ordem do mural, até 6
     */
    // os fixados ficam sempre; os outros, até a pessoa marcar o Recebido (18/11/2026: o fixado "fica meio que permanente na tela inicial")
    avisosNoQuadro: comunicados.filter(c => c.tipo !== 'reuniao' && (c.fixado || c.precisaReceber)).slice(0, 6).map(c => ({
      id: c.id, titulo: c.tituloNaLista, detalhe: [c.por && c.tipoRotulo, c.por, c.quandoFoi].filter(Boolean).join(' · '), em: c.em, fixado: !!c.fixado, precisaReceber: c.precisaReceber,
      // os detalhes da janela de vidro (10/12/2026)
      texto: c.texto, por: c.por, quandoFoi: c.quandoFoi, tipoRotulo: c.tipoRotulo, destino: c.destino, link: c.link || '', modelo: c.modelo,
    })),
    // as próximas: as reuniões aprovadas (ou remarcadas) e os comunicados de reunião, a mais perto primeiro
    reunioes: [
      ...[
        // o que o card espera da pessoa (18/11/2026, o botão ao passar o mouse): a presença na reunião ou o Recebido do comunicado
        ...reunioes.proximas.map(x => ({ id: x.id, tituloNaLista: x.titulo, reuniao: x.quandoTexto, quando: x.quando, rotulo: x.rotulo, pisca: x.pisca, podeIniciar: x.acoes.includes('iniciar'),
          podeRemarcar: x.acoes.includes('remarcar'), mudanca: '' as Mudanca, quandoNovo: '', remarcadaAgora: x.remarcadaAgora, temArquivos: false,
          espera: (x.acoes.includes('confirmar') && x.minhaPresenca === null ? 'presenca' : '') as '' | 'presenca' | 'recebido' })),
        ...tarefas.proximasReunioes(comunicados, agoraLocal).map(c => ({ id: c.id, tituloNaLista: c.tituloNaLista, reuniao: c.reuniao, quando: c.quando || '', rotulo: '', pisca: false, podeIniciar: false,
          podeRemarcar: false, mudanca: '' as Mudanca, quandoNovo: '', remarcadaAgora: false, temArquivos: false,
          espera: (c.precisaReceber ? 'recebido' : '') as '' | 'presenca' | 'recebido' })),
      ].sort((a, b) => a.quando.localeCompare(b.quando)).filter((x, i) => i < 4 || x.remarcadaAgora),
      // a cancelada e o dia de antes da remarcada, por 24 h (24/11/2026), fora do limite de 4
      ...reunioes.mudancas.map(x => ({ id: x.id, tituloNaLista: x.titulo, reuniao: x.mudanca === 'cancelada' ? x.quandoTexto : x.quandoNovo, quando: x.diaDoCard, rotulo: x.rotulo,
        pisca: false, podeIniciar: false, podeRemarcar: false, mudanca: x.mudanca as Mudanca, quandoNovo: x.quandoNovo, remarcadaAgora: false, temArquivos: !!(x.problema || x.solucao), espera: '' as '' | 'presenca' | 'recebido' })),
    ].sort((a, b) => a.quando.localeCompare(b.quando)),
    /**
     * o que espera a confirmação da pessoa, por cima do calendário do Painel (Vitor, 13/11/2026: "Se for algo que precisa de
     * confirmação faça aquele esquema de colocar sobrepondo o calendário"): a reunião sem a resposta de presença e o aviso
     * sem o Recebido, um de cada vez; respondeu, aparece o próximo
     */
    paraConfirmar: [
      // só as reuniões em que quem marcou pediu a confirmação de presença (18/11/2026)
      ...reunioes.lista.filter(x => x.acoes.includes('confirmar') && x.minhaPresenca === null && x.pedirPresenca === true)
        .map(x => ({ tipo: 'reuniao' as const, id: x.id, titulo: x.titulo, texto: x.pauta, quem: x.criadaPor.nome, quando: x.quandoTexto })),
      ...comunicados.filter(c => c.precisaReceber)
        .map(c => ({ tipo: 'aviso' as const, id: c.id, titulo: c.tituloNaLista, texto: c.texto, quem: c.por, quando: c.quandoFoi, modelo: c.modelo })),
    ],
    /** os avisos que a pessoa publicou, com quem recebeu e quem falta (a janela Meus avisos do admin) */
    meusAvisos,
    /** editar e excluir o aviso já publicado (10/12/2026: "tem que ter a opcao de editar e excluir") */
    editarAviso: (id: string, titulo: string, texto: string) => avisos.editar(id, titulo, texto).then(() => toast('Aviso editado.')).catch(e => aviso({ tom: 'erro', titulo: 'Não deu para editar', texto: e instanceof Error ? e.message : String(e) })),
    apagarAviso: (id: string) => avisos.apagar(id).then(() => toast('Aviso excluído.')).catch(e => aviso({ tom: 'erro', titulo: 'Não deu para excluir', texto: e instanceof Error ? e.message : String(e) })),
    /** o ViewModel das reuniões (os botões das Notificações e o detalhe) */
    reunioesVm: reunioes,
    comFoto,

    // as Notificações
    carregandoMural: !mural.carregados,
    /** as cobranças que a pessoa recebeu, a mais nova primeiro (aberta = ainda sem resposta); clicar abre a tarefa */
    cobrancas,
    /** as atualizações das tarefas feitas pelos outros, em destaque */
    atualizacoes,
    /**
     * responde a cobrança ali mesmo, na notificação (Vitor, 10/12/2026: "clicando em responder eu nao consigo responder"):
     * a mesma resposta da tarefa aberta; devolve se foi
     */
    async responderCobranca(tarefaId: string, texto: string): Promise<boolean> {
      const t = todas.find(x => x.id === tarefaId);
      if (!t) { toast('Não achei a tarefa dessa cobrança.'); return false; }
      const problema = d.problemaDaResposta(t, uid, texto);
      if (problema) { toast(problema); return false; }
      try { await repo.responderCobranca(t.id, texto); toast('Resposta enviada para ' + t.criadaPor.nome + '.'); return true; }
      catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para responder', texto: e instanceof Error ? e.message : String(e) }); return false; }
    },
    /** os certificados vencendo e vencidos das empresas que a pessoa cuida (só no dev) */
    certificados,
    /** os lembretes do prazo que já tocaram (só no dev) */
    lembretes,
    /** os documentos pedidos, mandados e respondidos (só no dev) */
    documentos,
    comunicados,
    comunicado: comunicados.find(c => c.id === comunicado) || (reunioes.lista.some(x => x.id === comunicado) ? null : comunicados[0]) || null,
    /** a reunião escolhida (o mesmo escolher dos comunicados: o id diz qual é) */
    reuniao: reunioes.lista.find(x => x.id === comunicado) || null,
    escolherComunicado: setComunicado,
    /** as reuniões na lista das Notificações (a busca e a pílula Reuniões valem para elas) */
    reunioesNaLista: reunioes.lista.filter(x => (!q || (x.titulo + ' ' + x.pauta + ' ' + x.criadaPor.nome).toLowerCase().includes(q)) && filtros.every(f => f === 'reunioes')),
    /** o PDF da norma da empresa */
    async baixarPdf(id: string) {
      const a = mural.avisos.find(x => x.id === id)?.anexo;
      // o PDF no Drive (10/12/2026) pode ter sido removido (30 dias) ou ainda estar a caminho: o motivo vem no erro
      let problema = '';
      const bytes = await avisos.baixar(id).catch((e: unknown) => { problema = e instanceof Error ? e.message : ''; return null; });
      if (!a || !bytes) { aviso({ tom: 'erro', titulo: 'Não deu para baixar o PDF', texto: problema || 'O PDF não foi encontrado.' }); return; }
      baixarBytes(bytes, a.nome, 'application/pdf');
    },
    marcarRecebido: (id: string) => avisos.marcarRecebido(id, { uid, nome: meuNome }).then(() => toast('Marcado como recebido.'))
      .catch((e: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para marcar', texto: e instanceof Error ? e.message : String(e) })),
  };
}

/** A janela do Novo comunicado (as Notificações): o tipo, o título, o dia e a hora da reunião, o link e o texto. */
export function useNovoComunicado(fechar: () => void, tipoInicial: tarefas.TipoDeComunicado = 'aviso') {
  const op = useOperador().operador as Operador;
  const { toast, aviso } = useRetorno();
  const repo = useAvisos();
  const nivel = useNivelDoInicio();
  const [tipo, setTipo] = useState<tarefas.TipoDeComunicado>(tipoInicial);
  const [jeito, setJeito] = useState<tarefas.JeitoDoAviso>('normal');
  const [pdf, setPdf] = useState<ArquivoParaAnexar | null>(null);
  const [titulo, setTitulo] = useState('');
  const [link, setLink] = useState('');
  const [data, setData] = useState('');
  const [hora, setHora] = useState('');
  const [texto, setTexto] = useState('');
  // o aviso pronto escolhido (a corujinha do popup; só no dev, 10/12/2026)
  const [modelo, setModelo] = useState<tarefas.ModeloDeAviso | ''>('');
  const [publicando, setPublicando] = useState(false);
  // o Diretor e o Dono pedem o Recebido e escolhem para quem é (todos, setores ou pessoas)
  const [pedeConfirmacao, setPedeConfirmacao] = useState(false);
  // publicar como a pessoa ou como a Direção, e o Recebido opcional, os dois na prévia (Vitor, 14/12/2026: "coloca um campo,
  // publicar como Savio, ou usuario logado que esta criando o aviso, ou publicar como direcao"; "Confirmar recebimento tbm, deixa
  // como opcional"); só no dev. O porUid continua o de quem publicou (a regra do banco confere)
  const publicarComo = useNovidade('aviso-publicar-como');
  const [comoDirecao, setComoDirecao] = useState(true);
  const [confirmarRecebimento, setConfirmarRecebimento] = useState(true);
  const nomeNoAviso = publicarComo && comoDirecao ? 'Direção' : op.nome;
  // todo aviso novo pede o Recebido e quem cria escolhe fixar na tela inicial (18/11/2026; publicado para todos)
  const devAviso = true;
  const [fixarNoInicio, setFixarNoInicio] = useState(false);
  const [destino, setDestino] = useState<'todos' | 'setor' | 'pessoas'>('todos');
  const [setores, setSetores] = useState<string[]>([]);
  const [pessoas, setPessoas] = useState<tarefas.delegadas.Pessoa[]>([]);
  const acesso = useAcesso();
  const uid = useTarefasDelegadas().eu()?.uid || '';
  const para: tarefas.DestinoDoAviso = destino === 'setor' ? { tipo: 'setor', setores } : destino === 'pessoas' ? { tipo: 'pessoas', pessoas } : { tipo: 'todos' };
  const dia = d.prazoDaTela(data);
  // até quando o aviso fica nas notificações (só no dev; Vitor, 10/12/2026: "escolher o tempo de quanto tempo vai ficar a notificacao, ate x data")
  const [ateData, setAteData] = useState('');
  const ate = d.prazoDaTela(ateData) || '';
  const norma = tipo === 'aviso' && jeito === 'norma';
  const extras: tarefas.ExtrasDoComunicado = { tipo, titulo, link: tipo === 'aviso' ? '' : link, quando: tipo === 'reuniao' && dia && hora ? dia + 'T' + hora : '', pedeConfirmacao: devAviso ? tipo !== 'reuniao' && (!publicarComo || confirmarRecebimento) : pedeConfirmacao, para, jeito, comPdf: norma && !!pdf, ...(devAviso && tipo !== 'reuniao' && ate ? { ate } : {}), ...(devAviso && modelo ? { modelo } : {}) };
  // o menu do Tipo: os jeitos do aviso (o aviso não tem link; a norma leva o PDF), o estudo e o comunicado
  // no dev, o aviso normal, o de datas (recesso) e o comunicado viram um só, o Comunicado (Vitor, 10/12/2026: "aviso normal,
  // recesso, comunicado, a mesma coisa, pode deixar em uma coisa so: Comunicado"); ficam a norma e o estudo
  const umComunicado = useNovidade('notificacoes-no-perfil');
  const opcoes = umComunicado ? [
    { tipo: 'aviso' as const, jeito: 'normal' as const, rotulo: 'Comunicado' },
    ...tarefas.JEITOS_DO_AVISO.filter(j => j.valor === 'norma').map(j => ({ tipo: 'aviso' as const, jeito: j.valor, rotulo: j.rotulo })),
    ...tarefas.TIPOS_DE_COMUNICADO.filter(t => t.valor === 'estudo').map(t => ({ tipo: t.valor, jeito: 'normal' as const, rotulo: t.rotulo })),
  ] : [
    ...tarefas.JEITOS_DO_AVISO.map(j => ({ tipo: 'aviso' as const, jeito: j.valor, rotulo: j.rotulo })),
    ...tarefas.TIPOS_DE_COMUNICADO.filter(t => t.valor === 'estudo' || t.valor === 'geral').map(t => ({ tipo: t.valor, jeito: 'normal' as const, rotulo: t.rotulo })),
  ];
  // nada fica para sempre (Vitor, 14/12/2026: "Tira essa regra, nada nunca fica sempre, deixa obrigatorio esse campo, para nao
  // poluir"): com a novidade, o Fica até é obrigatório
  const ateObrigatorio = publicarComo && devAviso && tipo !== 'reuniao';
  const problema = tarefas.problemaDoComunicado(texto, extras) || (ateObrigatorio && !ate ? 'Escolha até quando o aviso fica.' : '');
  return {
    /** no dev, um tipo só (Comunicado) e o "Fixado na tela inicial" */
    umComunicado,
    /** até quando fica (vazio = sempre) */
    ateData, setAteData,
    tipo, jeito, norma, pdf,
    opcoes: opcoes.map(o => ({ ...o, marcada: o.tipo === tipo && (tipo !== 'aviso' || o.jeito === jeito) })),
    escolher: (o: { tipo: tarefas.TipoDeComunicado; jeito: tarefas.JeitoDoAviso }) => { setTipo(o.tipo); setJeito(o.jeito); },
    rotuloDoTipo: opcoes.find(o => o.tipo === tipo && (tipo !== 'aviso' || o.jeito === jeito))?.rotulo || tarefas.rotuloDoComunicado(tipo),
    temLink: tipo !== 'aviso',
    async escolherPdf(f: File) { setPdf(await encolherAnexo(f)); },
    tirarPdf: () => setPdf(null),
    /** os avisos prontos: escolher um preenche o título e o texto; de novo, desmarca */
    modelos: devAviso && tipo === 'aviso' ? tarefas.MODELOS_DE_AVISO : [],
    modelo,
    usarModelo: (m: tarefas.ModeloDeAviso) => {
      if (modelo === m) { setModelo(''); return; }
      const x = tarefas.MODELOS_DE_AVISO.find(y => y.valor === m)!;
      setModelo(m); setTitulo(x.titulo); setTexto(x.texto);
    },
    titulo, setTitulo, maiorTitulo: tarefas.MAIOR_TITULO_DO_COMUNICADO,
    link, setLink, data, setData, hora, setHora, texto, setTexto,
    faltam: tarefas.MAIOR_AVISO - tarefas.limparAviso(texto).length,
    problema, publicando,
    /** só o Diretor, o Dono e o admin pedem o Recebido */
    podePedirConfirmacao: op.admin || usuarios.nivelDeDiretor(nivel),
    pedeConfirmacao, setPedeConfirmacao, devAviso, fixarNoInicio, setFixarNoInicio,
    /** publicar como (a pessoa ou a Direção) e o Recebido opcional (só no dev) */
    publicarComo, comoDirecao, setComoDirecao, meuNome: op.nome, nomeNoAviso, confirmarRecebimento, setConfirmarRecebimento,
    /** a prévia mostra o Recebido */
    /** o Fica até é obrigatório (sem o "Sem data, fica sempre") */
    ateObrigatorio,
    previaComRecebido: tipo !== 'reuniao' && (!publicarComo || confirmarRecebimento),
    destino, setDestino, setores, pessoas,
    opcoesDeSetor: usuarios.DEPARTAMENTOS,
    equipe: acesso.equipe().lista.filter(u => u.ativo && u.uid !== uid && !usuarios.ehContaReservada(u.email)).map(u => ({ uid: u.uid, nome: u.nome })),
    alternarSetor: (s: string) => setSetores(x => (x.includes(s) ? x.filter(y => y !== s) : [...x, s])),
    alternarPessoa: (p: tarefas.delegadas.Pessoa) => setPessoas(x => (x.some(y => y.uid === p.uid) ? x.filter(y => y.uid !== p.uid) : [...x, p])),
    rotuloDoDestino: tarefas.rotuloDoDestino(para, usuarios.DEPARTAMENTOS),
    async publicar() {
      if (problema) { aviso({ tom: 'erro', titulo: problema }); return; }
      setPublicando(true);
      try {
        const id = await repo.publicar(texto, nomeNoAviso, extras, uid || undefined, norma && pdf ? pdf : undefined);
        // já publicado: a falha ao fixar tem o seu aviso, para ninguém publicar de novo
        let naoFixou = '';
        if (devAviso && fixarNoInicio && id) {
          try { await repo.fixar(id, true); } catch (e) { naoFixou = e instanceof Error ? e.message : String(e); }
        }
        if (naoFixou) aviso({ tom: 'erro', titulo: 'Publicado, mas não foi fixado', texto: naoFixou }); else toast('Publicado nas Notificações.');
        fechar();
      }
      catch (e) { aviso({ tom: 'erro', titulo: 'Não foi publicado', texto: e instanceof Error ? e.message : String(e) }); }
      finally { setPublicando(false); }
    },
  };
}
