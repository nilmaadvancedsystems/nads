// @vitest-environment jsdom
// Duas gravações da mesma tarefa ao mesmo tempo (30/12/2026): a próxima da recorrente com o id fixo e a descrição junta com a do
// banco. Dados inventados.
import { tarefas } from '@nads/core';
import { beforeEach, expect, it, vi } from 'vitest';

const banco = new Map<string, Record<string, unknown>>();
let sorteados = 0, lidas = 0, listasLidas = 0;
const negadas = new Set<string>();
let chegou: (s: unknown) => void = () => undefined;
vi.mock('firebase/firestore', () => {
  const foto = (id: string) => ({ id, exists: () => banco.has(id), data: () => banco.get(id) });
  return {
    addDoc: async () => ({}), arrayRemove: () => [], arrayUnion: (...x: unknown[]) => x, Bytes: {}, collection: () => ({}), deleteDoc: async (r: { id: string }) => { banco.delete(r.id); },
    doc: (_db: unknown, _colecao?: string, id?: string) => ({ id: id || 'sorteado-' + ++sorteados }),
    getDoc: async (r: { id: string }) => foto(r.id), getDocFromServer: async (r: { id: string }) => { lidas++; if (negadas.has(r.id)) throw Object.assign(new Error('negado'), { code: 'permission-denied' }); return foto(r.id); },
    getDocs: async () => ({ docs: [] }), getDocsFromServer: async () => { listasLidas++; return { docs: [] }; }, limit: () => ({}), orderBy: () => ({}), query: () => ({}), where: () => ({}),
    // a regra: gravar por cima da que existe é mudança, e a mudança do criadaEm é recusada
    setDoc: async (r: { id: string }, d: Record<string, unknown>) => {
      if (banco.has(r.id)) throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
      banco.set(r.id, d);
    },
    updateDoc: async (r: { id: string }, d: Record<string, unknown>) => { banco.set(r.id, { ...banco.get(r.id), ...d }); },
  };
});
vi.mock('./ouvirInsistindo.firestore', () => ({ ouvirInsistindo: (_q: unknown, f: (s: unknown) => void) => { chegou = f; return () => undefined; } }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('./encolherAnexo', () => ({ bytesDoAnexo: () => new Uint8Array() }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarPedido: (f: unknown) => f, modoDesenvolvedor: () => false }));

const { criarTarefasDelegadasFirestore } = await import('./tarefasDelegadas.firestore');
const ANA = { uid: 'ana', nome: 'Ana' };
const rascunho = (descricao = '') => ({ ...tarefas.delegadas.rascunhoVazio(ANA), titulo: 'Enviar relatorio', descricao });

beforeEach(() => { banco.clear(); negadas.clear(); lidas = listasLidas = 0; });

it('a segunda aba, com o mesmo id, não cria outra nem dá erro', async () => {
  const a = criarTarefasDelegadasFirestore(() => ANA), b = criarTarefasDelegadasFirestore(() => ANA);
  expect(await Promise.all([a.criar(rascunho(), [], 'rec-a-2027-01-28'), b.criar(rascunho(), [], 'rec-a-2027-01-28')])).toEqual(['rec-a-2027-01-28', 'rec-a-2027-01-28']);
  expect(banco.size).toBe(1);
});

it('o Salvar junta a descrição com a do banco e mantém o check de quem faz', async () => {
  const repo = criarTarefasDelegadasFirestore(() => ANA);
  const partida = '- [ ] um\n- [ ] dois';
  const id = await repo.criar(rascunho(partida), []);
  banco.set(id, { ...banco.get(id), descricao: '- [x] um\n- [ ] dois' });
  await repo.salvar(id, { descricao: partida + '\n- [ ] tres' }, partida);
  expect(banco.get(id)!.descricao).toBe('- [x] um\n- [ ] dois\n- [ ] tres');
});

it('gravar relê só a tarefa mudada, não a lista; a excluída e a que passou para outra pessoa saem (30/12/2026)', async () => {
  const repo = criarTarefasDelegadasFirestore(() => ANA);
  repo.lista();
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.push(await repo.criar(rascunho(), []));
  chegou({ docs: ids.map(id => ({ id, data: () => banco.get(id) })) });
  const naLista = () => repo.lista().tarefas.map(t => t.id);
  expect(naLista()).toEqual(ids);
  // o ouvinte parado: a mudança aparece mesmo assim
  lidas = 0;
  await repo.salvar(ids[1], { titulo: 'Outro nome' });
  expect(repo.lista().tarefas.map(t => t.titulo)).toEqual(['Enviar relatorio', 'Outro nome', 'Enviar relatorio']);
  expect(lidas).toBeLessThanOrEqual(2);
  // a criada com o ouvinte parado entra na lista
  const nova = await repo.criar(rascunho(), []);
  expect(naLista()).toEqual([...ids, nova]);
  await repo.excluir(ids[0]);
  expect(naLista()).toEqual([ids[1], ids[2], nova]);
  // passou para outra pessoa: o banco nega (ou a tarefa não traz mais a pessoa)
  const gravar = repo.salvar(ids[1], { titulo: 'Terceiro nome' });
  negadas.add(ids[1]);
  await gravar;
  expect(naLista()).toEqual([ids[2], nova]);
  expect(listasLidas).toBe(0);
});
