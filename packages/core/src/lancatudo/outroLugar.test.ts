// O comprovante de outro mês ou banco (18/12/2026): onde ele casaria, o levar e o devolver. Tudo inventado (nomes, contas e
// valores).
import { describe, expect, it } from 'vitest';
import type { ComprovanteDoLancatudo, LinhaParaCasar } from './regras/comprovantes';
import { documentoDoMes, mesDoDocumento } from './regras/documento';
import { adicionarComprovantes, mesVazio } from './regras/mudancas';
import { arquivoLevado, dentroDaFolga, devolverComprovantes, jaLevado, levarComprovantes, mesesParaProcurar, outrosLugares, type ExtratoDeUmLugar } from './regras/outroLugar';
import type { MesDoLancatudo } from './tipos';

let n = 0;
const C = (valor: number, data: string, extra: Partial<ComprovanteDoLancatudo> = {}): ComprovanteDoLancatudo =>
  ({ id: 'c' + ++n, nome: 'comp' + n + '.pdf', driveId: 'd' + n, data, valor, favorecido: 'FORNECEDOR INVENTADO', documento: '', tipo: 'pix', em: '', por: 'Teste', ...extra });
const L = (chave: string, data: string, valor: number, historico = 'PIX ENVIADO'): LinhaParaCasar => ({ chave, data, valor, historico });
const X = (competencia: string, banco: string, linhas: LinhaParaCasar[], comprovantesLa?: ComprovanteDoLancatudo[]): ExtratoDeUmLugar =>
  ({ competencia, banco, linhas, ...(comprovantesLa ? { comprovantesLa } : {}) });
const aqui = { competencia: '2026-03', banco: 'alfa' };
const comLista = (m: MesDoLancatudo, banco: string, cs: ComprovanteDoLancatudo[]) => adicionarComprovantes(m, banco, cs).mes;

describe('dentroDaFolga e mesesParaProcurar', () => {
  it('a folga de 3 dias em volta do mês', () => {
    expect(dentroDaFolga('2026-02-26', '2026-03')).toBe(true);
    expect(dentroDaFolga('2026-02-25', '2026-03')).toBe(false);
    expect(dentroDaFolga('2026-04-03', '2026-03')).toBe(true);
    expect(dentroDaFolga('2026-04-04', '2026-03')).toBe(false);
    expect(dentroDaFolga('', '2026-03')).toBe(true);
  });
  it('os meses de data − 3 e data + 3; sem data, o aberto', () => {
    expect(mesesParaProcurar({ data: '2026-03-31' }, '2026-03')).toEqual(['2026-03', '2026-04']);
    expect(mesesParaProcurar({ data: '2026-03-15' }, '2026-04')).toEqual(['2026-03']);
    expect(mesesParaProcurar({ data: '' }, '2026-04')).toEqual(['2026-04']);
  });
});

describe('outrosLugares (18/12/2026)', () => {
  it('o Pix de 31/03 com a linha em 02/04 vai para abril', () => {
    const c = C(10000, '2026-03-31');
    const r = outrosLugares([c], [X('2026-04', 'alfa', [L('a1', '2026-04-02', -10000)])], aqui, []);
    expect(r.get(c.id)).toEqual({ por: 'linha', destino: { competencia: '2026-04', banco: 'alfa' }, linha: { data: '2026-04-02', historico: 'PIX ENVIADO', valor: -10000 } });
  });
  it('só no outro banco do mesmo mês: o outro banco', () => {
    const c = C(5000, '2026-03-10');
    const r = outrosLugares([c], [X('2026-03', 'alfa', []), X('2026-03', 'beta', [L('b1', '2026-03-10', -5000)])], aqui, []);
    expect(r.get(c.id)).toMatchObject({ por: 'linha', destino: { competencia: '2026-03', banco: 'beta' } });
  });
  it('em dois bancos: varios', () => {
    const c = C(5000, '2026-03-10');
    const r = outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-10', -5000)]), X('2026-03', 'gama', [L('g1', '2026-03-11', -5000)])], aqui, []);
    const o = r.get(c.id);
    expect(o?.por).toBe('varios');
    expect(o?.por === 'varios' && o.destinos.map(d => d.destino.banco)).toEqual(['beta', 'gama']);
  });
  it('o recebido não casa com a saída', () => {
    const c = C(5000, '2026-03-10', { recebido: true });
    expect(outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-10', -5000)])], aqui, []).size).toBe(0);
  });
  it('com linha aqui (ocupada por outro), não sugere outro banco', () => {
    const c = C(5000, '2026-03-10');
    const r = outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-10', -5000)])], aqui, [L('x1', '2026-03-10', -5000)]);
    expect(r.size).toBe(0);
  });
  it('a linha daqui recusada para ele não conta', () => {
    const c = C(5000, '2026-03-10', { recusadas: ['x1'] });
    const r = outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-10', -5000)])], aqui, [L('x1', '2026-03-10', -5000)]);
    expect(r.get(c.id)?.por).toBe('linha');
  });
  it('dois de R$ 100 para uma linha só lá: um vai, o outro não', () => {
    const a = C(10000, '2026-03-10'), b = C(10000, '2026-03-10');
    const r = outrosLugares([a, b], [X('2026-03', 'beta', [L('b1', '2026-03-10', -10000)])], aqui, []);
    expect([r.get(a.id)?.por, r.get(b.id)?.por].filter(Boolean)).toEqual(['linha']);
  });
  it('a linha de lá já casada com um comprovante de lá: nada', () => {
    const c = C(10000, '2026-03-10');
    const dela = C(10000, '2026-03-10');
    expect(outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-10', -10000)], [dela])], aqui, []).size).toBe(0);
  });
  it('o mesmo arquivo já está lá: não é outro lugar', () => {
    const c = C(10000, '2026-03-10');
    const copia = { ...c, id: 'outro' };
    expect(outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-12', -10000)], [copia])], aqui, []).size).toBe(0);
  });
  it('sem linha em lugar nenhum e com data de outro mês: só a data (sem extrato lá, ou com)', () => {
    const c = C(7000, '2026-01-20');
    expect(outrosLugares([c], [], aqui, []).get(c.id)).toEqual({ por: 'data', competencia: '2026-01', semExtrato: true });
    expect(outrosLugares([c], [X('2026-01', 'alfa', [L('j1', '2026-01-05', -1)])], aqui, []).get(c.id)).toEqual({ por: 'data', competencia: '2026-01', semExtrato: false });
  });
  it('dentro da folga e sem linha: nada', () => {
    expect(outrosLugares([C(7000, '2026-03-30')], [], aqui, []).size).toBe(0);
  });
  it('o de outra conta (a conta impressa não é a daqui) vai para o lugar dele mesmo com linha de mesmo valor aqui', () => {
    const c = C(5000, '2026-03-10');
    const r = outrosLugares([c], [X('2026-03', 'beta', [L('b1', '2026-03-10', -5000)])], aqui, [L('x1', '2026-03-10', -5000)], new Set([c.id]));
    expect(r.get(c.id)?.por).toBe('linha');
  });
});

describe('levarComprovantes e devolverComprovantes (18/12/2026)', () => {
  const quando = new Date('2026-12-18T12:00:00Z');
  it('leva para outro mês: sai daqui sem a linha, chega lá com o veioDe, e o devolver desfaz tudo', () => {
    const c = C(10000, '2026-03-31', { linha: 'x9', recusadas: ['x8'] });
    const fica = C(2000, '2026-03-05');
    const marco = comLista(mesVazio('2026-03'), 'alfa', [c, fica]);
    const abril = mesVazio('2026-04');
    const r = levarComprovantes(marco, 'alfa', abril, 'alfa', [c.id], 'Ana', quando);
    expect(r.levados).toEqual([c.id]);
    expect(r.origem.comprovantes?.alfa.map(x => x.id)).toEqual([fica.id]);
    const la = r.destino.comprovantes?.alfa[0];
    expect(la).toMatchObject({ id: c.id, veioDe: { competencia: '2026-03', banco: 'alfa', por: 'Ana' } });
    expect(la?.linha).toBeUndefined();
    expect(la?.recusadas).toBeUndefined();
    expect(r.origem.levados?.alfa[0]).toMatchObject({ id: c.id, linha: 'x9', jaEstava: false, para: { competencia: '2026-04', banco: 'alfa' } });
    expect(jaLevado(r.origem, 'alfa', c)?.para.competencia).toBe('2026-04');
    expect(arquivoLevado(r.origem, 'alfa', c.driveId!)).toBeTruthy();

    const d = devolverComprovantes(r.destino, 'alfa', r.origem, 'alfa', [c.id]);
    expect(d.voltaram).toBe(1);
    expect(d.destino.comprovantes?.alfa).toBeUndefined();
    expect(d.origem.levados?.alfa).toBeUndefined();
    expect(d.origem.comprovantes?.alfa.find(x => x.id === c.id)).toEqual(c);
  });

  it('leva para outro banco do mesmo mês: um objeto só', () => {
    const c = C(5000, '2026-03-10');
    const marco = comLista(mesVazio('2026-03'), 'alfa', [c]);
    const r = levarComprovantes(marco, 'alfa', marco, 'beta', [c.id], 'Ana', quando);
    expect(r.origem).toBe(r.destino);
    expect(r.origem.comprovantes?.alfa).toBeUndefined();
    expect(r.origem.comprovantes?.beta.map(x => x.id)).toEqual([c.id]);
    const d = devolverComprovantes(r.destino, 'beta', r.origem, 'alfa', [c.id]);
    expect(d.origem).toBe(d.destino);
    expect(d.origem.comprovantes?.beta).toBeUndefined();
    expect(d.origem.comprovantes?.alfa).toEqual([c]);
    expect(d.origem.levados?.alfa).toBeUndefined();
  });

  it('o que já estava lá não entra de novo, e o desfazer o recria aqui sem tirar o de lá', () => {
    const c = C(5000, '2026-03-10');
    const deLa = { ...c, id: 'id-de-la' };
    const marco = comLista(mesVazio('2026-03'), 'alfa', [c]);
    const abril = comLista(mesVazio('2026-04'), 'alfa', [deLa]);
    const r = levarComprovantes(marco, 'alfa', abril, 'alfa', [c.id], 'Ana', quando);
    expect(r.jaEstavam).toEqual([c.id]);
    expect(r.levados).toEqual([]);
    expect(r.destino.comprovantes?.alfa).toEqual([deLa]);
    expect(r.origem.comprovantes?.alfa).toBeUndefined();
    const d = devolverComprovantes(r.destino, 'alfa', r.origem, 'alfa', [c.id]);
    expect(d.destino.comprovantes?.alfa).toEqual([deLa]);
    expect(d.origem.comprovantes?.alfa).toEqual([c]);
  });

  it('devolver pelo lado de lá sem o registro: volta a cópia de lá', () => {
    const c = C(5000, '2026-03-10');
    const r = levarComprovantes(comLista(mesVazio('2026-03'), 'alfa', [c]), 'alfa', mesVazio('2026-04'), 'alfa', [c.id], 'Ana', quando);
    const semRegistro = { ...r.origem, levados: {} };
    const d = devolverComprovantes(r.destino, 'alfa', semRegistro, 'alfa', [c.id]);
    expect(d.voltaram).toBe(1);
    expect(d.origem.comprovantes?.alfa[0]).toMatchObject({ id: c.id, valor: 5000 });
    expect(d.origem.comprovantes?.alfa[0].veioDe).toBeUndefined();
  });

  it('o arquivo com várias páginas não fica levado inteiro por uma página só', () => {
    const p1 = C(1000, '2026-03-10', { driveId: 'dv', pagina: 1 });
    const p2 = C(2000, '2026-03-11', { driveId: 'dv', pagina: 2 });
    const r = levarComprovantes(comLista(mesVazio('2026-03'), 'alfa', [p1, p2]), 'alfa', mesVazio('2026-04'), 'alfa', [p1.id], 'Ana', quando);
    expect(arquivoLevado(r.origem, 'alfa', 'dv')).toBeUndefined();
    expect(jaLevado(r.origem, 'alfa', p1)).toBeTruthy();
    expect(jaLevado(r.origem, 'alfa', p2)).toBeUndefined();
  });

  it('levado de volta pelo levar: lá some o registro velho, e o desfazer o recria', () => {
    const c = C(5000, '2026-03-10');
    const ida = levarComprovantes(comLista(mesVazio('2026-03'), 'alfa', [c]), 'alfa', mesVazio('2026-04'), 'alfa', [c.id], 'Ana', quando);
    const volta = levarComprovantes(ida.destino, 'alfa', ida.origem, 'alfa', [c.id], 'Bia', quando);
    expect(volta.destino.comprovantes?.alfa.map(x => x.id)).toEqual([c.id]);
    expect(volta.destino.levados?.alfa).toBeUndefined();
    expect(jaLevado(volta.destino, 'alfa', c)).toBeUndefined();
    const d = devolverComprovantes(volta.destino, 'alfa', volta.origem, 'alfa', [c.id]);
    expect(d.destino.comprovantes?.alfa).toBeUndefined();
    expect(jaLevado(d.destino, 'alfa', c)?.para.competencia).toBe('2026-04');
    expect(d.origem.comprovantes?.alfa[0].veioDe?.competencia).toBe('2026-03');
  });

  it('a ida e volta pelo documento mantém o veioDe e os levados inteiros', () => {
    const c = C(10000, '2026-03-31', { linha: 'x9', pagina: 2, parte: 0 });
    const r = levarComprovantes(comLista(mesVazio('2026-03'), 'alfa', [c]), 'alfa', mesVazio('2026-04'), 'beta', [c.id], 'Ana', quando);
    const origem = mesDoDocumento(documentoDoMes(r.origem), '2026-03');
    const destino = mesDoDocumento(documentoDoMes(r.destino), '2026-04');
    expect(origem.levados).toEqual(r.origem.levados);
    expect(destino.comprovantes).toEqual(r.destino.comprovantes);
  });
});
