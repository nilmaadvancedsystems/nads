// As comissões pela data do serviço: a consulta usa só o intervalo do mês na data (sem índice composto) e não abre escuta.
import { expect, it, vi } from 'vitest';

const onSnapshot = vi.fn();
const getDocs = vi.fn(async (_: unknown) => ({ docs: [{ id: 'a', data: () => ({ data: '2026-11-10', competencia: '2027-02', valorServico: 1000 }) }] }));
vi.mock('firebase/firestore', () => ({
  Bytes: {}, collection: (_: unknown, ...p: string[]) => p.join('/'), doc: () => ({}), query: (c: string, ...w: unknown[]) => [c, ...w], where: (...a: string[]) => a.join(' '),
  getDocs, onSnapshot, addDoc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(), deleteDoc: vi.fn(), writeBatch: vi.fn(),
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('./contasPagar.firestore', () => ({ contaDoBanco: vi.fn() }));
const { criarCarteiraFirestore } = await import('./carteira.firestore');

it('lê o mês pela data, em qualquer competência, uma vez só', async () => {
  const l = await criarCarteiraFirestore(() => ({ uid: 'u', nome: 'Ana' })).comissoesFeitasEm('2026-11');
  expect(getDocs.mock.calls).toEqual([[['carteiraComissoes', 'data >= 2026-11-01', 'data <= 2026-11-31']]]);
  expect(l.map(x => [x.id, x.competencia, x.valorServico])).toEqual([['a', '2027-02', 1000]]);
  expect(onSnapshot).not.toHaveBeenCalled();
});
