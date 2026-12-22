// Sessão do Conciliadorzinho: tudo o que o original guardava no `state` global, vivo enquanto a
// empresa está aberta (nada é gravado; trocar de empresa ou sair começa do zero, como o original).
// Também é aqui que mora irPara() com a trava das etapas (o antigo goStep/maxStep).
// Origem: conciliadorZINHO.html state (~L970), goStep (~L1082), resetApp (~L2228),
// runTotalsValidation (~L1717).
import { conciliadorzinho as cz } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AndamentoDaLeitura, type Andamento } from './AndamentoDaLeitura';
import { aquecerLeitor, fecharLeitor } from './leitorForaDaTela';
import { etapas, type Etapa, type IdEtapa } from './navegacao';

export interface ArquivoExtrato {
  id: number; nome: string; tamanho: number; transacoes: cz.Transacao[];
  /** o mês em que subiu (a grade dos meses; 21/12/2026) */
  mes?: string;
  /** a cópia no Drive (a grade dos meses): subindo, guardada ou não foi */
  drive?: 'subindo' | 'pronto' | 'erro';
}
export interface DadosBandeira { arquivos: ArquivoExtrato[]; conta: string }
export interface ArquivoVendas { nome: string; tamanho: number; vendas: cz.Venda[]; meses: cz.MesContagem[] }
/** Um segmento da empresa (o do Fiscal: Comércio, Indústria, Serviço) com a conta de vendas do Cadastro (21/12/2026). */
export interface SegmentoDeVendas { id: string; rotulo: string; conta: string }
/** Uma planilha de vendas de um segmento, na grade dos meses (sem o mês = a do robô, que cobre o período todo). */
export interface PlanilhaDoSegmento { id: number; segmento: string; mes?: string; nome: string; tamanho: number; vendas: cz.Venda[] }
export interface ContasTela { vendas: string; taxas: string; caixaPadrao: boolean | null; caixa: string }
export interface ResultadoConciliacao {
  ordem: cz.IdBandeira[];
  conciliacao: cz.Conciliacao;
  conferencia: { ok: boolean; problemas: string[] };
}

export interface Estado {
  bandeiras: cz.IdBandeira[];
  dados: Partial<Record<cz.IdBandeira, DadosBandeira>>;
  vendas: ArquivoVendas | null;
  /** os segmentos do Cadastro (vazio = a tela de antes, uma planilha só) e as planilhas de cada um, mês a mês */
  segmentos: SegmentoDeVendas[];
  planilhas: PlanilhaDoSegmento[];
  /** null = todos os meses do cartão; lista = só estes (os em comum com as vendas) */
  mesesPermitidos: cz.Mes[] | null;
  /** meses do cartão que ficaram de fora porque as vendas não cobrem */
  excluidos: cz.Mes[];
  contas: ContasTela;
  resultado: ResultadoConciliacao | null;
  /** a etapa mais adiante que já foi aberta (o antigo maxStep, a partir de 0) */
  alcancada: number;
}

const INICIAL: Estado = {
  bandeiras: [], dados: {}, vendas: null, segmentos: [], planilhas: [], mesesPermitidos: null, excluidos: [],
  contas: { vendas: '', taxas: '', caixaPadrao: null, caixa: '' }, resultado: null, alcancada: 0,
};

export const MSG_ETAPA_TRAVADA = 'Preencha os passos anteriores';

/** Todas as transações de uma bandeira (todos os arquivos dela). */
export function transacoesDa(e: Estado, b: cz.IdBandeira): cz.Transacao[] {
  return (e.dados[b]?.arquivos || []).flatMap(a => a.transacoes);
}

/** Transações de todas as bandeiras escolhidas (getAllBrandTransactions). */
export function todasTransacoes(e: Estado): cz.Transacao[] {
  return e.bandeiras.flatMap(b => transacoesDa(e, b));
}

export function transacoesPorBandeira(e: Estado): Partial<Record<cz.IdBandeira, cz.Transacao[]>> {
  const r: Partial<Record<cz.IdBandeira, cz.Transacao[]>> = {};
  for (const b of e.bandeiras) r[b] = transacoesDa(e, b);
  return r;
}

/** A conciliação completa com a conferência dos totais (runTotalsValidation, sem as barras de espera). */
export function conciliarTudo(e: Estado): ResultadoConciliacao {
  const transacoes = transacoesPorBandeira(e);
  const vendas = e.vendas?.vendas || [];
  const ordem = cz.ordemDasBandeiras(transacoes, e.bandeiras);
  const conciliacao = cz.conciliar({ ordem, transacoes, vendas, mesesPermitidos: e.mesesPermitidos });
  return { ordem, conciliacao, conferencia: cz.conferirTotais(conciliacao, ordem, transacoes, vendas, e.mesesPermitidos) };
}

/**
 * Depois de mudar um ARQUIVO (extrato ou planilha de vendas): a conciliação feita não vale mais, os Totais e os Arquivos voltam a
 * travar até concluir de novo, e os meses em comum entre o cartão e as vendas são contados outra vez.
 */
export function semConciliacao(e: Estado, doCadastro: boolean): Estado {
  const ultima = etapas(e.bandeiras, !doCadastro).findIndex(x => x.id === 'totais') - 1;
  const mesesCartao = e.vendas ? cz.contarMeses(todasTransacoes(e)) : [];
  const { extras, comuns, excluidos } = cz.compararMeses(mesesCartao, e.vendas?.meses || []);
  const soOsComuns = extras.length > 0 && comuns.length > 0;
  return {
    ...e, resultado: null, alcancada: Math.min(e.alcancada, ultima),
    mesesPermitidos: soOsComuns ? comuns : null, excluidos: soOsComuns ? excluidos : [],
  };
}

interface Sessao {
  empresa: { nome: string; codigo: number | null };
  /** as bandeiras vêm do Cadastro da empresa (a novidade 'bandeiras-no-cadastro'): sem a tela de escolher */
  doCadastro: boolean;
  /** os meses ('aaaa-mm') do período da Tarefa: o que o botão Vitor das vendas puxa */
  meses: readonly string[];
  rota: string;
  etapa: IdEtapa;
  lista: Etapa[];
  estado: Estado;
  mudar: (f: (e: Estado) => Estado) => void;
  irPara: (etapa: IdEtapa) => void;
  /** abre a etapa sem conferir a trava (a lista acabou de mudar) */
  definirEtapa: (etapa: IdEtapa) => void;
  podeAbrir: (etapa: IdEtapa) => boolean;
  proxima: () => void;
  anterior: () => void;
  recomecar: () => void;
  /** a janela do andamento (um trabalho por vez: o novo toma o lugar do anterior) */
  acompanhar: (titulo: string, detalhe: string, pct: number) => Acompanhamento;
}

export interface Acompanhamento {
  passo: (detalhe: string, pct: number) => void;
  terminar: (titulo: string, detalhe: string) => void;
  /** não deu certo (o aviso é da tela): só some */
  desistir: () => void;
}

const Ctx = createContext<Sessao | null>(null);

export function useSessao(): Sessao {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSessao fora do SessaoProvider');
  return s;
}

// dentro da etapa Vendas no cartão da Tarefa (Vitor, 06/11/2026): a etapa aberta fica aqui, sem endereço próprio
// bandeiras = as do Cadastro da empresa (a novidade 'bandeiras-no-cadastro'; Vitor, 21/12/2026): a sessão já começa com elas, no
// extrato da primeira, sem a tela Bandeiras; sem (undefined), como antes, a pessoa escolhe na primeira tela
export function SessaoProvider({ empresa, rota, meses = [], bandeiras, children }: { empresa: { nome: string; codigo: number | null }; rota: string; meses?: readonly string[]; bandeiras?: readonly cz.IdBandeira[]; children: ReactNode }) {
  const doCadastro = !!bandeiras;
  const inicial = useMemo<Estado>(() => (bandeiras ? comBandeiras(INICIAL, bandeiras) : INICIAL), [bandeiras]);
  const primeira = useCallback((e: Estado): IdEtapa => etapas(e.bandeiras, !doCadastro)[0].id, [doCadastro]);
  const [aberta, setEtapa] = useState<IdEtapa>(() => primeira(inicial));
  const { toast } = useRetorno();
  const [estado, setEstado] = useState<Estado>(inicial);
  const lista = useMemo(() => etapas(estado.bandeiras, !doCadastro), [estado.bandeiras, doCadastro]);
  const indice = useCallback((id: IdEtapa) => lista.findIndex(x => x.id === id), [lista]);

  const abrir = useCallback((id: IdEtapa, lst: Etapa[] = lista) => {
    const i = lst.findIndex(x => x.id === id);
    setEstado(e => ({ ...e, alcancada: Math.max(e.alcancada, i) }));
    setEtapa(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [lista]);

  const podeAbrir = useCallback((id: IdEtapa) => { const i = indice(id); return i >= 0 && i <= estado.alcancada; }, [indice, estado.alcancada]);

  // a etapa aberta voltou a travar (um extrato terminou de ler com os Totais abertos): vale a última liberada
  const etapa = podeAbrir(aberta) ? aberta : lista[Math.min(estado.alcancada, lista.length - 1)].id;

  const irPara = useCallback((id: IdEtapa) => {
    if (id === etapa) return;
    if (!podeAbrir(id)) { toast(MSG_ETAPA_TRAVADA); return; }
    abrir(id);
  }, [etapa, podeAbrir, abrir, toast]);

  const [andamento, setAndamento] = useState<Andamento | null>(null);
  const ultimo = useRef(0);
  const acompanhar = useCallback((titulo: string, detalhe: string, pct: number): Acompanhamento => {
    const id = ++ultimo.current;
    setAndamento({ id, titulo, detalhe, pct, pronto: false });
    const so = (f: (a: Andamento) => Andamento | null) => setAndamento(a => (a && a.id === id ? f(a) : a));
    return {
      passo: (d, p) => so(a => ({ ...a, detalhe: d, pct: p })),
      terminar: (t, d) => so(a => ({ ...a, titulo: t, detalhe: d, pct: 100, pronto: true })),
      desistir: () => so(() => null),
    };
  }, []);
  const fecharAndamento = useCallback((id: number) => setAndamento(a => (a && a.id === id ? null : a)), []);
  useEffect(() => { aquecerLeitor(); return fecharLeitor; }, []);

  const s: Sessao = {
    empresa, doCadastro, meses, rota, etapa, lista, estado, acompanhar,
    mudar: f => setEstado(f),
    irPara, podeAbrir, definirEtapa: setEtapa,
    proxima: () => { const i = indice(etapa); if (i >= 0 && i < lista.length - 1) abrir(lista[i + 1].id); },
    anterior: () => { const i = indice(etapa); if (i > 0) abrir(lista[i - 1].id); },
    recomecar: () => {
      // com o Cadastro, os segmentos e as contas (que vieram de lá) ficam; os arquivos e a conciliação saem
      setEstado(e => {
        if (!doCadastro) return inicial;
        const dados: Estado['dados'] = {};
        for (const b of inicial.bandeiras) dados[b] = { arquivos: [], conta: e.dados[b]?.conta || '' };
        return { ...inicial, dados, segmentos: e.segmentos, contas: e.contas };
      });
      setEtapa(primeira(inicial));
    },
  };
  return <Ctx.Provider value={s}>{children}<AndamentoDaLeitura a={andamento} fechar={fecharAndamento} /></Ctx.Provider>;
}

/** O estado com estas bandeiras, na ordem da grade (extratos e contas começam do zero; a conciliação feita sai). */
export function comBandeiras(e: Estado, bandeiras: readonly cz.IdBandeira[]): Estado {
  const codigos = cz.BANDEIRAS.map(b => b.id).filter(id => bandeiras.includes(id));
  const dados: Partial<Record<cz.IdBandeira, DadosBandeira>> = {};
  for (const c of codigos) dados[c] = { arquivos: [], conta: '' };
  return { ...e, bandeiras: codigos, dados, resultado: null, alcancada: 0 };
}

/** Abre uma etapa de uma lista nova (depois de trocar as bandeiras, a lista muda na mesma hora). */
export function useAbrirEtapa() {
  const s = useSessao();
  return (id: IdEtapa, bandeiras: cz.IdBandeira[]) => {
    const i = etapas(bandeiras, !s.doCadastro).findIndex(x => x.id === id);
    s.mudar(e => ({ ...e, alcancada: Math.max(e.alcancada, i) }));
    s.definirEtapa(id);
  };
}
