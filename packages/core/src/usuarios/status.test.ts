import { describe, expect, it } from 'vitest';
import * as S from './regras/status';

const em = (iso: string) => Date.parse(iso);
const FERIAS = { ausencia: { tipo: 'ferias', de: '2026-12-28', volta: '2027-01-05', cobre: 'b' } };

describe('o status da equipe', () => {
  it('sem documento, ou com ele estragado, está disponível', () => {
    for (const d of [null, undefined, {}, { agora: 'x', ausencia: { tipo: 'sumiu', de: '2026-12-01' } }, { ausencia: { tipo: 'ferias', de: '2026-02-30' } }])
      expect(S.statusDaPessoa(d, em('2026-12-28T17:00:00Z')).tipo).toBe('disponivel');
  });
  it('as férias valem do primeiro dia fora até a véspera da volta, no relógio de Brasília', () => {
    expect(S.ausenciaDe(FERIAS, em('2026-12-28T02:59:00Z'))).toBeNull();
    expect(S.ausenciaMarcada(FERIAS, em('2026-12-28T02:59:00Z'))?.tipo).toBe('ferias');
    expect(S.statusDaPessoa(FERIAS, em('2026-12-28T03:00:00Z'))).toEqual({ tipo: 'ferias', rotulo: 'Férias', quando: 'volta 05/01', fora: true });
    expect(S.statusDaPessoa(FERIAS, em('2027-01-05T02:59:00Z')).fora).toBe(true);
    expect(S.statusDaPessoa(FERIAS, em('2027-01-05T03:00:00Z')).tipo).toBe('disponivel');
  });
  it('um clique deixa Ausente até o dia acabar, e as férias mandam nele', () => {
    const d = S.ficarAusente(FERIAS, em('2026-12-23T17:00:00Z'));
    expect(d).toEqual({ agora: { tipo: 'ausente', ate: '2026-12-24T03:00:00.000Z' }, ausencia: FERIAS.ausencia });
    expect(S.statusDaPessoa(d, em('2026-12-23T17:00:00Z'))).toEqual({ tipo: 'ausente', rotulo: 'Ausente', quando: '', fora: false });
    expect(S.statusDaPessoa(d, em('2026-12-24T03:00:00Z')).tipo).toBe('disponivel');
    expect(S.statusDaPessoa({ ...FERIAS, agora: { tipo: 'ausente', ate: '2026-12-30T03:00:00.000Z' } }, em('2026-12-29T12:00:00Z')).tipo).toBe('ferias');
    // reunião, almoço e afastado saíram: o que sobrar gravado não vale
    expect(S.lerStatus({ agora: { tipo: 'reuniao', ate: '2026-12-30T03:00:00Z' }, ausencia: { tipo: 'afastado', de: '2026-12-01' } })).toEqual({ agora: null, ausencia: null });
  });
  it('voltar a disponível tira o que vale hoje e deixa as férias marcadas para depois', () => {
    expect(S.disponivelDeNovo(FERIAS, em('2026-12-29T12:00:00Z'))).toEqual({ agora: null, ausencia: null });
    expect(S.disponivelDeNovo(FERIAS, em('2026-12-23T12:00:00Z')).ausencia?.de).toBe('2026-12-28');
  });
  it('das 10h50 às 13h10 é Ausente sozinho, só em dia de trabalho', () => {
    const tipo = (iso: string, d: S.DocStatusGravado = null) => S.statusDaPessoa(d, em(iso)).tipo;
    expect(tipo('2026-12-23T13:49:59Z')).toBe('disponivel');
    expect(S.statusDaPessoa(null, em('2026-12-23T13:50:00Z'))).toEqual({ tipo: 'ausente', rotulo: 'Ausente', quando: 'até 13h10', fora: false });
    expect(tipo('2026-12-23T16:09:59Z')).toBe('ausente');
    expect(tipo('2026-12-23T16:10:00Z')).toBe('disponivel');
    // 24/12 (até as 11h), Natal, sábado e domingo
    for (const dia of ['24', '25', '26', '27']) expect(tipo('2026-12-' + dia + 'T15:00:00Z')).toBe('disponivel');
    expect(S.deAgora(null, em('2026-12-23T15:00:00Z'), false)).toBeNull();
  });
  it('o que a pessoa clica manda no almoço', () => {
    const meioDia = em('2026-12-23T15:00:00Z');
    // voltou antes: Disponível até as 13h10, e no dia seguinte de trabalho o almoço entra de novo
    const voltou = S.disponivelDeNovo(null, meioDia);
    expect(S.statusDaPessoa(voltou, meioDia).tipo).toBe('disponivel');
    expect(S.noAlmoco(voltou, meioDia)).toBe(false);
    expect(S.statusDaPessoa(voltou, em('2026-12-28T15:00:00Z')).tipo).toBe('ausente');
    // ficou Ausente e voltou às 9h30: o almoço ainda entra; Ausente desde cedo: volta depois do almoço
    expect(S.noAlmoco(S.disponivelDeNovo(null, em('2026-12-23T12:30:00Z')), meioDia)).toBe(true);
    expect(S.statusDaPessoa(S.ficarAusente(null, em('2026-12-23T12:30:00Z')), meioDia).quando).toBe('até 13h10');
    expect(S.noAlmoco(S.ficarAusente(null, em('2026-12-23T18:00:00Z')), em('2026-12-23T18:00:00Z'))).toBe(false);
    expect(S.statusDaPessoa(FERIAS, em('2026-12-29T15:00:00Z')).tipo).toBe('ferias');
  });
  it('as férias que começam em até 3 dias', () => {
    const de = (iso: string, d: S.DocStatusGravado = FERIAS) => S.feriasChegando(d, em(iso))?.de;
    expect(de('2026-12-25T02:59:00Z')).toBeUndefined();   // ainda é dia 24: faltam 4
    expect(de('2026-12-25T03:00:00Z')).toBe('2026-12-28');
    expect(de('2026-12-27T15:00:00Z')).toBe('2026-12-28');
    expect(de('2026-12-28T15:00:00Z')).toBeUndefined();   // já está de férias
    expect(de('2026-12-27T15:00:00Z', { ausencia: { ...FERIAS.ausencia, tipo: 'folga' } })).toBeUndefined();
  });
  it('confere as datas e quem cobre', () => {
    const t = em('2026-12-23T12:00:00Z'), a = { tipo: 'ferias' as const, de: '2026-12-28', volta: '2027-01-05', cobre: 'b' };
    expect(S.erroDaAusencia(a, 'a', t)).toBe('');
    expect(S.erroDaAusencia({ ...a, volta: '' }, 'a', t)).toContain('volta');
    expect(S.erroDaAusencia({ ...a, volta: '2026-12-28' }, 'a', t)).toContain('depois');
    expect(S.erroDaAusencia({ ...a, de: '2026-12-01', volta: '2026-12-23' }, 'a', t)).toContain('passou');
    expect(S.erroDaAusencia(a, 'b', t)).toContain('outra pessoa');
  });
});
