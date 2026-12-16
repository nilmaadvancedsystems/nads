// A lista grande aos poucos (10/12/2026, "o lcdpr trava toda vez que abro ele"; "resolve todos os travamentos"): as primeiras
// linhas de uma vez, e mais um tanto quando a rolagem chega perto do fim. Sem isso, a tela montava todas antes de aparecer.
import { useCallback, useState } from 'react';

const PRIMEIRAS = 80;
const DE_CADA_VEZ = 120;
/** quanto antes do fim as próximas entram */
const FOLGA = '800px';

/** quem rola a lista: a caixa da tabela com barra própria, ou a página (null) */
function quemRola(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p.tagName !== 'BODY'; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/** quantas: as linhas a desenhar; fim: o ref da última linha ("Carregando mais…"), só quando faltam linhas. */
export function useListaAosPoucos(total: number) {
  const [quantas, setQuantas] = useState(PRIMEIRAS);
  const fim = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setQuantas(Infinity); return; }
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setQuantas(q => q + DE_CADA_VEZ); }, { root: quemRola(el), rootMargin: FOLGA });
    o.observe(el);
    return () => o.disconnect();
    // com mais linhas na tela, a de baixo mudou de lugar: observa de novo (perto do fim, ela já pode estar à vista)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantas, total]);
  return { quantas, fim };
}
