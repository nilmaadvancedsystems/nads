import { describe, expect, it } from 'vitest';
import { conferirMes, feriadosNacionais, montarDia, nomeDoMes, pascoa, semanasDoMes } from './mes';
import { EXEMPLOS, type Horarios } from './jornadaDeTrabalho';

const SEIS_POR_UM = EXEMPLOS[0].dias;
const CINCO_POR_DOIS = EXEMPLOS.find(e => e.id === '5x2-40')!.dias;
const DIA: Horarios = ['08:00', '12:00', '13:00', '17:00'];

describe('feriados nacionais', () => {
  it('a Páscoa e a Paixão de Cristo', () => {
    expect(pascoa(2026)).toBe('2026-04-05');
    expect(pascoa(2027)).toBe('2027-03-28');
    expect(feriadosNacionais(2026)['2026-04-03']).toBe('Paixão de Cristo');
  });
  it('a Consciência Negra desde 2024', () => {
    expect(feriadosNacionais(2026)['2026-11-20']).toBe('Consciência Negra');
    expect(Object.keys(feriadosNacionais(2026))).toHaveLength(10);
  });
});

describe('as semanas do mês', () => {
  it('dezembro de 2026: de 30/11 a 03/01, 5 semanas', () => {
    const s = semanasDoMes('2026-12');
    expect(s).toHaveLength(5);
    expect(s[0][0]).toBe('2026-11-30');
    expect(s[4][6]).toBe('2027-01-03');
  });
  it('fevereiro de 2027 começa numa segunda', () => {
    expect(semanasDoMes('2027-02')[0][0]).toBe('2027-02-01');
    expect(semanasDoMes('2027-02')).toHaveLength(4);
  });
  it('o dia segue a semana padrão; o feriado vem em branco; o mudado vale', () => {
    expect(montarDia('2026-12-02', '2026-12', SEIS_POR_UM, {}).h).toEqual(DIA);
    const natal = montarDia('2026-12-25', '2026-12', SEIS_POR_UM, {});
    expect(natal).toMatchObject({ t: 'feriado', feriado: 'Natal', h: ['', '', '', ''] });
    const mudado = montarDia('2026-12-02', '2026-12', SEIS_POR_UM, { '2026-12-02': { h: ['', '', '', ''], t: 'ferias' } });
    expect(mudado).toMatchObject({ t: 'ferias', mudado: true });
  });
});

describe('o mês conferido', () => {
  it('a 6x1 em dezembro na regra de 44h: dentro, com os feriados tirando do limite', () => {
    const m = conferirMes('2026-12', SEIS_POR_UM, {}, 44, false, 2200);
    expect(m.semanas.filter(s => s.contaNoMes)).toHaveLength(5);
    expect(m.extrasNoMes).toBe(0);
    expect(m.avisos.map(a => a.selo)).toEqual(['Mês dentro da regra']);
  });
  it('a 6x1 na regra de 40h: semanas acima e folgas faltando', () => {
    const m = conferirMes('2027-02', SEIS_POR_UM, {}, 40, false, 2000);
    expect(m.extrasNoMes).toBe(4 * 4 * 60);
    expect(m.custoNoMes).toBeCloseTo(16 * 15, 5);
    expect(m.avisos.map(a => a.selo)).toEqual(['Folgas no mês', 'Semanas acima']);
  });
  it('7 dias seguidos sem folga', () => {
    const m = conferirMes('2027-02', CINCO_POR_DOIS, { '2027-02-06': { h: DIA, t: 'normal' }, '2027-02-07': { h: DIA, t: 'normal' } }, 40, false, 0);
    expect(m.maiorSequencia).toBe(12);
    expect(m.avisos.map(a => a.selo)).toContain('Muitos dias seguidos');
  });
  it('3 domingos seguidos de trabalho', () => {
    const comDomingo = [...CINCO_POR_DOIS.slice(0, 5), ['', '', '', ''], DIA] as Horarios[];
    const m = conferirMes('2027-02', comDomingo, {}, 40, false, 0);
    expect(m.domingosSeguidos).toBe(4);
    expect(m.avisos.map(a => a.selo)).toContain('Domingos seguidos');
  });
  it('o nome do mês', () => {
    expect(nomeDoMes('2026-12')).toBe('dezembro de 2026');
  });
});
