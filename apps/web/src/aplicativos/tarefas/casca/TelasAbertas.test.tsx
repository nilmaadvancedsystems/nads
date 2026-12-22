// @vitest-environment jsdom
// As telas das abas (08/12/2026): a escondida guarda o que a pessoa digitou e o endereço dela, com os efeitos desligados.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useMenuComAbas } from './abasAbertas';
import { OperadorProvider, type Operador } from './operador';
import { TelasAbertas } from './TelasAbertas';

const op: Operador = { nome: 'X', email: 'x@x', departamento: 'contabil', nivel: 'dono', admin: true, desenvolvedor: false };
const ligadas = new Set<string>();

function Tela({ nome }: { nome: string }) {
  const { abrir } = useMenuComAbas();
  const [texto, setTexto] = useState('');
  const { search } = useLocation();
  useEffect(() => { ligadas.add(nome); return () => { ligadas.delete(nome); }; }, [nome]);
  return (
    <section data-testid={nome}>
      <input aria-label={'busca ' + nome} value={texto} onChange={e => setTexto(e.target.value)} /><i>{search}</i>
      <button onClick={() => abrir('/tarefas/drive/pastas')}>menu Drive em {nome}</button>
      <button onClick={() => abrir('/tarefas/fiscal/reinf')}>menu Fiscal em {nome}</button>
    </section>
  );
}

beforeEach(() => { sessionStorage.clear(); ligadas.clear(); window.scrollTo = vi.fn() as typeof window.scrollTo; });
afterEach(cleanup);

it('ir a outro app pelo menu e voltar: a tela como estava, e uma só ligada de cada vez', async () => {
  const roteador = createMemoryRouter([{
    path: '/tarefas', element: <OperadorProvider daConta={{ operador: op, sair: () => {} }}><TelasAbertas /></OperadorProvider>,
    children: [{ path: 'fiscal/:p', element: <Tela nome="fiscal" /> }, { path: 'drive/:p', element: <Tela nome="drive" /> }],
  }], { initialEntries: ['/tarefas/fiscal/reinf?mes=10'] });
  render(<RouterProvider router={roteador} />);
  fireEvent.change(screen.getByLabelText('busca fiscal'), { target: { value: 'posto' } });

  await act(async () => { fireEvent.click(screen.getByText('menu Drive em fiscal')); });
  expect(roteador.state.location.pathname).toBe('/tarefas/drive/pastas');
  expect([...ligadas]).toEqual(['drive']);
  expect(screen.getByTestId('fiscal').style.display).toBe('none');
  expect(screen.getByTestId('fiscal').querySelector('i')?.textContent).toBe('?mes=10');

  await act(async () => { fireEvent.click(screen.getByText('menu Fiscal em drive')); });
  expect(roteador.state.location.search).toBe('?mes=10');
  expect([...ligadas]).toEqual(['fiscal']);
  expect(screen.getByTestId('fiscal').style.display).toBe('');
  expect((screen.getByLabelText('busca fiscal') as HTMLInputElement).value).toBe('posto');

  // o voltar do navegador passa pelas abas
  await act(async () => { await roteador.navigate(-1); });
  expect([...ligadas]).toEqual(['drive']);
});

it('a janela solta no body de uma aba escondida fica marcada (não trava a rolagem) e volta sem a marca (10/12/2026)', async () => {
  const ComJanela = () => <><Tela nome="fiscal" />{createPortal(<div className="modal-overlay" data-testid="janela" />, document.body)}</>;
  const roteador = createMemoryRouter([{
    path: '/tarefas', element: <OperadorProvider daConta={{ operador: op, sair: () => {} }}><TelasAbertas /></OperadorProvider>,
    children: [{ path: 'fiscal/:p', element: <ComJanela /> }, { path: 'drive/:p', element: <Tela nome="drive" /> }],
  }], { initialEntries: ['/tarefas/fiscal/reinf'] });
  render(<RouterProvider router={roteador} />);
  const marcada = () => screen.getByTestId('janela').hasAttribute('data-janela-escondida');
  expect(marcada()).toBe(false);
  await act(async () => { fireEvent.click(screen.getByText('menu Drive em fiscal')); });
  expect(marcada()).toBe(true);
  await act(async () => { fireEvent.click(screen.getByText('menu Fiscal em drive')); });
  expect(marcada()).toBe(false);
});

it('no aplicativo do Windows: a aba escondida fica pronta (sem display:none), com os efeitos desligados, e volta como estava (22/12/2026)', async () => {
  vi.stubGlobal('nadszapApp', { topo: vi.fn() });
  const roteador = createMemoryRouter([{
    path: '/tarefas', element: <OperadorProvider daConta={{ operador: op, sair: () => {} }}><TelasAbertas /></OperadorProvider>,
    children: [{ path: 'fiscal/:p', element: <Tela nome="fiscal" /> }, { path: 'drive/:p', element: <Tela nome="drive" /> }],
  }], { initialEntries: ['/tarefas/fiscal/reinf'] });
  render(<RouterProvider router={roteador} />);
  fireEvent.change(screen.getByLabelText('busca fiscal'), { target: { value: 'posto' } });
  await act(async () => { fireEvent.click(screen.getByText('menu Drive em fiscal')); });
  const aba = screen.getByTestId('fiscal').closest('.aba-guardada');
  expect(aba?.hasAttribute('data-aba-escondida')).toBe(true);
  expect(aba?.querySelector('[style*="none"]')).toBeNull();
  expect([...ligadas]).toEqual(['drive']);
  await act(async () => { fireEvent.click(screen.getByText('menu Fiscal em drive')); });
  expect(aba?.hasAttribute('data-aba-escondida')).toBe(false);
  expect((screen.getByLabelText('busca fiscal') as HTMLInputElement).value).toBe('posto');
  vi.unstubAllGlobals();
});
