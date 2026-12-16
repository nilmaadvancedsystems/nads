// A neve da gaveta (Vitor, 01/12/2026: "quando o usuário abrir o menu lateral, faz um efeito de neve caindo, como se
// estivesse neve acumulada, mas faça isso 1 em 10 vezes, para não ficar enjoativo"). O sorteio fica aqui, fora do natal.tsx
// (que só exporta componentes, para o Fast Refresh do Vite), e o ⚡ Dados de teste do Início força a próxima abertura.
let forcada = false;

/** O ⚡ Dados de teste › "Ver a neve da gaveta": a próxima abertura da gaveta tem a neve. */
export function forcarNeveDaGaveta() { forcada = true; }

/** A gaveta abriu: roda a neve? 1 em 10 (ou a forçada), só com o tema de Natal e nunca com "reduzir movimento". */
export function sortearNeveDaGaveta(): boolean {
  if (typeof document === 'undefined' || !document.documentElement.classList.contains('natal')) return false;
  const vez = forcada;
  forcada = false;
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return vez || Math.random() < 0.1;
}
