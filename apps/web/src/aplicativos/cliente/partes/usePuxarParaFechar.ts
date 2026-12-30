// O menu do celular sobe de baixo (29/12/2026: "Celular, sem menu lateral, ele sobe de baixo pra cima"); puxar o alto dele para baixo
// fecha, como nos aplicativos do telefone. No computador, onde ele abre do lado, não faz nada.
import { useRef, type PointerEvent } from 'react';

/** quanto puxar para fechar; menos que isso, ele volta */
const BASTA = 80;

export function usePuxarParaFechar(fechar: () => void) {
  const comeco = useRef<number | null>(null);
  const folha = (ev: PointerEvent<HTMLElement>) => ev.currentTarget.closest<HTMLElement>('.cli-lateral');
  const soltar = (ev: PointerEvent<HTMLElement>, vale: boolean) => {
    if (comeco.current === null) return;
    const andou = ev.clientY - comeco.current, el = folha(ev);
    comeco.current = null;
    if (el) { el.style.transition = ''; el.style.transform = ''; }
    if (vale && andou > BASTA) fechar();
  };
  return {
    onPointerDown: (ev: PointerEvent<HTMLElement>) => {
      if (!matchMedia('(max-width:767px)').matches || (ev.target as HTMLElement).closest('button')) return;
      comeco.current = ev.clientY;
      ev.currentTarget.setPointerCapture(ev.pointerId);
    },
    onPointerMove: (ev: PointerEvent<HTMLElement>) => {
      const el = folha(ev);
      if (comeco.current === null || !el) return;
      el.style.transition = 'none';
      el.style.transform = 'translateY(' + Math.max(0, ev.clientY - comeco.current) + 'px)';
    },
    onPointerUp: (ev: PointerEvent<HTMLElement>) => soltar(ev, true),
    onPointerCancel: (ev: PointerEvent<HTMLElement>) => soltar(ev, false),
  };
}
