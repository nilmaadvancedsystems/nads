// Os movimentos da entrada e do claro/escuro (29/12/2026; o dono, com dois vídeos: "Quero na entrada" e "esse tmb"): quem
// pediu menos movimento no aparelho não espera nada, e o navegador que não sabe trocar a tela aos poucos troca de uma vez.
import { flushSync } from 'react-dom';

/** a senha no campo: parada, sendo conferida (as bolinhas viram caixinhas) ou aceita (elas viram o sinal de certo) */
export type FaseDaSenha = 'parada' | 'conferindo' | 'entrou';

/** o tempo mínimo das caixinhas na tela (o login rápido não corta o movimento no meio) e o do sinal de certo */
const CAIXINHAS_MS = 650;
const CERTO_MS = 900;

export const semMovimento = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esperar = (ms: number) => new Promise<void>(pronto => setTimeout(pronto, ms));

/** entrou: segura a tela até as bolinhas virarem o sinal de certo. `desde`: quando o pedido saiu. */
export async function mostrarQueEntrou(desde: number, mudarFase: (f: FaseDaSenha) => void): Promise<void> {
  if (semMovimento()) return;
  await esperar(Math.max(0, CAIXINHAS_MS - (Date.now() - desde)));
  mudarFase('entrou');
  await esperar(CERTO_MS);
}

/** faz a mudança com a tela de antes se desfazendo na de depois */
export function trocarAosPoucos(mudar: () => void): void {
  if (semMovimento() || typeof document.startViewTransition !== 'function') { mudar(); return; }
  const troca = document.startViewTransition(() => flushSync(mudar));
  // pulada (a aba escondida, outra troca por cima): a mudança já valeu, só o movimento ficou de fora
  troca.ready.catch(() => undefined);
  troca.finished.catch(() => undefined);
}
