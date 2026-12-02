import { describe, expect, it } from 'vitest';
import { arrumarHora, conferirDia, conferirSemana, dataIso, EXEMPLOS, faseDaData, horas, minutos, segundaDaSemana, type Horarios } from './jornadaDeTrabalho';

const FOLGA: Horarios = ['', '', '', ''];
const selos = (avisos: { selo: string }[]) => avisos.map(a => a.selo);

describe('horas e datas', () => {
  it('lê e escreve as horas', () => {
    expect(minutos('08:30')).toBe(510);
    expect(minutos('')).toBeNull();
    expect(minutos('25:00')).toBeNull();
    expect(horas(510)).toBe('8h30');
    expect(horas(-60)).toBe('-1h00');
  });
  it('arruma a hora digitada', () => {
    expect(arrumarHora('8')).toBe('08:00');
    expect(arrumarHora('830')).toBe('08:30');
    expect(arrumarHora('0800')).toBe('08:00');
    expect(arrumarHora('1730')).toBe('17:30');
    expect(arrumarHora('8:5')).toBe('08:05');
    expect(arrumarHora('17h30')).toBe('17:30');
    expect(arrumarHora('12:')).toBe('12:00');
    expect(arrumarHora('')).toBe('');
    expect(arrumarHora('2500')).toBeNull();
    expect(arrumarHora('8:75')).toBeNull();
    expect(arrumarHora('abc')).toBeNull();
  });
  it('acha a segunda-feira da semana', () => {
    expect(segundaDaSemana('2026-12-02')).toBe('2026-11-30');
    expect(segundaDaSemana('2026-12-06')).toBe('2026-11-30');
    expect(segundaDaSemana('2026-11-30')).toBe('2026-11-30');
  });
  it('recusa a data que não existe', () => {
    expect(dataIso('31/02/2026')).toBeNull();
    expect(dataIso('15/12/2026')).toBe('2026-12-15');
  });
});

describe('fases da EC 141', () => {
  it('troca de fase em 16/12/2026 e em 16/12/2027', () => {
    expect(faseDaData('2026-12-15')).toBe(44);
    expect(faseDaData('2026-12-16')).toBe(42);
    expect(faseDaData('2027-12-15')).toBe(42);
    expect(faseDaData('2027-12-16')).toBe(40);
  });
});

describe('o dia', () => {
  it('soma os dois períodos e o intervalo', () => {
    const d = conferirDia(['08:00', '12:00', '13:00', '17:00'], false);
    expect(d.total).toBe(480);
    expect(d.intervalo).toBe(60);
    expect(d.avisos).toEqual([]);
  });
  it('mais de 6h sem 1h de intervalo (art. 71)', () => {
    expect(selos(conferirDia(['08:00', '15:00', '', ''], false).avisos)).toContain('Sem intervalo');
    expect(selos(conferirDia(['08:00', '12:00', '12:30', '17:00'], false).avisos)).toContain('Intervalo curto');
  });
  it('de 4h a 6h pede 15 minutos', () => {
    expect(selos(conferirDia(['08:00', '13:00', '', ''], false).avisos)).toEqual(['Sem pausa']);
    expect(conferirDia(['08:00', '12:00', '', ''], false).avisos).toEqual([]);
  });
  it('intervalo de mais de 2h só com acordo', () => {
    const d = conferirDia(['08:00', '11:00', '14:00', '18:00'], false);
    expect(d.avisos.find(a => a.selo === 'Intervalo longo')?.tom).toBe('warn');
    expect(conferirDia(['08:00', '11:00', '14:00', '18:00'], true).avisos.find(a => a.selo === 'Intervalo longo')?.tom).toBe('info');
  });
  it('hora extra acima de 8h e o teto de 10h (art. 59)', () => {
    expect(selos(conferirDia(['08:00', '12:00', '13:00', '18:00'], false).avisos)).toEqual(['Hora extra']);
    expect(selos(conferirDia(['07:00', '12:00', '13:00', '19:00'], false).avisos)).toEqual(['Passa de 10h']);
  });
  it('o plantão de 12h só vale com acordo (art. 59-A)', () => {
    expect(selos(conferirDia(['07:00', '12:00', '13:00', '19:00'], true).avisos)).toEqual(['Plantão 12h']);
  });
  it('vira a meia-noite', () => {
    const d = conferirDia(['22:00', '02:00', '03:00', '06:00'], false);
    expect(d.total).toBe(420);
    expect(d.fim).toBe(22 * 60 + 8 * 60);
  });
  it('avisa o período incompleto', () => {
    const d = conferirDia(['08:00', '', '', ''], false);
    expect(d.total).toBe(0);
    expect(selos(d.avisos)).toEqual(['Incompleto']);
  });
});

describe('a semana', () => {
  it('6x1 de 44h cabe em 44h e passa em 42h', () => {
    const ex = EXEMPLOS.find(e => e.id === '6x1-44')!;
    const s = conferirSemana(ex.dias, 44, false);
    expect(s.total).toBe(44 * 60);
    expect(s.descansos).toBe(1);
    expect(selos(s.avisos)).toEqual(['Dentro da regra']);
    const em42 = conferirSemana(ex.dias, 42, false);
    expect(selos(em42.avisos)).toEqual(['Acima de 42h', 'Falta descanso']);
    expect(em42.porFase.map(f => f.saldo)).toEqual([0, -120, -240]);
  });
  it('5x2 de 40h cabe em todas as fases', () => {
    const ex = EXEMPLOS.find(e => e.id === '5x2-40')!;
    const s = conferirSemana(ex.dias, 40, false);
    expect(selos(s.avisos)).toEqual(['Dentro da regra']);
    expect(s.porFase.every(f => f.saldo >= 0 && f.descansosOk)).toBe(true);
  });
  it('5x2 de 42h com acordo cabe na transição', () => {
    const ex = EXEMPLOS.find(e => e.id === '5x2-42')!;
    const s = conferirSemana(ex.dias, 42, ex.acordo);
    expect(s.total).toBe(42 * 60);
    expect(selos(s.avisos)).toEqual(['Dentro da regra']);
  });
  it('menos de 11h entre um dia e o outro (art. 66)', () => {
    const s = conferirSemana([['14:00', '18:00', '19:00', '23:00'], ['06:00', '10:00', '11:00', '15:00'], FOLGA, FOLGA, FOLGA, FOLGA, FOLGA], 44, false);
    expect(selos(s.dias[1].avisos)).toContain('Descanso curto');
  });
  it('trabalho no dia seguinte ao plantão de 12h', () => {
    const plantao: Horarios = ['07:00', '12:00', '13:00', '19:00'];
    const s = conferirSemana([plantao, plantao, FOLGA, FOLGA, FOLGA, FOLGA, FOLGA], 44, true);
    expect(selos(s.dias[1].avisos)).toContain('Sem as 36h');
  });
  it('a 12x36 com acordo e o domingo trabalhado', () => {
    const ex = EXEMPLOS.find(e => e.id === '12x36')!;
    const s = conferirSemana(ex.dias, 44, true);
    expect(s.total).toBe(44 * 60);
    expect(selos(s.dias[6].avisos)).toContain('Domingo');
    expect(s.dias.flatMap(d => d.avisos).some(a => a.tom === 'bad')).toBe(false);
  });
  it('sem nenhum descanso', () => {
    const dia: Horarios = ['08:00', '12:00', '13:00', '15:00'];
    const s = conferirSemana(Array.from({ length: 7 }, () => dia), 44, false);
    expect(selos(s.avisos)).toContain('Sem descanso');
  });
  it('semana vazia não dá aviso', () => {
    expect(conferirSemana(Array.from({ length: 7 }, () => FOLGA), 42, false).avisos).toEqual([]);
  });
});
