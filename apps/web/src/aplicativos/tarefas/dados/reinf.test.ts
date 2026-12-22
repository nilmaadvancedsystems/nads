// O andamento da REINF no banco (22/12/2026): um documento para todas as empresas, a gravação que troca só a empresa mudada e o
// que o navegador leva sem passar por cima do que já está lá.
import { tarefas as t } from '@nads/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Doc = Record<string, unknown> & { empresas?: Record<string, unknown> };
const banco: { doc: Doc | undefined; gravacoes: number; erro: Error | null; dev: boolean } = { doc: undefined, gravacoes: 0, erro: null, dev: false };
const escutas: { chegou: (s: unknown) => void; falhou: (e: unknown) => void }[] = [];
const foto = () => ({ docs: banco.doc ? [{ id: 'andamento', data: () => banco.doc }] : [] });

vi.mock('./ouvirInsistindo.firestore', () => ({ ouvirInsistindo: (_q: unknown, chegou: () => void, falhou: () => void) => { escutas.push({ chegou, falhou }); return () => {}; } }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: (...a: unknown[]) => unknown) => (...a: unknown[]) => (banco.dev ? Promise.resolve(undefined) : f(...a)) }));
vi.mock('firebase/firestore', () => ({
  collection: () => ({}), doc: () => ({}),
  FieldPath: class { partes: string[]; constructor(...p: string[]) { this.partes = p; } },
  // como o Firestore: com mergeFields, só os campos ditos são trocados, e por inteiro
  runTransaction: async (_db: unknown, f: (tx: unknown) => Promise<unknown>) => {
    if (banco.erro) throw banco.erro;
    return f({
      get: async () => ({ data: () => banco.doc }),
      set: (_r: unknown, d: Doc, o: { mergeFields: (string | { partes: string[] })[] }) => {
        const novo: Doc = { ...banco.doc, empresas: { ...banco.doc?.empresas } };
        for (const c of o.mergeFields) {
          if (typeof c === 'string') novo[c] = d[c];
          else (novo.empresas as Record<string, unknown>)[c.partes[1]] = d.empresas?.[c.partes[1]];
        }
        banco.doc = novo; banco.gravacoes++;
      },
    });
  },
}));

const { criarReinfFirestore } = await import('./reinf.firestore');
const { criarReinfMemoria } = await import('./reinf');

const agora = new Date('2026-12-22T12:00:00Z');
const transmitir = (c: string, por: string) => (e: t.EstadoReinf) => t.transmitirSeriesReinf(e, c, ['2000'], por, agora);

beforeEach(() => { banco.doc = undefined; banco.gravacoes = 0; banco.erro = null; banco.dev = false; escutas.length = 0; });

describe('o andamento da REINF no banco', () => {
  it('uma escuta só; antes da primeira foto não está carregada; sem documento, vale o Notion', () => {
    const repo = criarReinfFirestore(() => 'Ana');
    expect(repo.andamento().carregada).toBe(false);
    repo.andamento();
    expect(escutas).toHaveLength(1);
    escutas[0].chegou(foto());
    expect(repo.andamento()).toMatchObject({ carregada: true, falhou: false });
    expect(repo.andamento().estados[66].transmitidoAte).toBe('2026-08');
  });
  it('dois colegas com a tela aberta há tempo não perdem a marca um do outro', async () => {
    const ana = criarReinfFirestore(() => 'Ana'), bia = criarReinfFirestore(() => 'Bia');
    await ana.mudar(10, transmitir('2026-11', 'Ana'));
    await bia.mudar(49, transmitir('2026-11', 'Bia'));
    // a mesma empresa, a partir do que a Ana gravou e não do que a tela da Bia tinha
    const r = await bia.mudar(10, e => t.alternarRetificada(e, '2026-10', 'Bia', agora));
    expect(r.antes.transmitidoAte).toBe('2026-11');
    expect(banco.doc?.empresas).toMatchObject({ 10: { ate: '2026-11', series: '2026-11:2000', retificadas: '2026-10' }, 49: { ate: '2026-11', por: 'Bia' } });
    expect(banco.doc?.atualizadoPor).toBe('Bia');
  });
  it('sem mudança, não grava; a tela muda sem esperar o ouvinte', async () => {
    const repo = criarReinfFirestore(() => 'Ana');
    await repo.mudar(10, e => e);
    expect(banco.gravacoes).toBe(0);
    await repo.mudar(10, transmitir('2026-11', 'Ana'));
    expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-11');
  });
  it('o banco recusou: o erro chega a quem chamou e a tela fica como estava', async () => {
    const repo = criarReinfFirestore(() => 'Ana');
    banco.erro = new Error('permission-denied');
    await expect(repo.mudar(10, transmitir('2026-11', 'Ana'))).rejects.toThrow();
    expect(repo.andamento().estados[10].transmitidoAte).toBeUndefined();
  });
  it('a leitura negada não vira lista vazia; quando volta, a tela se acerta', () => {
    const repo = criarReinfFirestore(() => 'Ana');
    repo.andamento();
    escutas[0].falhou(new Error('permission-denied'));
    expect(repo.andamento()).toMatchObject({ carregada: true, falhou: true });
    escutas[0].chegou(foto());
    expect(repo.andamento().falhou).toBe(false);
  });
  it('no modo desenvolvedor nada vai ao banco: a mudança fica na tela e o navegador não é dado por levado', async () => {
    banco.dev = true;
    const repo = criarReinfFirestore(() => 'Ana');
    await repo.mudar(10, transmitir('2026-11', 'Ana'));
    expect(repo.andamento().estados[10].transmitidoAte).toBe('2026-11');
    expect(await repo.levarDoNavegador([{ codigo: 49, retificadas: ['2026-10'] }])).toBeNull();
    expect(banco.gravacoes).toBe(0);
  });
});

describe('levar o que estava no navegador', () => {
  const deAntes: t.EstadoReinf[] = [{ codigo: 10, transmitidoAte: '2026-10', retificadas: [] }, { codigo: 49, transmitidoAte: '2026-11', retificadas: [] }];
  for (const [nome, criar] of [['no banco', () => criarReinfFirestore(() => 'Ana')], ['nos exemplos', criarReinfMemoria]] as const) {
    it(nome + ': entra o que falta, e o que já está lá não é sobrescrito', async () => {
      const repo = criar();
      await repo.mudar(10, transmitir('2026-11', 'Bia'));
      expect(await repo.levarDoNavegador(deAntes)).toEqual({ levadas: [49], diferentes: [10] });
      // de novo: nada mais a levar
      expect(await repo.levarDoNavegador(deAntes)).toEqual({ levadas: [], diferentes: [10] });
      expect((await repo.mudar(10, e => e)).depois.transmitidoAte).toBe('2026-11');
      expect((await repo.mudar(49, e => e)).depois.transmitidoAte).toBe('2026-11');
    });
  }
});
