// A gravação da Projeção do Fator R (30/12/2026): a marca do digitado por cima do PGDAS-D vai para o banco, e duas células do
// mesmo ano digitadas em seguida não se apagam.
import { tarefas as t } from '@nads/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const banco = new Map<string, Record<string, unknown>>();
/** os commits à espera: cada teste diz quando o banco responde */
let commits: { ok: () => void; falhar: () => void }[] = [];
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  getDoc: (c: string) => Promise.resolve({ data: () => banco.get(c), metadata: { hasPendingWrites: false } }),
  writeBatch: () => {
    const postos: [string, Record<string, unknown>][] = [];
    return {
      set: (c: string, d: Record<string, unknown>) => { postos.push([c, structuredClone(d)]); },
      commit: () => new Promise<void>((ok, nao) => {
        commits.push({ ok: () => { for (const [c, d] of postos) banco.set(c, d); ok(); }, falhar: () => nao(new Error('unavailable')) });
      }),
    };
  },
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardarLote: (b: unknown) => b }));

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

beforeEach(() => { banco.clear(); commits = []; });

describe('a gravação do Fator R', () => {
  it('o digitado por cima do PGDAS-D segue valendo ao reabrir; sem marca, o campo não vai', async () => {
    const { repo, doAno } = await abrir();
    const pgdas = { meses: { '2026-09': { receita: 100 } }, folhas: {} };
    const g = repo.salvar([f.comValorDoMes(doAno(), '2026-09', 'receita', 250, 'acima-do-pgdas')]);
    commits[0].ok();
    await g;
    const reaberta = (await abrir()).doAno();
    expect(f.mesesDaEmpresa([reaberta], pgdas)['2026-09'].receita).toMatchObject({ valor: 250, fonte: 'digitado', doPgdas: 100 });
    const g2 = repo.salvar([f.comValorDoMes(reaberta, '2026-09', 'receita', null)]);
    commits[1].ok();
    await g2;
    expect(banco.get('fatorR/2026_9001')).not.toHaveProperty('acimaDoPgdas');
  });

  it('a segunda célula, digitada antes de o banco confirmar a primeira, leva as duas', async () => {
    const { repo, doAno } = await abrir();
    const g1 = repo.salvar([receita(1, 100, doAno())]);
    const g2 = repo.salvar([receita(2, 200, doAno())]);
    commits[0].ok(); commits[1].ok();
    await Promise.all([g1, g2]);
    expect(noAno(doAno())).toEqual([100, 200]);
    expect(noAno((await abrir()).doAno())).toEqual([100, 200]);
  });

  it('a gravação que falha volta ao que o banco tem, sem tirar a célula digitada depois', async () => {
    const { repo, doAno } = await abrir();
    const g1 = repo.salvar([receita(1, 100, doAno())]);
    const g2 = repo.salvar([receita(2, 200, doAno())]);
    commits[0].falhar();
    await expect(g1).rejects.toThrow();
    expect(noAno(doAno())).toEqual([100, 200]);
    // a segunda também falha: nada foi para o banco, a tela não pode mostrar
    commits[1].falhar();
    await expect(g2).rejects.toThrow();
    expect(noAno(doAno())).toEqual([null, null]);
  });
});
