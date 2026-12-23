import { describe, expect, it } from 'vitest';
import * as S from './regras/status';

const em = (iso: string) => Date.parse(iso);
const FERIAS = { ausencia: { tipo: 'ferias', de: '2026-12-28', volta: '2027-01-05', cobre: 'b' } };

describe('o status da equipe', () => {
  it('sem documento, ou com ele estragado, está disponível', () => {
    for (const d of [null, undefined, {}, { agora: 'x', ausencia: { tipo: 'sumiu', de: '2026-12-01' } }, { ausencia: { tipo: 'ferias', de: '2026-02-30' } }])
      expect(S.statusDaPessoa(d, em('2026-12-28T15:00:00Z')).tipo).toBe('disponivel');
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
