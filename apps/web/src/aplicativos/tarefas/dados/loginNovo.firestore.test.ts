// @vitest-environment jsdom
// O login novo (Criar acesso e convite) nunca fica sem o cadastro: conferido antes, e desfeito quando o banco recusa.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ logins: new Set<string>(), docs: new Map<string, Record<string, unknown>>(), falha: null as null | { code: string } }));
class Hora { constructor(private ms: number) {} toMillis() { return this.ms; } static fromMillis(n: number) { return new Hora(n); } static fromDate(d: Date) { return new Hora(+d); } }
type Ref = { path: string };
vi.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [], deleteApp: async () => undefined }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ currentUser: null }), onAuthStateChanged: () => () => undefined, signOut: async () => undefined, signInWithEmailAndPassword: async () => undefined,
  updatePassword: async () => undefined, reauthenticateWithCredential: async () => undefined, EmailAuthProvider: {},
  createUserWithEmailAndPassword: async (_: unknown, email: string) => {
    if (m.logins.has(email)) throw Object.assign(new Error('em uso'), { code: 'auth/email-already-in-use' });
    m.logins.add(email);
    return { user: { uid: 'novo', email } };
  },
  deleteUser: async (u: { email: string }) => { m.logins.delete(u.email); },
}));
vi.mock('firebase/firestore', () => {
  const nada = async () => undefined;
  return {
    Timestamp: Hora, initializeFirestore: () => ({}), collection: (_: unknown, ...p: string[]) => ({ path: p.join('/') }), doc: (_: unknown, ...p: string[]) => ({ path: p.join('/') }),
    getDoc: async (r: Ref) => ({ exists: () => m.docs.has(r.path), data: () => m.docs.get(r.path) }), getDocs: async () => ({ docs: [], empty: true }),
    setDoc: async (r: Ref, d: Record<string, unknown>) => { if (m.falha) throw Object.assign(new Error('falhou'), m.falha); m.docs.set(r.path, d); },
    // só a equipe chega (o que a tela escuta)
    onSnapshot: (r: Ref, f: (s: unknown) => void) => {
      if (r.path === 'usuarios') f({ docs: [...m.docs].filter(([k]) => k.startsWith('usuarios/')).map(([k, d]) => ({ id: k.split('/')[1], data: () => d })), docChanges: () => [] });
      return () => undefined;
    },
    updateDoc: nada, deleteDoc: nada, addDoc: nada, writeBatch: () => ({}), deleteField: () => null, query: () => ({ path: '' }), where: () => null, orderBy: () => null, limit: () => null, collectionGroup: () => ({ path: '' }),
  };
});
vi.mock('./conexaoEntregas.firestore', () => ({ abrirBancoDoEntregas: () => ({}), apagarCacheDoEntregas: async () => undefined }));
const { criarAcessoFirestore } = await import('./acesso.firestore');
const { aceitarCadastro, lerConvite } = await import('./convite.firestore');

const CODIGO = 'convite0inventado0123';
beforeEach(() => {
  m.logins.clear(); m.docs.clear(); m.falha = null;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  m.docs.set('convites/' + CODIGO, { tipo: 'novo', roles: ['staff'], usado: false, expiraEm: new Hora(Date.now() + 60_000) });
});

describe('Criar acesso', () => {
  const abrir = (nivel: string) => {
    m.docs.set('usuarios/u1', { nome: 'Ana', email: 'ana@exemplo.com', nivel, roles: ['staff', 'admin'], ativo: true });
    const repo = criarAcessoFirestore(() => ({ uid: 'u1', nome: 'Ana', email: 'ana@exemplo.com', admin: true }));
    repo.equipe();
    return repo;
  };
  const conta = { nome: 'Caio', sobrenome: 'Teste', email: 'caio@exemplo.com', senha: 'segredo1', departamento: 'fiscal', nivel: 'junior', extras: [] } as const;
  it('o admin que não é Diretor nem Dono para antes de criar o login', async () => {
    await expect(abrir('senior').criarConta({ ...conta, extras: [] })).rejects.toThrow('Só o Diretor ou o Dono');
    expect(m.logins.size).toBe(0);
  });
  it('o Diretor cria; se o banco recusar, o e-mail fica livre; em falha de rede, o login fica', async () => {
    const repo = abrir('diretor');
    m.falha = { code: 'permission-denied' };
    await expect(repo.criarConta({ ...conta, extras: [] })).rejects.toThrow('recusou');
    expect(m.logins.size).toBe(0);
    m.falha = null;
    await expect(repo.criarConta({ ...conta, extras: [] })).resolves.toBe('caio@exemplo.com');
    expect(m.docs.get('usuarios/novo')).toMatchObject({ nome: 'Caio' });
    m.falha = { code: 'unavailable' };
    await expect(repo.criarConta({ ...conta, nome: 'Davi', email: 'davi@exemplo.com', extras: [] })).rejects.toThrow();
    expect(m.logins.has('davi@exemplo.com')).toBe(true);
  });
});

describe('o convite', () => {
  const aceitar = async () => {
    const c = (await lerConvite(CODIGO))!;
    return { c, enviar: () => aceitarCadastro(c, 'Caio', 'Teste', 'caio@exemplo.com', 'segredo1') };
  };
  it('usado ou vencido com a página aberta: para antes de criar o login', async () => {
    for (const mudou of [{ usado: true }, { expiraEm: new Hora(Date.now() - 1) }]) {
      const { enviar } = await aceitar();
      const antes = m.docs.get('convites/' + CODIGO)!;
      m.docs.set('convites/' + CODIGO, { ...antes, ...mudou });
      await expect(enviar()).rejects.toThrow('Peça um link novo');
      expect(m.logins.size).toBe(0);
      m.docs.set('convites/' + CODIGO, antes);
    }
  });
  it('recusado pelo banco: o login sai e dá para tentar de novo com o mesmo e-mail; em falha de rede, fica', async () => {
    const { enviar } = await aceitar();
    m.falha = { code: 'permission-denied' };
    await expect(enviar()).rejects.toThrow('Peça um link novo');
    m.falha = null;
    await expect(enviar()).resolves.toBe('caio');
    expect(m.docs.get('usuarios/novo')).toMatchObject({ email: 'caio@exemplo.com', codigoConvite: CODIGO });
    m.logins.clear();
    m.falha = { code: 'unavailable' };
    await expect(enviar()).rejects.toThrow();
    expect(m.logins.size).toBe(1);
  });
});
