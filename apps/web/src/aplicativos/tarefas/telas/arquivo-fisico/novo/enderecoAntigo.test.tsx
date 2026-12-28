// @vitest-environment jsdom
// O endereço antigo do Encontrar: com a tela nova, leva para as Prateleiras com o que procurava; sem ela, abre como hoje.
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { AplicacaoAberta } from '../../../casca/AplicacaoAberta';

const { estado } = vi.hoisted(() => ({ estado: { novo: true } }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Savio', departamento: 'fiscal', nivel: 'pleno', admin: false, desenvolvedor: false } }) }));
vi.mock('../../../casca/CascaTarefas', () => ({ CascaTarefas: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock('../ArquivoFisico', () => ({ ArquivoFisico: ({ pagina }: { pagina: string }) => <p>{'página ' + pagina}</p> }));
vi.mock('../../../../../comum/novidades', async original => {
  const m = await original<typeof import('../../../../../comum/novidades')>();
  const ligada = (id: Parameters<typeof m.novidadeLigada>[0]) => (id === 'arquivo-fisico-novo' ? estado.novo : m.novidadeLigada(id, false));
  return { ...m, novidadeLigada: ligada, useNovidade: ligada };
});

afterEach(cleanup);

const Endereco = () => { const { pathname, search } = useLocation(); return <output>{decodeURIComponent(pathname + search)}</output>; };
const abrir = (endereco: string) => render(<MemoryRouter initialEntries={['/tarefas/arquivo-fisico/' + endereco]}><Endereco /><Routes><Route path="/tarefas/:app/:pagina" element={<AplicacaoAberta />} /></Routes></MemoryRouter>);

it.each([
  [true, 'encontrar?q=565+03/2026', 'caixas', '/tarefas/arquivo-fisico/caixas?q=565+03/2026'],
  [true, 'encontrar', 'caixas', '/tarefas/arquivo-fisico/caixas'],
  [true, 'devolucao', 'devolucao', '/tarefas/arquivo-fisico/devolucao'],
  [false, 'encontrar?q=565', 'encontrar', '/tarefas/arquivo-fisico/encontrar?q=565'],
])('com a tela nova %s, %s abre %s', async (novo, endereco, pagina, final) => {
  estado.novo = novo;
  abrir(endereco);
  expect(await screen.findByText('página ' + pagina)).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe(final);
});
