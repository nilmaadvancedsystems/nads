// O nads dentro do aplicativo do Windows (programas/nadszap-windows; 22/12/2026, o dono: "as abas pode jogar la pra cima agora que
// tem o modelo desktop"): o cabeçalho da Casca vira a barra da janela, na mesma linha dos botões de minimizar e fechar. No
// navegador nada disto existe. O aplicativo antigo não tem o `topo` e continua com a barra dele.
import { useLayoutEffect, useSyncExternalStore, type RefObject } from 'react';

interface Aplicativo { topo?: (t: { altura: number; texto: string } | null) => void }
const doWindows = (): Aplicativo | undefined => (window as { nadszapApp?: Aplicativo }).nadszapApp;
/** dentro do aplicativo do Windows que deixa o nads usar a barra da janela */
export const noDesktop = (): boolean => typeof window !== 'undefined' && !!doWindows()?.topo;

const LARGA = '(min-width: 900px)';
const assinarLargura = (f: () => void) => { const m = window.matchMedia(LARGA); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };
/** no aplicativo e com espaço para as páginas da seção subirem para a linha de cima */
export const useDesktopLargo = (): boolean => useSyncExternalStore(assinarLargura, () => noDesktop() && window.matchMedia(LARGA).matches);

// cada tela tem o cabeçalho dela: na troca, o que sai não devolve a barra na hora, senão ela volta e some e a janela é refeita duas
// vezes. Só sem cabeçalho nenhum por um tempo (a tela de entrar) ela volta a ser a do aplicativo
const SEM_CABECALHO_MS = 4000;
let devolver = 0, dita = '';

/** Diz ao aplicativo a altura da linha de cima (os botões da janela ficam da altura dela) e se o texto dela é claro ou escuro. */
export function useTopoDoAplicativo(linha: RefObject<HTMLElement | null>, vale: boolean): void {
  useLayoutEffect(() => {
    const app = doWindows(), el = linha.current;
    if (!app?.topo || !vale || !el) return;
    const raiz = document.documentElement;
    window.clearTimeout(devolver);
    raiz.classList.add('no-desktop');
    const dizer = () => {
      const altura = el.offsetHeight, texto = altura ? getComputedStyle(el).color : '', agora = [altura, texto, window.devicePixelRatio].join();
      if (!altura || agora === dita) return;
      dita = agora;
      app.topo?.({ altura, texto });
    };
    dizer();
    const tamanho = new ResizeObserver(dizer), tema = new MutationObserver(dizer), escuro = window.matchMedia('(prefers-color-scheme: dark)');
    tamanho.observe(el);
    tema.observe(raiz, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-dev'] });
    escuro.addEventListener('change', dizer);
    // o zoom (Ctrl + e Ctrl −) muda o tamanho dos botões na conta da página
    window.addEventListener('resize', dizer);
    return () => {
      tamanho.disconnect(); tema.disconnect(); escuro.removeEventListener('change', dizer); window.removeEventListener('resize', dizer);
      window.clearTimeout(devolver);
      devolver = window.setTimeout(() => { dita = ''; raiz.classList.remove('no-desktop'); app.topo?.(null); }, SEM_CABECALHO_MS);
    };
  }, [linha, vale]);
}

interface Historico extends EventTarget { canGoBack: boolean; canGoForward: boolean }
const historico = (): Historico | undefined => (window as { navigation?: Historico }).navigation;
const assinarHistorico = (f: () => void) => { const h = historico(); h?.addEventListener('currententrychange', f); return () => h?.removeEventListener('currententrychange', f); };
export const usePodeVoltar = (): boolean => useSyncExternalStore(assinarHistorico, () => !!historico()?.canGoBack);
export const usePodeAvancar = (): boolean => useSyncExternalStore(assinarHistorico, () => !!historico()?.canGoForward);

/** O atalho das abas, como no navegador: Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+W e Ctrl+1 a 9 (9 = a última). null = não é um deles. */
export function atalhoDasAbas(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>, ids: readonly number[], ativa: number): { acao: 'abrir' | 'fechar'; id: number } | null {
  if (!e.ctrlKey || e.altKey || e.metaKey || !ids.length) return null;
  const i = ids.indexOf(ativa);
  if (e.key === 'Tab') return { acao: 'abrir', id: ids[i < 0 ? (e.shiftKey ? ids.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + ids.length) % ids.length] };
  if (e.shiftKey) return null;
  if (e.key === 'w' || e.key === 'W') return i < 0 ? null : { acao: 'fechar', id: ativa };
  if (!/^[1-9]$/.test(e.key)) return null;
  const id = e.key === '9' ? ids.at(-1) : ids[Number(e.key) - 1];
  return id === undefined ? null : { acao: 'abrir', id };
}
