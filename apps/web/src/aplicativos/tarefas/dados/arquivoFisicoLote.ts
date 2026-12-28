// As gravações em lote do arquivo físico (23/12/2026, a tela refeita): cadastrar, mover, guardar, devolver e entregar várias de
// uma vez, em cima do contrato que já existe (criar e mudar: uma transação por caixa). No máximo 5 ao mesmo tempo e 200 por
// lote, com o andamento e o resultado de cada item. Repetir não duplica: o que já está feito volta como feito. Se o disjuntor
// de gravação pausar a aba, o lote para e o que sobrou volta com o motivo. Nenhuma destas funções lança erro.
import { arquivoFisico as af, formatos } from '@nads/core';
import type { MudancaNaCaixa, RepoArquivoFisico } from './arquivoFisico';

export const LIMITE_DO_LOTE = 200;
export const GRAVACOES_AO_MESMO_TEMPO = 5;

/** O que o lote usa do repositório. */
export type RepoDoLote = Pick<RepoArquivoFisico, 'criar' | 'mudar' | 'impressos' | 'confirmarArquivamento'>;

export interface AndamentoDoLote { feitos: number; total: number; /** '8 de 14' */ texto: string }

export interface OpcoesDoLote {
  /** quem está gravando (o operador) */
  quem: string;
  aoAndar?: (a: AndamentoDoLote) => void;
  /** o relógio (os testes trocam) */
  agora?: () => Date;
}

export interface ResultadoDoItem {
  /** a chave do item pedido: a da linha, a do alvo ou o id da caixa ou do impresso */
  chave: string;
  /** o id da caixa ('' em removerDaFila) */
  caixa: string;
  feito: boolean;
  /** por que não deu; '' quando deu */
  motivo: string;
}

export interface ResultadoDoLote {
  /** um por item, na ordem do pedido */
  itens: ResultadoDoItem[];
  feitos: number;
  falhas: number;
  /** o lote nem começou (vazio, ou mais de 200): nada foi gravado; '' quando rodou */
  problema: string;
  /** gravou, mas a fila A arquivar não foi atualizada: o aviso para o toast; '' quando está tudo certo */
  aviso: string;
}

/** Cadastra as novas e move as que já existiam (LoteMontado.itens). Os impressos que entram nas caixas novas saem da fila. */
export function gravarLote(repo: RepoDoLote, itens: readonly af.ItemDoLote[], o: OpcoesDoLote): Promise<ResultadoDoLote> {
  return executar(itens.map((x, i) => ({
    indices: [i], chaves: [x.chave], caixa: x.tipo === 'mover' ? x.caixa : af.idDaCaixa(x.rascunho as af.Caixa),
    fazer: async (l: Lote) => {
      if (x.tipo === 'mover') return [await mover(repo, x.caixa, x.local, l)];
      const c = af.caixaDoItem(x, l.quem, l.agora());
      let problema = await repo.criar(c);
      // a resposta de antes se perdeu (a rede caiu depois de gravar): a caixa que está lá é esta mesma
      if (problema && /já existe/i.test(problema) && await ehADoLote(repo, c, l.quem)) problema = '';
      if (!problema) {
        const guardados = new Set(c.envelopes.map(e => af.codigoDoEnvelope({ codigo: c.codigo, departamento: e.departamento, competencia: e.competencia })));
        await confirmar(repo, repo.impressos().lista.filter(i => guardados.has(i.id)).map(i => i.id), c.id, l);
      }
      return [problema];
    },
  })), o);
}

/** Muda várias caixas de lugar. `local`: 'Prateleira 3 · Fileira 2' (rotuloDoLugar). A chave é o id da caixa. */
export function moverVarias(repo: RepoDoLote, caixas: readonly string[], local: string, o: OpcoesDoLote): Promise<ResultadoDoLote> {
  return executar(caixas.map((id, i) => ({ indices: [i], chaves: [id], caixa: id, fazer: async (l: Lote) => [await mover(repo, id, local, l)] })), o);
}

/** Guarda os envelopes marcados (agruparPorCaixa), uma gravação por caixa, e confirma o arquivamento de cada um. A chave é o id da caixa. */
export function guardarVarios(repo: RepoDoLote, grupos: readonly af.GuardarNaCaixa[], o: OpcoesDoLote): Promise<ResultadoDoLote> {
  // cada envelope é mais uma gravação (a confirmação na fila): o limite conta os envelopes, não as caixas
  const envelopes = grupos.reduce((n, g) => n + g.envelopes.length, 0);
  return executar(grupos.map((g, i) => ({
    indices: [i], chaves: [g.caixa], caixa: g.caixa,
    fazer: async (l: Lote) => {
      const problema = await mudar(repo, g.caixa, atual => {
        const r = af.guardarEnvelopes(atual, g.envelopes, l.quem, l.agora());
        return { caixa: r.caixa, problema: r.problema || (r.novos ? '' : JA_FEITO) };
      });
      if (!problema) await confirmar(repo, g.envelopes.map(af.codigoDoEnvelope), g.caixa, l);
      return [problema];
    },
  })), o, envelopes);
}

/** Registra a volta de vários (caixas inteiras e envelopes), uma gravação por caixa. ItemRetirado e CoisaFora servem de alvo. */
export function devolverVarios(repo: RepoDoLote, alvos: readonly af.AlvoNaCaixa[], o: OpcoesDoLote): Promise<ResultadoDoLote> {
  const porCaixa = new Map<string, number[]>();
  alvos.forEach((a, i) => { const l = porCaixa.get(a.caixa); if (l) l.push(i); else porCaixa.set(a.caixa, [i]); });
  return executar([...porCaixa].map(([caixa, indices]) => ({
    indices, chaves: indices.map(i => alvos[i].chave), caixa,
    fazer: async (l: Lote) => {
      let motivos: string[] = [];
      const problema = await mudar(repo, caixa, atual => {
        // a transação pode rodar mais de uma vez: a conta recomeça a cada uma
        let c = atual, mudou = false;
        motivos = indices.map(i => {
          const { envelope } = alvos[i].alvo;
          const e = envelope == null ? null : c.envelopes.find(x => x.id === envelope);
          if (envelope != null && !e) return 'Esse envelope não está nesta caixa.';
          if (!af.retiradaAberta(e ? e.retiradas : c.retiradas)) return ''; // já voltou
          const r = af.devolver(c, alvos[i].alvo, l.quem, l.agora());
          if (!r.problema) { c = r.caixa; mudou = true; }
          return r.problema;
        });
        return { caixa: c, problema: mudou ? '' : JA_FEITO };
      });
      return problema ? indices.map(() => problema) : motivos;
    },
  })), o);
}

/**
 * Registra a entrega de várias caixas ao cliente, com o mesmo nome de quem recebeu. Quem chama garante que é o admin e que
 * confirmou. `data` (AAAA-MM-DD) é o dia em que o cliente levou, quando se registra depois; sem ela, hoje.
 */
export function entregarVarias(repo: RepoDoLote, caixas: readonly string[], para: string, o: OpcoesDoLote, data?: string): Promise<ResultadoDoLote> {
  // confere antes de gravar: a data errada iria para todas as caixas de uma vez
  const problemaDaData = data === undefined ? '' : problemaDaEntregaEm(data, formatos.diaEmBrasilia(o.agora ? o.agora() : new Date()));
  if (problemaDaData) return Promise.resolve(semComecar(problemaDaData));
  return executar(caixas.map((id, i) => ({
    indices: [i], chaves: [id], caixa: id,
    fazer: async (l: Lote) => [await mudar(repo, id, atual => {
      if (atual.devolvidaEm && para.trim() && atual.devolvidaPara === para.trim()) return { caixa: atual, problema: JA_FEITO };
      // o texto do core diz 'voltou', da tela de hoje; na nova, para o cliente é sempre 'entregar'
      if (atual.devolvidaEm) return { caixa: atual, problema: 'A caixa já foi entregue ao cliente.' };
      const agora = l.agora();
      const r = entregar(atual, l.quem, para, data ?? formatos.diaEmBrasilia(agora), agora);
      // atualizadaEm é o instante, não a data pura (que aparecia como a véspera, às 21h)
      return r.problema ? r : { caixa: { ...r.caixa, atualizadaEm: agora }, problema: '' };
    })],
  })), o);
}

/** "Remover da fila": o impresso por engano sai da fila sem ir para caixa nenhuma (reimprimir põe de volta). A chave é o id do impresso. */
export function removerDaFila(repo: RepoDoLote, impressos: readonly string[], o: OpcoesDoLote): Promise<ResultadoDoLote> {
  return executar(impressos.map((id, i) => ({ indices: [i], chaves: [id], caixa: '', fazer: async (l: Lote) => [await repo.confirmarArquivamento(id, '', l.quem, l.agora())] })), o);
}

// ---------------------------------------------------------------------------------------------------------------------
// por dentro
// ---------------------------------------------------------------------------------------------------------------------

/** A mudança que não tem o que mudar: devolvida como problema, o repositório não grava nada; aqui ela conta como feita. */
const JA_FEITO = 'já estava feito';
/** O começo da mensagem do disjuntor (comum/disjuntorDeGravacao.ts, mensagemDoDisparo): o repositório só passa o texto adiante. */
const PAUSADA = /^Gravação pausada por segurança/;

/** devolverAoCliente ganhou o instante como quinto argumento no conserto da tela atual; assim vale antes e depois de juntar. */
const entregar: (c: af.Caixa, quem: string, para: string, hoje: string, agora: string) => { caixa: af.Caixa; problema: string } = af.devolverAoCliente;

/** Um lote rodando: quem, o relógio, e o motivo da parada quando o disjuntor pausa a aba. */
interface Lote { quem: string; agora: () => string; parado: string; semConfirmar: number }

/** Uma gravação e os itens do pedido que ela resolve; `fazer` devolve o motivo de cada um ('' quando deu). */
interface Tarefa { indices: number[]; chaves: string[]; caixa: string; fazer: (l: Lote) => Promise<string[]> }

async function mudar(repo: RepoDoLote, id: string, f: MudancaNaCaixa): Promise<string> {
  const problema = await repo.mudar(id, f);
  return problema === JA_FEITO ? '' : problema;
}

const mover = (repo: RepoDoLote, id: string, local: string, l: Lote) => mudar(repo, id, atual => {
  const r = af.mudarDeLugar(atual, local, l.quem, l.agora());
  return { caixa: r.caixa, problema: r.jaEstava ? JA_FEITO : r.problema };
});

/** A caixa que já existe com este id é a que este lote gravou numa tentativa anterior? Só lê: a mudança sempre recusa. */
async function ehADoLote(repo: RepoDoLote, c: af.Caixa, quem: string): Promise<boolean> {
  let mesma = false;
  await repo.mudar(c.id, atual => {
    mesma = atual.atualizadaPor === quem && atual.arquivadaEm === c.arquivadaEm && atual.observacoes === c.observacoes && atual.tipo === c.tipo && af.mesmoLocal(atual.local, c.local)
      && atual.envelopes.length === c.envelopes.length && c.envelopes.every(e => atual.envelopes.some(x => x.competencia === e.competencia));
    return { caixa: atual, problema: JA_FEITO };
  });
  return mesma;
}

/** Tira da fila A arquivar os que entraram na caixa. A caixa já está gravada: a falha aqui vira aviso, não desfaz o item. */
async function confirmar(repo: RepoDoLote, ids: readonly string[], caixa: string, l: Lote): Promise<void> {
  for (const id of ids) {
    let problema = l.parado;
    if (!problema) {
      try { problema = await repo.confirmarArquivamento(id, caixa, l.quem, l.agora()); } catch (e) { problema = mensagem(e); }
    }
    if (PAUSADA.test(problema)) l.parado = problema;
    if (problema) l.semConfirmar++;
  }
}

/** O lote que nem começou: nada gravado, só o motivo. */
const semComecar = (problema: string): ResultadoDoLote => ({ itens: [], feitos: 0, falhas: 0, problema, aviso: '' });

/** Antes disto o ano foi digitado errado (0226 no lugar de 2026). */
const PRIMEIRA_ENTREGA = '2000-01-01';

/** A data da entrega escrita na tela: um dia que existe (30/02 não passa), que não é antigo demais e que não está no futuro. */
function problemaDaEntregaEm(data: string, hoje: string): string {
  const d = new Date(data + 'T00:00:00.000Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== data || data < PRIMEIRA_ENTREGA) return 'Data inválida.';
  return data > hoje ? 'A data da entrega não pode ser depois de hoje.' : '';
}

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e)) || 'Não deu para gravar.';

/** Roda as tarefas, no máximo GRAVACOES_AO_MESMO_TEMPO de cada vez. `peso`: o que conta para o limite (os itens, se não vier). */
async function executar(tarefas: readonly Tarefa[], o: OpcoesDoLote, peso?: number): Promise<ResultadoDoLote> {
  const total = tarefas.reduce((n, t) => n + t.indices.length, 0);
  const quantos = peso ?? total;
  if (!quantos) return semComecar('Nada para gravar.');
  if (quantos > LIMITE_DO_LOTE) return semComecar('São ' + quantos + ' de uma vez, e o limite é ' + LIMITE_DO_LOTE + '. Grave em partes.');

  const l: Lote = { quem: o.quem, agora: () => (o.agora ? o.agora() : new Date()).toISOString(), parado: '', semConfirmar: 0 };
  const itens = new Array<ResultadoDoItem>(total);
  let andados = 0;
  const andar = (n: number) => {
    andados += n;
    try { o.aoAndar?.({ feitos: andados, total, texto: andados + ' de ' + total }); } catch { /* o andamento é só da tela: não para a gravação */ }
  };
  let proxima = 0;
  const trabalhar = async () => {
    while (proxima < tarefas.length) {
      const t = tarefas[proxima++];
      let motivos: string[];
      if (l.parado) motivos = t.indices.map(() => l.parado);
      else {
        try { motivos = await t.fazer(l); } catch (e) { const m = mensagem(e); motivos = t.indices.map(() => m); }
        l.parado ||= motivos.find(m => PAUSADA.test(m)) || '';
        andar(t.indices.length);
      }
      t.indices.forEach((i, n) => { itens[i] = { chave: t.chaves[n], caixa: t.caixa, feito: !motivos[n], motivo: motivos[n] }; });
    }
  };
  andar(0);
  await Promise.all(Array.from({ length: Math.min(GRAVACOES_AO_MESMO_TEMPO, tarefas.length) }, trabalhar));
  const feitos = itens.filter(i => i.feito).length;
  return {
    itens, feitos, falhas: total - feitos, problema: '',
    aviso: !l.semConfirmar ? '' : l.semConfirmar === 1 ? 'Gravou, mas a baixa da etiqueta impressa falhou.' : 'Gravou, mas a baixa de ' + l.semConfirmar + ' etiquetas impressas falhou.',
  };
}
