// Os movimentos da entrada e do claro/escuro (29/12/2026; o dono, com dois vídeos: "Quero na entrada" e "esse tmb"): quem
// pediu menos movimento no aparelho não espera nada, e o navegador que não sabe trocar a tela aos poucos troca de uma vez.
import { flushSync } from 'react-dom';

/** a senha no campo: parada, sendo conferida (as bolinhas viram caixinhas), aceita (elas
 *  viram o sinal de certo) ou recusada (ficam vermelhas, balançam e voltam a ser a senha) */
export type FaseDaSenha = 'parada' | 'conferindo' | 'entrou' | 'errou';

/** o tempo mínimo das caixinhas na tela (o login rápido não corta o movimento no meio) e o do sinal de certo */
const CAIXINHAS_MS = 1000;
const CERTO_MS = 1300;
const ERRADO_MS = 1560;

/** as molas do WAAPI: a que passa do ponto e volta, e a que quase não passa */
export const MOLA = 'linear(0, .009, .035, .141, .281, .723, .938, 1.017, 1.077, 1.108, 1.118, 1.111, 1.063, 1.031, 1.007, .993, .987, .986, .995, 1)';
export const MOLA_CALMA = 'linear(0, .02, .075, .21, .37, .53, .67, .78, .87, .935, .98, 1.008, 1.022, 1.024, 1.02, 1.012, 1.005, 1.001, 1)';

export const semMovimento = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esperar = (ms: number) => new Promise<void>(pronto => setTimeout(pronto, ms));

/** entrou: segura a tela até as bolinhas virarem o sinal de certo. `desde`: quando o pedido saiu. */
export async function mostrarQueEntrou(desde: number, mudarFase: (f: FaseDaSenha) => void): Promise<void> {
  if (semMovimento()) return;
  await esperar(Math.max(0, CAIXINHAS_MS - (Date.now() - desde)));
  mudarFase('entrou');
  await esperar(CERTO_MS);
}

/** não entrou: as caixinhas ficam vermelhas, balançam e se juntam de volta na senha */
export async function mostrarQueErrou(desde: number, mudarFase: (f: FaseDaSenha) => void): Promise<void> {
  if (semMovimento()) return;
  await esperar(Math.max(0, CAIXINHAS_MS - (Date.now() - desde)));
  mudarFase('errou');
  await esperar(ERRADO_MS);
}

/** faz a mudança com a tela de antes se desfazendo na de depois */
export function trocarAosPoucos(mudar: () => void): void {
  if (semMovimento() || typeof document.startViewTransition !== 'function') { mudar(); return; }
  const troca = document.startViewTransition(() => flushSync(mudar));
  // pulada (a aba escondida, outra troca por cima): a mudança já valeu, só o movimento ficou de fora
  troca.ready.catch(() => undefined);
  troca.finished.catch(() => undefined);
}

/** troca o tema com a página nova se abrindo num círculo que nasce do `botao` (o visual está no chaveClaroEscuro.css) */
export function abrirEmCirculo(botao: Element | null, mudar: () => void): void {
  if (!botao || semMovimento() || typeof document.startViewTransition !== 'function') { mudar(); return; }
  const r = botao.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const html = document.documentElement;
  html.style.setProperty('--abre-x', x + 'px');
  html.style.setProperty('--abre-y', y + 'px');
  html.style.setProperty('--abre-r', Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))) + 'px');
  html.classList.add('abrindo-tema');
  const troca = document.startViewTransition(() => flushSync(mudar));
  troca.ready.catch(() => undefined);
  const limpar = () => { html.classList.remove('abrindo-tema'); };
  troca.finished.then(limpar, limpar);
}
