// A brincadeira no título da página (Vitor, 01/12/2026: "Separou pro meu presente, né?", "é pra colocar no título, fazendo
// uma animação"): com o tema de Natal, uma vez por abertura da tela, o título se apaga letra por letra (a máquina de escrever
// voltando), escreve a frase, fica uns segundos e volta ao título do mesmo jeito. O texto de verdade do h2 não muda (a aba
// do navegador e quem lê a tela continuam com o título): o que se vê é o data-natal-titulo, desenhado por cima pelo CSS
// (nads.css, "a brincadeira no título"). Com "reduzir movimento", a troca é um fade.
import { emAbaEscondida } from './abasDaCasca';

/** Anima a frase no título da página (h2.page-title) e devolve o que para tudo e devolve o título (para o useEffect). */
export function brincarNoTitulo(frase: string, { espera = 900, fica = 3500 } = {}): () => void {
  if (typeof document === 'undefined' || !document.documentElement.classList.contains('natal')) return () => {};
  const timers: number[] = [];
  let parado = false;
  const depois = (ms: number, f: () => void) => { timers.push(window.setTimeout(() => { if (!parado) f(); }, ms)); };
  const titulo = () => Array.from(document.querySelectorAll<HTMLElement>('.topbar h2.page-title')).find(h => !emAbaEscondida(h));
  const mostrar = (texto: string | null) => {
    const h = titulo();
    if (!h) return;
    if (texto === null) { h.removeAttribute('data-natal-titulo'); h.removeAttribute('data-natal-titulo-modo'); return; }
    h.setAttribute('data-natal-titulo', texto);
  };
  const calmo = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  depois(espera, () => {
    const h = titulo();
    if (!h) return;
    const original = (h.textContent || '').trim();
    if (calmo) {
      h.setAttribute('data-natal-titulo-modo', 'fade');
      mostrar(frase);
      depois(fica, () => mostrar(null));
      return;
    }
    h.setAttribute('data-natal-titulo-modo', 'digitando');
    // os passos: apaga o título, escreve a frase, espera, apaga a frase, escreve o título de novo
    const passos: { texto: string; ms: number }[] = [];
    for (let i = original.length; i >= 0; i--) passos.push({ texto: original.slice(0, i), ms: 45 });
    const letras = Array.from(frase);
    for (let i = 1; i <= letras.length; i++) passos.push({ texto: letras.slice(0, i).join(''), ms: 70 });
    passos[passos.length - 1].ms = fica;
    for (let i = letras.length - 1; i >= 0; i--) passos.push({ texto: letras.slice(0, i).join(''), ms: 35 });
    for (let i = 1; i <= original.length; i++) passos.push({ texto: original.slice(0, i), ms: 60 });
    let t = 0;
    for (const p of passos) { const texto = p.texto; depois(t, () => mostrar(texto)); t += p.ms; }
    depois(t + 200, () => mostrar(null));
  });
  return () => { parado = true; timers.forEach(x => window.clearTimeout(x)); mostrar(null); };
}
