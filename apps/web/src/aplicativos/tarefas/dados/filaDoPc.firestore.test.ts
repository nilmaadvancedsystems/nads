// Passar na frente cancela os outros do robô do PC, menos a importação de lançamentos que já está andando.
import { expect, it, vi } from 'vitest';

const pedidos: Record<string, Record<string, unknown>> = {
  eu: { status: 'pendentePc', tipo: 'razaoConta' },
  importando: { status: 'trabalhando', tipo: 'importar', onde: 'pc-teste' },
  importarNaFila: { status: 'pendentePc', tipo: 'importar' },
  razao: { status: 'trabalhando', tipo: 'razaoConta', onde: 'pc-teste' },
  servidor: { status: 'trabalhando', tipo: 'razaoConta', onde: 'servidor' },
};
const cancelados: string[] = [];
vi.mock('firebase/firestore', () => ({
  collection: () => ({}), query: () => ({}), where: () => null, onSnapshot: () => () => undefined,
  doc: (_b: unknown, _c: string, id: string) => ({ id, path: 'pedidosAlterdata/' + id }),
  getDocs: async () => ({ docs: Object.entries(pedidos).map(([id, d]) => ({ id, data: () => d })) }),
  updateDoc: async (r: { id: string }, d: { status: string }) => { if (d.status === 'cancelado') cancelados.push(r.id); },
}));
vi.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: { displayName: 'Ana' } }) }));
vi.mock('./conexaoEntregas.firestore', () => ({ abrirBancoDoEntregas: () => ({}) }));
vi.mock('./driveDasFerramentas.firestore', () => ({ appDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f }));
const { cancelarOsOutrosDaFila } = await import('./filaDoPc.firestore');

it('a importação já começada não é cancelada; o resto da máquina, sim', async () => {
  expect(await cancelarOsOutrosDaFila('eu', 'pc-teste', 'u1')).toBe(2);
  expect(cancelados).toEqual(['importarNaFila', 'razao']);
});
