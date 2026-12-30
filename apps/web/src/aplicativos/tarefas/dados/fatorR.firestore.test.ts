// A gravação da Projeção do Fator R (30/12/2026): a marca do digitado por cima do PGDAS-D vai para o banco, e duas células do
// mesmo ano digitadas em seguida não se apagam. Nem as de duas pessoas com a mesma empresa aberta: vai só o mês que mudou.
import { tarefas as t } from '@nads/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const banco = new Map<string, Record<string, unknown>>();
/** os commits à espera: cada teste diz quando o banco responde */
let commits: { ok: () => void; falhar: () => void }[] = [];
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  getDoc: (c: string) => Promise.resolve({ data: () => banco.get(c), metadata: { hasPendingWrites: false } }),
  writeBatch: () => ({}),
  // a transação lê o banco na hora em que ele responde (como o Firestore, que a refaz se o documento mudou)
  runTransaction: (_db: unknown, f: (tx: unknown) => Promise<unknown>) => new Promise((ok, nao) => {
    commits.push({
      ok: () => {
        const postos: [string, Record<string, unknown>][] = [];
        const tx = { get: async (c: string) => ({ data: () => banco.get(c) }), set: (c: string, d: Record<string, unknown>) => { postos.push([c, structuredClone(d)]); } };
        void f(tx).then(r => { for (const [c, d] of postos) banco.set(c, d); ok(r); }, nao);
      },
      falhar: () => nao(new Error('unavailable')),
    });
  }),
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
let modoDev = false;
vi.mock('../../../comum/modoDesenvolvedor', () => ({
  guardarLote: (b: unknown) => b,
  guardar: (g: (...a: unknown[]) => unknown) => (...a: unknown[]) => (modoDev ? Promise.resolve(undefined) : g(...a)),
}));

const { criarFatorRFirestore } = await import('./fatorR.firestore');
const f = t.fatorR;
const abrir = async () => {
  const repo = criarFatorRFirestore(() => 'Fiscal');
  repo.daEmpresa(9001, [2026]);
  await vi.waitFor(() => expect(repo.daEmpresa(9001, [2026]).carregada).toBe(true));
  return { repo, doAno: () => repo.daEmpresa(9001, [2026]).anos.get(2026)! };
};
const receita = (m: number, v: number, d: t.fatorR.FatorRDoAno) => f.comValorDoMes(d, '2026-' + String(m).padStart(2, '0'), 'receita', v);
const noAno = (d: t.fatorR.FatorRDoAno) => [1, 2].map(m => f.mesesDaEmpresa([d], null)['2026-0' + m]?.receita?.valor ?? null);

/** o commit de número i, quando a vez dele chegar (as gravações da mesma tela vão em fila) */
const commit = async (i: number) => { await vi.waitFor(() => expect(commits.length).toBeGreaterThan(i)); return commits[i]; };

beforeEach(() => { banco.clear(); commits = []; modoDev = false; });

describe('a gravação do Fator R', () => {
  it('o digitado por cima do PGDAS-D segue valendo ao reabrir; sem marca, o campo não vai', async () => {
    const { repo, doAno } = await abrir();
    const pgdas = { meses: { '2026-09': { receita: 100 } }, folhas: {} };
    const g = repo.salvar([f.comValorDoMes(doAno(), '2026-09', 'receita', 250, 'acima-do-pgdas')]);
    (await commit(0)).ok();
    await g;
    const reaberta = (await abrir()).doAno();
    expect(f.mesesDaEmpresa([reaberta], pgdas)['2026-09'].receita).toMatchObject({ valor: 250, fonte: 'digitado', doPgdas: 100 });
    const g2 = repo.salvar([f.comValorDoMes(reaberta, '2026-09', 'receita', null)]);
    (await commit(1)).ok();
    await g2;
    expect(banco.get('fatorR/2026_9001')).not.toHaveProperty('acimaDoPgdas');
  });

  it('a segunda célula, digitada antes de o banco confirmar a primeira, leva as duas', async () => {
    const { repo, doAno } = await abrir();
    const g1 = repo.salvar([receita(1, 100, doAno())]);
    const g2 = repo.salvar([receita(2, 200, doAno())]);
    expect(noAno(doAno())).toEqual([100, 200]);
    (await commit(0)).ok(); (await commit(1)).ok();
    await Promise.all([g1, g2]);
    expect(noAno(doAno())).toEqual([100, 200]);
    expect(noAno((await abrir()).doAno())).toEqual([100, 200]);
  });

  it('a gravação que falha volta ao que o banco tem, sem tirar a célula digitada depois', async () => {
    const { repo, doAno } = await abrir();
    const g1 = repo.salvar([receita(1, 100, doAno())]);
    const g2 = repo.salvar([receita(2, 200, doAno())]);
    (await commit(0)).falhar();
    await expect(g1).rejects.toThrow();
    // a primeira não foi para o banco e nenhuma outra gravação a leva: sai da tela; a segunda fica
    expect(noAno(doAno())).toEqual([null, 200]);
    // a segunda também falha: nada foi para o banco, a tela não pode mostrar
    (await commit(1)).falhar();
    await expect(g2).rejects.toThrow();
    expect(noAno(doAno())).toEqual([null, null]);
  });

  it('duas pessoas com a mesma empresa aberta: o mês da outra fica, e a tela passa a mostrá-lo', async () => {
    const ana = await abrir(), bia = await abrir();
    const daBia = bia.repo.salvar([f.comValorDoMes(bia.doAno(), '2026-11', 'folha', 5000, 'pdf')]);
    (await commit(0)).ok();
    await daBia;
    const daAna = ana.repo.salvar([f.comValorDoMes(ana.doAno(), '2026-12', 'folha', 7000)]);
    // digitada enquanto a de cima ainda vai: não some quando o documento do banco chega
    const outra = ana.repo.salvar([receita(1, 100, ana.doAno())]);
    (await commit(1)).ok();
    await daAna;
    expect(ana.doAno()).toMatchObject({ folha: { 11: 5000, 12: 7000 }, receita: { '01': 100 }, doPdf: ['f11'] });
    (await commit(2)).ok();
    await outra;
    expect(banco.get('fatorR/2026_9001')).toMatchObject({ ano: 2026, codigo: 9001, folha: { 11: 5000, 12: 7000 }, receita: { '01': 100 }, doPdf: ['f11'] });
  });

  it('apagar um mês tira só ele do documento de agora', async () => {
    banco.set('fatorR/2026_9001', { ano: 2026, codigo: 9001, receita: { '01': 100 }, folha: {}, doPdf: [] });
    const ana = await abrir();
    banco.set('fatorR/2026_9001', { ano: 2026, codigo: 9001, receita: { '01': 100, '02': 200 }, folha: {}, doPdf: [] });
    const g = ana.repo.salvar([f.comValorDoMes(ana.doAno(), '2026-01', 'receita', null)]);
    (await commit(0)).ok();
    await g;
    expect(banco.get('fatorR/2026_9001')).toMatchObject({ receita: { '02': 200 }, folha: {} });
    expect(noAno(ana.doAno())).toEqual([null, 200]);
  });

  it('no modo desenvolvedor a mudança fica só na tela', async () => {
    modoDev = true;
    const { repo, doAno } = await abrir();
    await repo.salvar([receita(1, 100, doAno())]);
    await repo.salvar([receita(2, 200, doAno())]);
    expect(noAno(doAno())).toEqual([100, 200]);
    // abrir a projeção de outro ano relê o banco: o que a pessoa fez continua na tela, nas duas
    repo.daEmpresa(9001, [2026, 2027]);
    await vi.waitFor(() => expect(repo.daEmpresa(9001, [2026, 2027]).carregada).toBe(true));
    expect(noAno(doAno())).toEqual([100, 200]);
    expect(noAno(repo.daEmpresa(9001, [2026, 2027]).anos.get(2026) as t.fatorR.FatorRDoAno)).toEqual([100, 200]);
    expect(banco.size).toBe(0);
  });
});
