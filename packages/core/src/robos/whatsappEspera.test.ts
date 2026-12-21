import { describe, expect, it } from 'vitest';
import { esperaDe, semAceite } from './whatsappEspera';

const agora = Date.parse('2026-12-19T15:00:00Z');
const antes = (min: number) => new Date(agora - min * 60000).toISOString();

describe('a espera do cliente na lista (19/12/2026)', () => {
  it('conta os minutos desde a mensagem do cliente', () => {
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(25) }, agora)).toEqual({ minutos: 25, texto: 'há 25 min' });
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(0.2) }, agora)?.texto).toBe('agora');
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(125) }, agora)?.texto).toBe('há 2 h');
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(1500) }, agora)?.texto).toBe('desde ontem');
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(3 * 1440) }, agora)?.texto).toBe('há 3 dias');
  });
  it('de 24 h para cima conta o dia de Brasília, não os minutos (19/12/2026)', () => {
    // quarta 23h (Brasília) vista na sexta 0h30: 25,5 h, mas foi anteontem
    const sexta = Date.parse('2026-12-18T03:30:00Z');
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: '2026-12-17T02:00:00Z' }, sexta)?.texto).toBe('há 2 dias');
    // quinta 1h vista na sexta 23h: 46 h, foi ontem
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: '2026-12-18T04:00:00Z' }, Date.parse('2026-12-20T02:00:00Z'))?.texto).toBe('desde ontem');
  });
  it('sem espera quando a última é nossa, de grupo ou sem data', () => {
    expect(esperaDe({ ultimaDe: 'equipe', ultimaEm: antes(5) }, agora)).toBeNull();
    expect(esperaDe({ ultimaDe: 'robo', ultimaEm: antes(5) }, agora)).toBeNull();
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(5), grupo: true }, agora)).toBeNull();
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: '' }, agora)).toBeNull();
  });
  it('relógio adiantado não dá minutos negativos', () => {
    expect(esperaDe({ ultimaDe: 'cliente', ultimaEm: antes(-10) }, agora)?.minutos).toBe(0);
  });
  it('sem aceite: aberto e ninguém aceitou', () => {
    expect(semAceite({ status: 'aberto' })).toBe(true);
    expect(semAceite({ status: 'aberto', aceitoPor: { uid: 'a', nome: 'A', em: '' } })).toBe(false);
    expect(semAceite({ status: 'encerrado' })).toBe(false);
    expect(semAceite(null)).toBe(false);
  });
});
