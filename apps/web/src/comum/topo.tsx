// As ações da página (canto superior direito: Reimportar, Baixar, …) moram no cabeçalho da casca,
// mas quem decide quais são é a própria página. <AcoesDoTopo> leva o que a página desenha para lá.
// Do mesmo jeito, <TrilhaDoTopo> põe os pedaços do caminho na barra de cima ("Tarefas / Vitor / Minhas empresas / 292 …"):
// a navegação fica lá, sem "← Voltar" no meio da página (Vitor, 02/10/2026).
// É de todos os aplicativos (a casca é a mesma).
import type { NomeIcone, SecaoCasca } from '@nads/ui';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type PedacoDaTrilha = { rotulo: string; titulo?: string; onClick?: () => void };

const Ctx = createContext<{
  alvo: HTMLElement | null; setAlvo: (e: HTMLElement | null) => void;
  trilha: PedacoDaTrilha[]; setTrilha: (t: PedacoDaTrilha[]) => void;
  titulo: TituloDaPagina; setTitulo: (t: TituloDaPagina) => void;
  lateral: LateralDaPagina | null; setLateral: (l: LateralDaPagina | null) => void;
} | null>(null);

/** A barra lateral que a página põe na casca (a de sempre do nads, com "Ocultar barra lateral"): as seções e o clique nelas. */
export type LateralDaPagina = { secoes: SecaoCasca[]; onSecao: (id: string) => void };

/** O título que a página põe na casca: o texto e, se tiver, a cápsula antes dele (o código da empresa). */
export type TituloDaPagina = { texto: string; selo?: string; trocar?: { titulo: string; onClick: () => void; menu?: ItemDoMenuDoTitulo[] } };
/** Um item do menu que o título abre (o minimum: os outros apps e o Trocar de empresa); separado: com a linha antes. */
export type ItemDoMenuDoTitulo = { rotulo: string; icone?: NomeIcone; separado?: boolean; onClick: () => void };
const SEM_TITULO: TituloDaPagina = { texto: '' };

export function TopoProvider({ children }: { children: ReactNode }) {
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const [trilha, setTrilha] = useState<PedacoDaTrilha[]>([]);
  const [titulo, setTitulo] = useState<TituloDaPagina>(SEM_TITULO);
  const [lateral, setLateral] = useState<LateralDaPagina | null>(null);
  return <Ctx.Provider value={{ alvo, setAlvo, trilha, setTrilha, titulo, setTitulo, lateral, setLateral }}>{children}</Ctx.Provider>;
}

/** A casca lê a barra lateral que a página pôs (null = a do aplicativo, ou nenhuma). */
export function useLateralDoTopo(): LateralDaPagina | null {
  return useContext(Ctx)?.lateral || null;
}

/**
 * Usado pelas páginas que não têm a barra lateral do aplicativo e querem a do nads (o minimum, 30/11/2026: as etapas da
 * Contabilização "no padrão nads"): <LateralDoTopo secoes={[...]} onSecao={id => ...} />. Vale enquanto a página está aberta.
 */
export function LateralDoTopo({ secoes, onSecao }: LateralDaPagina) {
  const ctx = useContext(Ctx);
  const setLateral = ctx?.setLateral;
  // o onSecao muda a cada desenho: a casca recebe um que não muda e chama o mais novo
  const agora = useRef(onSecao);
  useEffect(() => { agora.current = onSecao; });
  const clique = useCallback((id: string) => agora.current(id), []);
  // a barra só muda para a casca quando mudam as seções (o rótulo, o ativo, a caixinha), não a cada desenho
  const chave = JSON.stringify(secoes);
  useEffect(() => {
    setLateral?.({ secoes: JSON.parse(chave) as SecaoCasca[], onSecao: clique });
  }, [setLateral, chave, clique]);
  useEffect(() => () => setLateral?.(null), [setLateral]);
  return null;
}

/** A casca lê o título que a página pôs no lugar do dela (texto '' = o da página, do menu). */
export function useTituloDoTopo(): TituloDaPagina {
  return useContext(Ctx)?.titulo || SEM_TITULO;
}

/**
 * Usado pelas páginas: <TituloDoTopo titulo="EMPORIO VERDE" selo="583" /> troca o título da página na casca enquanto a página
 * está aberta ('' volta ao do menu); o selo vai numa cápsula antes dele. O minimum põe a empresa aberta (24/11/2026: "troque o
 * titulo minimum pelo nome da empresa numero e nome"; "Nao gosto desse pontinho, coloca outra coisa, usa capsula").
 */
/**
 * menu: o clique no título abre um menu com estes itens, no lugar de chamar o aoTrocar (o minimum, 25/11/2026: "Clicando nessa tela
 * ele pode sair, que vai voltar para tela inicial de selecao de empresa. Ou aparece o nome dos outros aplicativos").
 */
export function TituloDoTopo({ titulo, selo, aoTrocar, dicaDoTrocar = 'Trocar', menu }: { titulo: string; selo?: string; aoTrocar?: () => void; dicaDoTrocar?: string; menu?: ItemDoMenuDoTitulo[] }) {
  const ctx = useContext(Ctx);
  const setTitulo = ctx?.setTitulo;
  // o aoTrocar e o menu mudam a cada desenho da página: a casca recebe os que não mudam e chama os mais novos
  const trocarAgora = useRef(aoTrocar);
  const menuAgora = useRef(menu);
  useEffect(() => { trocarAgora.current = aoTrocar; menuAgora.current = menu; });
  const trocar = useCallback(() => trocarAgora.current?.(), []);
  const temTrocar = !!aoTrocar;
  // o menu só muda para a casca quando mudam os itens (o rótulo, o ícone, a linha), não a cada desenho
  const chaveDoMenu = menu?.map(i => i.rotulo + '|' + (i.icone || '') + '|' + (i.separado ? 1 : 0)).join('¦') || '';
  useEffect(() => {
    const itens = chaveDoMenu ? (menuAgora.current || []).map((i, k) => ({ rotulo: i.rotulo, icone: i.icone, separado: i.separado, onClick: () => menuAgora.current?.[k]?.onClick() })) : undefined;
    setTitulo?.(titulo ? { texto: titulo, selo, ...(temTrocar ? { trocar: { titulo: dicaDoTrocar, onClick: trocar, ...(itens ? { menu: itens } : {}) } } : {}) } : SEM_TITULO);
    return () => setTitulo?.(SEM_TITULO);
  }, [setTitulo, titulo, selo, temTrocar, dicaDoTrocar, trocar, chaveDoMenu]);
  return null;
}

/** Onde as ações aparecem (dentro da casca). */
export function LugarDasAcoes() {
  const ctx = useContext(Ctx);
  return <span ref={el => { if (ctx && ctx.alvo !== el) ctx.setAlvo(el); }} style={{ display: 'contents' }} />;
}

/** Usado pelas páginas: <AcoesDoTopo><button …/></AcoesDoTopo> */
export function AcoesDoTopo({ children }: { children: ReactNode }) {
  const ctx = useContext(Ctx);
  return ctx?.alvo ? createPortal(children, ctx.alvo) : null;
}

/** A casca lê os pedaços da trilha que a página pôs. */
export function useTrilhaDoTopo(): PedacoDaTrilha[] {
  return useContext(Ctx)?.trilha || [];
}

/** Usado pelas páginas: <TrilhaDoTopo itens={[{ rotulo: 'Minhas empresas', onClick }, { rotulo: '292 · FITO' }]} /> */
export function TrilhaDoTopo({ itens }: { itens: PedacoDaTrilha[] }) {
  const ctx = useContext(Ctx);
  const chave = itens.map(i => i.rotulo).join('/');
  useEffect(() => {
    ctx?.setTrilha(itens);
    return () => ctx?.setTrilha([]);
    // muda quando os rótulos mudam (as funções são novas a cada desenho)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return null;
}
