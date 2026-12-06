// A etapa aberta no Executor, para a tela própria dela (Vitor, 06/10/2026: as ferramentas que abriam em iframe viram
// telas da Tarefa). No lugar da URL e das mensagens da ponte (comum/ponte.ts): a tela recebe a empresa e os meses por
// aqui, diz o que falta para seguir (useRequisitosDaEtapa), oferece os dados de teste do ⚡ (useDadosDeTesteDaEtapa) e põe as
// telas dela nas abas embaixo do cabeçalho (useAbasDaEtapa) e os avisos dela acima do cabeçalho (AvisoAcimaDoCabecalho).
import type { PaginaCasca } from '@nads/ui';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ItemDeTeste } from '../../../../../comum/BotaoDeTeste';

export interface EtapaAberta {
  /** a empresa (o nome é a chave dos dados) */
  nome: string;
  codigo: number | null;
  /** a competência da vez ('aaaa-mm') e os meses que a etapa trabalha, em ordem (um só, ou o período) */
  competencia: string;
  meses: string[];
  /** o modo desenvolvedor: nada vai para o banco e o ⚡ aparece */
  dev: boolean;
  /** a empresa presta serviço (o Cadastro; null = ainda sem resposta) */
  prestaServico?: boolean | null;
  /** os meses são da Tarefa (vários, ou os da etapa); false = um mês só, o da competência */
  mesesDaTarefa?: boolean;
  /** o período da Tarefa lá em cima (todos os meses, mesmo os que a etapa já fez): o que o robô puxa (19/11/2026) */
  periodo?: string[];
}

/** O que falta para seguir (o Próximo da Tarefa só libera com tudo pronto). */
export interface RequisitosDaEtapa {
  pronto: boolean; faltam: string[];
  /** o lugar de cada item na tela (o Resolver leva até lá; null = sem lugar) */
  alvos?: (string | null)[];
  /** a Importação diz se algum banco fecha negativo (false: a Tarefa pula o Cheque especial) */
  precisaChequeEspecial?: boolean;
  /** o Pró-labore diz que a empresa não tem a conta de pró-labore (true: a Tarefa dispensa a etapa; 01/12/2026) */
  semProlabore?: boolean;
  /** a tela não trava o Próximo, mas só abrir não é ter feito (04/12/2026, o Vendas no cartão com o check sem nada feito): a etapa
   *  da frente vista não ganha o check automático enquanto for true */
  semCheckAoVer?: boolean;
}

/** As abas da tela no cabeçalho (como as da Importação: Bancos, Balancete…) e o que fazer ao clicar numa. */
export interface AbasDaEtapa { paginas: PaginaCasca[]; abrir: (id: string) => void }

/** O balancete diz em quais meses uma etapa entra (os que ele cobre; os outros não mudam). */
export interface EtapaPeloBalancete { etapa: string; cobertos: string[]; com: string[]; motivo: string }

interface Ligacoes { requisitos: (r: RequisitosDaEtapa) => void; teste: (itens: ItemDeTeste[]) => void; abas: (a: AbasDaEtapa | null) => void; balancete: (b: EtapaPeloBalancete) => void }

const Ctx = createContext<{ etapa: EtapaAberta; ligacoes: Ligacoes; alvoDosAvisos: HTMLElement | null } | null>(null);

export function EtapaProvider({ etapa, onRequisitos, onTeste, onAbas, onBalancete, alvoDosAvisos, children }: {
  etapa: EtapaAberta; onRequisitos: Ligacoes['requisitos']; onTeste: Ligacoes['teste']; onAbas: Ligacoes['abas']; onBalancete: Ligacoes['balancete'];
  /** o lugar dos avisos da etapa, na faixa acima do cabeçalho */
  alvoDosAvisos: HTMLElement | null; children: ReactNode;
}) {
  const ligacoes = useRef<Ligacoes>({ requisitos: onRequisitos, teste: onTeste, abas: onAbas, balancete: onBalancete });
  ligacoes.current = { requisitos: onRequisitos, teste: onTeste, abas: onAbas, balancete: onBalancete };
  // as ligações sempre as mais novas, sem trocar o valor do contexto a cada desenho
  const estavel = useRef<Ligacoes>({ requisitos: r => ligacoes.current.requisitos(r), teste: i => ligacoes.current.teste(i), abas: a => ligacoes.current.abas(a), balancete: b => ligacoes.current.balancete(b) });
  return <Ctx.Provider value={{ etapa, ligacoes: estavel.current, alvoDosAvisos }}>{children}</Ctx.Provider>;
}

function useCtx() {
  const c = useContext(Ctx);
  if (!c) throw new Error('A tela da etapa precisa estar dentro do EtapaProvider');
  return c;
}

/**
 * Um aviso da etapa na faixa acima do cabeçalho, junto do "Modo desenvolvedor" (Vitor, 07/10/2026: o "Emite nota de
 * honorário?" ainda não respondido). Saiu da tela, o aviso some.
 */
export function AvisoAcimaDoCabecalho({ children }: { children: ReactNode }) {
  const { alvoDosAvisos } = useCtx();
  return alvoDosAvisos ? createPortal(children, alvoDosAvisos) : null;
}

/** A empresa e os meses da etapa aberta. */
/**
 * A chave do "onde parou" desta etapa (Vitor, 15/10/2026): o nome da etapa, a empresa e o período. Vai no useGuardado
 * (comum/guardado.ts) com o que guardar no fim ("clientes|58|2026-01,…|tela").
 */
export function useChaveDaEtapa(etapa: string): string {
  const s = useEtapaAberta();
  return etapa + '|' + (s.codigo ?? s.nome) + '|' + s.meses.join(',');
}

/**
 * O período da Tarefa lá em cima, para o botão Vitor (Vitor, 19/11/2026: "essas puxadas de razao, respeite o periodo! 01 ao 09
 * la em cima"): fora de uma etapa, null (a tela usa o período dela).
 */
export function usePeriodoDaTarefa(): string[] | null {
  const c = useContext(Ctx);
  return c?.etapa.periodo?.length ? c.etapa.periodo : null;
}

export function useEtapaAberta(): EtapaAberta {
  return useCtx().etapa;
}

/** Diz à Tarefa em quais meses uma etapa entra pelo balancete (a cada mudança; null = ainda sem balancete). */
export function useEtapaPeloBalancete(b: EtapaPeloBalancete | null) {
  const { ligacoes } = useCtx();
  const chave = JSON.stringify(b);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (b) ligacoes.balancete(b); }, [ligacoes, chave]);
}

/** Diz à Tarefa o que falta para seguir (a cada mudança). */
export function useRequisitosDaEtapa(r: RequisitosDaEtapa | null) {
  const { ligacoes } = useCtx();
  const chave = JSON.stringify(r);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (r) ligacoes.requisitos(r); }, [ligacoes, chave]);
}

/**
 * Os dados de teste que a tela implanta (o ⚡ do modo desenvolvedor): avisa a Tarefa (o ⚡ de cima) e devolve os itens
 * para o ⚡ da própria linha de importação (comum/BotaoDeTeste). Saiu da tela, as opções somem.
 */
export function useDadosDeTesteDaEtapa(opcoes: { id: string; rotulo: string }[], implantar: (id: string) => void): ItemDeTeste[] {
  const { ligacoes } = useCtx();
  const aoImplantar = useRef(implantar);
  useEffect(() => { aoImplantar.current = implantar; });
  const chave = JSON.stringify(opcoes);
  const itens = opcoes.map(o => ({ rotulo: o.rotulo, onClick: () => aoImplantar.current(o.id) }));
  useEffect(() => {
    ligacoes.teste(itens);
    return () => ligacoes.teste([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligacoes, chave]);
  return itens;
}

/**
 * As telas da etapa nas abas embaixo do cabeçalho (Vitor, 07/10/2026: "no menu superior abaixo do cabeçalho"), no lugar do
 * Segmentado na página. Saiu da tela, as abas somem.
 */
export function useAbasDaEtapa(paginas: PaginaCasca[], abrir: (id: string) => void) {
  const { ligacoes } = useCtx();
  const aoAbrir = useRef(abrir);
  useEffect(() => { aoAbrir.current = abrir; });
  const chave = JSON.stringify(paginas);
  useEffect(() => {
    ligacoes.abas({ paginas, abrir: id => aoAbrir.current(id) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligacoes, chave]);
  useEffect(() => () => ligacoes.abas(null), [ligacoes]);
}
