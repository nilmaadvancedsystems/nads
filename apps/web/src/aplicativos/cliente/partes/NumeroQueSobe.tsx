// O número que sobe de zero até o valor quando a tela abre (29/12/2026: "deixa em negrito e maior, fazendo a animacao"). Quem
// pede menos movimento vê o valor direto.
import { animacoesPedidas, lerNumero } from '@nads/ui';
import { useLayoutEffect, useRef } from 'react';

const DURA_MS = 1100;

export function NumeroQueSobe({ texto }: { texto: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const n = lerNumero(texto);
    const fim = () => { el.textContent = texto; };
    if (!n || !animacoesPedidas()) { fim(); return; }
    const escrever = (x: number) => { el.textContent = n.antes + x.toLocaleString('pt-BR', { minimumFractionDigits: n.casas, maximumFractionDigits: n.casas }) + n.depois; };
    escrever(0);
    let quadro = 0, inicio = 0;
    const passo = (t: number) => {
      inicio ||= t;
      const f = Math.min(1, (t - inicio) / DURA_MS);
      if (f === 1) { fim(); return; }
      escrever(Math.round(n.valor * (1 - (1 - f) ** 4)));
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    // com a aba escondida os quadros não andam: o valor certo entra de qualquer jeito
    const garantia = setTimeout(fim, DURA_MS + 400);
    return () => { cancelAnimationFrame(quadro); clearTimeout(garantia); fim(); };
  }, [texto]);
  return <span ref={ref} />;
}
