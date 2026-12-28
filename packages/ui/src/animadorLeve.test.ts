// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { definirNivelDeAnimacao } from './animacao';
import { iniciarAnimador, saiuLeve } from './animador';

const animate = vi.fn((_quadros: Keyframe[], _tempo: KeyframeAnimationOptions) => ({ finished: Promise.resolve() }));
const esperar = () => new Promise(ok => setTimeout(ok, 20));
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true, writable: true });
  document.body.innerHTML = '<div data-movimento-leve=""></div>';
  animate.mockClear();
  definirNivelDeAnimacao('parciais');
  iniciarAnimador();
});

it('o menu aparece e some no lugar, sem esticar a partir do botão', async () => {
  const pop = document.createElement('div');
  pop.className = 'popover';
  document.body.append(pop);
  await esperar();
  expect(animate).toHaveBeenCalledTimes(1);
  expect(animate.mock.calls[0][0][0]).toMatchObject({ opacity: 0, scale: '0.98' });
  pop.remove();
  await esperar();
  expect(animate).toHaveBeenCalledTimes(2);
  expect(animate.mock.calls[1][1].duration).toBeLessThan(200);
  expect(document.querySelector('.popover')).toBeNull();
});

it('com as animações em Nenhuma, ou fora da tela que pede, não há movimento leve', () => {
  const f = document.createElement('div');
  f.className = 'modal-overlay';
  definirNivelDeAnimacao('nenhuma');
  expect(saiuLeve(f)).toBeNull();
  definirNivelDeAnimacao('parciais');
  document.body.innerHTML = '';
  expect(saiuLeve(f)).toBeNull();
});
