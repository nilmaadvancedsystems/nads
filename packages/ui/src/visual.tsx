// O visual do nads (01/12/2026: "coloca isso como uma opção de visual no nads, padrão ou (inventa algum nome)"): o Padrão
// (como sempre foi) ou o Cristal (o Liquid Glass da Apple: as janelas, os menus e a barra de cima de vidro, os títulos
// grandes, as cápsulas). Como o tema (tema.tsx), guardado no navegador de cada pessoa; o Cristal é o <html data-visual=
// "cristal">, e o CSS dele fica todo dentro desse seletor (estilo/nads.css, "O visual Cristal").
import { useEffect, useState } from 'react';

export type Visual = 'padrao' | 'cristal';
const CHAVE = 'nads-visual';

export const VISUAIS: readonly { valor: Visual; rotulo: string; dica: string }[] = [
  { valor: 'padrao', rotulo: 'Padrão', dica: 'O nads de sempre' },
  { valor: 'cristal', rotulo: 'Cristal', dica: 'Janelas, menus e a barra de cima de vidro, no jeito da Apple' },
];

function lerVisual(): Visual {
  try {
    return localStorage.getItem(CHAVE) === 'cristal' ? 'cristal' : 'padrao';
  } catch {
    return 'padrao';
  }
}

function aplicar(v: Visual) {
  if (v === 'cristal') document.documentElement.setAttribute('data-visual', 'cristal');
  else document.documentElement.removeAttribute('data-visual');
}

let atual: Visual = typeof document === 'undefined' ? 'padrao' : lerVisual();
const ouvintes = new Set<(v: Visual) => void>();
// ao abrir, só impõe o Cristal se a pessoa escolheu; no Padrão deixa a página como veio (a Área do Cliente já vem Cristal)
if (typeof document !== 'undefined' && atual === 'cristal') aplicar(atual);
// trocou em outra aba do mesmo site: esta segue junto (como o tema)
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key !== CHAVE) return;
    atual = lerVisual();
    aplicar(atual);
    for (const f of ouvintes) f(atual);
  });
}

export function useVisual(): [Visual, (v: Visual) => void] {
  const [visual, setVisual] = useState<Visual>(atual);
  useEffect(() => { ouvintes.add(setVisual); return () => { ouvintes.delete(setVisual); }; }, []);
  const mudar = (v: Visual) => {
    atual = v;
    aplicar(v);
    try { localStorage.setItem(CHAVE, v); } catch { /* navegador sem storage: vale só agora */ }
    for (const f of ouvintes) f(v);
  };
  return [visual, mudar];
}
