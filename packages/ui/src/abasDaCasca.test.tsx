// @vitest-environment jsdom
// A faixa das abas (09/12/2026): arrastar com o mouse, recolher o grupo e mudar de lugar pelo teclado.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AbasDaCasca, FaixaDasAbas, type AbaDaCasca, type GrupoDaCasca } from './abasDaCasca';

const abas: AbaDaCasca[] = [
  { id: 1, nome: 'Minhas empresas', dica: 'Minhas empresas', icone: 'x', ativa: false, grupo: 'minhas-empresas' },
  { id: 2, nome: '49 · Importação', dica: '49 · Importação', icone: 'x', ativa: true, grupo: 'minhas-empresas' },
  { id: 3, nome: 'Drive', dica: 'Drive', icone: 'x', ativa: false, grupo: 'drive' },
  { id: 4, nome: 'Fiscal', dica: 'Fiscal', icone: 'x', ativa: false, grupo: 'fiscal' },
];
const grupo = (recolhido = false): GrupoDaCasca[] => [{ id: 'minhas-empresas', nome: 'Minhas empresas', cor: 'blue', recolhido }];
const vm = { abrir: vi.fn(), fechar: vi.fn(), mover: vi.fn(), moverGrupo: vi.fn(), alternarGrupo: vi.fn() };

// sem layout no jsdom: cada aba (e o nome do grupo) com 100 px, na ordem da faixa
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const faixa = this.closest('nav');
    if (this === faixa) return { left: 0, right: 1000, top: 0, bottom: 40, width: 1000, height: 40 } as DOMRect;
    const todos = faixa ? [...faixa.querySelectorAll<HTMLElement>('[data-antes]')] : [];
    const el = this.matches('[data-antes]') ? this : this.querySelector<HTMLElement>('[data-antes]');
    const i = Math.max(0, todos.indexOf(el as HTMLElement));
    const fim = this.matches('[data-grupo]') ? i + this.querySelectorAll('[data-antes]').length : i + 1;
    return { left: i * 100, right: fim * 100, top: 0, bottom: 40, width: (fim - i) * 100, height: 40 } as DOMRect;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); Object.values(vm).forEach(f => f.mockClear()); });

const faixa = (recolhido = false) => render(<AbasDaCasca.Provider value={{ ...vm, abas, grupos: grupo(recolhido) }}><FaixaDasAbas /></AbasDaCasca.Provider>);
const nomeDoGrupo = () => document.querySelector('.aba-grupo-nome') as HTMLElement;
const arrastar = (el: Element, de: number, para: number) => {
  fireEvent.pointerDown(el, { button: 0, clientX: de, clientY: 10, pointerType: 'mouse' });
  act(() => { window.dispatchEvent(new PointerEvent('pointermove', { clientX: de + 10, clientY: 10 })); window.dispatchEvent(new PointerEvent('pointermove', { clientX: para, clientY: 10 })); });
  act(() => { window.dispatchEvent(new PointerEvent('pointerup', { clientX: para, clientY: 10 })); });
};

it('as do mesmo app ficam num grupo, que recolhe no clique no nome e deixa à vista só a aba da tela', () => {
  faixa();
  expect(screen.getByRole('group', { name: 'Grupo Minhas empresas' }).textContent).toContain('49 · Importação');
  fireEvent.click(nomeDoGrupo());
  expect(vm.alternarGrupo).toHaveBeenCalledWith('minhas-empresas');
  cleanup();
  faixa(true);
  expect(screen.queryByTitle('Minhas empresas')).toBeNull();
  expect(screen.getByTitle('49 · Importação')).toBeTruthy();
});

it('arrastar a aba com o mouse muda o lugar dela; o clique de soltar não abre a aba', () => {
  faixa();
  // o Fiscal (4ª aba, a 5ª peça depois do nome do grupo) solto no começo do Drive
  arrastar(screen.getByTitle('Fiscal').parentElement!, 450, 310);
  expect(vm.mover).toHaveBeenCalledWith(4, 3);
  fireEvent.click(screen.getByTitle('Fiscal'));
  expect(vm.abrir).not.toHaveBeenCalled();
  // solta no meio do grupo de outro app: vai para antes do grupo, que fica inteiro
  arrastar(screen.getByTitle('Fiscal').parentElement!, 450, 100);
  expect(vm.mover).toHaveBeenLastCalledWith(4, 1);
  // a do grupo muda de lugar entre as dele
  arrastar(screen.getByTitle('49 · Importação').parentElement!, 250, 120);
  expect(vm.mover).toHaveBeenLastCalledWith(2, 1);
  // o Drive solto depois de todas
  arrastar(screen.getByTitle('Drive').parentElement!, 350, 990);
  expect(vm.mover).toHaveBeenLastCalledWith(3, null);
});

it('o grupo arrasta inteiro pelo nome; um clique sem arrastar não move nada', () => {
  faixa();
  arrastar(nomeDoGrupo(), 50, 990);
  expect(vm.moverGrupo).toHaveBeenCalledWith('minhas-empresas', null);
  fireEvent.pointerDown(screen.getByTitle('Drive'), { button: 0, clientX: 350, clientY: 10, pointerType: 'mouse' });
  act(() => { window.dispatchEvent(new PointerEvent('pointerup', { clientX: 351, clientY: 10 })); });
  expect(vm.mover).not.toHaveBeenCalled();
});

it('pelo teclado: Alt+Shift+← e → na aba', () => {
  faixa();
  fireEvent.keyDown(screen.getByTitle('Drive'), { key: 'ArrowLeft', altKey: true, shiftKey: true });
  expect(vm.mover).toHaveBeenCalledWith(3, 2);
  fireEvent.keyDown(screen.getByTitle('Drive'), { key: 'ArrowRight', altKey: true, shiftKey: true });
  expect(vm.mover).toHaveBeenLastCalledWith(3, null);
});

it('o Início não tem guia: com uma guia só, ela fecha (volta para o Início)', () => {
  render(<AbasDaCasca.Provider value={{ ...vm, abas: [abas[2]], noCabecalho: true, voltaAoInicio: true }}><FaixaDasAbas /></AbasDaCasca.Provider>);
  fireEvent.click(screen.getByLabelText('Fechar a aba Drive'));
  expect(vm.fechar).toHaveBeenCalledWith(3);
  cleanup();
  render(<AbasDaCasca.Provider value={{ ...vm, abas: [], noCabecalho: true, voltaAoInicio: true }}><FaixaDasAbas /></AbasDaCasca.Provider>);
  expect(document.querySelector('.abas-abertas')).toBeNull();
});
