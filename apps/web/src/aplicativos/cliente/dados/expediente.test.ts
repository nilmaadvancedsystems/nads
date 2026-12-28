import { describe, expect, it } from 'vitest';
import { situacaoDoEscritorio } from './expediente';

const em = (quando: string) => { const s = situacaoDoEscritorio(new Date(quando + ':00-03:00')); return s.titulo + ', ' + s.depois; };

describe('o horário do escritório', () => {
  it('no dia comum: aberto, almoço, antes de abrir e depois de fechar', () => {
    expect(em('2026-12-28T10:59')).toBe('Aberto agora, fecha às 11h');
    expect(em('2026-12-28T11:00')).toBe('Fechado agora, abre às 13h');
    expect(em('2026-12-28T17:59')).toBe('Aberto agora, fecha às 18h');
    expect(em('2026-12-28T07:29')).toBe('Fechado agora, abre às 7h30');
    expect(em('2026-12-28T22:30')).toBe('Fechado agora, abre amanhã às 7h30');
  });
  it('a sexta é igual aos outros dias e o fim de semana abre na segunda', () => {
    expect(em('2026-12-18T17:30')).toBe('Aberto agora, fecha às 18h');
    expect(em('2026-12-18T18:00')).toBe('Fechado agora, abre segunda às 7h30');
    expect(em('2026-12-20T10:00')).toBe('Fechado agora, abre amanhã às 7h30');
  });
  it('a véspera de Natal fecha às 11h e o feriado não abre', () => {
    expect(em('2026-12-24T10:00')).toBe('Aberto agora, fecha às 11h');
    expect(em('2026-12-24T14:00')).toBe('Fechado agora, abre segunda às 7h30');
    expect(em('2026-12-25T10:00')).toBe('Fechado agora, abre segunda às 7h30');
  });
});
