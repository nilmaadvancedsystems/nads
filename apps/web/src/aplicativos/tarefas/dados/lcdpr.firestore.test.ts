// O repositório do LCDPR no banco com um Firestore de mentira (30/12/2026): o mês que não abriu não é um mês vazio, e nada é
// gravado por cima dele. Dados inventados.
import { lcdpr } from '@nads/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Escuta = { caminho: string; chegou: (s: unknown) => void; erro: (e: Error) => void; parar: ReturnType<typeof vi.fn> };
const escutas: Escuta[] = [];
const gravacoes: { caminho: string; dados: Record<string, unknown> }[] = [];
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  collection: (_db: unknown, ...partes: string[]) => partes.join('/'),
  addDoc: vi.fn(), deleteDoc: vi.fn(), runTransaction: vi.fn(),
  onSnapshot: (caminho: string, chegou: Escuta['chegou'], erro: Escuta['erro']) => {
    const e = { caminho, chegou, erro, parar: vi.fn() };
    escutas.push(e);
    return e.parar;
  },
  setDoc: async (caminho: string, dados: Record<string, unknown>) => { gravacoes.push({ caminho, dados }); },
}));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: <F>(f: F) => f, guardarPedido: <F>(f: F) => f }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), renovarLogin: () => Promise.resolve() }));

const { criarLcdprFirestore } = await import('./lcdpr.firestore');
const foto = (dados: Record<string, unknown> | undefined, fromCache = false) => ({ exists: () => !!dados, data: () => dados, metadata: { fromCache } });
const escutaDe = (fim: string) => escutas.filter(e => e.caminho.endsWith(fim)).at(-1)!;
const MES = '2026-11', EMPRESA = 900;
const lanc = (n: number) => ({ id: lcdpr.baseDoMes(MES) + n, origem: 'Manual', data: MES + '-05', documento: String(n), fornecedor: 'FORNECEDOR FICTICIO', valor: 10 * n }) as unknown as lcdpr.Lancamento;
const noBanco = () => ({ ...lcdpr.mesVazio(EMPRESA, MES), lancamentos: [1, 2, 3, 4, 5].map(lanc) }) as unknown as Record<string, unknown>;

describe('o mês do LCDPR que não abriu', () => {
  let repo: ReturnType<typeof criarLcdprFirestore>;
  const falhou = vi.fn();
  const salvarUm = () => repo.salvarMes({ ...repo.mes(EMPRESA, MES).mes, lancamentos: [...repo.mes(EMPRESA, MES).mes.lancamentos, lanc(6)] }, falhou);
  beforeEach(() => { escutas.length = 0; gravacoes.length = 0; falhou.mockReset(); vi.useFakeTimers(); repo = criarLcdprFirestore(() => 'Teste'); repo.mes(EMPRESA, MES); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  it('com erro na escuta: não conta como carregado, diz o erro e recusa a gravação', async () => {
    escutaDe(MES).erro(new Error('internal'));
    expect(repo.mes(EMPRESA, MES)).toMatchObject({ carregado: false, erro: 'internal' });
    salvarUm();
    await vi.advanceTimersByTimeAsync(5000);
    expect(gravacoes).toEqual([]);
    expect(falhou).toHaveBeenCalledTimes(1);
    expect(repo.mes(EMPRESA, MES).salvando).toBe(false);
  });

  it('sem rede e nunca aberto neste computador (não existe, só do guardado): o mesmo', async () => {
    escutaDe(MES).chegou(foto(undefined, true));
    expect(repo.mes(EMPRESA, MES).carregado).toBe(false);
    expect(repo.mes(EMPRESA, MES).erro).toMatch(/Sem conexão/);
    salvarUm();
    await vi.advanceTimersByTimeAsync(5000);
    expect(gravacoes).toEqual([]);
    expect(falhou).toHaveBeenCalledTimes(1);
  });

  it('o mês novo de verdade (o servidor diz que não existe) abre vazio e grava', async () => {
    escutaDe(MES).chegou(foto(undefined));
    expect(repo.mes(EMPRESA, MES)).toMatchObject({ carregado: true, erro: '' });
    salvarUm();
    await vi.advanceTimersByTimeAsync(2000);
    expect(gravacoes).toHaveLength(1);
    expect(falhou).not.toHaveBeenCalled();
  });

  it('o guardado neste computador continua abrindo sem rede', () => {
    escutaDe(MES).chegou(foto(noBanco(), true));
    expect(repo.mes(EMPRESA, MES).carregado).toBe(true);
    expect(repo.mes(EMPRESA, MES).mes.lancamentos).toHaveLength(5);
  });

  it('o erro depois de chegar mantém os lançamentos e o carregado', () => {
    escutaDe(MES).chegou(foto(noBanco()));
    escutaDe(MES).erro(new Error('internal'));
    expect(repo.mes(EMPRESA, MES)).toMatchObject({ carregado: true, erro: 'internal' });
    expect(repo.mes(EMPRESA, MES).mes.lancamentos).toHaveLength(5);
  });

  it('ouve de novo sozinho, no lugar da escuta que parou, e o mês abre', async () => {
    const primeira = escutaDe(MES);
    primeira.erro(new Error('internal'));
    await vi.advanceTimersByTimeAsync(61_000);
    expect(primeira.parar).toHaveBeenCalled();
    expect(escutas).toHaveLength(2);
    escutaDe(MES).chegou(foto(undefined, true));
    await vi.advanceTimersByTimeAsync(16_000);
    expect(escutas).toHaveLength(3);
    escutaDe(MES).chegou(foto(noBanco()));
    expect(repo.mes(EMPRESA, MES)).toMatchObject({ carregado: true, erro: '' });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(escutas).toHaveLength(3);
  });

  it('as contas dos fornecedores: sem terem chegado, não grava o mapa por cima', async () => {
    repo.contas(EMPRESA);
    const nova = { '11222333000181': '1010' };
    await expect(repo.salvarContas(EMPRESA, nova)).rejects.toThrow(/ainda não chegaram/);
    escutaDe('/' + EMPRESA).erro(new Error('internal'));
    await expect(repo.salvarContas(EMPRESA, nova)).rejects.toThrow(/ainda não chegaram/);
    expect(gravacoes).toEqual([]);
    await vi.advanceTimersByTimeAsync(61_000);
    escutaDe('/' + EMPRESA).chegou(foto({ contas: { '22333444000172': '40' } }));
    await repo.salvarContas(EMPRESA, { ...repo.contas(EMPRESA).contas, ...nova });
    expect(gravacoes[0].dados.contas).toEqual({ '22333444000172': '40', ...nova });
  });

  it('as regras: o que não chegou não é trocado pelos padrões', async () => {
    repo.config();
    escutaDe('config').chegou(foto(undefined, true));
    expect(repo.config()).toMatchObject({ carregada: true, erro: expect.stringMatching(/Sem conexão/) });
    await expect(repo.salvar(lcdpr.configPadrao())).rejects.toThrow(/ainda não chegaram/);
    expect(gravacoes).toEqual([]);
    await vi.advanceTimersByTimeAsync(16_000);
    escutaDe('config').chegou(foto(undefined));
    expect(repo.config()).toMatchObject({ erro: '', semDocumento: true });
    await repo.salvar(lcdpr.configPadrao());
    expect(gravacoes).toHaveLength(1);
  });
});
