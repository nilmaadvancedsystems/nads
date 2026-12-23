// @vitest-environment jsdom
// As janelas do arquivo físico novo (23/12/2026), com as caixas de exemplo: a caixa, Editar, o envelope lido e a câmera.
import { arquivoFisico as af } from '@nads/core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarArquivoFisicoMemoria, type RepoArquivoFisico } from '../../../dados/arquivoFisico';
import { ArquivoFisicoNovo } from './ArquivoFisicoNovo';

let repo: RepoArquivoFisico;
let admin = false;
const cadastros = {};
vi.mock('../../../dados/repo', async () => {
  const { useSyncExternalStore } = await import('react');
  return { useArquivoFisico: () => { useSyncExternalStore(repo.assinar, repo.versao, repo.versao); return repo; }, useTodosOsCadastros: () => cadastros };
});
vi.mock('../../../dados/fonte', () => ({ empresasNovas: () => [] }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Savio', admin } }) }));
const toast = vi.fn();
const modal = vi.fn<(o: { titulo: string; texto: string }) => Promise<boolean>>();
vi.mock('@nads/ui', async original => ({ ...(await original<Record<string, unknown>>()), useRetorno: () => ({ toast, aviso: vi.fn(), modal }) }));
let ler: (codigos: string[]) => void = () => undefined;
let lendo = false;
vi.mock('../../../../../comum/leitorDeCodigo', () => ({
  leCodigoPelaCamera: () => true,
  useLeitorDeCodigo: (_: unknown, o: { ativo: boolean; achou: (c: string[]) => void }) => { ler = o.achou; lendo = o.ativo; return { erro: '', aberta: true, lanterna: null, alternarLanterna: vi.fn(), podeTrocar: false, trocar: vi.fn() }; },
}));

let endereco = '';
function Endereco() { const l = useLocation(); endereco = l.pathname + decodeURIComponent(l.search); return null; }
const abrir = (busca: string, pagina = 'caixas') => render(<MemoryRouter initialEntries={['/tarefas/arquivo-fisico/' + pagina + busca]}><ArquivoFisicoNovo pagina={pagina} /><Endereco /></MemoryRouter>);
const janela = () => within(screen.getByRole('dialog'));
const botao = (name: string | RegExp) => janela().getByRole<HTMLButtonElement>('button', { name });
const clicar = (el: HTMLElement) => act(async () => { fireEvent.click(el); });
const caixa = (id: string) => repo.caixas().lista.find(c => c.id === id) as af.Caixa;
const mudar = (id: string, f: (c: af.Caixa) => af.Caixa) => repo.mudar(id, c => ({ caixa: f(c), problema: '' }));
const A = '565-2026-F-001';

beforeEach(() => {
  admin = false;
  repo = criarArquivoFisicoMemoria(() => 'Savio');
  repo.caixas();
  window.matchMedia = ((q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
  toast.mockClear();
  modal.mockReset().mockResolvedValue(true);
});
afterEach(cleanup);

it('a caixa: o nome, o lugar, os meses; sem selo quando está tudo no lugar', () => {
  abrir('?caixa=' + A);
  expect(janela().getByRole('heading', { level: 2 }).textContent).toBe('565 COMÉRCIO EXEMPLO LTDA');
  expect(janela().getByText('Caixa 001 · 2026 · PJ-F · Fiscal')).toBeTruthy();
  expect(janela().getByText('Prateleira 1 · Fileira 1')).toBeTruthy();
  expect(janela().queryByText('No lugar')).toBeNull();
  expect(botao('Novembro de 2026: impresso, falta arquivar')).toBeTruthy();
  // o menu e o fechar no mesmo canto, fora do bloco do nome
  expect(botao('Fechar').parentElement).toBe(botao('Mais ações da caixa').closest('.afn-topo-botoes'));
});

it('guardar o mês impresso confirma o arquivamento', async () => {
  abrir('?caixa=' + A);
  await clicar(botao(/^Novembro de 2026/));
  await clicar(botao('Guardar o envelope'));
  expect(caixa(A).envelopes.some(e => e.competencia === '2026-11' && e.arquivadoPor === 'Savio')).toBe(true);
  expect(repo.impressos().lista.some(x => x.id === '565-F-2026-11')).toBe(false);
});

it('guardar os que faltam pergunta antes, com os meses; voltar não grava', async () => {
  modal.mockResolvedValueOnce(false);
  abrir('?caixa=' + A);
  await clicar(botao('Guardar os 2 que faltam'));
  expect(modal.mock.calls[0][0].texto).toContain('nov, dez');
  expect(caixa(A).envelopes).toHaveLength(11);
  await clicar(botao('Guardar os 2 que faltam'));
  expect(caixa(A).envelopes).toHaveLength(13);
});

it('retirar e devolver um mês; o histórico começa fechado', async () => {
  abrir('?caixa=' + A);
  await clicar(botao('Abril de 2026: na caixa'));
  await clicar(botao('Retirar'));
  const quem = janela().getByRole<HTMLInputElement>('textbox', { name: 'Quem leva' });
  expect(quem.value).toBe('Savio');
  fireEvent.change(janela().getByRole('textbox', { name: 'Para quê' }), { target: { value: 'Conferir' } });
  await act(async () => { fireEvent.submit(quem); });
  expect(botao('Abril de 2026: com Savio desde hoje')).toBeTruthy();
  expect(janela().getByText('Envelope fora')).toBeTruthy();
  await clicar(botao('Devolvido'));
  expect(botao('Abril de 2026: na caixa')).toBeTruthy();
  expect(janela().queryByText(/devolução registrada por/)).toBeNull();
  await clicar(botao(/^Quem já levou/));
  expect(janela().getByText('Conferir · devolução registrada por Savio')).toBeTruthy();
});

it('a caixa inteira fora: com quem, há quantos dias e Devolvida', async () => {
  abrir('?caixa=62-2025-F-001');
  expect(janela().getByText('Com Vitor (exemplo) há 12 dias')).toBeTruthy();
  await clicar(botao('Devolvida'));
  expect(botao('Retirar a caixa')).toBeTruthy();
});

it('o Esc na retirada desiste só dela', async () => {
  abrir('?caixa=' + A);
  await clicar(botao('Retirar a caixa'));
  fireEvent.keyDown(janela().getByRole('textbox', { name: 'Quem leva' }), { key: 'Escape' });
  expect(janela().queryByRole('textbox', { name: 'Quem leva' })).toBeNull();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('ver a fileira fecha a caixa e abre a fileira', async () => {
  abrir('?caixa=' + A);
  await clicar(botao('Ver a fileira'));
  expect(endereco).toBe('/tarefas/arquivo-fisico/caixas?local=Prateleira+1+·+Fileira+1');
});

it('mudar de lugar abre por cima, e o Esc fecha só ela', async () => {
  abrir('?caixa=' + A);
  await clicar(botao('Mudar de lugar'));
  expect(screen.getAllByRole('dialog')).toHaveLength(2);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(botao('Mudar de lugar')).toBeTruthy();
});

it('tirar todos os envelopes: com a pergunta; travado quando há retirada registrada', async () => {
  abrir('?caixa=62-2026-F-001');
  await clicar(botao('Mais ações da caixa'));
  await clicar(screen.getByText('Tirar todos os envelopes'));
  expect(modal.mock.calls[0][0].titulo).toBe('Tirar os 10 envelopes da caixa?');
  expect(caixa('62-2026-F-001').envelopes).toHaveLength(0);
  cleanup();
  abrir('?caixa=292-2026-F-001');
  await clicar(botao('Mais ações da caixa'));
  expect(screen.getByText('Tirar todos os envelopes').closest('button')?.disabled).toBe(true);
  // só o admin entrega
  expect(screen.queryByText('Entregar ao cliente')).toBeNull();
});

it('o admin entrega ao cliente: o prazo, quem recebeu e a confirmação', async () => {
  admin = true;
  abrir('?caixa=' + A);
  await clicar(botao('Mais ações da caixa'));
  await clicar(screen.getByText('Entregar ao cliente'));
  expect(janela().getByText(/O prazo desta caixa só termina em 01\/01\/2030/)).toBeTruthy();
  const quem = janela().getByRole('textbox', { name: 'Quem recebeu a caixa' });
  fireEvent.change(quem, { target: { value: 'João' } });
  await act(async () => { fireEvent.submit(quem); });
  expect(caixa(A).devolvidaPara).toBe('João');
  expect(janela().getByText('Com o cliente')).toBeTruthy();
  expect(janela().queryByRole('button', { name: 'Retirar a caixa' })).toBeNull();
});

it('editar a caixa: fechar com mudança pergunta; salvar grava', async () => {
  abrir('?caixa=' + A);
  await clicar(botao('Mais ações da caixa'));
  await clicar(screen.getByText('Editar a caixa'));
  const form = () => within(screen.getByRole('dialog', { name: 'Editar a caixa' }));
  fireEvent.change(form().getByLabelText('Observações'), { target: { value: 'Tampa quebrada' } });
  modal.mockResolvedValueOnce(false);
  await clicar(form().getByRole('button', { name: 'Fechar' }));
  expect(modal.mock.calls[0][0].titulo).toBe('Descartar as mudanças?');
  await clicar(form().getByRole('button', { name: 'Salvar' }));
  expect(caixa(A).observacoes).toBe('Tampa quebrada');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(janela().getByText('Tampa quebrada')).toBeTruthy();
});

it('o envelope lido: guarda na caixa certa e segue para o próximo da fila', async () => {
  abrir('?envelope-lido=565-F-2026-11');
  await clicar(botao('Guardar na Caixa 001 · Prateleira 1 · Fileira 1'));
  expect(caixa(A).envelopes.some(e => e.competencia === '2026-11')).toBe(true);
  expect(janela().getByText(/^O próximo: 11\/2026 de 141/)).toBeTruthy();
  await clicar(botao('Próximo da fila'));
  expect(endereco).toBe('/tarefas/arquivo-fisico/caixas?envelope-lido=141-F-2026-11');
});

it('com a caixa de destino retirada: diz com quem, e a principal é a que está no lugar', async () => {
  await repo.criar(af.montarCaixa({ ...caixa(A), numero: 2, local: 'P3-F1' }, 'x', new Date().toISOString()));
  await mudar('565-2026-F-002', c => af.retirar(c, { envelope: null }, 'Vitor', '', '2026-12-11T12:00:00Z').caixa);
  abrir('?envelope-lido=565-F-2026-11');
  expect(botao(/^Guardar na Caixa 001/).className).toContain('btn-primary');
  expect(botao(/^Guardar na Caixa 002/).className).toContain('btn-outline');
  expect(janela().getByText('A caixa está com Vitor desde 11/12')).toBeTruthy();
});

it('criar outra caixa mesmo já havendo uma; só a prateleira não basta', async () => {
  abrir('?envelope-lido=565-F-2026-11');
  await clicar(botao('Criar a Caixa 002'));
  await clicar(botao('Prateleira'));
  await clicar(screen.getByRole('menuitem', { name: 'Prateleira 5' }));
  expect(janela().getByText('Escolha também a fileira.')).toBeTruthy();
  expect(botao('Criar a Caixa 002 e guardar').disabled).toBe(true);
  await clicar(botao('Fileira'));
  await clicar(screen.getByRole('menuitem', { name: 'Fileira 2' }));
  await clicar(botao('Criar a Caixa 002 e guardar'));
  expect(caixa('565-2026-F-002').local).toBe('Prateleira 5 · Fileira 2');
  expect(botao('Próximo da fila')).toBeTruthy();
});

it('o envelope guardado mostra a observação e onde está', async () => {
  await mudar(A, c => af.mudarEnvelope(c, c.envelopes.find(e => e.competencia === '2026-05')?.id || '', { observacao: 'Falta a folha 3' }, 'x', new Date().toISOString()));
  abrir('?envelope-lido=565-F-2026-05');
  expect(janela().getByText('Observação: Falta a folha 3')).toBeTruthy();
  expect(janela().queryByRole('button', { name: 'Próximo da fila' })).toBeNull();
});

it('a câmera: abre o envelope por cima, guarda e volta a ler, sem reabrir o mesmo', async () => {
  abrir('');
  await clicar(screen.getByRole('button', { name: /Mais/ }));
  await clicar(screen.getByText('Ler QR code'));
  expect(lendo).toBe(true);
  act(() => ler(['https://outro.site/x']));
  expect(screen.getByText('Esse QR code não é do arquivo físico.')).toBeTruthy();
  const qr = af.linkDoEnvelope('https://nads.example', { codigo: 565, departamento: 'Fiscal', competencia: '2026-11' });
  act(() => ler([qr]));
  expect(lendo).toBe(false);
  await clicar(within(screen.getByRole('dialog', { name: 'Envelope lido' })).getByRole('button', { name: /^Guardar na Caixa 001/ }));
  expect(screen.queryByRole('dialog', { name: 'Envelope lido' })).toBeNull();
  expect(lendo).toBe(true);
  act(() => ler([qr]));
  expect(screen.queryByRole('dialog', { name: 'Envelope lido' })).toBeNull();
  expect(screen.getByText('Esse já foi lido. Aponte para o próximo.')).toBeTruthy();
  // a caixa que não existe se explica na própria câmera
  act(() => ler([af.linkDaCaixa('https://nads.example', '999-2026-F-001')]));
  await clicar(screen.getByRole('button', { name: 'Ler outro' }));
  expect(lendo).toBe(true);
});
