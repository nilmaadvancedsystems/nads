// O arquivo físico no banco (23/12/2026): a leitura esperada, a lista do cache com aviso, a lista que se corrige quando o banco
// recusa, o excluir conferido no banco e os impressos em lote.
import { arquivoFisico as af } from '@nads/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const banco = new Map<string, unknown>();
let dev = false;
let doCache = false;
let falha: Error | null = null;
const getDocs = vi.fn(async (q: string) => {
  if (falha) throw falha;
  return { metadata: { fromCache: doCache }, docs: [...banco].filter(([k]) => k.startsWith(q + '/')).map(([k, v]) => ({ id: k.split('/')[1], data: () => v })) };
});
const commit = vi.fn(async () => undefined);
const runTransaction = vi.fn(async (_db: unknown, f: (t: unknown) => Promise<unknown>) => f({
  get: async (r: { path: string }) => ({ exists: () => banco.has(r.path), data: () => banco.get(r.path) }),
  set: (r: { path: string }, d: unknown) => { banco.set(r.path, d); },
  delete: (r: { path: string }) => { banco.delete(r.path); },
}));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, c: string) => c, query: (c: string) => c, where: vi.fn(), doc: (_db: unknown, c: string, id: string) => ({ path: c + '/' + id }),
  getDocs: (q: string) => getDocs(q), setDoc: vi.fn(), runTransaction: (d: unknown, f: (t: unknown) => Promise<unknown>) => runTransaction(d, f),
  writeBatch: () => ({ set: vi.fn(), commit }),
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/disjuntorDeGravacao', () => ({ travarPedido: (f: unknown) => f }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarLote: (l: unknown) => l, modoDesenvolvedor: () => dev }));

const { criarArquivoFisicoFirestore } = await import('./arquivoFisico.firestore');

const QUANDO = '2026-12-23T12:00:00.000Z';
const vazia = af.montarCaixa({ codigo: 37, nome: 'EXEMPLO', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-12-01', local: '', observacoes: '' }, 'Ana', QUANDO);
const comEnvelope = af.adicionarEnvelopes(vazia, ['2026-05'], 'Fiscal', '', 'Ana', QUANDO).caixa;
const NO_BANCO = 'arquivoFisico/' + vazia.id;
const gravar = (c: af.Caixa) => banco.set(NO_BANCO, af.paraOBanco(c));
const impresso = (codigo: number) => af.novosImpressos([{ ref: { codigo, departamento: 'Fiscal', competencia: '2026-05' }, nome: 'X' }], [], 'Ana', QUANDO)[0];
const novo = () => criarArquivoFisicoFirestore(() => 'Ana');

beforeEach(() => { banco.clear(); dev = false; doCache = false; falha = null; vi.clearAllMocks(); });

describe('a leitura', () => {
  it('carregar espera a leitura em andamento, e depois não lê de novo', async () => {
    gravar(vazia);
    const r = novo();
    const avisos = vi.fn();
    r.assinar(avisos);
    expect(r.caixas()).toMatchObject({ carregada: false, lendo: true });
    expect(avisos).not.toHaveBeenCalled(); // a tela pediu enquanto desenhava
    expect((await r.carregar()).lista).toHaveLength(1);
    expect(await r.carregar()).toMatchObject({ carregada: true, lendo: false, erro: '' });
    r.caixas();
    expect(getDocs).toHaveBeenCalledTimes(1);
  });

  it('a lista do cache fica, com o aviso; o arquivo vazio lido do servidor não tem erro', async () => {
    gravar(vazia);
    doCache = true;
    const r = novo();
    const e = await r.carregar();
    expect(e.lista).toHaveLength(1);
    expect(e.erro).toContain('Sem conexão');
    doCache = false;
    banco.clear();
    expect(await r.carregar()).toMatchObject({ erro: '', lista: [] });
  });

  it('recarregar só relê os impressos se já foram pedidos; na falha, a fila anterior fica', async () => {
    banco.set('arquivoFisicoImpressos/37-F-2026-05', af.impressoParaOBanco(impresso(37)));
    const r = novo();
    r.recarregar();
    await r.carregar();
    expect(getDocs).toHaveBeenCalledTimes(1);
    r.impressos();
    await vi.waitFor(() => expect(r.impressos().lista).toHaveLength(1));
    await Promise.resolve();
    falha = new Error('caiu');
    r.recarregar();
    expect(r.impressos().lendo).toBe(true);
    await vi.waitFor(() => expect(r.impressos()).toMatchObject({ erro: 'caiu', lendo: false }));
    expect(r.impressos().lista).toHaveLength(1);
    await Promise.resolve();
    falha = null;
    r.recarregar();
    await vi.waitFor(() => expect(r.impressos()).toMatchObject({ erro: '', lendo: false }));
  });
});

describe('quando o banco recusa, a lista se corrige', () => {
  it('mudar com problema: entra a caixa do banco; sem o documento, sai da lista', async () => {
    gravar(vazia);
    const r = novo();
    await r.carregar();
    gravar(comEnvelope);
    expect(await r.mudar(vazia.id, c => ({ caixa: c, problema: 'não dá' }))).toBe('não dá');
    expect(r.caixas().lista[0].envelopes).toHaveLength(1);
    banco.set(NO_BANCO, { quebrada: true });
    expect(await r.mudar(vazia.id, c => ({ caixa: c, problema: '' }))).not.toBe('');
    expect(r.caixas().lista).toHaveLength(1);
    banco.clear();
    expect(await r.mudar(vazia.id, c => ({ caixa: c, problema: '' }))).toContain('não existe mais');
    expect(r.caixas().lista).toHaveLength(0);
  });

  it('criar a que já existe: a do banco entra na lista e não é trocada', async () => {
    const r = novo();
    await r.carregar();
    gravar(comEnvelope);
    expect(await r.criar(vazia)).toContain('já existe');
    expect(r.caixas().lista[0].envelopes).toHaveLength(1);
    expect(banco.get(NO_BANCO)).toEqual(af.paraOBanco(comEnvelope));
  });
});

describe('excluir', () => {
  it('confere a caixa do banco, não a da lista', async () => {
    gravar(vazia);
    const r = novo();
    await r.carregar();
    gravar(comEnvelope);
    expect(await r.excluir(vazia.id)).toContain('tem envelopes');
    expect(banco.has(NO_BANCO)).toBe(true);
    expect(r.caixas().lista[0].envelopes).toHaveLength(1);
    gravar(vazia);
    expect(await r.excluir(vazia.id)).toBe('');
    expect(banco.has(NO_BANCO)).toBe(false);
    expect(r.caixas().lista).toHaveLength(0);
  });

  it('no modo desenvolvedor, sai só da tela', async () => {
    gravar(vazia);
    dev = true;
    const r = novo();
    await r.carregar();
    expect(await r.excluir(vazia.id)).toBe('');
    expect(r.caixas().lista).toHaveLength(0);
    expect(banco.has(NO_BANCO)).toBe(true);
    expect(runTransaction).not.toHaveBeenCalled();
  });
});

it('os impressos vão em lote; o pedaço já gravado aparece mesmo se o seguinte falha', async () => {
  const r = novo();
  commit.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('caiu'));
  expect(await r.registrarImpressos(Array.from({ length: 450 }, (_, i) => impresso(i + 1)))).toBe('caiu');
  expect(commit).toHaveBeenCalledTimes(2);
  r.impressos();
  expect(r.impressos().lista).toHaveLength(400);
});
