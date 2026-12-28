// As notas em pedaços com duas pessoas na mesma empresa, num Firestore de mentira (a ordem das gravações é controlada).
import { conferencia as c } from '@nads/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const banco = new Map<string, Record<string, unknown>>();
/** segura a gravação que casar, até soltar */
let portao: { casa: (caminho: string, dados: Record<string, unknown>) => boolean; espera: Promise<void>; chegou: () => void } | null = null;
function segurar(casa: (caminho: string, dados: Record<string, unknown>) => boolean) {
  let soltar = () => {}, chegou = () => {};
  const espera = new Promise<void>(r => { soltar = r; });
  const parada = new Promise<void>(r => { chegou = r; });
  portao = { casa, espera, chegou };
  return { parada, soltar };
}
const filhos = (colecao: string) => [...banco.keys()].filter(k => k.startsWith(colecao + '/') && !k.slice(colecao.length + 1).includes('/'));
const foto = (k: string) => ({ id: k.split('/').pop()!, ref: { caminho: k }, data: () => structuredClone(banco.get(k)), metadata: { hasPendingWrites: false } });

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...p: string[]) => ({ caminho: p.join('/') }),
  doc: (_db: unknown, ...p: string[]) => ({ caminho: p.join('/') }),
  setDoc: async (ref: { caminho: string }, dados: Record<string, unknown>) => {
    const p = portao;
    if (p && p.casa(ref.caminho, dados)) { portao = null; p.chegou(); await p.espera; }
    banco.set(ref.caminho, structuredClone(dados));
  },
  deleteDoc: async (ref: { caminho: string }) => { banco.delete(ref.caminho); },
  getDocs: async (col: { caminho: string }) => ({ docs: filhos(col.caminho).map(foto) }),
  getDocFromServer: async (ref: { caminho: string }) => ({ data: () => structuredClone(banco.get(ref.caminho)) }),
}));
vi.mock('./bancoDoContabil.firestore', () => ({ bancoDoContabil: () => ({}), COLECAO_CONFERENCIA: 'conferencia', gravarInsistindo: (f: () => Promise<unknown>) => f() }));
vi.mock('./ouvirInsistindo.firestore', () => ({
  ouvirInsistindo: (col: { caminho: string }, chegou: (s: unknown) => void) => {
    queueMicrotask(() => chegou({ docs: filhos(col.caminho).map(foto), docChanges: () => [] }));
    return () => {};
  },
}));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f }));
vi.stubGlobal('window', { addEventListener: () => {} });

const { criarRepoConferenciaFirestore } = await import('./conferencia.firestore');

const NOME = 'POSTO DE EXEMPLO LTDA';
const ID = 'posto-de-exemplo-ltda';
const notas = (marca: string): c.Nota[] => Array.from({ length: 5000 }, (_, i) => ({
  cfop: '5656', lanc: '1', valor: 10 + i, numero: String(100000 + i), nome: 'CONSUMIDOR ' + marca, data: '05/07/2026', desc: '', doc: '11222333000100', exportado: '', comp: '2026-07',
}));

/** O banco com a empresa grande gravada há duas horas. */
function semear() {
  const velha = c.novaVersao(Date.now() - 2 * c.CARENCIA_DO_PEDACO);
  const emPartes: c.NotasEmPartes = {};
  for (const lista of ['entradas', 'saidas'] as const) {
    const pedacos = c.dividirEmPartes(notas(lista));
    pedacos.forEach((itens, n) => banco.set('conferencia/' + ID + '/notas/' + c.idDoPedaco(lista, velha, n), { itens }));
    emPartes[lista] = { versao: velha, partes: pedacos.length, qtd: 5000 };
  }
  banco.set('conferencia/' + ID, { ...c.empresaNova(NOME), entradas: [], saidas: [], notasEmPartes: emPartes });
}
async function sessao() {
  const repo = criarRepoConferenciaFirestore();
  const avisos: string[] = [];
  repo.definirAviso(m => avisos.push(m));
  await vi.waitFor(() => expect(repo.pronto()).toBe(true), { timeout: 20000 });
  await vi.waitFor(() => expect(repo.gravacao!.pendente()).toBe(false), { timeout: 20000 });
  return { repo, avisos };
}
const fim = (s: Awaited<ReturnType<typeof sessao>>) => vi.waitFor(() => expect(s.repo.gravacao!.pendente()).toBe(false), { timeout: 20000 });
/** abre numa sessão nova: a empresa e o primeiro nome de cada lista */
async function abrir() {
  const e = (await sessao()).repo.obter(NOME);
  return e && { entradas: e.entradas[0]?.nome, saidas: e.saidas[0]?.nome, qtd: e.entradas.length + e.saidas.length };
}

describe('a empresa grande gravada por duas pessoas (28/12/2026)', () => {
  beforeEach(() => { banco.clear(); portao = null; semear(); });

  it('uma sozinha: as notas trocadas abrem, e os pedaços velhos saem na gravação seguinte', async () => {
    const a = await sessao();
    const antes = filhos('conferencia/' + ID + '/notas').filter(k => k.includes('/saidas-'));
    a.repo.salvar({ ...a.repo.obter(NOME)!, saidas: notas('DA ANA') });
    await fim(a);
    expect(await abrir()).toEqual({ entradas: 'CONSUMIDOR entradas', saidas: 'CONSUMIDOR DA ANA', qtd: 10000 });
    a.repo.salvar({ ...a.repo.obter(NOME)!, divResolvidos: [] });
    await fim(a);
    expect(a.avisos).toEqual([]);
    expect(filhos('conferencia/' + ID + '/notas').filter(k => antes.includes(k))).toEqual([]);
    expect(await abrir()).toEqual({ entradas: 'CONSUMIDOR entradas', saidas: 'CONSUMIDOR DA ANA', qtd: 10000 });
  });

  it('as duas sobem pedaços ao mesmo tempo: a de uma não apaga os da outra, e a empresa abre', async () => {
    const a = await sessao(), b = await sessao();
    // a Bia já subiu os pedaços e ainda não gravou o documento principal quando a Ana grava tudo
    const p = segurar((caminho, d) => caminho === 'conferencia/' + ID && !!d.notasEmPartes);
    b.repo.salvar({ ...b.repo.obter(NOME)!, saidas: notas('DA BIA') });
    await p.parada;
    a.repo.salvar({ ...a.repo.obter(NOME)!, saidas: notas('DA ANA') });
    await fim(a);
    p.soltar();
    await fim(b);
    expect([...a.avisos, ...b.avisos]).toEqual([]);
    expect(await abrir()).toEqual({ entradas: 'CONSUMIDOR entradas', saidas: 'CONSUMIDOR DA BIA', qtd: 10000 });
  });

  it('a outra troca a lista reaproveitada enquanto esta sobe a sua: a empresa abre', async () => {
    const a = await sessao(), b = await sessao();
    const p = segurar(caminho => caminho.includes('/notas/entradas-'));
    b.repo.salvar({ ...b.repo.obter(NOME)!, entradas: notas('DA BIA') });
    await p.parada;
    a.repo.salvar({ ...a.repo.obter(NOME)!, saidas: notas('DA ANA') });
    await fim(a);
    a.repo.salvar({ ...a.repo.obter(NOME)!, divResolvidos: [] }); // a segunda gravação apaga as saídas velhas
    await fim(a);
    p.soltar();
    await fim(b);
    expect([...a.avisos, ...b.avisos]).toEqual([]);
    expect(await abrir()).toEqual({ entradas: 'CONSUMIDOR DA BIA', saidas: 'CONSUMIDOR saidas', qtd: 10000 });
  });

  it('a sessão que lembra um pedaço já apagado sobe de novo, e a empresa abre', async () => {
    const a = await sessao(), b = await sessao();
    a.repo.salvar({ ...a.repo.obter(NOME)!, saidas: notas('DA ANA') });
    await fim(a);
    b.repo.salvar({ ...b.repo.obter(NOME)!, divResolvidos: [] });
    await fim(b);
    expect([...a.avisos, ...b.avisos]).toEqual([]);
    expect(await abrir()).toEqual({ entradas: 'CONSUMIDOR entradas', saidas: 'CONSUMIDOR saidas', qtd: 10000 });
  });
});
