// O lote de boletos no banco, com o disjuntor de gravação de verdade: subir e excluir muitos de uma vez não para no 60º nem deixa
// boleto sem o PDF.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoletoNovo } from './boletos';

const banco = new Map<string, Record<string, unknown>>();
/** o que o banco recusa (cada teste diz) */
let recusa: (acao: string, caminho: string) => string = () => '';
let ordem: string[] = [];
let seq = 0;
type Ref = { path: string; id: string };
const ref = (path: string): Ref => ({ path, id: path.split('/').pop()! });
const pode = (acao: string, caminho: string) => { const m = recusa(acao, caminho); if (m) throw new Error(m); };
vi.mock('firebase/firestore', () => ({
  Bytes: { fromUint8Array: (b: Uint8Array) => b },
  collection: (a: Partial<Ref>, ...p: string[]) => ref([a.path, ...p].filter(Boolean).join('/')),
  // sem id, o automático de 20 letras (o que o disjuntor conta na coleção)
  doc: (a: Partial<Ref>, ...p: string[]) => ref([a.path, ...(p.length ? p : ['b' + String(++seq).padStart(19, '0')])].filter(Boolean).join('/')),
  getDocs: async (c: Ref) => ({ docs: [...banco.keys()].filter(k => k.startsWith(c.path + '/') && k.split('/').length === c.path.split('/').length + 1).map(k => ({ id: ref(k).id, ref: ref(k) })) }),
  onSnapshot: () => () => undefined, query: (c: Ref) => c, where: () => null, updateDoc: async () => undefined,
  setDoc: async (r: Ref, d: Record<string, unknown>) => { pode('set', r.path); ordem.push(r.path); banco.set(r.path, d); },
  writeBatch: () => {
    const postos: [string, string, Record<string, unknown>?][] = [];
    return {
      set: (r: Ref, d: Record<string, unknown>) => { postos.push(['set', r.path, d]); },
      delete: (r: Ref) => { postos.push(['delete', r.path]); },
      // tudo ou nada
      commit: async () => {
        for (const [a, c] of postos) pode(a, c);
        for (const [a, c, d] of postos) { ordem.push(c); if (a === 'set') banco.set(c, d!); else banco.delete(c); }
      },
    };
  },
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => null }));

// o disjuntor conta por minuto: cada teste começa uma hora depois do outro, com o relógio parado (tudo no mesmo minuto)
let hora = 0;
vi.useFakeTimers({ toFake: ['Date'] });
// depois do relógio parado: o disjuntor guarda o Date.now ao carregar
const { criarBoletosFirestore } = await import('./boletos.firestore');
const abrir = () => criarBoletosFirestore(() => ({ uid: 'u1', nome: 'Ana' }) as never, async () => [], async () => '');
const novo = (i: number): BoletoNovo => ({
  bytes: new Uint8Array([1, 2, 3]), competencia: '2026-11', arquivo: `boleto ${i}.pdf`, contratoId: '', achadoPor: '', linha: '', valor: 10, vencimento: null, destinatarios: [],
});
const boletos = () => [...banco.keys()].filter(k => k.split('/').length === 2);
const semPdf = () => boletos().filter(b => !banco.has(b + '/partes/0'));
const noBanco = (quantos: number) => Array.from({ length: quantos }, (_, i) => {
  const id = 'x' + String(i).padStart(19, '0');
  banco.set('financeiroBoletos/' + id, {});
  banco.set(`financeiroBoletos/${id}/partes/0`, {});
  return { ...novo(i), id };
});

beforeEach(() => { vi.setSystemTime(Date.UTC(2026, 10, 1, ++hora)); banco.clear(); recusa = () => ''; ordem = []; vi.spyOn(console, 'error').mockImplementation(() => undefined); });

describe('subir muitos boletos', () => {
  it('150 de uma vez entram todos, cada um com o PDF, e o andamento conta um a um', async () => {
    const repo = abrir();
    const andamento: number[] = [];
    await repo.adicionar(Array.from({ length: 150 }, (_, i) => novo(i)), f => andamento.push(f));
    expect(boletos()).toHaveLength(150);
    expect(semPdf()).toEqual([]);
    expect(andamento).toEqual(Array.from({ length: 150 }, (_, i) => i + 1));
    // o boleto antes do pedaço: a regra do pedaço lê o boleto
    expect(ordem.indexOf(boletos()[0])).toBeLessThan(ordem.indexOf(boletos()[0] + '/partes/0'));
  });
  it('o pedaço que não sobe tira os boletos sem PDF e para, com o motivo', async () => {
    const repo = abrir();
    let pedacos = 0;
    recusa = (a, c) => (a === 'set' && c.includes('/partes/') && ++pedacos > 7 ? 'sem rede' : '');
    let feitos = 0;
    await expect(repo.adicionar(Array.from({ length: 12 }, (_, i) => novo(i)), f => { feitos = f; })).rejects.toThrow('sem rede');
    expect(feitos).toBe(7);
    expect(boletos()).toHaveLength(7);
    expect(semPdf()).toEqual([]);
  });
  it('se nem tirar der, avisa que ficou boleto sem o PDF', async () => {
    const repo = abrir();
    recusa = (a, c) => (a === 'delete' || c.includes('/partes/') ? 'sem rede' : '');
    await expect(repo.adicionar([novo(1)])).rejects.toThrow('1 ficou na lista sem o PDF: exclua. sem rede');
  });
});

describe('excluir muitos boletos', () => {
  it('80 de uma vez saem todos, com os PDFs', async () => {
    const repo = abrir();
    expect(await repo.excluirVarios(noBanco(80))).toEqual({ feitos: 80, erro: '' });
    expect(banco.size).toBe(0);
  });
  it('o que a regra recusa fica inteiro, com o PDF; os outros lotes saem', async () => {
    const repo = abrir();
    const lista = noBanco(25);
    recusa = (a, c) => (a === 'delete' && c === 'financeiroBoletos/' + lista[12].id ? 'negado' : '');
    expect(await repo.excluirVarios(lista)).toEqual({ feitos: 15, erro: 'negado' });
    expect(boletos()).toHaveLength(10);
    expect(semPdf()).toEqual([]);
  });
  it('o que está na fila não entra no lote', async () => {
    const repo = abrir();
    const [a, b] = noBanco(2);
    expect(await repo.excluirVarios([a, { ...b, envio: { status: 'fila', para: [], em: '', por: '' } }])).toEqual({ feitos: 1, erro: '' });
    expect(boletos()).toEqual(['financeiroBoletos/' + b.id]);
  });
  it('com o disjuntor desarmado, para no primeiro erro e nenhum fica sem o PDF', async () => {
    const repo = abrir();
    const lista = noBanco(30);
    // 60 gravações na coleção no último minuto: a próxima desarma o disjuntor
    for (let i = 0; i < 60; i++) await repo.excluir('y' + String(i).padStart(19, '0'));
    const r = await repo.excluirVarios(lista);
    expect(r.feitos).toBe(0);
    expect(r.erro).toContain('Gravação pausada');
    expect(boletos()).toHaveLength(30);
    expect(semPdf()).toEqual([]);
  });
});
