// O que as páginas A arquivar, Retirados e Entrega ao cliente guardam além do useArquivoNovo (23/12/2026): as marcadas de cada
// uma, a entrega em preparo, o 50 por vez e o que não gravou.
import { arquivoFisico as af, financeiro, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useRef, useState } from 'react';
import { imprimirRecibo } from './imprimirRecibo';
import { LINHAS_POR_VEZ, type ArquivoNovo } from './useArquivoNovo';
import { useImpressao } from './useImpressao';

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : n + ' ' + varios);

/**
 * As marcadas de uma lista: só valem as que continuam nela (o filtro esconde, não desmarca). `marcaveis`: o id e quando a coisa
 * entrou na lista; a que saiu e voltou (devolvida e retirada de novo, impressa outra vez) entra desmarcada.
 */
export function useMarcadas(marcaveis: ReadonlyMap<string, string>) {
  const [marcas, setMarcas] = useState<ReadonlyMap<string, string>>(new Map());
  const marcadas = useMemo(() => [...marcaveis.keys()].filter(id => marcas.get(id) === marcaveis.get(id)), [marcaveis, marcas]);
  return {
    marcadas,
    esta: (id: string) => marcaveis.has(id) && marcas.get(id) === marcaveis.get(id),
    por(quais: readonly string[], sim: boolean) {
      setMarcas(antes => { const n = new Map(antes); for (const id of quais) { if (sim) n.set(id, marcaveis.get(id) ?? ''); else n.delete(id); } return n; });
    },
    soEstas(quais: readonly string[]) { setMarcas(new Map(quais.map(id => [id, marcaveis.get(id) ?? '']))); },
  };
}

/** Os grupos até completar as linhas que cabem. A lista que muda de filtro recomeça. */
export function useAosPoucos<G extends { itens: readonly unknown[] }>(grupos: readonly G[], filtro: string) {
  const [abertas, setAbertas] = useState({ filtro, quantas: LINHAS_POR_VEZ });
  const quantas = abertas.filtro === filtro ? abertas.quantas : LINHAS_POR_VEZ;
  const total = grupos.reduce((n, g) => n + g.itens.length, 0);
  const mostrados = useMemo(() => {
    let cabem = quantas;
    const r: G[] = [];
    for (const g of grupos) {
      if (cabem <= 0) break;
      r.push({ ...g, itens: g.itens.slice(0, cabem) });
      cabem -= g.itens.length;
    }
    return r;
  }, [grupos, quantas]);
  return { mostrados, faltam: Math.max(0, total - quantas), mostrarMais() { setAbertas({ filtro, quantas: quantas + LINHAS_POR_VEZ }); } };
}

/** O que não gravou: a frase e as coisas que ela cita. */
interface Falha { texto: string; coisas: readonly string[] }

/**
 * As falhas do último lote. A que já se resolveu por outro caminho (o botão da linha, outra pessoa) sai sozinha: só fica a de
 * alguma coisa que ainda espera. `esperam`: as que esperam agora, sem o filtro de texto (esconder não é resolver).
 */
function useFalhas(esperam: () => readonly string[]) {
  const [todas, setFalhas] = useState<readonly Falha[]>([]);
  const ainda = new Set(todas.length ? esperam() : []);
  return { falhas: todas.filter(f => f.coisas.some(c => ainda.has(c))).map(f => f.texto), setFalhas, limparFalhas() { setFalhas([]); } };
}

/** a coisa e quando entrou na lista: a que saiu e voltou já é outra */
const doImpresso = (x: af.ItemDaFila) => x.id + '|' + x.impresso.impressoEm;
const daRetirada = (x: af.CoisaFora) => x.chave + '|' + x.retirada.em;

// ---------------------------------------------------------------------------------------------------------------------
// A arquivar
// ---------------------------------------------------------------------------------------------------------------------

export function useAArquivar(vm: ArquivoNovo, fila: af.FilaParaArquivar) {
  const { toast, modal } = useRetorno();
  const { falhas, setFalhas, limparFalhas } = useFalhas(() => af.itensDaFila(af.filaParaArquivar(vm.impressos, vm.caixas, '', vm.agora)).map(doImpresso));
  const itens = useMemo(() => af.itensDaFila(fila), [fila]);
  // só se marca o que tem uma caixa possível; com mais de uma, a pessoa escolhe no menu da linha, que já guarda
  const marcaveis = useMemo(() => itens.filter(x => x.destino).map(x => x.id), [itens]);
  const m = useMarcadas(useMemo(() => new Map(itens.filter(x => x.destino).map(x => [x.id, x.impresso.impressoEm])), [itens]));
  const lista = useAosPoucos(fila.grupos, vm.textoDaPagina);
  return {
    ...lista, falhas, limparFalhas,
    marcaveis, marcadas: m.marcadas, estaMarcado: m.esta, marcar: m.por, desmarcar() { m.soEstas([]); },
    /** os do grupo que dá para marcar */
    marcaveisDe: (grupo: string) => (fila.grupos.find(g => g.chave === grupo)?.itens || []).filter(x => x.destino).map(x => x.id),
    async guardarMarcados() {
      const quais = new Set(m.marcadas);
      const pedidos = itens.filter(x => quais.has(x.id));
      const { grupos } = af.agruparPorCaixa(pedidos, {});
      const r = await vm.lote.guardar(grupos);
      if (r.problema) return;
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      const guardados = grupos.filter(g => !naoDeu.has(g.caixa)).reduce((n, g) => n + g.envelopes.length, 0);
      // o número se repete por ano e por departamento: a frase leva também o que está na etiqueta
      const daEtiqueta = new Map(pedidos.map(x => [x.destino?.id, [x.destino?.caixa.ano, x.destino?.caixa.tipo].filter(Boolean).join(' · ')]));
      setFalhas(grupos.filter(g => naoDeu.has(g.caixa)).map(g => ({
        texto: g.rotulo + ' · ' + daEtiqueta.get(g.caixa) + ': ' + naoDeu.get(g.caixa),
        coisas: pedidos.filter(x => x.destino?.id === g.caixa).map(doImpresso),
      })));
      // o que não gravou continua marcado, para tentar de novo; o que o filtro esconde também
      m.por(pedidos.filter(x => !naoDeu.has(x.destino?.id || '')).map(x => x.id), false);
      if (guardados && !r.aviso) toast(plural(guardados, '1 envelope guardado.', 'envelopes guardados.'));
    },
    async remover(x: af.ItemDaFila) {
      const sim = await modal<boolean>({
        icone: 'alert', titulo: 'Remover o envelope ' + x.envelope + ' da fila?',
        texto: x.ref.codigo + ' ' + x.impresso.nome + ' · ' + x.ref.departamento + '. É para a etiqueta impressa por engano: o envelope não vai para caixa nenhuma. Imprimir de novo põe ele de volta na fila.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Remover', valor: true, variante: 'btn-danger' }],
      });
      if (!sim) return;
      const r = await vm.lote.removerDaFila([x.id]);
      if (r.problema) return;
      toast(r.falhas ? r.itens[0]?.motivo || 'Não deu para remover.' : 'Envelope ' + x.envelope + ' removido da fila.');
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Retirados
// ---------------------------------------------------------------------------------------------------------------------

/** 'Envelope 03/2026 · Caixa 001 · 2026 · PJ-F'; a caixa inteira, só 'Caixa 001 · 2024 · PJ-F' */
export const oQueLevou = (x: af.ItemRetirado) => (x.envelope ? x.oQue + ' · ' : '') + x.rotuloDaCaixa;

export function useRetirados(vm: ArquivoNovo, retirados: af.Retirados) {
  const { toast } = useRetorno();
  const { falhas, setFalhas, limparFalhas } = useFalhas(() => vm.caixas.flatMap(c => af.coisasFora(c, vm.agora)).map(daRetirada));
  const itens = useMemo(() => retirados.grupos.flatMap(g => g.itens), [retirados]);
  const marcaveis = useMemo(() => itens.map(x => x.chave), [itens]);
  const m = useMarcadas(useMemo(() => new Map(itens.map(x => [x.chave, x.retirada.em])), [itens]));
  const lista = useAosPoucos(retirados.grupos, vm.textoDaPagina);
  return {
    ...lista, falhas, limparFalhas,
    marcaveis, marcadas: m.marcadas, estaMarcado: m.esta, marcar: m.por, desmarcar() { m.soEstas([]); },
    marcaveisDe: (grupo: string) => (retirados.grupos.find(g => g.chave === grupo)?.itens || []).map(x => x.chave),
    async devolverMarcados() {
      const quais = new Set(m.marcadas);
      const pedidos = itens.filter(x => quais.has(x.chave));
      const r = await vm.lote.devolver(pedidos);
      if (r.problema) return;
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      setFalhas(pedidos.filter(x => naoDeu.has(x.chave)).map(x => ({ texto: x.daCaixa.codigo + ' · ' + oQueLevou(x) + ': ' + naoDeu.get(x.chave), coisas: [daRetirada(x)] })));
      m.por(pedidos.filter(x => !naoDeu.has(x.chave)).map(x => x.chave), false);
      if (r.feitos) toast(plural(r.feitos, '1 devolução registrada.', 'devoluções registradas.'));
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Entrega ao cliente
// ---------------------------------------------------------------------------------------------------------------------

/** A entrega em preparo. As caixas que vão são as marcadas. */
interface EntregaEmPreparo {
  /** a empresa em que o formulário abriu; null: no alto da lista, pelas marcadas */
  codigo: number | null;
  para: string;
  /** dd/mm/aaaa */
  dataTexto: string;
}

/** Quantas empresas a pergunta escreve por extenso. */
const EMPRESAS_NA_PERGUNTA = 5;

const dataBr = (iso: string) => iso.split('-').reverse().join('/');

/** Antes disto o ano foi digitado errado (0226 no lugar de 2026): a mesma regra de quem grava (dados/arquivoFisicoLote.ts). */
const PRIMEIRA_ENTREGA = '2000-01-01';

/** O dia da entrega. Sem data escrita, vale hoje; a de depois de hoje e a que não existe não passam. */
function lerData(texto: string, hoje: string): { dia: string; problema: string } {
  if (!texto) return { dia: hoje, problema: '' };
  const dia = texto.split('/').reverse().join('-');
  if (texto.length < 10) return { dia: '', problema: 'Data incompleta.' };
  if (!financeiro.dataValida(dia) || dia < PRIMEIRA_ENTREGA) return { dia: '', problema: 'Data inválida.' };
  return dia > hoje ? { dia: '', problema: 'A data da entrega não pode ser depois de hoje.' } : { dia, problema: '' };
}

export function useDevolucao(vm: ArquivoNovo, devolucao: af.Devolucao) {
  const { toast, modal } = useRetorno();
  const { gerando, imprimir } = useImpressao();
  const [abertas, setAbertas] = useState({ filtro: vm.textoDaPagina, quantas: LINHAS_POR_VEZ });
  const quantas = abertas.filtro === vm.textoDaPagina ? abertas.quantas : LINHAS_POR_VEZ;
  const [entrega, setEntrega] = useState<EntregaEmPreparo | null>(null);
  const { falhas, setFalhas, limparFalhas } = useFalhas(() => vm.caixas.filter(c => !af.saiuDoEscritorio(c)).map(c => c.id));
  // o formulário some e volta com o filtro: só o que a pessoa acabou de abrir pega o cursor
  const acabouDeAbrir = useRef(false);
  // a empresa vem sempre inteira: a entrega dela vale para as caixas à vista
  const mostrados = useMemo(() => {
    const r: af.GrupoDaDevolucao[] = [];
    let n = 0;
    for (const g of devolucao.grupos) { if (n >= quantas) break; r.push(g); n += g.caixas.length; }
    return r;
  }, [devolucao, quantas]);
  const marcaveis = useMemo(() => devolucao.grupos.flatMap(podemSair), [devolucao]);
  const m = useMarcadas(useMemo(() => new Map(marcaveis.map(id => [id, ''])), [marcaveis]));
  const vao = new Set(m.marcadas);
  /** as empresas das marcadas, cada uma só com as caixas que vão */
  const empresas = devolucao.grupos.map(g => ({ ...g, caixas: g.caixas.filter(c => vao.has(c.id)) })).filter(g => g.caixas.length);
  const escolhidas = empresas.flatMap(g => g.caixas);
  const caixas = escolhidas.map(c => c.caixa);

  const hoje = formatos.diaEmBrasilia(vm.agora);
  const { dia, problema: problemaDaData } = lerData(entrega?.dataTexto ?? '', hoje);
  const para = entrega?.para.trim() ?? '';
  const pronta = vm.admin && !!entrega && escolhidas.length > 0 && !problemaDaData && !vm.ocupado;
  // o filtro pode esconder a empresa em que o formulário abriu: com outras marcadas, ele vai para o alto
  const naEmpresa = entrega && mostrados.some(g => g.codigo === entrega.codigo) ? entrega.codigo : null;

  return {
    mostrados, falhas, limparFalhas,
    faltam: devolucao.mostrados - mostrados.reduce((n, g) => n + g.caixas.length, 0),
    mostrarMais() { setAbertas({ filtro: vm.textoDaPagina, quantas: quantas + LINHAS_POR_VEZ }); },
    marcaveis, marcadas: m.marcadas, estaMarcado: m.esta, marcar: m.por,
    /** as da empresa que podem sair */
    marcaveisDe: podemSair,
    /** as marcadas são de mais de uma empresa: quantas */
    empresas: empresas.length,

    /** o código da empresa com o formulário aberto embaixo dela */
    naEmpresa,
    /** o formulário aberto no alto da lista */
    noAlto: !!entrega && naEmpresa == null && (entrega.codigo == null || escolhidas.length > 0),
    para: entrega?.para ?? '', dataTexto: entrega?.dataTexto ?? '', problemaDaData,
    mudar(campos: Partial<Pick<EntregaEmPreparo, 'para' | 'dataTexto'>>) { setEntrega(e => (e ? { ...e, ...campos } : e)); },
    /** com a empresa: marca as caixas dela que podem sair (e só elas); sem empresa: vão as que já estão marcadas */
    comecar(g: af.GrupoDaDevolucao | null) {
      setFalhas([]);
      acabouDeAbrir.current = true;
      if (g) m.soEstas(podemSair(g));
      setEntrega({ codigo: g?.codigo ?? null, para: '', dataTexto: dataBr(hoje) });
    },
    /** o formulário chama ao aparecer: true uma vez só, quando foi a pessoa que o abriu */
    pegarOCursor() { const sim = acabouDeAbrir.current; acabouDeAbrir.current = false; return sim; },
    /** as que o Entregar da empresa marcou saem com ele; as que a pessoa marcou ficam */
    cancelar() { if (entrega?.codigo != null) m.soEstas([]); setEntrega(null); },
    desmarcar() { m.soEstas([]); if (entrega?.codigo == null) setEntrega(null); },

    folhas: af.folhasDoRecibo(caixas),
    podeImprimir: pronta && !gerando,
    /** pode sair antes de registrar, para o cliente assinar; sem o nome, fica o risco para escrever à mão */
    imprimirORecibo() { if (pronta) void imprimir(() => imprimirRecibo({ caixas, recebidoPor: para, entreguePor: vm.eu, data: dia }), 'o recibo'); },

    podeEntregar: pronta && !!para,
    async entregar() {
      if (!pronta || !para) return;
      const n = escolhidas.length;
      const resto = empresas.length - EMPRESAS_NA_PERGUNTA;
      const quais = empresas.slice(0, EMPRESAS_NA_PERGUNTA).map(g => g.codigo + ' ' + g.nome + ': ' + af.caixasEscritas(g.caixas.map(c => c.caixa)));
      if (resto > 0) quais.push(resto === 1 ? 'E mais 1 empresa.' : 'E mais ' + resto + ' empresas.');
      const sim = await modal<boolean>({
        icone: 'alert', titulo: 'Entregar ' + af.rotuloDeCaixas(n) + ' ao cliente?',
        texto: quais.join(' ') + ' Quem recebeu: ' + para + ', em ' + dataBr(dia) + '. Depois de registrar, não dá mais para mexer ' + (n === 1 ? 'nesta caixa.' : 'nestas caixas.'),
        // btn-danger: o foco nasce no ×, e o segundo Enter de quem acabou de escrever o nome não entrega nada
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Entregar', valor: true, variante: 'btn-danger' }],
      });
      if (!sim) return;
      const r = await vm.lote.entregar(escolhidas.map(c => c.id), para, dia);
      if (r.problema) return;
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      setFalhas(empresas.flatMap(g => g.caixas.filter(c => naoDeu.has(c.id)).map(c => ({ texto: g.codigo + ' · Caixa ' + c.numero + ' · ' + c.caixa.ano + ' · ' + c.caixa.tipo + ': ' + naoDeu.get(c.id), coisas: [c.id] }))));
      // com falha, a entrega continua aberta só com as que faltam
      m.por(escolhidas.filter(c => !naoDeu.has(c.id)).map(c => c.id), false);
      if (!naoDeu.size) setEntrega(null);
      if (r.feitos && !r.aviso) toast(plural(r.feitos, '1 caixa entregue ao cliente.', 'caixas entregues ao cliente.'));
    },
  };
}

const podemSair = (g: af.GrupoDaDevolucao) => g.caixas.filter(c => !c.impedimento).map(c => c.id);
