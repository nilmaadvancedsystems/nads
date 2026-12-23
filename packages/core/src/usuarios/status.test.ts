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
  it('a reunião vence sozinha, e as férias mandam nela', () => {
    const agora = { tipo: 'reuniao', ate: '2026-12-23T17:20:00Z' };
    expect(S.statusDaPessoa({ agora }, em('2026-12-23T17:00:00Z'))).toEqual({ tipo: 'reuniao', rotulo: 'Em reunião', quando: 'até 14h20', fora: false });
    expect(S.statusDaPessoa({ agora }, em('2026-12-23T17:20:00Z')).tipo).toBe('disponivel');
    expect(S.statusDaPessoa({ ...FERIAS, agora: { ...agora, ate: '2027-01-01T00:00:00Z' } }, em('2026-12-29T12:00:00Z')).tipo).toBe('ferias');
  });
  it('voltar a disponível tira o que vale hoje e deixa as férias marcadas para depois', () => {
    expect(S.disponivelDeNovo(FERIAS, em('2026-12-29T12:00:00Z'))).toEqual({ agora: null, ausencia: null });
    expect(S.disponivelDeNovo(FERIAS, em('2026-12-23T12:00:00Z')).ausencia?.de).toBe('2026-12-28');
  });
  it('das 11h às 13h é Almoço sozinho, só em dia de trabalho', () => {
    const tipo = (iso: string, d: S.DocStatusGravado = null) => S.statusDaPessoa(d, em(iso)).tipo;
    expect(tipo('2026-12-23T13:59:00Z')).toBe('disponivel');
    expect(S.statusDaPessoa(null, em('2026-12-23T14:00:00Z'))).toEqual({ tipo: 'almoco', rotulo: 'Almoço', quando: 'até 13h', fora: false });
    expect(tipo('2026-12-23T15:59:00Z')).toBe('almoco');
    expect(tipo('2026-12-23T16:00:00Z')).toBe('disponivel');
    // 24/12 (até as 11h), Natal, sábado e domingo
    for (const dia of ['24', '25', '26', '27']) expect(tipo('2026-12-' + dia + 'T15:00:00Z')).toBe('disponivel');
    expect(S.deAgora(null, em('2026-12-23T15:00:00Z'), false)).toBeNull();
  });
  it('o que a pessoa marca manda no almoço automático', () => {
    const meioDia = em('2026-12-23T15:00:00Z'), tipo = (d: S.DocStatusGravado, t = meioDia) => S.statusDaPessoa(d, t).tipo;
    expect(tipo({ agora: { tipo: 'reuniao', ate: '2026-12-23T15:30:00Z' } })).toBe('reuniao');
    // voltou antes: Disponível até as 13h, e no dia seguinte de trabalho o almoço entra de novo
    const voltou = S.disponivelDeNovo(null, meioDia);
    expect(tipo(voltou)).toBe('disponivel');
    expect(tipo(voltou, em('2026-12-28T15:00:00Z'))).toBe('almoco');
    // almoçou das 11h às 11h40 e já voltou
    expect(tipo({ agora: { tipo: 'almoco', ate: '2026-12-23T14:40:00Z' } })).toBe('disponivel');
    expect(tipo({ ...FERIAS }, em('2026-12-29T15:00:00Z'))).toBe('ferias');
  });
  it('confere as datas e quem cobre', () => {
    const t = em('2026-12-23T12:00:00Z'), a = { tipo: 'ferias' as const, de: '2026-12-28', volta: '2027-01-05', cobre: 'b' };
    expect(S.erroDaAusencia(a, 'a', t)).toBe('');
    expect(S.erroDaAusencia({ ...a, volta: '' }, 'a', t)).toContain('volta');
    expect(S.erroDaAusencia({ ...a, tipo: 'afastado', volta: '' }, 'a', t)).toBe('');
    expect(S.erroDaAusencia({ ...a, volta: '2026-12-28' }, 'a', t)).toContain('depois');
    expect(S.erroDaAusencia({ ...a, de: '2026-12-01', volta: '2026-12-23' }, 'a', t)).toContain('passou');
    expect(S.erroDaAusencia(a, 'b', t)).toContain('outra pessoa');
  });
});
