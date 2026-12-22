// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { definirNivelDeAnimacao } from './animacao';
import { iniciarAnimador } from './animador';

const animate = vi.fn();
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true, writable: true });
  // o jsdom se diz escondido (prerender)
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  animate.mockClear();
  definirNivelDeAnimacao('todas');
  iniciarAnimador();
});
const esperar = () => new Promise(ok => setTimeout(ok, 20));

it('o botão que troca de texto pisca sem escrever no style (não fica borrado se a janela se esconder no meio)', async () => {
  document.body.innerHTML = '<button class="btn">Salvar</button>';
  const b = document.querySelector<HTMLElement>('.btn')!;
  await esperar();
  b.firstChild!.nodeValue = 'Salvo';
  await esperar();
  expect(animate).toHaveBeenCalledTimes(1);
  expect(b.getAttribute('style')).toBeNull();
});

it('o número no canto do botão do WhatsApp muda e o botão fica quieto', async () => {
  document.body.innerHTML = '<button class="btn suporte-botao-mesa"><svg></svg><span class="suporte-botao-qtd">1</span></button>';
  const b = document.querySelector<HTMLElement>('.btn')!;
  await esperar();
  b.querySelector('span')!.firstChild!.nodeValue = '2';
  b.querySelector('span')!.remove();
  await esperar();
  expect(animate).not.toHaveBeenCalled();
  expect(b.getAttribute('style')).toBeNull();
});
