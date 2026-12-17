// O Esc nas janelas com × que ainda não fechavam por ele (Vitor, 17/12/2026: "coloca o esc nas popups do nads que tem o 'x' para
// fechar"): vai dentro da janela (o elemento role="dialog") e liga nela a peça das janelas, useJanela — o Esc chama o mesmo do ×,
// o foco fica preso lá dentro e volta para quem abriu. Com uma janela por cima da outra, só a de cima fecha (a pilha do
// useJanela). fechar null (o × desligado, como enquanto o robô trabalha): o Esc não faz nada. Só no dev, enquanto o Vitor testa.
import { useJanela } from '@nads/ui';
import { useMemo, useRef } from 'react';
import { useNovidade } from './novidades';

export function EscFecha({ fechar }: { fechar: (() => void) | null }) {
  const marca = useRef<HTMLSpanElement>(null);
  // a janela é o dialog em volta da marca (o useJanela lê o ref no efeito, quando ela já está na tela)
  const janela = useMemo(() => ({
    get current(): HTMLElement | null { return marca.current?.closest<HTMLElement>('[role="dialog"], .modal-overlay > *') ?? null; },
  }), []);
  useJanela(janela, fechar, useNovidade('teclado-no-lancamento'));
  return <span ref={marca} hidden />;
}
