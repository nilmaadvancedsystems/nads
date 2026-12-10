// O robô do PC de uma pessoa na Central dos robôs (Vitor, 07/12/2026: "coloca meu robô na central de robôs, para eu consultar se
// precisar"). Só para ver: ele não escuta os comandos da Central (robo/alterdata-no-pc.js não liga o central.js), então não entra no
// catálogo, na pausa geral nem nos alertas. O sinal é o do Alterdata (robo/alterdata.maquinas.<pc>) e o trabalho são os pedidos da conta
// do dono (pedidosAlterdata, os do Alterdata e os do SCI). PC desligado não é problema: fica cinza, não pede atenção.
import { haQuanto, type AtividadeDoRobo } from '../entregas';
import { mesEAno, type IdMaquina, type MaquinaDaCentral, type RoboDaCentral, type SituacaoDaMaquina, type SituacaoDoRoboNaCentral } from './central';
import { ROBOS_DE_PC, type RoboDePc } from './robosDePc';

/** O pedido do robô do PC, só com o que a tela usa (a planilha da importação não vem junto). */
export interface PedidoDoPc {
  id: string; status: string; tipo: string; codigo: string; conta: string; relatorio: string; excluir: boolean; competencia: string; ate: string;
  uid: string; onde: string; criadoEm: string; inicioEm: string; fimEm: string; etapa: string; pct: number | null; erro: string;
}
export interface SinalDoPc { em: string; contabil: string; fiscal: string }
export interface DocsDosPcs { sinais: Record<string, SinalDoPc>; pedidos: PedidoDoPc[] }
export const SEM_PCS: DocsDosPcs = { sinais: {}, pedidos: [] };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const txt = (v: unknown) => (v == null ? '' : String(v));
const MIN = 60 * 1000;

export function lerSinaisDosPcs(d: Obj | null | undefined): Record<string, SinalDoPc> {
  const saida: Record<string, SinalDoPc> = {};
  for (const [k, v] of Object.entries(obj(d?.maquinas))) { const x = obj(v); saida[k] = { em: txt(x.em), contabil: txt(x.contabil), fiscal: txt(x.fiscal) }; }
  return saida;
}

export function lerPedidoDoPc(id: string, d: Obj): PedidoDoPc {
  const a = obj(d.andamento);
  return {
    id, status: txt(d.status), tipo: txt(d.tipo) || 'balancete', codigo: txt(d.codigo), conta: txt(d.conta), relatorio: txt(d.relatorio),
    excluir: /^excluir/.test(txt(obj(d.lancamento).acao)), competencia: txt(d.competencia), ate: txt(d.ate), uid: txt(d.criadoPorUid), onde: txt(d.onde),
    criadoEm: txt(d.criadoEm), inicioEm: txt(d.inicioEm), fimEm: txt(d.fimEm), etapa: txt(a.etapa), pct: typeof a.pct === 'number' ? a.pct : null, erro: txt(d.erro),
  };
}

const TIPOS: Record<string, string> = {
  mensal: 'balancete e razão', balancete: 'balancete da Conferência', balancetePeriodo: 'balancete', balanceteDinamico: 'balancete mês a mês',
  importar: 'importar lançamentos', substituirContas: 'substituir contas', integracaoContabil: 'notas do Fiscal para o Contábil', lucrosReinf: 'lucros no REINF', olhar: 'olhar a tela', abrirPrograma: 'abrir um programa', rescisaoDp: 'rescisão do DP', inssFuncionarioDp: 'INSS por funcionário do DP', feriasDp: 'férias do DP', folhaDp: 'folha do DP',
  pagamentosReceita: 'guias na Receita', sciLancamentos: 'lançamentos do SCI', sciBalancete: 'balancete do SCI', sciExcluir: 'excluir no SCI', sciImportar: 'importar no SCI',
};
const RELATORIOS: Record<string, string> = { entradas: 'Entradas', saidas: 'Saídas', tomados: 'Tomados', prestados: 'Prestados' };

/** "237: razão da 40101 (01/2026 a 10/2026)" */
export function textoDoPedidoDoPc(p: PedidoDoPc): string {
  const oque = p.tipo === 'razaoConta' ? (p.excluir ? 'excluir lançamentos da ' : 'razão da ') + p.conta
    : p.tipo === 'fiscal' ? (RELATORIOS[p.relatorio] || 'notas') + ' do Fiscal' : TIPOS[p.tipo] || p.tipo;
  const meses = p.competencia ? mesEAno(p.competencia) + (p.ate && p.ate !== p.competencia ? ' a ' + mesEAno(p.ate) : '') : '';
  return (p.codigo ? p.codigo + ': ' + oque : oque.charAt(0).toUpperCase() + oque.slice(1)) + (meses ? ' (' + meses + ')' : '');
}

const PROGRAMA: Record<string, string> = { ok: 'aberto', login: 'na tela de login', fechado: 'fechado', abrindo: 'abrindo', dois: 'aberto duas vezes', erro: 'sem resposta' };

/** A máquina e o robô de um PC, como a Central desenha. `agora`: o relógio do PC pode estar adiantado, e a hora nunca passa dele. */
export function roboNoPc(pc: RoboDePc, docs: DocsDosPcs, agora = Date.now()): { maquina: SituacaoDaMaquina; robo: SituacaoDoRoboNaCentral } {
  const ate = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) && t > agora ? new Date(agora).toISOString() : iso; };
  const sinal = docs.sinais[pc.maquina] || null;
  const em = sinal ? ate(sinal.em) : '';
  const idade = em ? agora - Date.parse(em) : Infinity;
  const meus = docs.pedidos.filter(p => p.uid === pc.uid && (!p.onde || p.onde === pc.maquina));
  const fazendo = meus.filter(p => p.status === 'trabalhando');
  const esperando = meus.filter(p => p.status === 'pendentePc' || p.status === 'pendente').sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  // o sinal sai a cada 5 min sem mudança; num pedido comprido, o andamento dele é o sinal
  const vivo = idade <= 12 * MIN || fazendo.some(p => agora - Date.parse(p.inicioEm || p.criadoEm) < 15 * MIN);
  const id = pc.maquina as IdMaquina;
  const maquina: MaquinaDaCentral = { id, nome: 'PC do ' + pc.rotulo, curto: pc.rotulo, em: 'no PC do ' + pc.rotulo, host: pc.maquina, onde: 'No PC do ' + pc.rotulo, batimento: '', icone: 'monitor', soVer: true };
  const robo: RoboDaCentral = {
    id: pc.maquina, nome: 'Robô do ' + pc.rotulo, maquina: id, icone: 'monitor', logo: 'alterdata', cor: ['hsl(4 80% 58%)', 'hsl(4 75% 46%)'],
    descricao: 'Faz os pedidos do ' + pc.rotulo + ' no Alterdata e no SCI abertos no PC.', tags: [], fila: pc.maquina, tipos: [], tarefas: [], pausavel: false, limpavel: false, soVer: true,
  };
  const atividades: AtividadeDoRobo[] = meus.filter(p => (p.status === 'pronto' || p.status === 'erro') && p.fimEm).sort((a, b) => b.fimEm.localeCompare(a.fimEm))
    .map(p => ({ id: p.id, em: ate(p.fimEm), robo: 'pc', maquina: pc.maquina, tipo: pc.maquina, texto: textoDoPedidoDoPc(p), detalhe: p.status === 'erro' ? p.erro.slice(0, 200) : '', erro: p.status === 'erro' }));
  const dia = new Date(agora).toDateString();
  const parado = !vivo && esperando.some(p => p.status === 'pendentePc');
  return {
    maquina: { maquina, tom: vivo ? 'ok' : 'neutro', rotulo: vivo ? 'Ligada' : sinal ? 'Sem sinal' : 'Sem informação', sinal: em ? haQuanto(em, agora) : 'nunca', host: pc.maquina, versao: '', sinais: null, semGancho: [] },
    robo: {
      robo, tom: parado ? 'aviso' : vivo ? 'ok' : 'neutro', rotulo: fazendo.length ? 'Trabalhando' : vivo ? 'Funcionando' : 'Desligado',
      motivo: parado ? 'Tem pedido esperando e o robô do PC está sem sinal.' : '',
      fila: { esperando: esperando.length, andamento: fazendo.length, espera: esperando.length ? haQuanto(ate(esperando[0].criadoEm), agora) : '', erro: '' },
      agora: fazendo.map(p => textoDoPedidoDoPc(p) + (p.etapa ? ', ' + p.etapa : '') + (p.pct != null ? ' (' + Math.round(p.pct) + '%)' : '')),
      ultimo: atividades.find(a => !a.erro) || null, ultimoErro: atividades.find(a => a.erro) || null,
      errosHoje: atividades.filter(a => a.erro && new Date(a.em).toDateString() === dia).length, pausa: null,
      noPc: {
        atividades, naFila: esperando.map(p => ({ id: p.id, texto: textoDoPedidoDoPc(p) })),
        programas: vivo && sinal ? [{ nome: 'Contábil', estado: PROGRAMA[sinal.contabil] || sinal.contabil }, { nome: 'Fiscal', estado: PROGRAMA[sinal.fiscal] || sinal.fiscal }].filter(x => x.estado) : [],
      },
    },
  };
}

export const robosNosPcs = (docs: DocsDosPcs, agora = Date.now()) => ROBOS_DE_PC.map(pc => roboNoPc(pc, docs, agora));
