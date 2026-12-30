// A liberação sozinha do cofre: libera quem é da equipe, e quem teve o acesso tirado fica tirado até alguém liberar de novo (o dono,
// 30/12/2026). A criptografia é a de verdade; o banco é imitado, com tudo inventado.
import { cofre as c } from '@nads/core';
import { beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ ouvintes: new Map<string, (s: unknown) => void>(), docs: new Map<string, object>(), privada: null as unknown, gravados: [] as string[] }));
vi.mock('firebase/firestore', () => ({
  collection: (_: unknown, nome: string) => ({ path: nome }),
  doc: (_: unknown, col: string, id: string) => ({ path: col + '/' + id, id }),
  onSnapshot: (ref: { path: string }, f: (s: unknown) => void) => { m.ouvintes.set(ref.path, f); return () => m.ouvintes.delete(ref.path); },
  updateDoc: async (ref: { id: string }, d: object) => {
    if (!m.docs.has(ref.id)) throw new Error('não existe');
    m.docs.set(ref.id, { ...m.docs.get(ref.id), ...d }); m.gravados.push(ref.id);
  },
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f }));
vi.mock('./chaveLocal', () => ({ idDaChave: (u: string) => u + '-ap', lerChavePrivada: async () => m.privada }));
const { liberarPedidosSozinho } = await import('./cofreSozinho.firestore');

const avisar = async () => {
  m.ouvintes.get('cofreChaves')!({ docs: [...m.docs].map(([id, d]) => ({ id, data: () => d })) });
  await new Promise(r => setTimeout(r, 60));
};
const marca = (alvo: string) => ({ alvo, tirado: 'pessoa', nome: 'Teste', tiradoPor: 'Bia Teste', tiradoEm: '2026-12-30T12:00:00Z' });
let publica: JsonWebKey;
const pedido = (criadaEm: string) => ({ nome: 'Ana Teste', publica, criadaEm });

beforeEach(async () => {
  m.docs.clear(); m.ouvintes.clear(); m.gravados = [];
  const bia = await c.novoParDaPessoa();
  publica = (await c.novoParDaPessoa()).publica;
  m.privada = bia.privada;
  m.docs.set('bia-ap', { nome: 'Bia Teste', publica: bia.publica, criadaEm: '1', trancada: await c.trancarPara(await c.novaChaveDoCofre(), bia.publica), versao: 1 });
  liberarPedidosSozinho({ uid: 'bia', nome: 'Bia Teste' }, () => true);
  m.ouvintes.get('cofreConfig/atual')!({ exists: () => true, data: () => ({ versao: 1 }) });
});

it('libera a equipe, mas não quem teve o acesso tirado, nem por outro navegador; liberado de novo, volta', async () => {
  m.docs.set('ana-ap', pedido('1'));
  await avisar();
  expect(m.gravados).toEqual(['ana-ap']);
  // tirado: o mesmo login e um navegador novo pedem, e nada sai
  m.docs.set(c.idDoTirado('ana'), marca('ana'));
  m.docs.set('ana-ap', pedido('2'));
  m.docs.set('ana-outro', pedido('3'));
  await avisar();
  expect(m.gravados).toEqual(['ana-ap']);
  // a marca saiu: os dois pedidos são liberados (também o do login que já tinha sido liberado nesta aba)
  m.docs.delete(c.idDoTirado('ana'));
  await avisar();
  expect(m.gravados.slice(1).sort()).toEqual(['ana-ap', 'ana-outro']);
});

it('quem teve o acesso tirado não libera ninguém, mesmo com a cópia ainda no banco', async () => {
  m.docs.set(c.idDoTirado('bia'), marca('bia'));
  m.docs.set('ana-ap', pedido('1'));
  await avisar();
  expect(m.gravados).toEqual([]);
});
