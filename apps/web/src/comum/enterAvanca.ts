// O teclado nas janelas de lançamento (Vitor, 17/12/2026: "deixa o teclado ativado, comandos tipo enter, esc"): o Enter num campo
// vai para o próximo campo, como no Alterdata; no último campo, ou com Ctrl+Enter de qualquer um, lança. O Esc já fecha pela
// peça das janelas (useJanela). O que já cuida do próprio Enter (a lupa, o autocomplete, um menu aberto) chama o preventDefault e
// fica de fora; num botão, o Enter continua sendo o clique. Na caixa de texto grande, o Shift+Enter ainda pula a linha.
import type { KeyboardEvent } from 'react';

const CAMPOS = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]),select,textarea';

function campos(caixa: HTMLElement): HTMLElement[] {
  return Array.from(caixa.querySelectorAll<HTMLElement>(CAMPOS)).filter(f => {
    const c = f as HTMLInputElement;
    return !c.disabled && !c.readOnly && f.tabIndex >= 0 && !f.closest('[hidden],[inert]') && (f.offsetWidth > 0 || f.offsetHeight > 0);
  });
}

/** O campo que vem depois deste, na caixa (null: este é o último). */
export function proximoCampo(caixa: HTMLElement, atual: HTMLElement): HTMLElement | null {
  const lista = campos(caixa);
  const i = lista.indexOf(atual);
  return i >= 0 && i < lista.length - 1 ? lista[i + 1] : null;
}

/**
 * O onKeyDown da caixa dos campos (o form da janela). lancar: o mesmo do botão Lançar (só chamar quando ele está liberado).
 * ctrlEnter: falso quando a janela já trata o Ctrl+Enter sozinha (o Infinitus).
 */
export function enterAvanca(lancar: () => void, { ctrlEnter = true }: { ctrlEnter?: boolean } = {}) {
  return (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' || e.isDefaultPrevented() || e.nativeEvent.defaultPrevented || e.altKey || e.nativeEvent.isComposing) return;
    const alvo = e.target as HTMLElement;
    if (!alvo.matches(CAMPOS)) return;
    const comCtrl = e.ctrlKey || e.metaKey;
    if (comCtrl) {
      if (!ctrlEnter) return;
      e.preventDefault();
      lancar();
      return;
    }
    if (e.shiftKey && alvo.tagName === 'TEXTAREA') return;
    e.preventDefault();
    const proximo = proximoCampo(e.currentTarget, alvo);
    if (!proximo) { lancar(); return; }
    proximo.focus();
    if (proximo instanceof HTMLInputElement || proximo instanceof HTMLTextAreaElement) proximo.select();
  };
}
