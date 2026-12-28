// Marcar arrastando o mouse (28/12/2026: "quero poder arrastar o mouse tipo assim", como na área de trabalho do Windows): o
// quadro nasce onde a pessoa aperta e marca as linhas por onde passa (as que têm data-laco, com as chaves). Com Ctrl ou Shift,
// soma ao que já estava marcado; Esc desiste. Perto da borda da tela, a página rola. Só com mouse: no toque, arrastar é rolar.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Quadro { x: number; y: number; l: number; a: number }
/** menos que isso é um clique, e não um arrasto */
const FOLGA = 6;
const BORDA = 48;
/** onde apertar já tem outro uso: campos, botões (menos o nome do documento), menus e janelas */
const OCUPADO = 'input, select, textarea, label, a, button:not(.cli-biblioteca-abrir), [role="menu"], .popover, .modal-overlay, .cli-barra-marcados';

export function Laco({ marcados, onMarcar }: { marcados: ReadonlySet<string>; onMarcar: (chaves: ReadonlySet<string>) => void }) {
  const [quadro, setQuadro] = useState<Quadro | null>(null);
  const [saindo, setSaindo] = useState(false);
  const atual = useRef({ marcados, onMarcar });
  useEffect(() => { atual.current = { marcados, onMarcar }; });

  useEffect(() => {
    let soltar: (() => void) | null = null, sumir = 0;
    const apertar = (e: PointerEvent) => {
      const alvo = e.target as Element;
      if (soltar || e.pointerType !== 'mouse' || e.button !== 0 || !alvo.closest?.('main') || alvo.closest(OCUPADO)) return;
      // a barra de rolagem não é a página
      if (e.clientX >= document.documentElement.clientWidth) return;
      const inicio = { x: e.clientX + window.scrollX, y: e.clientY + window.scrollY };
      let ponta = { x: e.clientX, y: e.clientY }, arrastando = false, volta = 0, ultimas = '';
      const antes = atual.current.marcados, base = e.ctrlKey || e.metaKey || e.shiftKey ? antes : new Set<string>();

      const passo = () => {
        const alto = window.innerHeight;
        const rola = ponta.y < BORDA ? ponta.y - BORDA : ponta.y > alto - BORDA ? ponta.y - (alto - BORDA) : 0;
        if (rola) window.scrollBy({ top: Math.max(-24, Math.min(24, rola / 2)), behavior: 'instant' });
        const x0 = inicio.x - window.scrollX, y0 = inicio.y - window.scrollY;
        const q = { x: Math.min(x0, ponta.x), y: Math.min(y0, ponta.y), l: Math.abs(ponta.x - x0), a: Math.abs(ponta.y - y0) };
        setQuadro(q);
        const pegas = new Set(base);
        document.querySelectorAll<HTMLElement>('main [data-laco]').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.left < q.x + q.l && r.right > q.x && r.top < q.y + q.a && r.bottom > q.y) for (const c of el.dataset.laco!.split('\n')) pegas.add(c);
        });
        const agora = [...pegas].sort().join('\n');
        if (agora !== ultimas) { ultimas = agora; atual.current.onMarcar(pegas); }
        volta = requestAnimationFrame(passo);
      };
      const mover = (m: PointerEvent) => {
        ponta = { x: m.clientX, y: m.clientY };
        if (arrastando || Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < FOLGA) return;
        arrastando = true;
        clearTimeout(sumir);
        setSaindo(false);
        ultimas = [...antes].sort().join('\n');
        document.documentElement.classList.add('cli-no-laco');
        window.getSelection()?.removeAllRanges();
        volta = requestAnimationFrame(passo);
      };
      const semArrastar = (d: Event) => d.preventDefault();
      const acabar = () => {
        if (arrastando) {
          // o arrasto rápido pode acabar antes do próximo quadro: conta até onde o mouse soltou
          cancelAnimationFrame(volta);
          passo();
          // o clique que vem no fim do arrasto não abre o documento
          const engolir = (c: Event) => { c.preventDefault(); c.stopPropagation(); };
          window.addEventListener('click', engolir, { capture: true, once: true });
          setTimeout(() => window.removeEventListener('click', engolir, true), 0);
        }
        soltar?.();
      };
      const tecla = (k: KeyboardEvent) => {
        if (k.key !== 'Escape' || !arrastando) return;
        k.preventDefault(); k.stopPropagation();
        atual.current.onMarcar(antes);
        soltar?.();
      };
      soltar = () => {
        cancelAnimationFrame(volta);
        window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', acabar); window.removeEventListener('pointercancel', acabar);
        window.removeEventListener('blur', acabar); window.removeEventListener('keydown', tecla, true); window.removeEventListener('dragstart', semArrastar);
        document.documentElement.classList.remove('cli-no-laco');
        // o quadro some aos poucos, onde o mouse soltou
        setSaindo(true);
        sumir = window.setTimeout(() => setQuadro(null), 180);
        soltar = null;
      };
      window.addEventListener('pointermove', mover); window.addEventListener('pointerup', acabar); window.addEventListener('pointercancel', acabar);
      window.addEventListener('blur', acabar); window.addEventListener('keydown', tecla, true); window.addEventListener('dragstart', semArrastar);
    };
    document.addEventListener('pointerdown', apertar);
    return () => { document.removeEventListener('pointerdown', apertar); soltar?.(); clearTimeout(sumir); };
  }, []);

  // no body: a página tem zoom de 90% no computador, e o quadro segue o ponto exato do mouse
  return quadro && createPortal(<div className={'cli-laco' + (saindo ? ' saindo' : '')} aria-hidden="true" style={{ left: quadro.x, top: quadro.y, width: quadro.l, height: quadro.a }} />, document.body);
}
