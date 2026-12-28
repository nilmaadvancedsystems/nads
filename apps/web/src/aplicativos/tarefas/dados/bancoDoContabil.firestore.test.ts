// O Contábil no banco com login (25/12/2026): a primeira foto traz tudo (com o cache do navegador, docChanges só traz o que
// mudou e a empresa sumiria), a gravação negada tenta de novo e a velha não passa por cima da nova.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Doc = { id: string; data: () => Record<string, unknown>; metadata: { hasPendingWrites: boolean } };
const escutas: { caminho: string; chegou: (s: unknown) => void; erro: (e: Error) => void }[] = [];
const lotes: string[][] = [];
let negar = 0;
vi.stubGlobal('window', { addEventListener: () => {} });
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...p: string[]) => p.join('/'),
  doc: (_db: unknown, ...p: string[]) => p.join('/'),
  onSnapshot: (caminho: string, chegou: (s: unknown) => void, erro: (e: Error) => void) => { escutas.push({ caminho, chegou, erro }); return () => {}; },
  getDocs: () => Promise.resolve({ docs: [] }),
  setDoc: () => Promise.resolve(),
  deleteDoc: () => Promise.resolve(),
  writeBatch: () => {
    const feitos: string[] = [];
    return {
      set: (c: string) => { feitos.push('grava ' + c); }, delete: (c: string) => { feitos.push('apaga ' + c); },
      commit: () => { if (negar > 0) { negar--; return Promise.reject(new Error('Missing or insufficient permissions.')); } lotes.push(feitos); return Promise.resolve(); },
    };
  },
}));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: <F>(f: F) => f, guardarLote: <L>(l: L) => l }));
const renovarLogin = vi.fn(() => Promise.resolve());
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), renovarLogin: () => renovarLogin() }));

const { gravarInsistindo } = await import('./bancoDoContabil.firestore');
const { criarRepoConferenciaFirestore } = await import('./conferencia.firestore');
const { criarRepoExtratorFirestore } = await import('./extrator.firestore');

const d = (id: string, data: Record<string, unknown>): Doc => ({ id, data: () => data, metadata: { hasPendingWrites: false } });
/** a foto do servidor depois da do cache: docs traz tudo, docChanges só o que mudou */
const foto = (docs: Doc[], mudaram: Doc[]) => ({ docs, docChanges: () => mudaram.map(doc => ({ type: 'added', doc })) });
const escuta = (fim: string) => escutas.filter(e => e.caminho === fim).at(-1)!;
const negada = () => Promise.reject(new Error('Missing or insufficient permissions.'));

describe('o Contábil no banco com login', () => {
  beforeEach(() => { escutas.length = 0; lotes.length = 0; negar = 0; renovarLogin.mockClear(); vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a Conferência mostra as empresas que já estavam guardadas neste navegador', async () => {
    const repo = criarRepoConferenciaFirestore();
    escuta('conferencia').chegou(foto([d('alfa', { nome: 'ALFA' }), d('beta', { nome: 'BETA' })], [d('beta', { nome: 'BETA' })]));
    await vi.advanceTimersByTimeAsync(10);
    expect(repo.obter('ALFA')?.nome).toBe('ALFA');
    expect(repo.obter('BETA')?.nome).toBe('BETA');
  });

  it('o Extrator mostra os arquivos que já estavam guardados neste navegador', () => {
    const repo = criarRepoExtratorFirestore([]);
    repo.obter('ALFA');
    const arquivo = (id: string) => d(id, { id, nome: id + '.pdf', lado: 'banco', lancamentos: [], competencias: [], importadoEm: '2026-12-01' });
    escuta('extrator/alfa').chegou({ exists: () => true, data: () => ({ nome: 'ALFA', auditoria: [] }), metadata: { hasPendingWrites: false } });
    escuta('extrator/alfa/arquivos').chegou(foto([arquivo('a1'), arquivo('a2')], []));
    expect(repo.carregada('ALFA')).toBe(true);
    expect(repo.obter('ALFA')?.arquivos.map(a => a.id).sort()).toEqual(['a1', 'a2']);
  });

  it('a leitura negada ouve de novo com o login renovado, e não libera a gravação', async () => {
    const repo = criarRepoExtratorFirestore([]);
    repo.obter('ALFA');
    const antes = escutas.length;
    escuta('extrator/alfa').erro(new Error('Missing or insufficient permissions.'));
    expect(repo.carregada('ALFA')).toBe(false);
    await vi.advanceTimersByTimeAsync(1100);
    expect(renovarLogin).toHaveBeenCalled();
    expect(escutas.length).toBe(antes + 1);
  });

  it('o lote negado do Extrator é montado e enviado de novo', async () => {
    const repo = criarRepoExtratorFirestore([]);
    repo.obter('ALFA');
    escuta('extrator/alfa').chegou({ exists: () => true, data: () => ({ nome: 'ALFA', auditoria: [] }), metadata: { hasPendingWrites: false } });
    escuta('extrator/alfa/arquivos').chegou(foto([], []));
    negar = 1;
    repo.salvar({ ...repo.obter('ALFA')!, bancos: [{ id: 'b1', nome: 'Banco' }] as never });
    await vi.advanceTimersByTimeAsync(1100);
    expect(lotes).toEqual([['grava extrator/alfa']]);
  });

  it('gravarInsistindo: tenta de novo a negada, desiste do outro erro e não passa por cima da mais nova', async () => {
    const f = vi.fn().mockImplementationOnce(negada).mockResolvedValue(undefined);
    const p = gravarInsistindo(f);
    await vi.advanceTimersByTimeAsync(1100);
    await p;
    expect(f).toHaveBeenCalledTimes(2);
    await expect(gravarInsistindo(() => Promise.reject(new Error('resource-exhausted')))).rejects.toThrow('resource-exhausted');
    const velha = vi.fn(negada), nova = vi.fn(() => Promise.resolve());
    const v = gravarInsistindo(velha, 'doc');
    await gravarInsistindo(nova, 'doc');
    await vi.advanceTimersByTimeAsync(1100);
    await v;
    expect(velha).toHaveBeenCalledTimes(1);
    const sempre = gravarInsistindo(negada);
    const falhou = expect(sempre).rejects.toThrow('permissions');
    await vi.advanceTimersByTimeAsync(16000);
    await falhou;
  });
});
