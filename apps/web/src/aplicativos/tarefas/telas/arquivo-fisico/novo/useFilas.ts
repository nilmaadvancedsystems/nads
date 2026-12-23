// O que as páginas A arquivar, Retirados e Devolução guardam além do useArquivoNovo (23/12/2026): as marcadas de cada uma, a
// caixa escolhida para o envelope que tem mais de uma, a entrega ao cliente em preparo, o 50 por vez e o que não gravou.
import { arquivoFisico as af } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import { LINHAS_POR_VEZ, type ArquivoNovo } from './useArquivoNovo';

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : n + ' ' + varios);

/** As marcadas de uma lista: só valem as que continuam nela (o filtro esconde, não desmarca). */
export function useMarcadas(marcaveis: readonly string[]) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const marcadas = useMemo(() => marcaveis.filter(id => ids.has(id)), [marcaveis, ids]);
  return {
    marcadas,
    esta: (id: string) => ids.has(id),
    por(quais: readonly string[], sim: boolean) {
      setIds(antes => { const n = new Set(antes); for (const id of quais) { if (sim) n.add(id); else n.delete(id); } return n; });
    },
    soEstas(quais: readonly string[]) { setIds(new Set(quais)); },
  };
}

/** Os grupos até completar as linhas que cabem; `quantos` é o tamanho do grupo inteiro. A lista que muda de filtro recomeça. */
export function useAosPoucos<G extends { itens: readonly unknown[] }>(grupos: readonly G[], filtro: string) {
  const [abertas, setAbertas] = useState({ filtro, quantas: LINHAS_POR_VEZ });
  const quantas = abertas.filtro === filtro ? abertas.quantas : LINHAS_POR_VEZ;
  const total = grupos.reduce((n, g) => n + g.itens.length, 0);
  const mostrados = useMemo(() => {
    let cabem = quantas;
    const r: (G & { quantos: number })[] = [];
    for (const g of grupos) {
      if (cabem <= 0) break;
      r.push({ ...g, itens: g.itens.slice(0, cabem), quantos: g.itens.length });
      cabem -= g.itens.length;
    }
    return r;
  }, [grupos, quantas]);
  return { mostrados, faltam: Math.max(0, total - quantas), mostrarMais() { setAbertas({ filtro, quantas: quantas + LINHAS_POR_VEZ }); } };
}

// ---------------------------------------------------------------------------------------------------------------------
// A arquivar
// ---------------------------------------------------------------------------------------------------------------------

export function useAArquivar(vm: ArquivoNovo, fila: af.FilaParaArquivar) {
  const { toast, modal } = useRetorno();
  /** id do item → id da caixa, para os que têm mais de uma */
  const [escolhas, setEscolhas] = useState<Readonly<Record<string, string>>>({});
  const [falhas, setFalhas] = useState<readonly string[]>([]);
  const itens = useMemo(() => af.itensDaFila(fila), [fila]);
  const destinoDe = (x: af.ItemDaFila) => (escolhas[x.id] ? x.opcoes.find(o => o.id === escolhas[x.id]) || null : x.destino);
  const marcaveis = itens.filter(destinoDe).map(x => x.id);
  const m = useMarcadas(marcaveis);
  const lista = useAosPoucos(fila.grupos, vm.textoDaPagina);
  return {
    ...lista, falhas, limparFalhas() { setFalhas([]); },
    destinoDe,
    escolher(x: af.ItemDaFila, caixa: string) { setEscolhas(e => ({ ...e, [x.id]: caixa })); },
    marcaveis, marcadas: m.marcadas, estaMarcado: m.esta, marcar: m.por, desmarcar() { m.soEstas([]); },
    /** os do grupo que dá para marcar */
    marcaveisDe: (grupo: string) => (fila.grupos.find(g => g.chave === grupo)?.itens || []).filter(destinoDe).map(x => x.id),
    async guardar(x: af.ItemDaFila) {
      const destino = destinoDe(x);
      if (destino) await vm.guardarNaCaixa(x.ref, destino);
    },
    async guardarMarcados() {
      const quais = new Set(m.marcadas);
      const pedidos = itens.filter(x => quais.has(x.id));
      const { grupos } = af.agruparPorCaixa(pedidos, escolhas);
      const r = await vm.lote.guardar(grupos);
      if (r.problema) return;
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      const guardados = grupos.filter(g => !naoDeu.has(g.caixa)).reduce((n, g) => n + g.envelopes.length, 0);
      setFalhas(grupos.filter(g => naoDeu.has(g.caixa)).map(g => g.rotulo + ': ' + naoDeu.get(g.caixa)));
      // o que não gravou continua marcado, para tentar de novo
      m.soEstas(pedidos.filter(x => naoDeu.has(destinoDe(x)?.id || '')).map(x => x.id));
      if (guardados && !r.aviso) toast(plural(guardados, '1 envelope guardado.', 'envelopes guardados.'));
    },
    async remover(x: af.ItemDaFila) {
      const sim = await modal<boolean>({
        icone: 'alert', titulo: 'Remover o envelope ' + x.envelope + ' da fila?',
        texto: x.ref.codigo + ' ' + x.impresso.nome + '. É para a etiqueta impressa por engano: o envelope não vai para caixa nenhuma. Imprimir de novo põe ele de volta na fila.',
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Remover', valor: true, variante: 'btn-danger' }],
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

export function useRetirados(vm: ArquivoNovo, retirados: af.Retirados) {
  const { toast } = useRetorno();
  const [falhas, setFalhas] = useState<readonly string[]>([]);
  const itens = useMemo(() => retirados.grupos.flatMap(g => g.itens), [retirados]);
  const marcaveis = useMemo(() => itens.map(x => x.chave), [itens]);
  const m = useMarcadas(marcaveis);
  const lista = useAosPoucos(retirados.grupos, vm.textoDaPagina);
  return {
    ...lista, falhas, limparFalhas() { setFalhas([]); },
    marcaveis, marcadas: m.marcadas, estaMarcado: m.esta, marcar: m.por, desmarcar() { m.soEstas([]); },
    marcaveisDe: (grupo: string) => (retirados.grupos.find(g => g.chave === grupo)?.itens || []).map(x => x.chave),
    async devolverMarcados() {
      const quais = new Set(m.marcadas);
      const pedidos = itens.filter(x => quais.has(x.chave));
      const r = await vm.lote.devolver(pedidos);
      if (r.problema) return;
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      setFalhas(pedidos.filter(x => naoDeu.has(x.chave)).map(x => x.daCaixa.codigo + ' · ' + x.oQue + ': ' + naoDeu.get(x.chave)));
      m.soEstas([...naoDeu.keys()]);
      if (r.feitos) toast(plural(r.feitos, '1 devolução registrada.', 'devoluções registradas.'));
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Devolução
// ---------------------------------------------------------------------------------------------------------------------

/** A entrega em preparo: uma empresa por vez, com as caixas que vão e quem recebeu. */
interface EntregaEmPreparo { codigo: number; caixas: ReadonlySet<string>; para: string }

export function useDevolucao(vm: ArquivoNovo, devolucao: af.Devolucao) {
  const { toast, modal } = useRetorno();
  const [quantas, setQuantas] = useState(LINHAS_POR_VEZ);
  const [entrega, setEntrega] = useState<EntregaEmPreparo | null>(null);
  const [falhas, setFalhas] = useState<readonly string[]>([]);
  // a empresa vem sempre inteira: a entrega vale para as caixas à vista
  const mostrados = useMemo(() => {
    const r: af.GrupoDaDevolucao[] = [];
    let n = 0;
    for (const g of devolucao.grupos) { if (n >= quantas) break; r.push(g); n += g.caixas.length; }
    return r;
  }, [devolucao, quantas]);
  const grupo = entrega ? devolucao.grupos.find(g => g.codigo === entrega.codigo) || null : null;
  const escolhidas = grupo ? grupo.caixas.filter(c => !c.impedimento && entrega?.caixas.has(c.id)) : [];
  return {
    mostrados, falhas, limparFalhas() { setFalhas([]); },
    faltam: devolucao.total - mostrados.reduce((n, g) => n + g.caixas.length, 0),
    mostrarMais() { setQuantas(q => q + LINHAS_POR_VEZ); },
    /** o código da empresa cuja entrega está aberta */
    entregando: grupo?.codigo ?? null,
    para: entrega?.para ?? '',
    quantasVao: escolhidas.length,
    vai: (id: string) => !!entrega?.caixas.has(id),
    comecar(g: af.GrupoDaDevolucao) { setFalhas([]); setEntrega({ codigo: g.codigo, caixas: new Set(g.caixas.filter(c => !c.impedimento).map(c => c.id)), para: '' }); },
    cancelar() { setEntrega(null); },
    marcar(id: string) { setEntrega(e => { if (!e) return e; const caixas = new Set(e.caixas); if (!caixas.delete(id)) caixas.add(id); return { ...e, caixas }; }); },
    mudarPara(para: string) { setEntrega(e => (e ? { ...e, para } : e)); },
    async entregar() {
      const para = entrega?.para.trim();
      if (!vm.admin || !grupo || !para || !escolhidas.length) return;
      const sim = await modal<boolean>({
        icone: 'alert', titulo: 'Entregar ' + af.rotuloDeCaixas(escolhidas.length) + ' ao cliente?',
        texto: grupo.codigo + ' ' + grupo.nome + ', recebido por ' + para + '. Depois de registrar, não dá mais para mexer ' + (escolhidas.length === 1 ? 'nesta caixa.' : 'nestas caixas.'),
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Entregar', valor: true, variante: 'btn-primary' }],
      });
      if (!sim) return;
      const r = await vm.lote.entregar(escolhidas.map(c => c.id), para);
      if (r.problema) return;
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      setFalhas(escolhidas.filter(c => naoDeu.has(c.id)).map(c => 'Caixa ' + c.numero + ' de ' + c.caixa.ano + ': ' + naoDeu.get(c.id)));
      // com falha, a entrega continua aberta só com as que faltam
      setEntrega(naoDeu.size ? { codigo: grupo.codigo, caixas: new Set(naoDeu.keys()), para } : null);
      if (r.feitos) toast(plural(r.feitos, '1 caixa registrada como entregue.', 'caixas registradas como entregues.'));
    },
  };
}
