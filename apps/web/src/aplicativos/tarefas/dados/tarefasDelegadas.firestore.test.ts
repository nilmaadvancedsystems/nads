// @vitest-environment jsdom
// A lista das tarefas delegadas ao vivo (30/11/2026: "o tarefas não tá atualizando nem notificando"): a tarefa nova que chega
// pelo ouvinte entra na lista sem recarregar, e a pessoa que volta para a janela religa o ouvinte.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Ouvinte = { chegou: (s: unknown) => void; falhou: (e: unknown) => void; parar: ReturnType<typeof vi.fn> };
const ouvintes: Ouvinte[] = [];
vi.mock('./ouvirInsistindo.firestore', () => ({
  ouvirInsistindo: (_q: unknown, chegou: Ouvinte['chegou'], falhou: Ouvinte['falhou']) => {
    const o = { chegou, falhou, parar: vi.fn() };
    ouvintes.push(o);
    return o.parar;
  },
}));
vi.mock('firebase/firestore', () => {
  const nada = () => ({});
  return {
    addDoc: nada, arrayRemove: nada, arrayUnion: nada, Bytes: {}, collection: nada, deleteDoc: nada, doc: nada, getDoc: nada, getDocFromServer: nada, getDocs: nada,
    getDocsFromServer: nada, limit: nada, orderBy: nada, query: nada, setDoc: nada, updateDoc: nada, where: nada,
  };
});
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('./encolherAnexo', () => ({ bytesDoAnexo: () => new Uint8Array() }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarPedido: (f: unknown) => f, modoDesenvolvedor: () => false }));

const { criarTarefasDelegadasFirestore } = await import('./tarefasDelegadas.firestore');

const EU = { uid: 'ob', nome: 'Joaquim' };
const tarefa = (id: string, numero: number) => ({
  id, data: () => ({
    numero, titulo: 'Buscar a procuração', descricao: '', cliente: null, clientes: [], prioridade: 'normal', prazo: '', prazoHora: '', status: 'pendente',
    criadaPor: { uid: 'vitor', nome: 'Vitor' }, responsavel: EU, criadaEm: '2026-11-30T10:00:00Z', concluidaEm: '', atualizadaEm: '2026-11-30T10:00:00Z',
    pareceres: [], historico: [], anexos: [],
  }),
});
const foto = (...docs: ReturnType<typeof tarefa>[]) => ({ docs });

describe('a lista das tarefas delegadas ao vivo', () => {
  beforeEach(() => { ouvintes.length = 0; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a tarefa que chega depois da primeira foto entra na lista e avisa a tela', () => {
    const repo = criarTarefasDelegadasFirestore(() => EU);
    const tela = vi.fn();
    repo.assinar(tela);
    expect(repo.lista().carregadas).toBe(false);
    ouvintes[0].chegou(foto(tarefa('t1', 1)));
    expect(repo.lista().tarefas.map(t => t.id)).toEqual(['t1']);
    // a segunda foto (a tarefa nova delegada por outra pessoa): antes era jogada fora até recarregar
    ouvintes[0].chegou(foto(tarefa('t1', 1), tarefa('t2', 2)));
    expect(repo.lista().tarefas.map(t => t.id)).toEqual(['t1', 't2']);
    expect(tela).toHaveBeenCalledTimes(2);
    expect(ouvintes).toHaveLength(1);
  });

  it('voltar para a janela religa o ouvinte (no máximo uma vez a cada 3 min), e a lista segue ao vivo', () => {
    vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
    const repo = criarTarefasDelegadasFirestore(() => EU);
    repo.lista();
    ouvintes[0].chegou(foto(tarefa('t1', 1)));
    // logo depois de abrir, não religa
    window.dispatchEvent(new Event('focus'));
    expect(ouvintes).toHaveLength(1);
    vi.setSystemTime(new Date('2026-11-30T12:05:00Z'));
    window.dispatchEvent(new Event('focus'));
    expect(ouvintes[0].parar).toHaveBeenCalledTimes(1);
    expect(ouvintes).toHaveLength(2);
    // enquanto o novo não responde, fica o que tinha; depois, o que veio
    expect(repo.lista().tarefas.map(t => t.id)).toEqual(['t1']);
    ouvintes[1].chegou(foto(tarefa('t1', 1), tarefa('t3', 3)));
    expect(repo.lista().tarefas.map(t => t.id)).toEqual(['t1', 't3']);
    // de novo antes dos 3 min: não religa
    vi.setSystemTime(new Date('2026-11-30T12:06:00Z'));
    window.dispatchEvent(new Event('online'));
    expect(ouvintes).toHaveLength(2);
  });

  it('negada de vez: a lista vazia com o aviso, e a foto seguinte volta a valer', () => {
    const repo = criarTarefasDelegadasFirestore(() => EU);
    repo.lista();
    ouvintes[0].falhou(new Error('Missing or insufficient permissions.'));
    expect(repo.lista().erro).toMatch(/banco recusou/);
    ouvintes[0].chegou(foto(tarefa('t1', 1)));
    expect(repo.lista().erro).toBeUndefined();
    expect(repo.lista().tarefas).toHaveLength(1);
  });
});
