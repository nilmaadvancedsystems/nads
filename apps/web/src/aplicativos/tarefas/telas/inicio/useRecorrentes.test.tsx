// @vitest-environment jsdom
// A próxima de cada recorrente concluída: uma por série, sem repetir a que já existe (28/12/2026). Dados inventados.
import { tarefas } from '@nads/core';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Tarefa = tarefas.delegadas.TarefaDelegada;
type Rascunho = tarefas.delegadas.Rascunho;

const ANA = { uid: 'ana', nome: 'Ana' }, BIA = { uid: 'bia', nome: 'Bia' }, CAIO = { uid: 'caio', nome: 'Caio' };
let lista: Tarefa[] = [];
const criar = vi.fn<(r: Rascunho, anexos: unknown[], idFixo?: string) => Promise<string>>();
const repo = { eu: () => ANA, lista: () => ({ carregadas: true, tarefas: lista }), criar };
vi.mock('../../dados/repo', () => ({ useTarefasDelegadas: () => repo }));

const tarefa = (id: string, mais: Record<string, unknown> = {}): Tarefa => tarefas.delegadas.lerTarefa(id, {
  numero: 1, titulo: 'Enviar relatorio', status: 'concluida', prazo: '2026-12-28', criadaPor: ANA, responsavel: BIA,
  clientes: [{ codigo: 1, nome: 'ALFA' }], recorrencia: { repete: 'mensal', ancora: '2026-12-28', dia: 28 }, ...mais,
});
const daCarla = { responsavel: CAIO, clientes: [{ codigo: 2, nome: 'BETA' }] };
const proxima = (id: string, mais: Record<string, unknown> = {}) =>
  tarefa(id, { status: 'pendente', recorrencia: { repete: 'mensal', ancora: '2027-01-28', dia: 28 }, ...mais });

const abrir = async () => {
  vi.resetModules();
  const { useRecorrentes } = await import('./useRecorrentes');
  renderHook(() => useRecorrentes());
};

beforeEach(() => { criar.mockReset(); criar.mockResolvedValue('novo'); });
afterEach(cleanup);

it('duas séries com o mesmo título: uma próxima para cada', async () => {
  lista = [tarefa('a'), tarefa('b', daCarla)];
  await abrir();
  expect(criar.mock.calls.map(c => c[0].responsavel!.uid)).toEqual(['bia', 'caio']);
});

it('a antiga (sem série) que já tem uma das próximas: cria só a que falta', async () => {
  lista = [tarefa('a'), tarefa('b', daCarla), proxima('c')];
  await abrir();
  expect(criar).toHaveBeenCalledTimes(1);
  expect(criar.mock.calls[0][0].responsavel!.uid).toBe('caio');
});

it('a próxima antiga repassada a outra pessoa não é criada de novo', async () => {
  lista = [tarefa('a'), proxima('c', { responsavel: CAIO })];
  await abrir();
  expect(criar).not.toHaveBeenCalled();
});

it('renomeada a próxima, a série é reconhecida', async () => {
  lista = [tarefa('a'), proxima('c', { titulo: 'Enviar relatorio (banco)', recorrencia: { repete: 'mensal', ancora: '2027-01-28', dia: 28, serie: 'a' } })];
  await abrir();
  expect(criar).not.toHaveBeenCalled();
});

it('duas séries iguais em tudo, mas com série própria, ganham cada uma a sua', async () => {
  const com = (serie: string) => ({ recorrencia: { repete: 'mensal', ancora: '2026-12-28', dia: 28, serie } });
  lista = [tarefa('a', com('s1')), tarefa('b', com('s2')), proxima('c', { recorrencia: { repete: 'mensal', ancora: '2027-01-28', dia: 28, serie: 's1' } })];
  await abrir();
  expect(criar).toHaveBeenCalledTimes(1);
  expect(criar.mock.calls[0][0].recorrencia!.serie).toBe('s2');
});

it('o banco com a regra antiga recusa a série: cria sem ela', async () => {
  criar.mockRejectedValueOnce(new Error('permission-denied'));
  lista = [tarefa('a')];
  await abrir();
  await waitFor(() => expect(criar).toHaveBeenCalledTimes(2));
  expect('serie' in criar.mock.calls[1][0].recorrencia!).toBe(false);
  expect(criar.mock.calls[1][2]).toBe('rec-a-2027-01-28');
});

it('duas abas: a próxima vai com o mesmo id, e o banco fica com uma só', async () => {
  lista = [tarefa('a')];
  await abrir();
  await abrir();
  expect(criar.mock.calls.map(c => c[2])).toEqual(['rec-a-2027-01-28', 'rec-a-2027-01-28']);
});

it('a próxima cancelada (a excluída) encerra a repetição', async () => {
  lista = [tarefa('a'), proxima('c', { status: 'cancelada', recorrencia: { repete: 'mensal', ancora: '2027-01-28', dia: 28, serie: 'a' } })];
  await abrir();
  expect(criar).not.toHaveBeenCalled();
});
