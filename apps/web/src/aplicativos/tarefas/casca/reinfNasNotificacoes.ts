// A REINF nas Notificações (Vitor, 14/12/2026: "pessoal do fiscal ta esquecendo de transmitir reinf, e o cara do dp quer cobrar
// isso"; só no dev, a novidade 'cobrar-reinf'):
// - quem foi cobrado (o responsável fiscal, pelo login) vê a cobrança até a REINF ser transmitida;
// - quem cobrou fica sabendo quando o Fiscal transmite (por 7 dias);
// - todo dia do 13 ao prazo (dia 15; Vitor, 14/12/2026: "liste as empresas usando contagem regressiva na notificacao, faltam 3 dias,
//   faltam 2 dias"), o lembrete automático do sistema para o responsável fiscal, com as empresas dele que faltam no mês anterior;
//   some quando todas forem marcadas. Se o dia 15 não é dia útil, o prazo antecipa e a contagem vai junto.
// Lê as rotinas do DP dos últimos três meses (onde a cobrança e a marca da REINF moram). O aviso na tela e a notificação do
// computador saem uma vez por item (as já avisadas ficam neste navegador, por pessoa).
import { tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { useNovidade } from '../../../comum/novidades';
import { useRepo, useTarefasDelegadas, useVersaoDoRepo } from '../dados/repo';
import { useEmpresasDaPessoa } from '../telas/empresas/andamento';
import { useClientesDoDp } from '../telas/dp/useClientesDoDp';
import { useLidasDaCaixa } from './mesa/lidasDaCaixa';
import { caminhoDaPagina } from './navegacao';

export interface ReinfNaNotificacao {
  id: string;
  tipo: 'cobrada' | 'transmitida' | 'lembrete';
  curto: string;
  texto: string;
  /** as duas linhas das notificações claras (o mesmo padrão do resto; 14/12/2026) */
  linha1: string;
  linha2: string;
  em: string;
  pessoa: { uid: string; nome: string } | null;
  empresas: string[];
  /** a página que resolve: a REINF do Fiscal (quem foi cobrado) ou o Painel do DP (quem cobrou) */
  caminho: string;
  atrasada: boolean;
  /** as cobranças que esta notificação mostra (a execução do DP e os ids): lida a notificação, ficam vistas */
  cobrancas?: { ex: t.Execucao; ids: string[] }[];
  /** o grupo das cobradas: cada cobrança dele. O lido e o avisado são por cobrança, então o grupo que só encolheu não é novo */
  membros?: { id: string; cobrancas?: ReinfNaNotificacao['cobrancas'] }[];
}

/** as cobranças da notificação (a sozinha é ela mesma) */
export const membrosDaReinf = (i: ReinfNaNotificacao) => i.membros ?? [{ id: i.id, cobrancas: i.cobrancas }];

/**
 * Os ids que o grupo tinha até 22/12/2026 ("a mais nova|quantas"): o guardado neste navegador com eles ainda vale. O número é o
 * de quando foi visto, igual ou maior que o de agora (o grupo só encolhe sem mudar a mais nova).
 */
export const idsAntigosDaReinf = (i: ReinfNaNotificacao): string[] =>
  i.tipo === 'cobrada' ? Array.from({ length: 60 }, (_, k) => membrosDaReinf(i)[0].id + '|' + (membrosDaReinf(i).length + k)) : [];

/** As que ainda não viraram aviso: a que tem alguma cobrança não avisada (o resto, pelo próprio id). */
export function reinfNaoAvisadas(itens: readonly ReinfNaNotificacao[], ja: readonly string[]): ReinfNaNotificacao[] {
  const vistas = new Set(ja);
  return itens.filter(i => membrosDaReinf(i).some(m => !vistas.has(m.id)) && !idsAntigosDaReinf(i).some(x => vistas.has(x)));
}

const comp = (d: Date, k: number) => { const x = new Date(d.getFullYear(), d.getMonth() + k, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
const nomeDaEmpresa = (ex: { codigo: number | null; empresa: string }) => (ex.codigo != null ? ex.codigo + ' – ' : '') + ex.empresa;
/** "40 – MADEIREIRA": o código e a primeira palavra (a lista da 2ª linha) */
const curtoDaEmpresa = (n: string) => n.replace(/^(\d+ – \S+).*$/, '$1');
const diaEMes = (dataNaTela: string) => dataNaTela.slice(0, 5);
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const SETE_DIAS = 7 * 864e5;

export function useReinfNasNotificacoes(): ReinfNaNotificacao[] {
  const ligada = useNovidade('cobrar-reinf');
  const repo = useRepo();
  useVersaoDoRepo();
  const eu = useTarefasDelegadas().eu();
  const uid = ligada ? eu?.uid || '' : '';
  const hoje = new Date();
  // a REINF do mês anterior é a que vence neste mês (dia 15)
  const doLembrete = comp(hoje, -1);
  const clientes = useClientesDoDp(doLembrete).clientes;
  const daPessoa = useEmpresasDaPessoa();
  if (!uid) return [];
  const comps = [comp(hoje, -2), doLembrete, comp(hoje, 0)];
  const execucoes = comps.flatMap(c => repo.execucoes(c, 'dp'));
  const itens: ReinfNaNotificacao[] = [];
  for (const x of t.reinfCobradasDe(execucoes, uid)) {
    const c = x.execucao.competencia, prazo = t.prazoDaReinfNaTela(c);
    const atrasada = t.diasParaOPrazoDaReinf(c, hoje) < 0;
    itens.push({
      id: 'reinf|cobrada|' + x.execucao.empresa + '|' + c + '|' + x.cobranca.id, tipo: 'cobrada', atrasada,
      curto: x.cobranca.por + ' cobrou a REINF de ' + x.execucao.empresa,
      texto: x.cobranca.por + ' (DP) cobrou a REINF de ' + nomeDaEmpresa(x.execucao) + ', competência ' + t.rotuloCompetencia(c) + '. Prazo: ' + prazo
        + (atrasada ? ' (já venceu)' : '') + '. Transmita e marque em Fiscal › REINF' + (x.vezes > 1 ? '. Esta é a ' + x.vezes + 'ª cobrança.' : '.'),
      linha1: x.cobranca.por + ' cobrou a REINF da ' + nomeDaEmpresa(x.execucao),
      linha2: (atrasada ? 'O prazo venceu em ' : 'Transmita até ') + diaEMes(prazo) + (x.vezes > 1 ? ' · ' + x.vezes + 'ª cobrança' : ''),
      em: x.cobranca.em, pessoa: { uid: x.cobranca.porUid, nome: x.cobranca.por }, empresas: [nomeDaEmpresa(x.execucao)],
      caminho: caminhoDaPagina('fiscal', 'reinf') + '?competencia=' + c,
      cobrancas: [{ ex: x.execucao, ids: t.cobrancasDaReinf(x.execucao).filter(y => y.paraUid === uid && !y.vistaEm).map(y => y.id) }],
    });
  }
  for (const x of t.reinfCobradasTransmitidas(execucoes, uid)) {
    if (hoje.getTime() - new Date(x.em).getTime() > SETE_DIAS) continue;
    const c = x.execucao.competencia;
    itens.push({
      id: 'reinf|transmitida|' + x.execucao.empresa + '|' + c + '|' + x.cobranca.id, tipo: 'transmitida', atrasada: false,
      curto: x.por + ' transmitiu a REINF de ' + x.execucao.empresa,
      texto: x.por + ' transmitiu a REINF de ' + nomeDaEmpresa(x.execucao) + ', competência ' + t.rotuloCompetencia(c) + ', que você cobrou em ' + quando(x.cobranca.em) + '.',
      linha1: x.por + ' transmitiu a REINF da ' + nomeDaEmpresa(x.execucao),
      linha2: 'Você cobrou em ' + quando(x.cobranca.em) + ' · ' + t.rotuloCompetencia(c),
      em: x.em, pessoa: { uid: x.cobranca.paraUid, nome: x.cobranca.para }, empresas: [nomeDaEmpresa(x.execucao)],
      caminho: caminhoDaPagina('dp', 'obrigacoes') + '?competencia=' + c,
    });
  }
  // o lembrete das REINF da pessoa que faltam (todas, também as já cobradas pelo DP), montado na hora com a lista de agora
  // (Vitor, 14/12/2026: "sempre manda com o dia atualizado"): quem marcou ontem ou agora sai; o de ontem não fica
  if (daPessoa.carregada && repo.carregada(doLembrete, 'dp')) {
    const minhas = clientes.filter(c => c.reinfAutorizada && daPessoa.minha({ nome: c.nomeNaTela, codigo: c.codigo }, 'fiscal', doLembrete))
      .map(c => ({ codigo: c.codigo, nome: c.nomeNaTela }));
    const l = t.lembreteDaReinf(doLembrete, minhas, repo.execucoes(doLembrete, 'dp'), hoje);
    if (l) {
      const faltam = l.faltam.map(e => nomeDaEmpresa({ codigo: e.codigo, empresa: e.nome }));
      const lista = faltam.map(curtoDaEmpresa);
      itens.push({
        // um por dia (o id muda com o dia): o de ontem some; o texto acompanha a lista de agora (o aviso na tela, uma vez por dia)
        id: 'reinf|lembrete|' + doLembrete + '|' + l.dia, tipo: 'lembrete', atrasada: l.dias === 0,
        linha1: 'REINF não transmitida · ' + (faltam.length === 1 ? faltam[0] : faltam.length + ' empresas'),
        linha2: (l.dias > 0 ? l.contagem + ' para o prazo (' + diaEMes(l.prazo) + ')' : 'Hoje é o último dia') + ' · ' + lista.slice(0, 6).join(', ') + (lista.length > 6 ? ' e mais ' + (lista.length - 6) : ''),
        curto: l.contagem + ': REINF de ' + t.rotuloCompetencia(doLembrete) + ' não transmitida em ' + faltam.length + (faltam.length === 1 ? ' empresa' : ' empresas'),
        texto: l.contagem + ' para o prazo da REINF de ' + t.rotuloCompetencia(doLembrete) + ' (' + l.prazo + '). Não transmitida: ' + faltam.join('; ') + '. Transmita e marque em Fiscal › REINF, no nads.',
        em: new Date(l.dia + 'T08:00:00').toISOString(), pessoa: null, empresas: faltam,
        caminho: caminhoDaPagina('fiscal', 'reinf') + '?competencia=' + doLembrete,
      });
    }
  }
  return juntar(itens).sort((a, b) => b.em.localeCompare(a.em));
}

/**
 * A cobrança de várias empresas de uma vez (o "Cobrar REINF" da tabela) vira uma notificação só: as da mesma pessoa, do mesmo
 * mês e do mesmo dia juntam ("Sávio cobrou a REINF de 42 empresas"); a transmissão também. Na cobrada, os membros dizem se entrou
 * alguma nova.
 */
export function juntar(itens: ReinfNaNotificacao[]): ReinfNaNotificacao[] {
  const grupos = new Map<string, ReinfNaNotificacao[]>();
  const fora: ReinfNaNotificacao[] = [];
  for (const i of itens) {
    if (i.tipo === 'lembrete') { fora.push(i); continue; }
    const c = i.caminho.split('competencia=')[1] || '';
    const k = i.tipo + '|' + (i.pessoa?.uid || '') + '|' + c + '|' + t.delegadas.hojeIso(new Date(i.em)) + '|' + (i.tipo === 'transmitida' ? i.curto.split(' transmitiu ')[0] : '');
    grupos.set(k, [...(grupos.get(k) || []), i]);
  }
  for (const [k, g] of grupos) {
    if (g.length === 1) { fora.push(g[0]); continue; }
    const um = g.sort((a, b) => b.em.localeCompare(a.em))[0];
    const empresas = g.flatMap(i => i.empresas).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    const lista = empresas.map(curtoDaEmpresa);
    const listaCurta = lista.slice(0, 6).join(', ') + (lista.length > 6 ? ' e mais ' + (lista.length - 6) : '');
    const quem = um.tipo === 'cobrada' ? um.pessoa?.nome || '' : um.curto.split(' transmitiu ')[0];
    const competencia = k.split('|')[2];
    const linha1 = um.tipo === 'cobrada' ? quem + ' cobrou a REINF de ' + g.length + ' empresas' : quem + ' transmitiu a REINF de ' + g.length + ' empresas que você cobrou';
    fora.push({
      ...um, id: um.id + '|' + g.length, empresas, cobrancas: g.flatMap(i => i.cobrancas || []), ...(um.tipo === 'cobrada' ? { membros: g.map(i => ({ id: i.id, cobrancas: i.cobrancas })) } : {}), atrasada: g.some(i => i.atrasada), linha1, curto: linha1,
      linha2: (um.tipo === 'cobrada' ? um.linha2.split(' · ')[0] + ' · ' : t.rotuloCompetencia(competencia) + ' · ') + listaCurta,
      texto: linha1 + ' (' + t.rotuloCompetencia(competencia) + '): ' + empresas.join('; ') + '.' + (um.tipo === 'cobrada' ? ' ' + um.linha2.split(' · ')[0] + '. Transmita e marque em Fiscal › REINF.' : ''),
    });
  }
  return fora;
}

const CHAVE = 'nads-reinf-avisadas:';
function avisadas(uid: string): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(CHAVE + uid) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}
function guardar(uid: string, ids: string[]) {
  try { localStorage.setItem(CHAVE + uid, JSON.stringify(ids.slice(-1000))); } catch { /* avisa de novo na próxima */ }
}
function notificar(titulo: string, texto: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const n = new Notification(titulo, { body: texto, tag: 'nads-reinf' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* o navegador não deixou: fica o aviso na tela */ }
}

/**
 * O visto da cobrança (Vitor, 14/12/2026: "deixa um historico de cobranca tbm, se foi visualizada a notificacao"): o lido das
 * Notificações mora só neste navegador; quando o responsável fiscal lê (ou arquiva) a cobrança, a hora vai para a cobrança na
 * execução do DP, e quem cobrou vê no Painel do DP.
 */
function useVistoDaReinf(itens: readonly ReinfNaNotificacao[], eu: { uid: string; nome: string } | null) {
  const repo = useRepo();
  const lidas = useLidasDaCaixa(eu?.uid || '');
  const gravadas = useRef(new Set<string>());
  const faltam = eu ? itens.filter(i => i.tipo === 'cobrada').flatMap(membrosDaReinf).filter(m => lidas.has('q' + m.id)).flatMap(m => m.cobrancas || [])
    .filter(c => c.ids.some(id => !gravadas.current.has((c.ex.empresa + '|' + c.ex.competencia) + '|' + id))) : [];
  const marca = faltam.map(c => (c.ex.empresa + '|' + c.ex.competencia) + ':' + c.ids.join('.')).join(',');
  useEffect(() => {
    if (!eu || !faltam.length) return;
    const agora = new Date();
    for (const c of faltam) {
      const ids = c.ids.filter(id => !gravadas.current.has((c.ex.empresa + '|' + c.ex.competencia) + '|' + id));
      for (const id of ids) gravadas.current.add((c.ex.empresa + '|' + c.ex.competencia) + '|' + id);
      const r = t.marcarCobrancasVistas(c.ex, ids, eu, agora);
      if (r) repo.gravar(r.execucao, r.evento, c.ex);
    }
  // a marca diz tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
}

/** O aviso na tela (e no computador) quando chega uma cobrança da REINF, a transmissão da que a pessoa cobrou ou o lembrete do dia. */
export function useAvisoDaReinf(): void {
  const itens = useReinfNasNotificacoes();
  const { aviso } = useRetorno();
  const eu = useTarefasDelegadas().eu();
  const uid = eu?.uid || '';
  useVistoDaReinf(itens, eu ? { uid: eu.uid, nome: eu.nome } : null);
  const marca = uid + ':' + itens.map(i => i.id).join(',');
  useEffect(() => {
    if (!uid || !itens.length) return;
    const ja = avisadas(uid);
    const novos = reinfNaoAvisadas(itens, ja);
    // cada cobrança fica guardada, também a do grupo já avisado com o id de antes: transmitida a mais nova, o resto não reavisa
    const faltaGuardar = itens.flatMap(membrosDaReinf).map(m => m.id).filter(id => !ja.includes(id));
    if (faltaGuardar.length) guardar(uid, [...ja, ...faltaGuardar]);
    if (!novos.length) return;
    const um = novos[0];
    const titulo = novos.length > 1 ? novos.length + ' avisos da REINF' : um.tipo === 'cobrada' ? 'Cobrança da REINF' : um.tipo === 'transmitida' ? 'REINF transmitida' : 'Lembrete da REINF';
    const texto = novos.length > 1 ? novos.map(i => i.linha1).slice(0, 3).join(' · ') + '. Veja nas Notificações.' : um.linha1 + ' · ' + um.linha2;
    aviso({ tom: um.tipo === 'transmitida' && novos.length === 1 ? 'ok' : 'info', icone: 'sino', titulo, texto });
    notificar(titulo, texto);
  // os ids dizem tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
}
