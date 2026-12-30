// A leitura do controle de tributos (30/12/2026): o erro das linhas é marcado, e a folha só aparece depois de lida.
import { beforeEach, expect, it, vi } from 'vitest';

const ouvintes = new Map<string, { chegou: (s: unknown) => void; falhou: () => void }>();
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, c: string) => c, query: (c: string) => c, where: () => null, setDoc: vi.fn(),
  doc: (_db: unknown, ...partes: string[]) => partes.join('/'),
  onSnapshot: (c: string, chegou: (s: unknown) => void, falhou: () => void) => { ouvintes.set(c, { chegou, falhou }); },
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f }));
const { criarControleTributosFirestore } = await import('./controleTributos.firestore');

beforeEach(() => ouvintes.clear());

it('o erro das linhas abre a tela marcado como falha', () => {
  const repo = criarControleTributosFirestore(() => 'Fiscal');
  repo.doMes('2026-11');
  ouvintes.get('controleTributos')!.falhou();
  expect(repo.doMes('2026-11')).toMatchObject({ carregada: true, falhou: true });
});

it('a folha entra só depois de lida, e a que não existe no banco entra vazia', () => {
  const repo = criarControleTributosFirestore(() => 'Fiscal');
  repo.doMes('2026-11');
  ouvintes.get('controleTributos')!.chegou({ docs: [] });
  expect(repo.doMes('2026-11').falhou).toBe(false);
  expect(repo.doMes('2026-11').folhas.has('sn')).toBe(false);
  ouvintes.get('controleTributosFolha/2026-11_sn')!.chegou({ data: () => undefined });
  expect(repo.doMes('2026-11').folhas.get('sn')).toEqual({ observacoes: [], retificacoes: [] });
});
