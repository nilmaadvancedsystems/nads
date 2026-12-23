// @vitest-environment jsdom
// A tela nova do arquivo físico (23/12/2026), com as caixas de exemplo: as prateleiras, a fileira, a busca, a lista e o QR.
import { arquivoFisico as af } from '@nads/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarArquivoFisicoMemoria, type RepoArquivoFisico } from '../../../dados/arquivoFisico';
import { ArquivoFisicoNovo } from './ArquivoFisicoNovo';
import { lerEnderecoDoArquivo } from './enderecoLido';

let repo: RepoArquivoFisico;
const cadastros = {};
vi.mock('../../../dados/repo', async () => {
  const { useSyncExternalStore } = await import('react');
  return { useArquivoFisico: () => { useSyncExternalStore(repo.assinar, repo.versao, repo.versao); return repo; }, useTodosOsCadastros: () => cadastros };
});
vi.mock('../../../dados/fonte', () => ({ empresasNovas: () => [] }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Savio', admin: false } }) }));
const toast = vi.fn();
vi.mock('@nads/ui', async original => ({ ...(await original<Record<string, unknown>>()), useRetorno: () => ({ toast, aviso: vi.fn(), modal: vi.fn() }) }));

let endereco = '';
function Endereco() { const l = useLocation(); endereco = l.pathname + decodeURIComponent(l.search); return null; }
const abrir = (busca = '', pagina = 'caixas') => render(<MemoryRouter initialEntries={['/tarefas/arquivo-fisico/' + pagina + busca]}><ArquivoFisicoNovo pagina={pagina} /><Endereco /></MemoryRouter>);
const estreita = (sim: boolean) => { window.matchMedia = ((q: string) => ({ matches: sim && q.includes('640'), addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia; };
const campo = () => screen.getByRole<HTMLInputElement>('textbox', { name: /Buscar|Filtrar/ });
const caixa = (id: string) => repo.caixas().lista.find(c => c.id === id) as af.Caixa;

beforeEach(() => { repo = criarArquivoFisicoMemoria(() => 'Savio'); repo.caixas(); estreita(false); toast.mockClear(); });
afterEach(cleanup);

it('abre nas prateleiras: 6 × 6, a quantidade e o que está fora; a célula abre a fileira', () => {
  abrir();
  expect(screen.getAllByRole('columnheader')).toHaveLength(6);
  const celula = screen.getByRole('button', { name: /Prateleira 2, Fileira 1: 1 caixa, 1 fora/ });
  expect(celula.textContent).toBe('1 caixa1 fora');
  fireEvent.click(celula);
  expect(endereco).toBe('/tarefas/arquivo-fisico/caixas?local=Prateleira+2+·+Fileira+1');
  expect(screen.getByText(/com Clara \(exemplo\) há 4 dias/)).toBeTruthy();
});

it('as setas do teclado andam nas células, e as da fileira passam para a do lado', () => {
  abrir();
  const a = screen.getByRole('button', { name: /Prateleira 1, Fileira 1:/ });
  a.focus();
  fireEvent.keyDown(a, { key: 'ArrowRight' });
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Prateleira 2, Fileira 1:/);
  fireEvent.click(document.activeElement as HTMLElement);
  fireEvent.click(screen.getByRole('button', { name: /^Próxima fileira/ }));
  expect(screen.getByRole('heading', { name: 'Prateleira 2 · Fileira 2' })).toBeTruthy();
});

it('o QR da fileira abre a fileira, mesmo com a caixa escrita de outro jeito; voltar leva às prateleiras', async () => {
  await repo.mudar('565-2026-F-001', c => ({ caixa: { ...c, local: 'P4-F2' }, problema: '' }));
  abrir('?local=' + encodeURIComponent('Prateleira 4 · Fileira 2'));
  expect(screen.getByText('COMÉRCIO EXEMPLO LTDA', { exact: false })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Prateleiras' }));
  expect(endereco).toBe('/tarefas/arquivo-fisico/caixas');
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Prateleira 4, Fileira 2:/);
});

it('devolver na linha', async () => {
  abrir('?local=' + encodeURIComponent('Prateleira 2 · Fileira 1'));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Devolvido/ })); });
  expect(screen.queryByRole('button', { name: /^Devolvido/ })).toBeNull();
});

it('a busca responde sem perder o cursor; o endereço vem depois; limpar volta às prateleiras', async () => {
  abrir();
  const c = campo();
  c.focus();
  fireEvent.change(c, { target: { value: '565 03/2026' } });
  expect(campo()).toBe(c);
  expect(document.activeElement).toBe(c);
  expect(screen.getByText('Procurando o envelope de 03/2026')).toBeTruthy();
  expect(screen.getByText('03/2026 na caixa')).toBeTruthy();
  await waitFor(() => expect(endereco).toBe('/tarefas/arquivo-fisico/caixas?q=565+03/2026'));
  expect(campo().value).toBe('565 03/2026');
  fireEvent.change(c, { target: { value: '' } });
  expect(endereco).toBe('/tarefas/arquivo-fisico/caixas');
  expect(screen.getByRole('button', { name: /Prateleira 1, Fileira 1:/ })).toBeTruthy();
});

it('retirar na linha da busca, com o meu nome já preenchido', async () => {
  abrir('?q=' + encodeURIComponent('565 04/2026'));
  fireEvent.click(screen.getByRole('button', { name: 'Retirar' }));
  const quem = screen.getByRole<HTMLInputElement>('textbox', { name: 'Quem leva' });
  expect(quem.value).toBe('Savio');
  await act(async () => { fireEvent.submit(quem); });
  expect(af.retiradaAberta(caixa('565-2026-F-001').envelopes.find(e => e.competencia === '2026-04')?.retiradas || [])?.quem).toBe('Savio');
  expect(screen.getByText(/04\/2026 com Savio/)).toBeTruthy();
});

it('guardar o impresso pela busca grava na caixa e tira da fila', async () => {
  abrir('?q=' + encodeURIComponent('565 11/2026'));
  expect(screen.getByText('11/2026 impresso, falta arquivar')).toBeTruthy();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar na 001' })); });
  expect(caixa('565-2026-F-001').envelopes.some(e => e.competencia === '2026-11')).toBe(true);
  expect(repo.impressos().lista.some(x => x.id === '565-F-2026-11')).toBe(false);
  expect(toast).toHaveBeenCalledWith('Envelope 11/2026 guardado na Caixa 001.');
});

it('o Enter num lugar abre a fileira', () => {
  abrir();
  fireEvent.change(campo(), { target: { value: 'P2-F1' } });
  fireEvent.keyDown(campo(), { key: 'Enter' });
  expect(screen.getByRole('heading', { name: 'Prateleira 2 · Fileira 1' })).toBeTruthy();
  expect(campo().value).toBe('');
});

it('todas as caixas: 50 por vez, marcar todas e as folhas', async () => {
  const agora = new Date().toISOString();
  for (let i = 1; i <= 60; i++) await repo.criar(af.montarCaixa({ codigo: 1000 + i, nome: 'EMPRESA ' + i, tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-01-02', local: '', observacoes: '' }, 'x', agora));
  abrir('?ver=lista');
  const total = repo.caixas().lista.length;
  expect(screen.getAllByRole('row')).toHaveLength(51);
  fireEvent.click(screen.getByRole('button', { name: 'Marcar todas as ' + total }));
  expect(screen.getByText(total + ' marcadas')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Etiquetas: ' + total + ' caixas, ' + Math.ceil(total / 2) + ' folhas' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Mostrar as/ }));
  expect(screen.getAllByRole('row')).toHaveLength(total + 1);
  // filtrar deixa marcadas só as que continuam na lista
  fireEvent.change(campo(), { target: { value: '1001' } });
  await waitFor(() => expect(screen.getByText('1 marcada')).toBeTruthy());
});

it('as sem lugar ficam na linha de baixo, que abre a lista delas', async () => {
  await repo.mudar('565-2026-F-001', c => ({ caixa: { ...c, local: 'Sala do Vitor' }, problema: '' }));
  abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Fora das prateleiras: 1 caixa' }));
  expect(screen.getByText('Sala do Vitor')).toBeTruthy();
});

it('no celular: uma prateleira por vez e cartões, sem tabela', () => {
  estreita(true);
  abrir();
  expect(screen.queryByRole('table')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Prateleira 2' }));
  fireEvent.click(screen.getByRole('button', { name: /^Prateleira 2, Fileira 1:/ }));
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.getByRole('checkbox', { name: /Marcar a caixa 001/ })).toBeTruthy();
});

it('a leitura que falhou mostra só o erro, com tentar de novo', () => {
  const recarregar = vi.fn();
  const falhou = { carregada: true, erro: 'sem permissão', lista: [], lendo: false };
  repo = { ...repo, caixas: () => falhou, recarregar };
  abrir();
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Tentar de novo' }));
  expect(recarregar).toHaveBeenCalled();
  expect(screen.queryByRole('textbox')).toBeNull();
});

it.each(['arquivar', 'retirados', 'devolucao', 'encontrar'])('a página %s abre', pagina => {
  abrir('', pagina);
  expect(pagina === 'encontrar' ? campo() : screen.getByRole('heading')).toBeTruthy();
});

it('o QR lido: só os endereços deste módulo, de qualquer site do nads', () => {
  const ref = { codigo: 565, departamento: 'Fiscal' as const, competencia: '2026-11' };
  expect(lerEnderecoDoArquivo(af.linkDoEnvelope('https://nilma-nads.web.app', ref))).toEqual({ tipo: 'envelope', codigo: '565-F-2026-11' });
  expect(lerEnderecoDoArquivo(af.linkDaCaixa('https://x.web.app', '565-2026-F-001'))).toEqual({ tipo: 'caixa', id: '565-2026-F-001', envelope: '' });
  expect(lerEnderecoDoArquivo(af.linkDoLugar('https://x.web.app', { prateleira: 4, fileira: 2 }))).toEqual({ tipo: 'lugar', lugar: { prateleira: 4, fileira: 2 } });
  for (const ruim of ['https://x.web.app/tarefas/dp?caixa=1', 'https://x.web.app/tarefas/arquivo-fisico/caixas', 'https://x.web.app/tarefas/arquivo-fisico/caixas?envelope-lido=xx', '565', 'javascript:alert(1)']) expect(lerEnderecoDoArquivo(ruim)).toBeNull();
});
