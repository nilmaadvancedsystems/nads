// @vitest-environment jsdom
// A tarefa aberta (30/12/2026): excluir a recorrente, o checklist mexido dos dois lados e o rascunho com a repetição. Dados inventados.
import { tarefas } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Tarefa = tarefas.delegadas.TarefaDelegada;
const ANA = { uid: 'ana', nome: 'Ana' }, BIA = { uid: 'bia', nome: 'Bia' };
let eu = ANA, admin = false;
let lista: Tarefa[] = [];
const salvar = vi.fn(), excluir = vi.fn(), criar = vi.fn(), fixarLink = vi.fn(), modal = vi.fn(), toast = vi.fn();
const repo = { eu: () => eu, lista: () => ({ carregadas: true, tarefas: lista }), salvar, excluir, criar, fixarLink, marcarVisualizada: async () => undefined };
vi.mock('../../dados/repo', () => ({
  useTarefasDelegadas: () => repo, useRepo: () => ({ listarEmpresas: () => [] }), useEntregasDeDocumentos: () => ({}),
  useAcesso: () => ({ equipe: () => ({ lista: [], docs: {} }) }),
}));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { admin } }) }));
vi.mock('@nads/ui', () => ({ baixarBytes: vi.fn(), useRetorno: () => ({ toast, modal }) }));
vi.mock('../empresas/andamento', () => ({ useEmpresasPermitidas: () => ({ filtrar: (x: unknown) => x }) }));
vi.mock('../suporte/useClientesNoWhatsapp', () => ({ useChaveDoWhatsapp: () => ({}) }));
vi.mock('./useConcluirComPergunta', () => ({ useConcluirComPergunta: () => vi.fn() }));
vi.mock('./useAgoraDoExpediente', () => ({ useAgoraDoExpediente: () => new Date('2026-12-28T13:00:00Z') }));
vi.mock('../../../../comum/novidades', () => ({ useNovidade: () => false }));
vi.mock('../../../../comum/abrirWhatsapp', () => ({ abrirWhatsapp: vi.fn(), numerosDaTarefaDoZap: () => [] }));
vi.mock('../../casca/navegacao', () => ({ ehDiretor: () => false, caminhoDoExecutor: () => '' }));

const { useTarefaAberta } = await import('./useTarefaAberta');
const { rascunhosDe } = await import('./rascunhosDaTarefa');

const tarefa = (id: string, mais: Record<string, unknown> = {}): Tarefa => tarefas.delegadas.lerTarefa(id, {
  numero: 1, titulo: 'Enviar relatorio', status: 'pendente', criadaPor: ANA, responsavel: BIA, atualizadaEm: '1', ...mais,
});
const rec = (ancora: string, serie?: string) => ({ recorrencia: { repete: 'mensal', ancora, dia: 28, ...(serie ? { serie } : {}) } });
const voltar = vi.fn();
const abrir = (alvo: string) => renderHook(() => useTarefaAberta(alvo, voltar, vi.fn()));

beforeEach(() => {
  eu = ANA; admin = false; localStorage.clear();
  for (const f of [salvar, excluir, criar, fixarLink, modal, toast, voltar]) f.mockReset();
  modal.mockResolvedValue(true); criar.mockResolvedValue('novo');
});
afterEach(cleanup);

it('excluir a próxima da recorrente cancela, encerra a repetição e avisa antes', async () => {
  lista = [tarefa('a', { status: 'concluida', ...rec('2026-12-28') }), tarefa('b', rec('2027-01-28', 'a'))];
  const h = abrir('b');
  await act(async () => { await h.result.current.excluir(); });
  expect(modal.mock.calls[0][0].texto).toMatch(/como Cancelada\. A repetição acaba: as próximas não nascem\./);
  expect(salvar).toHaveBeenCalledWith('b', { status: 'cancelada' });
  expect(excluir).not.toHaveBeenCalled();
  expect(voltar).toHaveBeenCalled();
});

it('a primeira da série e a comum continuam saindo do banco', async () => {
  lista = [tarefa('a', rec('2026-12-28')), tarefa('c')];
  for (const id of ['a', 'c']) { const h = abrir(id); await act(async () => { await h.result.current.excluir(); }); }
  expect(excluir.mock.calls).toEqual([['a'], ['c']]);
  expect(modal.mock.calls.map(c => /repetição acaba/.test(c[0].texto))).toEqual([true, false]);
});

it('o admin que o banco não deixa cancelar vê o motivo', async () => {
  eu = { uid: 'caio', nome: 'Caio' }; admin = true;
  lista = [tarefa('a', { status: 'concluida', ...rec('2026-12-28') }), tarefa('b', { status: 'concluida', ...rec('2027-01-28', 'a') })];
  salvar.mockRejectedValue(new Error('o banco recusou'));
  const h = abrir('b');
  await act(async () => { await h.result.current.excluir(); });
  expect(h.result.current.erro).toMatch(/só quem criou ou quem faz/);
  expect(excluir).not.toHaveBeenCalled();
});

it('o check que chega do banco fica junto do item incluído e ainda não salvo', async () => {
  lista = [tarefa('a', { descricao: '- [ ] um\n- [ ] dois' })];
  const h = abrir('a');
  act(() => h.result.current.setDescricao('- [ ] um\n- [ ] dois\n- [ ] tres'));
  lista = [tarefa('a', { descricao: '- [x] um\n- [ ] dois', atualizadaEm: '2' })];
  h.rerender();
  expect(h.result.current.rascunho.descricao).toBe('- [x] um\n- [ ] dois\n- [ ] tres');
  await act(async () => { await h.result.current.salvar(); });
  expect(salvar).toHaveBeenCalledWith('a', { descricao: '- [x] um\n- [ ] dois\n- [ ] tres' }, '- [x] um\n- [ ] dois');
});

it('marcar um item depois do outro, antes de o banco responder, não desfaz o primeiro', async () => {
  lista = [tarefa('a', { descricao: '- [ ] um\n- [ ] dois' })];
  const h = abrir('a');
  await act(async () => { await h.result.current.marcarItem(0, true); });
  await act(async () => { await h.result.current.marcarItem(1, true); });
  await act(async () => { await h.result.current.marcarItem(0, false); });
  const [segundo, terceiro] = salvar.mock.calls.slice(1).map(c => (banco: string) => tarefas.checklist.juntarDescricoes(c[2], c[1].descricao, banco));
  // o banco ainda sem o primeiro check, e já com ele
  expect(segundo('- [ ] um\n- [ ] dois')).toBe('- [x] um\n- [x] dois');
  expect(segundo('- [x] um\n- [ ] dois')).toBe('- [x] um\n- [x] dois');
  // desmarcar vale sobre o que o banco já tem marcado
  expect(terceiro('- [x] um\n- [x] dois')).toBe('- [ ] um\n- [x] dois');
});

it('o rascunho volta com a repetição e os links, e a tarefa nasce repetindo', async () => {
  const h = abrir('nova');
  act(() => { h.result.current.setTitulo('Enviar relatorio'); h.result.current.setPrazo('28/12/2026'); h.result.current.setRepete('mensal'); h.result.current.setVezes('12'); });
  await act(async () => { await h.result.current.fixarLink('https://exemplo.com/pasta'); });
  act(() => h.result.current.salvarRascunho());
  const v = abrir('rascunho:' + rascunhosDe('ana')[0].id);
  expect([v.result.current.repete, v.result.current.vezes, v.result.current.links.map(l => l.url)]).toEqual(['mensal', '12', ['https://exemplo.com/pasta']]);
  await act(async () => { await v.result.current.salvar(); });
  expect(criar.mock.calls[0][0].recorrencia).toMatchObject({ repete: 'mensal', ancora: '2026-12-28', vezes: 12 });
  expect(fixarLink).toHaveBeenCalledWith('novo', 'https://exemplo.com/pasta');
});

it('o rascunho só com o link abre sem pedir para descartar; o de antes e o torto abrem sem repetir', () => {
  const r = tarefas.delegadas.rascunhoVazio(null);
  localStorage.setItem('nads-rascunhos-tarefa|ana', JSON.stringify([
    { id: 'l', em: '', r, prazoTexto: '', delegar: null, links: ['https://exemplo.com/a'] },
    { id: 'v', em: '', r, prazoTexto: '', delegar: null },
    { id: 't', em: '', r, prazoTexto: '', delegar: null, repete: 'nunca', vezes: 5, links: 'x' },
  ]));
  const h = abrir('rascunho:l');
  act(() => h.result.current.cancelar());
  expect(modal).not.toHaveBeenCalled();
  expect(voltar).toHaveBeenCalled();
  for (const id of ['v', 't']) {
    const x = abrir('rascunho:' + id).result.current;
    expect([x.repete, x.vezes, x.links]).toEqual(['', '', []]);
  }
});
