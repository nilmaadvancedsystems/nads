// Os pedaços do site (revisão da UI, 18/10/2026: "o pacote inicial tinha 4 MB"): cada tela grande vem num arquivo à
// parte, baixado só quando a pessoa abre a tela. Enquanto o pedaço chega, a barra do topo anda e, no primeiro
// carregamento da página, o Esqueleto do catálogo fica no lugar da tela. Se o pedaço não vem (a aba é de antes de uma
// publicação), o erro vai para o ErroDaTela da rota, que recarrega uma vez sozinho (pedacoQueSumiu.ts).
//
// O pedaço que chega vazio (Vitor, 28/10/2026: "Cannot read properties of undefined (reading 'ConfiguracoesDoDp')… logo a tela
// carrega"): um arquivo que a tela precisa não veio, o main.tsx já mandou recarregar a página e cancelou o erro do Vite
// (vite:preloadError com preventDefault), e aí o import() do Vite devolve undefined em vez de falhar. Não é erro: a página
// está recarregando. No lugar da tela, a bolinha, até a página nova chegar.
import { carregandoAte, Esqueleto, useCarregando } from '@nads/ui';
import { isValidElement, lazy, Suspense, useState, type ComponentProps, type ComponentType, type ReactNode } from 'react';

/**
 * A tela `nome` do módulo, carregada só quando aparece pela 1ª vez (React.lazy com o export nomeado).
 * Ex.: const Executor = pedaco(() => import('./telas/executor/Executor'), 'Executor');
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o mesmo tipo do React.lazy
export function pedaco<M extends Record<K, ComponentType<any>>, K extends keyof M>(carregar: () => Promise<M>, nome: K): TelaEmPedaco<ComponentProps<M[K]>> {
  type P = ComponentProps<M[K]>;
  // a tela que já chegou abre direto, sem passar pelo lazy (22/12/2026, "os loadings tao muito lentos"): o lazy mostra o
  // Esqueleto mesmo com o arquivo pronto, e o React segura o que mostrou por 0,3 s
  let pronta: ComponentType<P> | null = null;
  const buscar = () => carregar().then(m => { if (m) pronta = m[nome]; return m; });
  // a barra do topo anda enquanto o pedaço chega: indo de uma tela para outra, o React Router segura a tela de antes
  // (transição) e o Esqueleto não aparece; sem a barra, o clique parecia não ter feito nada
  const Preguicosa = lazy(() => carregandoAte(buscar()).then(m => ({ default: (m ? m[nome] : Recarregando) as ComponentType<P> }))) as unknown as ComponentType<P>;
  function Pedaco(props: P) {
    // escolhida uma vez só: trocar de uma para a outra com a tela aberta apagaria o que está digitado nela
    const [Escolhida] = useState(() => pronta ?? Preguicosa);
    return <Escolhida {...props} />;
  }
  Pedaco.adiantar = async () => {
    if (!pronta) {
      adiantando++;
      try { await buscar(); } catch { /* a tela pede de novo quando abrir */ } finally { adiantando--; }
    }
    return pronta;
  };
  return Pedaco;
}

/** O que o pedaco() devolve: a tela e como baixar o arquivo dela antes do clique (null = não deu). */
export type TelaEmPedaco<P> = ComponentType<P> & { adiantar: () => Promise<ComponentType<P> | null> };

let adiantando = 0;
/** Baixando uma tela que ninguém abriu ainda: se o arquivo sumiu numa publicação, a página não recarrega por isso (main.tsx). */
export const estaAdiantando = (): boolean => adiantando > 0;

/**
 * Baixa os pedaços de `tela` (o que a rota mostraria) sem desenhar nada. A tela que tem outros pedaços dentro diz quais no
 * `dentro` dela (TelaDoAdmin).
 */
export async function adiantarPedacos(tela: ReactNode): Promise<void> {
  if (Array.isArray(tela)) { await Promise.all(tela.map(adiantarPedacos)); return; }
  if (!isValidElement<{ children?: ReactNode }>(tela)) return;
  const tipo = tela.type as unknown as { adiantar?: () => Promise<unknown> };
  if (tipo.adiantar) {
    const chegou = await tipo.adiantar() as { dentro?: (p: unknown) => ReactNode } | null;
    if (chegou?.dentro) await adiantarPedacos(chegou.dentro(tela.props));
  }
  await adiantarPedacos(tela.props.children);
}

/**
 * Baixa pedaços em segundo plano, um de cada vez e com o navegador desocupado, um pouco depois de a tela abrir: o pedaço que só
 * fosse pedido no clique, depois de uma publicação, recarregaria a página no meio do trabalho. Se não der, a tela pede de novo
 * quando abrir. Devolve o cancelar (para o useEffect).
 */
export function preCarregar(pedacos: readonly (() => Promise<unknown>)[], esperaMs = 4000): () => void {
  let parou = false;
  const desocupado = () => new Promise<void>(seguir => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => seguir(), { timeout: 3000 }); else setTimeout(seguir, 50);
  });
  const relogio = setTimeout(async () => {
    for (const carregar of pedacos) {
      await desocupado();
      if (parou || !navigator.onLine) return;
      try { await carregar(); } catch { return; }
    }
  }, esperaMs);
  return () => { parou = true; clearTimeout(relogio); };
}

/** A página está recarregando (o pedaço que chegou vazio; o ErroDaTela que recarrega sozinho): só a bolinha, no meio. */
export function Recarregando() {
  return (
    <main className="main" style={{ display: 'flex', justifyContent: 'center', paddingTop: 96 }} aria-busy="true" aria-label="Carregando">
      <span className="btn-spinner" style={{ width: 28, height: 28 }} />
    </main>
  );
}

/** O que aparece enquanto o pedaço chega: o Esqueleto (na página inteira, dentro de um main) e a barra do topo. */
export function EsperaDoPedaco({ inteira }: { inteira?: boolean }) {
  useCarregando(true);
  const esqueleto = <Esqueleto linhas={6} numeros={3} />;
  return inteira ? <main className="main">{esqueleto}</main> : esqueleto;
}

/** Em volta das telas que são pedaços: o Suspense com a espera. */
/** espera: no lugar do esqueleto (o Infinitus carrega no infinito, 16/12/2026) */
export function NaEspera({ children, inteira, espera }: { children: ReactNode; inteira?: boolean; espera?: ReactNode }) {
  return <Suspense fallback={espera ?? <EsperaDoPedaco inteira={inteira} />}>{children}</Suspense>;
}
