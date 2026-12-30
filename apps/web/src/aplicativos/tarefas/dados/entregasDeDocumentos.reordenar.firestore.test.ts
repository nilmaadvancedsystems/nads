// @vitest-environment jsdom
// Mudar a ordem da rota sem internet: a gravação não trava a tela, e o plano B (só as da pessoa) continua valendo depois.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ lotes: [] as { ids: string[]; ok: () => void; falha: (e: unknown) => void }[], fotos: [] as ((s: unknown) => void)[] }));
vi.mock('firebase/firestore', () => {
  const nada = () => ({});
  return {
    addDoc: async () => ({}), Bytes: {}, collection: nada, deleteDoc: nada, deleteField: nada, doc: (_db: unknown, _c: string, id: string) => id, getDoc: nada, getDocFromServer: nada,
    getDocs: nada, getDocsFromServer: nada, limit: nada, onSnapshot: (_q: unknown, chegou: (s: unknown) => void) => { m.fotos.push(chegou); return () => undefined; },
    orderBy: nada, query: nada, setDoc: nada, Timestamp: {}, updateDoc: nada, where: nada,
    writeBatch: () => {
      const ids: string[] = [];
      return { update: (id: string) => { ids.push(id); }, commit: () => new Promise<void>((ok, falha) => { m.lotes.push({ ids, ok, falha }); }) };
    },
  };
});
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarPedido: (f: unknown) => f, guardarLote: (l: unknown) => l }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => ({ email: 'ana@exemplo.com', uid: 'ana' }) }));
vi.mock('./espelhos.firestore', () => ({ ouvirPeloEspelho: () => () => undefined }));
vi.mock('./boletos.firestore', () => ({ boletoDoBanco: () => null }));

const { criarEntregasDeDocumentosFirestore } = await import('./entregasDeDocumentos.firestore');
beforeEach(() => { m.lotes.length = 0; m.fotos.length = 0; localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('sem resposta do servidor, segue em 1,5 s; a recusa que chega depois ainda grava as da pessoa', async () => {
  const repo = criarEntregasDeDocumentosFirestore(() => ({ nome: 'Ana', papeis: ['office_boy'] }));
  repo.naRota();
  const parada = (id: string, de: string) => ({ id, data: () => ({ clienteNome: 'Teste', status: 'pendente', entregadoPor: de }) });
  for (const f of [...m.fotos]) f({ docs: [parada('p1', 'ana@exemplo.com'), parada('p2', 'rui@exemplo.com')], metadata: {} });
  const feito = vi.fn();
  void repo.reordenar(['p2', 'p1']).then(feito);
  await vi.advanceTimersByTimeAsync(1600);
  expect(feito).toHaveBeenCalledWith({ soAsMinhas: false });
  expect(repo.pendentesDeSubir()).toBe(1);
  m.lotes[0].falha({ code: 'permission-denied' });
  await vi.advanceTimersByTimeAsync(0);
  expect(m.lotes.map(l => l.ids)).toEqual([['p2', 'p1'], ['p1']]);
  m.lotes[1].ok();
  await vi.advanceTimersByTimeAsync(0);
  expect(repo.pendentesDeSubir()).toBe(0);
  expect(repo.perdidas()).toEqual([]);
});

it('com internet, a recusa volta como "só as minhas"', async () => {
  const repo = criarEntregasDeDocumentosFirestore(() => ({ nome: 'Ana', papeis: ['office_boy'] }));
  repo.naRota();
  for (const f of [...m.fotos]) f({ docs: ['ana', 'rui'].map(n => ({ id: n, data: () => ({ status: 'pendente', entregadoPor: n + '@exemplo.com' }) })), metadata: {} });
  const p = repo.reordenar(['rui', 'ana']);
  m.lotes[0].falha({ code: 'permission-denied' });
  await vi.advanceTimersByTimeAsync(0);
  m.lotes[1].ok();
  await expect(p).resolves.toEqual({ soAsMinhas: true });
});
