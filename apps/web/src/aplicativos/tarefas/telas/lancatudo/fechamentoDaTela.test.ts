// O resumo do fechamento do mês na tela (18/12/2026): a gravação e o texto da lista. Só dados inventados.
import type { lancatudo as lt } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { contagemDoFechamento, gravacaoDoResumo, passaNoFiltro, rotuloDoFechamento, tituloDoFechamento } from './fechamentoDaTela';

const r = (o: Partial<lt.ResumoDoFechamento> = {}): lt.ResumoDoFechamento => ({
  linhas: 4, pendentes: 1, prontas: 3, em: '2031-05-01T00:00:00.000Z', exportadoEm: '', exportadoPor: '',
  semExtrato: false, ponta: false, parcial: false, semLinha: 0, semCodigo: false, aExportar: 3, ...o,
});
const base = { pronto: true, resolvido: true, competencia: '2031-05', codigo: 9, guardados: undefined, valem: ['b1', 'b2'], ultima: '' };

describe('gravacaoDoResumo', () => {
  it('não grava antes do razão do servidor (a 1ª escuta dos pedidos) nem antes de tudo carregar', () => {
    expect(gravacaoDoResumo({ ...base, resolvido: false, novos: { b1: r() } })).toBeNull();
    expect(gravacaoDoResumo({ ...base, pronto: false, novos: { b1: r() } })).toBeNull();
  });
  it('grava todos os bancos numa chamada só, inclusive o sem extrato', () => {
    const g = gravacaoDoResumo({ ...base, novos: { b1: r(), b2: r({ linhas: 0, pendentes: 0, prontas: 0, semExtrato: true, aExportar: 0 }) } });
    expect(Object.keys(g!.porBanco)).toEqual(['b1', 'b2']);
    expect(g!.porBanco.b2.semExtrato).toBe(true);
  });
  it('não grava o que já está igual (a hora não conta)', () => {
    expect(gravacaoDoResumo({ ...base, guardados: { b1: r({ em: 'antes' }) }, valem: ['b1'], novos: { b1: r() } })).toBeNull();
  });
  it('grava quando sobra um banco que não vale mais', () => {
    expect(gravacaoDoResumo({ ...base, guardados: { b1: r(), velho: r() }, valem: ['b1'], novos: { b1: r() } })).not.toBeNull();
  });
  it('duas telas com números diferentes: cada uma grava no máximo uma vez', () => {
    const a = gravacaoDoResumo({ ...base, guardados: { b1: r({ pendentes: 9 }) }, valem: ['b1'], novos: { b1: r() } })!;
    // a outra tela regravou os números dela; esta não grava de novo com a mesma assinatura
    expect(gravacaoDoResumo({ ...base, guardados: { b1: r({ pendentes: 9 }) }, valem: ['b1'], novos: { b1: r({ em: 'depois' }) }, ultima: a.assinatura })).toBeNull();
  });
});

describe('a lista de empresas', () => {
  const f = (situacao: lt.SituacaoDoFechamento, faltas: lt.FaltaNoFechamento[] = [], desconhecidos: string[] = []) => ({ situacao, faltas, desconhecidos });
  it('o rótulo de cada situação', () => {
    expect(rotuloDoFechamento(f('exportar'))).toBe('exportar');
    expect(rotuloDoFechamento(f('exportada'))).toBe('—');
    expect(rotuloDoFechamento(f('no-sci'))).toBe('no SCI');
    expect(rotuloDoFechamento(f('abrir', [], ['Banco X não aberto no mês']))).toBe('abrir o mês');
    expect(rotuloDoFechamento(f('nao-aberta'))).toBe('não aberta');
    expect(rotuloDoFechamento(f('nao-aberta', [{ texto: 'conta do banco no Cadastro', secao: 'contas' }]))).toBe('não aberta · conta do banco no Cadastro');
    expect(rotuloDoFechamento(f('falta', [{ texto: '3 sem conta', secao: 'registro' }]))).toBe('3 sem conta');
  });
  it('o title com todas as faltas e o que não se sabe', () => {
    expect(tituloDoFechamento(f('falta', [{ texto: 'a', secao: 'registro' }], ['Banco X não aberto no mês']))).toBe('Falta: a\nBanco X não aberto no mês');
    expect(tituloDoFechamento({ ...f('exportada'), exportadoEm: '2031-06-02T10:00:00.000Z' })).toBe('Mês fechado: tudo conciliado e exportado');
    expect(tituloDoFechamento({ ...f('exportada'), exportadoEm: null })).toBe('Mês fechado: tudo conciliado, nada a exportar');
  });
  it('o filtro e a contagem deixam as do SCI de fora', () => {
    expect(passaNoFiltro('todas', 'no-sci')).toBe(true);
    expect(passaNoFiltro('prontas', 'exportada')).toBe(true);
    expect(passaNoFiltro('falta', 'no-sci')).toBe(false);
    expect(passaNoFiltro('exportar', 'abrir')).toBe(false);
    expect(contagemDoFechamento(['falta', 'falta', 'exportar', 'exportada', 'no-sci', 'nao-aberta', 'abrir'])).toEqual({ falta: 2, exportar: 1, prontas: 1 });
  });
});
