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
import { useEffect } from 'react';
import { useNovidade } from '../../../comum/novidades';
import { useRepo, useTarefasDelegadas, useVersaoDoRepo } from '../dados/repo';
import { useEmpresasDaPessoa } from '../telas/empresas/andamento';
import { useClientesDoDp } from '../telas/dp/useClientesDoDp';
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
}

const comp = (d: Date, k: number) => { const x = new Date(d.getFullYear(), d.getMonth() + k, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
const nomeDaEmpresa = (ex: { codigo: number | null; empresa: string }) => (ex.codigo != null ? ex.codigo + ' – ' : '') + ex.empresa;
/** "40 – MADEIREIRA": o código e a primeira palavra (a lista da 2ª linha) */
const curtoDaEmpresa = (n: string) => n.replace(/^(\d+ – \S+).*$/, '$1');
const diaEMes = (dataNaTela: string) => dataNaTela.slice(0, 5);
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** o lembrete começa 2 dias antes do prazo (dia 13, com o prazo no 15) e vai até o dia do prazo */
const ANTES = 2, DEPOIS = 0;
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
  // o lembrete das REINF da pessoa que faltam (todas, também as já cobradas pelo DP)
  const dias = t.diasParaOPrazoDaReinf(doLembrete, hoje);
  if (dias <= ANTES && dias >= -DEPOIS && daPessoa.carregada && repo.carregada(doLembrete, 'dp')) {
    const doMes = repo.execucoes(doLembrete, 'dp');
    const faltam = clientes.filter(c => c.reinfAutorizada && daPessoa.minha({ nome: c.nomeNaTela, codigo: c.codigo }, 'fiscal', doLembrete))
      .filter(c => !t.reinfTransmitida(doMes.find(e => e.empresa === c.nomeNaTela)))
      .map(c => nomeDaEmpresa({ codigo: c.codigo, empresa: c.nomeNaTela }));
    if (faltam.length) {
      const prazo = t.prazoDaReinfNaTela(doLembrete);
      const contagem = dias > 1 ? 'Faltam ' + t.notificacao.dias(dias) : dias === 1 ? 'Falta 1 dia' : 'Vence hoje';
      const lista = faltam.map(curtoDaEmpresa);
      const dia = t.delegadas.hojeIso(hoje);
      itens.push({
        id: 'reinf|lembrete|' + doLembrete + '|' + dia, tipo: 'lembrete', atrasada: dias <= 0,
        linha1: 'REINF não transmitida · ' + (faltam.length === 1 ? faltam[0] : faltam.length + ' empresas'),
        linha2: (dias > 0 ? contagem + ' para o prazo (' + diaEMes(prazo) + ')' : 'Hoje é o último dia') + ' · ' + lista.slice(0, 6).join(', ') + (lista.length > 6 ? ' e mais ' + (lista.length - 6) : ''),
        curto: contagem + ': REINF de ' + t.rotuloCompetencia(doLembrete) + ' não transmitida em ' + faltam.length + (faltam.length === 1 ? ' empresa' : ' empresas'),
        texto: contagem + ' para o prazo da REINF de ' + t.rotuloCompetencia(doLembrete) + ' (' + prazo + '). Não transmitida: ' + faltam.join('; ') + '. Transmita e marque em Fiscal › REINF, no nads.',
        em: new Date(dia + 'T08:00:00').toISOString(), pessoa: null, empresas: faltam,
        caminho: caminhoDaPagina('fiscal', 'reinf') + '?competencia=' + doLembrete,
      });
    }
  }
  return juntar(itens).sort((a, b) => b.em.localeCompare(a.em));
}

/**
 * A cobrança de várias empresas de uma vez (o "Cobrar REINF" da tabela) vira uma notificação só: as da mesma pessoa, do mesmo
 * mês e do mesmo dia juntam ("Sávio cobrou a REINF de 42 empresas"); a transmissão também. O id muda quando entra empresa nova.
 */
function juntar(itens: ReinfNaNotificacao[]): ReinfNaNotificacao[] {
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
      ...um, id: um.id + '|' + g.length, empresas, atrasada: g.some(i => i.atrasada), linha1, curto: linha1,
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
  try { localStorage.setItem(CHAVE + uid, JSON.stringify(ids.slice(-200))); } catch { /* avisa de novo na próxima */ }
}
function notificar(titulo: string, texto: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const n = new Notification(titulo, { body: texto, tag: 'nads-reinf' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* o navegador não deixou: fica o aviso na tela */ }
}

/** O aviso na tela (e no computador) quando chega uma cobrança da REINF, a transmissão da que a pessoa cobrou ou o lembrete do dia. */
export function useAvisoDaReinf(): void {
  const itens = useReinfNasNotificacoes();
  const { aviso } = useRetorno();
  const uid = useTarefasDelegadas().eu()?.uid || '';
  const marca = uid + ':' + itens.map(i => i.id).join(',');
  useEffect(() => {
    if (!uid || !itens.length) return;
    const ja = avisadas(uid);
    const novos = itens.filter(i => !ja.includes(i.id));
    if (!novos.length) return;
    const um = novos[0];
    const titulo = novos.length > 1 ? novos.length + ' avisos da REINF' : um.tipo === 'cobrada' ? 'Cobrança da REINF' : um.tipo === 'transmitida' ? 'REINF transmitida' : 'Lembrete da REINF';
    const texto = novos.length > 1 ? novos.map(i => i.linha1).slice(0, 3).join(' · ') + '. Veja nas Notificações.' : um.linha1 + ' · ' + um.linha2;
    aviso({ tom: um.tipo === 'transmitida' && novos.length === 1 ? 'ok' : 'info', icone: 'sino', titulo, texto });
    notificar(titulo, texto);
    guardar(uid, [...ja, ...novos.map(i => i.id)]);
  // os ids dizem tudo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marca]);
}
