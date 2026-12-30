// O repositório do Infinitus no banco com um Firestore de mentira (17/12/2026): o erro da escuta não libera gravação (PD-2),
// a gravação que falha não desfaz a seguinte (PD-3), as escutas se desligam (PD-7) e o resumo de banco que não vale sai (PD-4).
import { lancatudo } from '@nads/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Escuta = { caminho: string; chegou: (s: unknown) => void; erro: (e: Error) => void; parar: ReturnType<typeof vi.fn> };
const escutas: Escuta[] = [];
const gravacoes: { caminho: string; dados: Record<string, unknown>; opcoes?: unknown; resolver: () => void; recusar: (e: Error) => void }[] = [];
const APAGAR = { apagar: true };
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  deleteField: () => APAGAR,
  onSnapshot: (caminho: string, chegou: Escuta['chegou'], erro: Escuta['erro']) => {
    const e = { caminho, chegou, erro, parar: vi.fn() };
    escutas.push(e);
    return e.parar;
  },
  setDoc: (caminho: string, dados: Record<string, unknown>, opcoes?: unknown) =>
    new Promise<void>((resolver, recusar) => { gravacoes.push({ caminho, dados, opcoes, resolver, recusar }); }),
}));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: <F>(f: F) => f }));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), renovarLogin: () => Promise.resolve() }));

const { criarLancatudoFirestore } = await import('./lancatudo.firestore');
const { SEM_CONEXAO } = await import('./lcdpr');
const foto = (dados: Record<string, unknown> | undefined, pendente = false, fromCache = false) => ({ exists: () => !!dados, data: () => dados, metadata: { hasPendingWrites: pendente, fromCache } });
const EMPRESA = 'EMPRESA TESTE LTDA';
const escutaDe = (fim: string) => escutas.filter(e => e.caminho.endsWith(fim)).at(-1)!;

describe('repositório do Infinitus no banco', () => {
  beforeEach(() => { escutas.length = 0; gravacoes.length = 0; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('PD-2: erro na escuta antes de chegar não marca como carregado nem deixa gravar o documento vazio', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.config(EMPRESA);
    repo.mes(EMPRESA, '2026-08');
    escutaDe('/config').erro(new Error('resource-exhausted'));
    escutaDe('/2026-08').erro(new Error('resource-exhausted'));
    expect(repo.config(EMPRESA).carregada).toBe(false);
    expect(repo.config(EMPRESA).erro).toContain('resource-exhausted');
    expect(repo.mes(EMPRESA, '2026-08').carregado).toBe(false);
    await expect(repo.salvarConfig(EMPRESA, lancatudo.configVazia())).rejects.toThrow();
    await expect(repo.salvarMes(EMPRESA, lancatudo.mesVazio('2026-08'))).rejects.toThrow();
    expect(gravacoes).toHaveLength(0);
  });

  it('PD-2: erro depois de os dados chegarem mantém os dados e o carregado', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.mes(EMPRESA, '2026-08');
    escutaDe('/2026-08').chegou(foto({ competencia: '2026-08', decisoes: {}, exportacoes: [] }));
    escutaDe('/2026-08').erro(new Error('resource-exhausted'));
    expect(repo.mes(EMPRESA, '2026-08').carregado).toBe(true);
  });

  it('PD-2: a escuta que deu erro é religada ao reler depois de um minuto, não a cada desenho', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.config(EMPRESA);
    const primeira = escutaDe('/config');
    primeira.erro(new Error('resource-exhausted'));
    repo.config(EMPRESA);
    expect(escutas.filter(e => e.caminho.endsWith('/config'))).toHaveLength(1);
    vi.advanceTimersByTime(61 * 1000);
    repo.config(EMPRESA);
    expect(primeira.parar).toHaveBeenCalled();
    expect(escutas.filter(e => e.caminho.endsWith('/config'))).toHaveLength(2);
  });

  // 30/12/2026: o "não existe" que veio só do guardado neste computador não é um mês (nem regras) vazio
  const semResposta = foto(undefined, false, true);
  it('sem conexão e nunca aberto neste computador: não conta como carregado, diz por quê e recusa a gravação', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.config(EMPRESA);
    repo.mes(EMPRESA, '2026-08');
    escutaDe('/config').chegou(semResposta);
    escutaDe('/2026-08').chegou(semResposta);
    expect(repo.config(EMPRESA)).toMatchObject({ carregada: false, erro: SEM_CONEXAO });
    expect(repo.mes(EMPRESA, '2026-08')).toMatchObject({ carregado: false, erro: SEM_CONEXAO });
    await expect(repo.salvarConfig(EMPRESA, lancatudo.configVazia())).rejects.toThrow();
    await expect(repo.salvarMes(EMPRESA, lancatudo.mesVazio('2026-08'))).rejects.toThrow();
    expect(gravacoes).toHaveLength(0);
  });

  it('sem conexão: ouve de novo em 15 s no lugar da antiga, e a resposta do servidor abre o mês', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.config(EMPRESA);
    repo.mes(EMPRESA, '2026-08');
    const antigas = [...escutas];
    for (const e of antigas) e.chegou(semResposta);
    vi.advanceTimersByTime(16 * 1000);
    for (const e of antigas) expect(e.parar).toHaveBeenCalledTimes(1);
    expect(escutas).toHaveLength(4);
    escutaDe('/config').chegou(foto({ regras: [], lembradas: { a: { conta: '1', exemplo: 'A', em: '', por: '' } } }));
    // o mês novo de verdade: o servidor diz que não existe, e abre vazio e gravável
    escutaDe('/2026-08').chegou(foto(undefined));
    expect(repo.config(EMPRESA)).toMatchObject({ carregada: true, erro: '' });
    expect(repo.config(EMPRESA).config.lembradas.a.conta).toBe('1');
    expect(repo.mes(EMPRESA, '2026-08')).toMatchObject({ carregado: true, erro: '' });
    vi.advanceTimersByTime(30 * 1000);
    expect(escutas).toHaveLength(4);
  });

  it('sem conexão: o que existe no guardado vale, e o que já tinha chegado continua', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.mes(EMPRESA, '2026-08');
    escutaDe('/2026-08').chegou(foto({ competencia: '2026-08', decisoes: {}, exportacoes: [] }, false, true));
    expect(repo.mes(EMPRESA, '2026-08')).toMatchObject({ carregado: true, erro: '' });
    const { mes } = repo.mes(EMPRESA, '2026-08');
    escutaDe('/2026-08').chegou(semResposta);
    expect(repo.mes(EMPRESA, '2026-08')).toMatchObject({ carregado: true, erro: SEM_CONEXAO });
    expect(repo.mes(EMPRESA, '2026-08').mes).toBe(mes);
  });

  it('sem conexão: a escuta desligada por falta de uso não volta sozinha', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.mes(EMPRESA, '2026-08');
    vi.advanceTimersByTime(15 * 60 * 1000 + 1000);
    escutaDe('/2026-08').chegou(semResposta); // o relógio de religar fica armado
    vi.advanceTimersByTime(5 * 1000);
    const abertas = escutas.length;
    expect(escutaDe('/2026-08').parar).toHaveBeenCalled();
    vi.advanceTimersByTime(60 * 1000);
    expect(escutas).toHaveLength(abertas);
  });

  it('PD-3: a 1ª gravação que falha não desfaz na memória a 2ª que foi ao banco', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.mes(EMPRESA, '2026-08');
    escutaDe('/2026-08').chegou(foto({ competencia: '2026-08', decisoes: {}, exportacoes: [] }));
    const m1 = lancatudo.mesVazio('2026-08');
    const m2 = lancatudo.mesVazio('2026-08'); // outro objeto: a memória tem de ficar com este
    const p1 = repo.salvarMes(EMPRESA, m1);
    const p2 = repo.salvarMes(EMPRESA, m2);
    gravacoes[0].recusar(new Error('grande demais'));
    gravacoes[1].resolver();
    await expect(p1).rejects.toThrow();
    await p2;
    expect(repo.mes(EMPRESA, '2026-08').mes).toBe(m2);
  });

  it('PD-3: as duas falham: a memória volta ao que está no banco, não ao estado recusado da 1ª', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.config(EMPRESA);
    escutaDe('/config').chegou(foto({ regras: [], lembradas: {} }));
    const firme = repo.config(EMPRESA).config;
    const p1 = repo.salvarConfig(EMPRESA, { ...lancatudo.configVazia(), lembradas: { a: { conta: '1', exemplo: 'A', em: '', por: '' } } });
    const p2 = repo.salvarConfig(EMPRESA, { ...lancatudo.configVazia(), lembradas: { b: { conta: '2', exemplo: 'B', em: '', por: '' } } });
    gravacoes[0].recusar(new Error('recusada'));
    gravacoes[1].recusar(new Error('recusada'));
    await expect(p1).rejects.toThrow();
    await expect(p2).rejects.toThrow();
    expect(repo.config(EMPRESA).config).toBe(firme);
  });

  it('PD-7: a escuta que ninguém lê há 15 minutos é desligada (e a leitura seguinte abre de novo)', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.config(EMPRESA);
    repo.mes(EMPRESA, '2026-08');
    repo.resumos('2026-08');
    expect(escutas).toHaveLength(3);
    vi.advanceTimersByTime(17 * 60 * 1000);
    for (const e of escutas) expect(e.parar).toHaveBeenCalled();
    repo.config(EMPRESA);
    expect(escutas).toHaveLength(4);
  });

  it('PD-4: o resumo apaga os bancos da empresa que não valem mais no mês', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.resumos('2026-08');
    escutaDe('/2026-08').chegou(foto({ 7: { banco: { linhas: 50, pendentes: 5, prontas: 45, em: 'x' } } }));
    const r = { linhas: 50, pendentes: 5, prontas: 45, em: 'y' };
    const p = repo.salvarResumos('2026-08', 7, { 'sicoob-1': r }, ['sicoob-1']);
    gravacoes[0].resolver();
    await p;
    expect(gravacoes[0].dados).toEqual({ 7: { 'sicoob-1': r, banco: APAGAR } });
    expect(gravacoes[0].opcoes).toEqual({ merge: true });
  });

  it('PD-4: sem a lista dos que valem, não apaga nada', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.resumos('2026-08');
    escutaDe('/2026-08').chegou(foto({ 7: { banco: { linhas: 50, pendentes: 5, prontas: 45, em: 'x' } } }));
    const r = { linhas: 1, pendentes: 0, prontas: 1, em: 'y' };
    const p = repo.salvarResumos('2026-08', 7, { 'sicoob-1': r });
    gravacoes[0].resolver();
    await p;
    expect(gravacoes[0].dados).toEqual({ 7: { 'sicoob-1': r } });
  });

  it('fechamento (18/12/2026): vários bancos numa gravação só, e o PD-4 continua', async () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.resumos('2026-08');
    escutaDe('/2026-08').chegou(foto({ 7: { banco: { linhas: 50, pendentes: 5, prontas: 45, em: 'x' } } }));
    const a = { linhas: 3, pendentes: 1, prontas: 2, em: 'y', semExtrato: false, semLinha: 2, aExportar: 1 };
    const b = { linhas: 0, pendentes: 0, prontas: 0, em: 'y', semExtrato: true, semLinha: 0, aExportar: 0 };
    const p = repo.salvarResumos('2026-08', 7, { b1: a, b2: b }, ['b1', 'b2']);
    expect(gravacoes).toHaveLength(1);
    gravacoes[0].resolver();
    await p;
    expect(gravacoes[0].dados).toEqual({ 7: { b1: a, b2: b, banco: APAGAR } });
  });

  it('fechamento (18/12/2026): os campos novos sobrevivem à leitura e o ausente continua ausente', () => {
    const repo = criarLancatudoFirestore(() => 'Teste');
    repo.resumos('2026-08');
    escutaDe('/2026-08').chegou(foto({ 7: {
      b1: { linhas: 3, pendentes: 1, prontas: 2, em: 'x', nome: 'Banco Um', semExtrato: false, ponta: true, parcial: false, semCodigo: false, semLinha: 0, aExportar: 2 },
      b2: { linhas: 4, pendentes: 0, prontas: 4, em: 'x' },
    } }));
    const doc7 = repo.resumos('2026-08').porEmpresa.get(7)!;
    expect(doc7.b1).toEqual({ linhas: 3, pendentes: 1, prontas: 2, em: 'x', nome: 'Banco Um', semExtrato: false, ponta: true, parcial: false, semCodigo: false, semLinha: 0, aExportar: 2 });
    expect(doc7.b2).toEqual({ linhas: 4, pendentes: 0, prontas: 4, em: 'x' });
    expect('semExtrato' in doc7.b2).toBe(false);
  });
});

describe('repositório de exemplo do Infinitus', () => {
  it('PD-4: o resumo de exemplo também tira os bancos que não valem mais', async () => {
    const { criarLancatudoMemoria } = await import('./lancatudo');
    const repo = criarLancatudoMemoria();
    const r = { linhas: 1, pendentes: 0, prontas: 1, em: 'x' };
    await repo.salvarResumos('2026-08', 7, { banco: r });
    await repo.salvarResumos('2026-08', 7, { 'sicoob-1': r }, ['sicoob-1']);
    expect(Object.keys(repo.resumos('2026-08').porEmpresa.get(7)!)).toEqual(['sicoob-1']);
  });
});
