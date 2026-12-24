// O escritório cria a senha da pessoa da Área do Cliente (24/12/2026), com o banco e o serviço de contas de mentira: o convite
// certo, a senha só para o serviço e o código queimado sempre.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const f = vi.hoisted(() => ({ convites: [] as { caminho: string; dados: Record<string, unknown> }[], mudancas: [] as unknown[], uid: 'uid-maria', recusar: false }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => ({ uid: 'd', email: 'dono@x.com' }), comAppAParte: async () => undefined }));
vi.mock('firebase/firestore', async importar => ({
  ...(await importar<object>()),
  doc: (_db: unknown, ...s: string[]) => ({ path: s.join('/') }), collection: (_db: unknown, c: string) => ({ path: c }), query: (x: unknown) => x, orderBy: () => null, limit: () => null,
  onSnapshot: (r: { path: string }, ok: (s: unknown) => void) => { if (r.path === 'areaClientePessoas') ok({ docs: [{ id: 'p1', data: () => ({ codigo: 58, nome: 'Maria', email: 'maria@x.com', situacao: 'pronto', uid: f.uid }) }] }); return () => undefined; },
  getDoc: async () => ({ data: () => ({ contasUrl: 'https://script.google.com/macros/s/abc/exec' }) }),
  setDoc: async (r: { path: string }, dados: Record<string, unknown>) => { if (f.recusar) throw Object.assign(new Error('x'), { code: 'permission-denied' }); f.convites.push({ caminho: r.path, dados }); },
  updateDoc: async (_r: unknown, d: unknown) => { f.mudancas.push(d); },
}));
const { criarAreaClienteFirestore } = await import('./areaCliente.firestore');
const criar = async () => { const r = criarAreaClienteFirestore(() => 'Dono'); r.pessoas(); await r.criarSenhaDaPessoa('p1', 'padaria2026'); };
const servico = (resposta: object) => { const m = vi.fn(async (_u: string, _i: { body: string }) => ({ json: async () => resposta })); vi.stubGlobal('fetch', m); return m; };

beforeEach(() => { f.convites = []; f.mudancas = []; f.uid = 'uid-maria'; f.recusar = false; });
afterEach(() => { vi.unstubAllGlobals(); });

it('cria o convite preso à conta, manda a senha só ao serviço e queima o código', async () => {
  const m = servico({ ok: true });
  await criar();
  expect(f.convites).toHaveLength(1);
  expect(f.convites[0].dados).toMatchObject({ tipo: 'reset', uidAlvo: 'uid-maria', usado: false });
  expect(JSON.stringify(f.convites)).not.toContain('padaria2026');
  expect(JSON.parse(m.mock.calls[0][1].body)).toEqual({ acao: 'resetar', codigo: f.convites[0].caminho.split('/')[1], senha: 'padaria2026' });
  expect(f.mudancas).toEqual([expect.objectContaining({ usado: true })]);
});
it('o serviço recusou: conta o motivo e o código não fica valendo', async () => {
  servico({ ok: false, erro: 'conta não encontrada' });
  await expect(criar()).rejects.toThrow('conta não encontrada');
  expect(f.mudancas).toHaveLength(1);
});
it('sem o acesso criado, ou sem ser diretor: nada vai ao serviço', async () => {
  const m = servico({ ok: true });
  f.uid = ''; await expect(criar()).rejects.toThrow(/ainda não foi criado/);
  f.uid = 'uid-maria'; f.recusar = true; await expect(criar()).rejects.toThrow(/Só o Diretor/);
  expect(m).not.toHaveBeenCalled();
});
