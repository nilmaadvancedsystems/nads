// O "Importar no SCI" do minimum (07/12/2026): manda a planilha ao robô do PC, confere linha por linha pela chave e corrige só a
// errada. Cada importação guarda como as linhas devem ficar; o que falta fazer vira uma fila (excluir pela chave, importar as certas
// numa planilha nova, conferir), um pedido ao robô de cada vez. Tudo fica guardado por empresa neste navegador: fechar a tela no meio
// não perde nada, e ao voltar ela segue de onde parou. Deu erro, para: o caminho de volta é sempre o Conferir, que olha o SCI e diz o
// que falta. Só para o dono do robô (robosDePc), pela conta.
import { sci } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { cancelarSeEsperando, ouvirPedidoNoSci, pedirImportacaoNoSci, type PedidoNoSci } from '../../dados/importarNoSci.firestore';
import { useFilaDoPc } from '../../dados/filaDoPc';
import { pedirExclusaoNoSci, pedirLancamentosDoSci, planilhaDoFiscal, roboDePcDoUsuario } from '../../dados/notasDoFiscal.firestore';
import { marcarPedidoFeito, semConectar, useConexaoDoRobo } from '../../dados/useConexaoDoRobo';
import { useEsperaDoPc } from '../../dados/useEsperaDoPc';
import { loteParaAPlanilha } from './loteDaPlanilha';
import { consultaDaContabilizacao, gravarConsultaDaContabilizacao } from './RazaoDoSci';

export type Passo =
  | { tipo: 'excluir'; chave: string; ano: string }
  /** lote: reservado no banco antes do pedido (a tela que fechou no meio segue com o mesmo) */
  | { tipo: 'importar'; ids: string[]; lote?: string; ano?: string }
  | { tipo: 'conferir'; competencia: string };

export interface Importacao {
  id: string;
  origem: string;
  criadoEm: string;
  /** os lotes que ela usou, o último no fim */
  lotes: string[];
  linhas: sci.LinhaImportada[];
  /** os lançamentos com problema, que não foram */
  deFora: number;
  fila: Passo[];
  /** quantos passos a fila tinha no começo (o "2 de 5") */
  total: number;
  /** muda a cada fila nova: o mesmo passo nunca é pedido duas vezes na mesma aba */
  vez: string;
  /** o pedido ao robô do primeiro passo da fila */
  pedido?: string;
  /** parou: o porquê */
  parou?: string;
  conferidoEm?: string;
}

/** o que a pessoa escolheu mandar e ainda não confirmou */
export interface Rascunho { origem: string; linhas: sci.LinhaImportada[]; deFora: number; repetidos: number }

const CHAVE = 'nads-minimum-importar-sci-v1|';
const MAX = 8;
function ler(codigo: number | null): Importacao[] {
  if (codigo == null) return [];
  try { const l = JSON.parse(localStorage.getItem(CHAVE + codigo) || '[]') as Importacao[]; return Array.isArray(l) ? l : []; } catch { return []; }
}
/** sem espaço, as mais antigas saem; a da frente (a que anda) tem de caber: sem ela guardada, não se pede nada ao robô */
function gravar(codigo: number, lista: readonly Importacao[]): Importacao[] {
  for (let l = lista.slice(0, MAX); l.length; l = l.slice(0, -1)) {
    try { localStorage.setItem(CHAVE + codigo, JSON.stringify(l)); return l; } catch { /* sem espaço: tenta com menos */ }
  }
  throw new Error('Este navegador está sem espaço para guardar a importação.');
}
const erroDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useImportarNoSci(o: { codigo: number | null; empresa: string }) {
  const { codigo, empresa } = o;
  const doPc = roboDePcDoUsuario();
  const disponivel = !!doPc && codigo != null;
  const { aviso } = useRetorno();
  const [lista, setLista] = useState<Importacao[]>(() => ler(codigo));
  const [aberta, setAberta] = useState(false);
  const [vendo, setVendo] = useState('');
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [pedido, setPedido] = useState<PedidoNoSci | null>(null);
  // uma aba só conduz a fila da empresa (navigator.locks): duas abas não pedem a mesma coisa
  const [minhaVez, setMinhaVez] = useState(false);

  useEffect(() => {
    setLista(ler(codigo)); setAberta(false); setVendo(''); setRascunho(null); setPedido(null);
    if (codigo == null) return;
    const ouvir = (e: StorageEvent) => { if (e.key === CHAVE + codigo) setLista(ler(codigo)); };
    window.addEventListener('storage', ouvir);
    return () => window.removeEventListener('storage', ouvir);
  }, [codigo]);
  useEffect(() => {
    if (!disponivel || codigo == null) return;
    if (!navigator.locks) { setMinhaVez(true); return; }
    const desistir = new AbortController();
    let soltar = () => {};
    navigator.locks.request('nads-importar-sci-' + codigo, { signal: desistir.signal }, () => {
      setLista(ler(codigo)); setMinhaVez(true);
      return new Promise<void>(r => { soltar = r; });
    }).catch(() => { /* saiu da tela antes da vez */ });
    return () => { desistir.abort(); soltar(); setMinhaVez(false); };
  }, [disponivel, codigo]);

  /** muda uma importação no que está guardado (a verdade) e na tela */
  const naTela = useRef(codigo);
  naTela.current = codigo;
  const mudar = useCallback((id: string, muda: (i: Importacao) => Importacao) => {
    if (codigo == null) return;
    const l = gravar(codigo, ler(codigo).map(i => (i.id === id ? muda(i) : i)));
    // a resposta que chegou depois de trocar de empresa só fica guardada
    if (naTela.current === codigo) setLista(l);
  }, [codigo]);

  const andando = lista.find(i => i.fila.length > 0 && !i.parou) || null;
  const passo = andando?.fila[0] || null;
  const parar = useCallback((id: string, porque: string, mais: (i: Importacao) => Partial<Importacao> = () => ({})) =>
    mudar(id, i => ({ ...i, ...mais(i), fila: [], pedido: undefined, parou: porque })), [mudar]);

  // ---- o passo sem pedido: pede ao robô
  const pedidos = useRef(new Set<string>());
  const idDoAndando = andando?.id || '';
  const idDoPedido = andando?.pedido || '';
  const marca = passo ? (andando?.vez || '') + '|' + (andando?.fila.length || 0) : '';
  useEffect(() => {
    if (!minhaVez || codigo == null || !marca || idDoPedido || pedidos.current.has(marca)) return;
    pedidos.current.add(marca);
    const i = ler(codigo).find(x => x.id === idDoAndando);
    const p = i?.fila[0];
    if (!i || !p || i.pedido) { setLista(ler(codigo)); return; }
    void (async () => {
      try {
        let id = '';
        if (p.tipo === 'excluir') id = await pedirExclusaoNoSci({ codigo, empresa, lote: p.chave.slice(0, sci.TAMANHO_DA_BASE_DO_LOTE), chave: p.chave, ano: p.ano });
        else if (p.tipo === 'conferir') id = await pedirLancamentosDoSci({ codigo, empresa, competencia: p.competencia });
        else {
          const vao = new Set(p.ids);
          const ls = i.linhas.filter(l => vao.has(l.id)).map(l => l.lancamento);
          let { lote, ano } = p;
          if (!lote || !ano) {
            lote = await loteParaAPlanilha({ codigo, empresa, lancamentos: ls, origem: i.origem, aviso }) || '';
            if (!lote) { parar(i.id, 'Não consegui o número do lote. Nada foi para o SCI.', x => ({ linhas: x.linhas.map(l => (vao.has(l.id) ? { ...l, situacao: 'faltando', copias: 0 } : l)) })); return; }
            ano = String(sci.anoDaPlanilha(ls).ano);
            const chaves = new Map(p.ids.map((x, n) => [x, sci.chaveDoLancamento(lote as string, n + 1)]));
            // o lote e as chaves ficam guardados antes do pedido
            mudar(i.id, x => ({
              ...x, lotes: [...x.lotes, lote as string], fila: [{ ...p, lote, ano }, ...x.fila.slice(1)],
              linhas: x.linhas.map(l => (vao.has(l.id) ? { ...l, chave: chaves.get(l.id) as string, ano: ano as string, situacao: 'esperando', diferencas: [], copias: 0, mudada: false } : l)),
            }));
          }
          id = await pedirImportacaoNoSci({ codigo, empresa, lote, ano, origem: i.origem, planilha: sci.planilhaDoSci(ls, lote), linhas: ls.length });
        }
        marcarPedidoFeito(id);
        mudar(i.id, x => ({ ...x, pedido: id }));
      } catch (e) {
        const negado = /permission|insufficient/i.test(erroDe(e));
        parar(i.id, (negado ? 'O banco recusou o pedido: falta publicar a permissão do Importar no SCI.' : erroDe(e)) + (p.tipo === 'importar' ? ' Nada foi para o SCI.' : ''),
          x => (p.tipo === 'importar' ? { linhas: x.linhas.map(l => (p.ids.includes(l.id) ? { ...l, situacao: 'faltando', copias: 0 } : l)) } : {}));
      }
    })();
  }, [minhaVez, codigo, empresa, marca, idDoPedido, idDoAndando, aviso, mudar, parar]);

  // ---- o pedido do passo: acompanha até o fim
  useEffect(() => {
    setPedido(null);
    if (!idDoPedido) return;
    return ouvirPedidoNoSci(idDoPedido, setPedido, e => { if (minhaVez) parar(idDoAndando, 'Perdi o pedido ao robô: ' + e.message + '. Confira no SCI.'); });
  }, [idDoPedido, idDoAndando, minhaVez, parar]);
  const terminou = useRef('');
  useEffect(() => {
    if (!minhaVez || codigo == null || !pedido || pedido.id !== idDoPedido || !['pronto', 'erro', 'cancelado'].includes(pedido.status) || terminou.current === pedido.id) return;
    const i = ler(codigo).find(x => x.id === idDoAndando);
    const p = i?.fila[0];
    if (!i || !p || i.pedido !== pedido.id) return;
    terminou.current = pedido.id;
    if (pedido.status !== 'pronto') {
      const porque = pedido.status === 'cancelado' ? 'Cancelado.' : 'O robô parou: ' + pedido.erro + (/[.!?]$/.test(pedido.erro) ? '' : '.');
      if (p.tipo !== 'importar') parar(i.id, porque + (p.tipo === 'excluir' ? ' Confira no SCI para ver o que já saiu.' : ''));
      else if (pedido.comecou) parar(i.id, porque + ' O SCI pode ter gravado uma parte: olhe a tela dele e confira antes de importar de novo.');
      else parar(i.id, porque + ' Nada foi para o SCI.', x => ({ linhas: x.linhas.map(l => (p.ids.includes(l.id) ? { ...l, situacao: 'faltando', copias: 0 } : l)) }));
      return;
    }
    if (p.tipo === 'excluir') {
      mudar(i.id, x => ({ ...x, pedido: undefined, fila: x.fila.slice(1), linhas: x.linhas.map(l => (l.chave === p.chave ? { ...l, copias: Math.max(0, l.copias - 1) } : l)) }));
      return;
    }
    if (p.tipo === 'importar') { mudar(i.id, x => ({ ...x, pedido: undefined, fila: x.fila.slice(1) })); return; }
    void (async () => {
      try {
        const lidos = sci.lerConsultaDoSci(await (await planilhaDoFiscal(pedido)).arrayBuffer());
        if (!lidos) throw new Error('a planilha que voltou não é a consulta do SCI');
        mudar(i.id, x => ({ ...x, pedido: undefined, fila: x.fila.slice(1), conferidoEm: new Date().toISOString(), linhas: sci.conferirImportacao(x.linhas, lidos) }));
        // a Contabilização que já tem a consulta fica com o período em dia
        const antes = consultaDaContabilizacao(codigo);
        if (antes) gravarConsultaDaContabilizacao(codigo, { ...antes, importadoEm: new Date().toISOString(), lancamentos: sci.juntarConsultas(antes.lancamentos, lidos, p.competencia).lancamentos });
        setVendo(i.id); setAberta(true);
      } catch (e) { parar(i.id, 'Não consegui ler o que o SCI tem: ' + erroDe(e) + '.'); }
    })();
  }, [minhaVez, codigo, pedido, idDoPedido, idDoAndando, mudar, parar]);

  const fila = useFilaDoPc(pedido);
  const espera = useEsperaDoPc(pedido, 'sci');
  const conexao = useConexaoDoRobo(pedido, espera);

  const atual = lista.find(i => i.id === vendo) || lista[0] || null;
  /** põe a fila nova na importação; uma de cada vez por empresa */
  function comecar(id: string, passos: Passo[]) {
    if (!passos.length || andando) return;
    conexao.limpar();
    try { mudar(id, i => ({ ...i, fila: passos, total: passos.length, vez: crypto.randomUUID(), pedido: undefined, parou: undefined })); } catch (e) { aviso({ tom: 'erro', titulo: 'Não comecei', texto: erroDe(e) }); }
  }
  const correcao = atual ? sci.correcaoDaImportacao(atual.linhas) : { excluir: [], importar: [] };

  return {
    disponivel, rotulo: doPc?.rotulo || '',
    aberta, abrir: () => setAberta(true), fechar: () => { setAberta(false); setRascunho(null); },
    lista, atual, ver: setVendo,
    /** a que está com o robô, o passo dela e o andamento */
    andando, passo, pct: pedido?.pct || 0, etapa: pedido?.etapa || '', conectando: !pedido || semConectar(pedido), fila, espera,
    podeCancelar: !!pedido && pedido.status === 'pendentePc' && minhaVez,
    outraAba: !!andando && !minhaVez,
    erroDaConexao: conexao.erro,
    cancelar: () => { if (pedido) void cancelarSeEsperando(pedido.id).then(c => { if (!c) aviso({ tom: 'info', titulo: 'O robô já começou', texto: 'Este passo vai até o fim, para o SCI não ficar pela metade.' }); }, (e: unknown) => aviso({ tom: 'erro', titulo: 'Não consegui cancelar', texto: erroDe(e) })); },
    rascunho,
    /** o botão das telas: mostra o que vai e espera a confirmação */
    preparar(lancamentos: readonly sci.LancamentoSci[], origem: string) {
      const linhas = sci.linhasParaImportar(lancamentos);
      const deFora = lancamentos.length - linhas.length;
      if (!linhas.length) { aviso({ tom: 'info', titulo: 'Nenhum lançamento pronto', texto: 'Os que têm problema não vão para o SCI. Acerte e tente de novo.' }); return; }
      if (linhas.length > sci.MAX_LANCAMENTOS_POR_LOTE) { aviso({ tom: 'info', titulo: 'Muitos lançamentos para um lote', texto: 'São ' + linhas.length + ' prontos; cabem ' + sci.MAX_LANCAMENTOS_POR_LOTE + ' por vez. Divida em dois.' }); return; }
      const { anos } = sci.anoDaPlanilha(lancamentos);
      if (anos.length > 1) { aviso({ tom: 'info', titulo: 'Um ano por vez', texto: 'Os lançamentos prontos são de ' + anos.join(' e ') + '. O lote é de um ano só.' }); return; }
      setRascunho({ origem, linhas, deFora, repetidos: sci.jaImportados(linhas, ler(codigo).flatMap(i => i.linhas)) });
      setAberta(true);
    },
    confirmar() {
      if (!rascunho || codigo == null || andando) return;
      const passos: Passo[] = [{ tipo: 'importar', ids: rascunho.linhas.map(l => l.id) }, { tipo: 'conferir', competencia: sci.competenciaDaConferencia(rascunho.linhas) }];
      const nova: Importacao = { id: crypto.randomUUID(), origem: rascunho.origem, criadoEm: new Date().toISOString(), lotes: [], linhas: rascunho.linhas, deFora: rascunho.deFora, fila: passos, total: passos.length, vez: crypto.randomUUID() };
      conexao.limpar();
      try { setLista(gravar(codigo, [nova, ...ler(codigo)])); setVendo(nova.id); setRascunho(null); } catch (e) { aviso({ tom: 'erro', titulo: 'Não comecei', texto: erroDe(e) }); }
    },
    desistir: () => { setRascunho(null); if (!lista.length) setAberta(false); },
    correcao,
    conferir: () => { if (atual) comecar(atual.id, [{ tipo: 'conferir', competencia: sci.competenciaDaConferencia(atual.linhas) }]); },
    /** exclui pela chave as erradas, importa as certas numa planilha nova e confere */
    corrigir() {
      if (!atual) return;
      const problema = sci.problemaDaCorrecao(atual.linhas, correcao.importar);
      if (problema) { aviso({ tom: 'info', titulo: 'Falta acertar', texto: problema }); return; }
      comecar(atual.id, [
        ...correcao.excluir.map(e => ({ tipo: 'excluir' as const, ...e })),
        ...(correcao.importar.length ? [{ tipo: 'importar' as const, ids: correcao.importar }] : []),
        { tipo: 'conferir', competencia: sci.competenciaDaConferencia(atual.linhas) },
      ]);
    },
    /** a linha como a pessoa quer que fique no SCI (só depois de conferida) */
    editar(id: string, m: Partial<sci.LancamentoSci>) {
      if (!atual || atual.fila.length) return;
      mudar(atual.id, i => ({ ...i, linhas: i.linhas.map(l => (l.id === id && l.situacao !== 'esperando' ? { ...l, mudada: true, lancamento: { ...l.lancamento, ...m } } : l)) }));
    },
    /** fica como está no SCI: a diferença some e não volta na próxima conferência */
    aceitar(id: string) {
      if (!atual || atual.fila.length) return;
      mudar(atual.id, i => ({ ...i, linhas: i.linhas.map(l => (l.id === id && l.situacao === 'diferente' ? { ...l, situacao: 'certo', aceitas: l.diferencas.join('|'), diferencas: [], mudada: false } : l)) }));
    },
    /** a que falta e não é para ir: sai da lista (o múltiplo, inteiro, só quando nenhuma partida está no SCI) */
    tirar(id: string) {
      if (!atual || atual.fila.length) return;
      const grupo = id.split('.')[0];
      if (atual.linhas.some(l => l.id.split('.')[0] === grupo && l.situacao !== 'faltando')) { aviso({ tom: 'info', titulo: 'O múltiplo está no SCI', texto: 'Uma parte dele já está lá: corrija em vez de tirar da lista.' }); return; }
      mudar(atual.id, i => ({ ...i, linhas: i.linhas.filter(l => l.id.split('.')[0] !== grupo) }));
    },
  };
}

export type ImportarNoSci = ReturnType<typeof useImportarNoSci>;
export const ContextoImportarNoSci = createContext<ImportarNoSci | null>(null);
export const useImportadorDoSci = () => useContext(ContextoImportarNoSci);
