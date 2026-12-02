// O modo OLED da Área do Cliente (13/11/2026: "quero que faça um modo para tela OLED"): o tema escuro com o preto puro no
// fundo e nos cartões (as telas OLED apagam o pixel preto: economiza bateria e o contraste fica máximo). Fica só no
// navegador (localStorage), como o tema claro/escuro do nads; o <html> ganha data-oled e o tema fica escuro.
import { usarNivelDeAnimacaoNestaVisita } from '@nads/ui';
import { natalLigado } from '../../../comum/natal';

const CHAVE = 'nads-area-cliente|oled';

export function lerOled(): boolean {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
}

export function guardarOled(ligado: boolean): void {
  try { if (ligado) localStorage.setItem(CHAVE, '1'); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: vale só agora */ }
}

/** liga ou desliga o preto puro na página (o atributo no <html>, para valer também nas janelas e nos menus) */
export function aplicarOled(ligado: boolean): void {
  if (typeof document === 'undefined') return;
  if (ligado) document.documentElement.setAttribute('data-oled', '');
  else document.documentElement.removeAttribute('data-oled');
}

/**
 * A Área do Cliente é toda no visual Cristal (01/12/2026: "aplica isso na área do cliente", "Visual único"): o vidro do nads
 * (estilo/nads.css, "O visual Cristal") e o da Área (cliente.css, no fim). Vale ao abrir, sem escolha do cliente.
 */
export function ligarCristal(): void {
  if (typeof document !== 'undefined') document.documentElement.setAttribute('data-visual', 'cristal');
}
ligarCristal();

/**
 * As animações no computador (01/12/2026: "a área do cliente tá sem animação nenhuma, quero que se a pessoa tá no PC tenha
 * algumas animações"): na tela grande, com mouse, a Área usa o nível Parciais do nads (as janelas, os menus e os avisos
 * abrindo e fechando, as transições ao passar o mouse) e os cartões entram em sequência (cliente.css). No celular e com
 * "reduzir movimento" no sistema, parada como antes.
 */
export function ligarAnimacoesNoComputador(): void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  if (!window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  usarNivelDeAnimacaoNestaVisita('parciais');
}
ligarAnimacoesNoComputador();

/**
 * O modo de Natal (02/12/2026: "aplica o modo de Natal na área do cliente"): a mesma classe natal do nads no <html>, no mesmo
 * período (comum/natal.ts, de 01/12 ao Dia de Reis): o verde e o vermelho, o fundo off-white e a neve leve (nads.css, "O
 * tema de Natal"; a neve é a NeveDeNatal da AreaDoCliente). No dia seguinte ao de Reis, a Área volta sozinha ao de sempre.
 */
export function ligarNatal(): void {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('natal', natalLigado());
}
ligarNatal();

