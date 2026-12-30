// @vitest-environment jsdom
// Quem lê a raiz do mapa do Drive na virada do ano (30/12/2026): o documento do ano da guia ou do extrato. Dados inventados.
import { entregas } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Dados = Record<string, unknown>;
const m = vi.hoisted(() => ({ docs: {} as Record<string, Dados>, lidos: [] as string[], pedidos: [] as unknown[] }));
vi.mock('firebase/firestore', () => {
  const nada = () => ({});
  return {
    addDoc: async (_c: unknown, d: { pastaId?: string }) => { m.pedidos.push(d.pastaId); return 'pedido'; }, Bytes: {},
    collection: (_db: unknown, ...c: string[]) => c.join('/'), doc: (_db: unknown, ...c: string[]) => c.join('/'),
    getDoc: async (c: string) => { m.lidos.push(c); return { exists: () => !!m.docs[c], data: () => m.docs[c] }; },
    getDocs: async (c: string) => ({ docs: Object.keys(m.docs).filter(k => k.startsWith(c + '/')).map(k => ({ id: k.split('/').pop(), data: () => m.docs[k] })) }),
    onSnapshot: (_q: unknown, chegou: (s: unknown) => void) => { if (_q === 'pedido') setTimeout(() => chegou({ data: () => ({ status: 'pronto' }) })); return () => undefined; },
    deleteDoc: nada, deleteField: nada, getDocFromServer: nada, getDocsFromServer: nada, limit: nada, orderBy: nada, query: nada, serverTimestamp: nada, setDoc: nada, Timestamp: {}, updateDoc: nada, where: nada, writeBatch: nada,
  };
});
vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: { uid: 'u' } }), GoogleAuthProvider: class {}, onAuthStateChanged: () => () => undefined }));
vi.mock('./conexaoEntregas.firestore', () => ({ abrirBancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarPedido: (f: unknown) => f, guardarLote: (l: unknown) => l }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => ({ email: 'ana@exemplo.com', uid: 'ana' }) }));
vi.mock('./espelhos.firestore', () => ({ ouvirPeloEspelho: () => () => undefined }));
vi.mock('./boletos.firestore', () => ({ boletoDoBanco: () => null }));

const { criarEntregasDeDocumentosFirestore } = await import('./entregasDeDocumentos.firestore');
const { criarDriveFirestore } = await import('./driveDasFerramentas.firestore');

const cliente = (id: string) => ({ id, codigo: '9001', nome: 'TESTE', nomePasta: '9001 - TESTE' });
const das = (raiz: string, nome: string) => [
  { i: raiz + 'f', n: 'FISCAL', p: raiz, t: 'd' }, { i: raiz + 's', n: 'SIMPLES NACIONAL', p: raiz + 'f', t: 'd' },
  { i: raiz + 'd', n: '01. DAS', p: raiz + 's', t: 'd' }, { i: raiz + 'g', n: nome, p: raiz + 'd', t: 'f' },
];
const emJaneiro = (): Record<string, Dados> => ({
  'driveIndice/raiz': { pastaNome: '2026', clientes: [cliente('r26')] },
  'driveIndice/raiz-2027': { pastaNome: '2027', clientes: [cliente('r27')] },
  'driveIndice/r26/partes/0': { itens: das('r26', '12-2026.pdf') }, 'driveIndice/r27/partes/0': { itens: das('r27', '01-2027.pdf') },
});
beforeEach(() => { m.docs = emJaneiro(); m.lidos = []; m.pedidos = []; vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 5, 12) }); });
afterEach(() => { vi.useRealTimers(); });

const CLIENTE = entregas.clienteDaRotaDoDocumento('c1', { nome: 'TESTE', codigoOrigem: '9001', ativo: true, entrega: true });
const mes = (mm: string, aaaa: string) => ({ mm, aaaa }) as Parameters<ReturnType<typeof criarEntregasDeDocumentosFirestore>['guiasDaPasta']>[1];
const repoDaRota = () => criarEntregasDeDocumentosFirestore(() => ({ nome: 'Ana', papeis: ['admin'] }));

it('Entregas: a guia sai do mapa do ano dela, esteja ele na raiz ou em raiz-AAAA', async () => {
  const repo = repoDaRota();
  const ids = async () => [(await repo.guiasDaPasta(CLIENTE, mes('12', '2026'))).map(g => g.arquivo.i), (await repo.guiasDaPasta(CLIENTE, mes('01', '2027'))).map(g => g.arquivo.i)];
  expect(await ids()).toEqual([['r26g'], ['r27g']]);
  // guardado por ano: não lê as raízes de novo antes de 10 minutos
  m.lidos = [];
  expect(await ids()).toEqual([['r26g'], ['r27g']]);
  expect(m.lidos).toEqual([]);
  // em abril a raiz troca de ano, com a tela aberta
  const d = emJaneiro();
  m.docs = { ...d, 'driveIndice/raiz': d['driveIndice/raiz-2027'], 'driveIndice/raiz-2026': d['driveIndice/raiz'] };
  vi.setSystemTime(new Date(2027, 3, 2, 12));
  expect(await ids()).toEqual([['r26g'], ['r27g']]);
});

it('Entregas: sem o mapa do ano, avisa e não guarda o vazio', async () => {
  delete m.docs['driveIndice/raiz-2027'];
  const repo = repoDaRota();
  await expect(repo.guiasDaPasta(CLIENTE, mes('01', '2027'))).rejects.toThrow('A pasta de 2027 do Drive ainda não foi lida');
  m.docs = emJaneiro();
  expect((await repo.guiasDaPasta(CLIENTE, mes('01', '2027'))).map(g => g.arquivo.i)).toEqual(['r27g']);
});

it('Ferramentas: a pasta da empresa junta os dois anos, e o "reler" pede as duas', async () => {
  const drive = criarDriveFirestore();
  const p = await drive.pastaDoCliente(9001, ['2026-12']);
  expect(p?.raiz).toBe('r27');
  expect(p?.itens.filter(i => i.t === 'f').map(i => i.i).sort()).toEqual(['r26g', 'r27g']);
  await drive.atualizarMapaDoCliente!('r27');
  expect(m.pedidos.sort()).toEqual(['r26', 'r27']);
  // um mês do meio do ano lê só a pasta dele
  expect((await drive.pastaDoCliente(9001, ['2026-06']))?.itens.filter(i => i.t === 'f').map(i => i.i)).toEqual(['r26g']);
});

it('Ferramentas: em 01/01 sem o mapa de 2027, e com o robô antigo (a raiz já em 2027, sem raiz-2026), segue com a que existe', async () => {
  delete m.docs['driveIndice/raiz-2027'];
  expect((await criarDriveFirestore().pastaDoCliente(9001, ['2027-01']))?.raiz).toBe('r26');
  m.docs = { ...emJaneiro(), 'driveIndice/raiz': emJaneiro()['driveIndice/raiz-2027'] };
  delete m.docs['driveIndice/raiz-2027'];
  expect((await criarDriveFirestore().pastaDoCliente(9001, ['2026-06']))?.raiz).toBe('r27');
  expect(await criarDriveFirestore().pastaDoCliente(9999, ['2027-01'])).toBeNull();
});
