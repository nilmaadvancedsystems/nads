// Testes das regras curtas das Guias (16/11/2026: "muita informação").
import type { areaCliente as ac } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { doisUltimosMeses, grupoAPagar, guiasAPagar, quandoVence, tituloDasGuiasNovas, ultimasGuias, type GuiaEnviada } from './guiasDoMes';

const hoje = new Date(2026, 10, 17, 10, 0);
const guia = (id: string, vencimento: string): ac.GuiaDoCliente =>
  ({ id, tipo: 'FGTS', competencia: '2026-10', vencimento, valor: 100, situacao: 'a vencer', temPdf: true });

describe('guiasAPagar', () => {
  it('a vencida primeiro, depois a de hoje, depois as outras pela data; os meses passados ficam de fora', () => {
    const r = guiasAPagar([guia('dez', '20/12/2026'), guia('nov', '20/11/2026'), guia('hoje', '17/11/2026'), guia('venc', '12/11/2026'), guia('out', '20/10/2026')], hoje);
    expect(r.guias.map(g => g.id)).toEqual(['venc', 'hoje', 'nov', 'dez']);
    expect([r.total, r.vencidas]).toEqual([400, 1]);
    expect(guiasAPagar([], hoje)).toEqual({ guias: [], total: 0, vencidas: 0 });
  });
});

describe('grupoAPagar (a lista por urgência, 28/12/2026)', () => {
  it('a guia: vencida, nos próximos 7 dias, depois', () => {
    expect(['16/11/2026', '17/11/2026', '24/11/2026', '25/11/2026', ''].map(d => grupoAPagar(d, hoje, true))).toEqual(['vencidas', 'semana', 'semana', 'depois', 'depois']);
  });
  it('o honorário e o parcelamento nunca aparecem como vencidos', () => {
    expect(['16/11/2026', '24/11/2026', ''].map(d => grupoAPagar(d, hoje, false))).toEqual(['outros', 'semana', 'outros']);
  });
  it('o pedido das novas diz quais são', () => {
    expect(tituloDasGuiasNovas([guia('a', '12/11/2026'), { ...guia('b', '12/11/2026'), tipo: 'DAE' }])).toMatch(/^Guias novas: FGTS \(competência 10\/2026\); DAE.*\(competência 10\/2026\)$/);
  });
});

describe('quandoVence (a frase curta de cada guia)', () => {
  it('só a data, sem o "daqui a N dias"', () => {
    expect(quandoVence('a vencer', '19/11/2026')).toEqual({ texto: 'Vence 19/11', tom: '' });
    expect(quandoVence('vencida', '11/11/2026')).toEqual({ texto: 'Venceu 11/11', tom: 'vencida' });
    expect(quandoVence('vence hoje', '16/11/2026')).toEqual({ texto: 'Vence hoje', tom: 'hoje' });
  });
  it('a data que não deu para ler fica na situação', () => {
    expect(quandoVence('a vencer', '')).toEqual({ texto: 'A pagar', tom: '' });
    expect(quandoVence('vencida', '')).toEqual({ texto: 'Vencida', tom: 'vencida' });
  });
});

describe('ultimasGuias (o cartão sem nada a pagar, 28/12/2026)', () => {
  const emitidas = [
    { tipo: 'DAS' as const, competencia: '2026-09', valor: 10, documento: 'env-1' },
    { tipo: 'FGTS' as const, competencia: '2026-11', valor: 30, id: 'g1', temPdf: true },
    { tipo: 'DAS' as const, competencia: '2026-11', valor: 40, id: 'g2', temPdf: true },
    { tipo: 'DAS' as const, competencia: '2026-08', valor: 50 },
    { tipo: 'DARF' as const, tributo: 'IRRF', competencia: '2026-12', valor: 60, id: 'g3', temPdf: false },
  ];
  it('da mais nova para a mais antiga, só as que abrem', () => {
    expect(ultimasGuias(emitidas, '2026-12', 5).map(g => [g.id, g.nome, g.origem])).toEqual([['g2', 'DAS (Simples Nacional)', 'guia'], ['g1', 'FGTS', 'guia'], ['env-1', 'DAS (Simples Nacional)', 'documento']]);
  });
  it('respeita o limite e o mês escolhido', () => {
    expect(ultimasGuias(emitidas, '2026-12', 1)).toHaveLength(1);
    expect(ultimasGuias(emitidas, '2026-10', 5).map(g => g.id)).toEqual(['env-1']);
  });
});

describe('doisUltimosMeses (29/12/2026: "não deixa tantas guias ali")', () => {
  const g = (ref: string, n: number): GuiaEnviada[] => Array.from({ length: n }, (_, i) => ({ id: ref + i, tipo: 'das', nome: 'DAS', ref, valor: 1, origem: 'guia' }) as GuiaEnviada);
  it('mostra os dois meses mais novos', () => {
    expect(doisUltimosMeses([...g('11/2026', 2), ...g('10/2026', 3), ...g('09/2026', 2)]).map(x => x.ref)).toEqual(['11/2026', '11/2026', '10/2026', '10/2026', '10/2026']);
  });
  it('com guia demais, fica só o mês mais novo', () => {
    expect(doisUltimosMeses([...g('11/2026', 5), ...g('10/2026', 4)])).toHaveLength(5);
  });
});
