import { describe, expect, it } from 'vitest';
import { conversaParaOClaude, foraDoHorario, quandoAEquipeVolta } from './whatsappAtendimento';
import { feriadosPertoPorExtenso } from './whatsappExpediente';
import { encerraSozinhoEm } from './whatsappProtocolo';
import { msDeExpediente } from './whatsappPrazoDoAceite';

const br = (s: string) => Date.parse(s + '-03:00');

describe('os feriados no WhatsApp (22/12/2026)', () => {
  it('no Natal a equipe não está, e o cliente lê o motivo', () => {
    expect(quandoAEquipeVolta(br('2026-12-25T10:00:00'))).toBe('na segunda-feira, a partir das 7h30');
    expect(foraDoHorario(br('2026-12-25T10:00:00'))).toBe('Hoje é feriado (Natal): a resposta vem por aqui mesmo na segunda-feira, a partir das 7h30.');
  });
  it('a véspera de Natal vai até as 11h, e a do Ano Novo até as 13h', () => {
    expect(foraDoHorario(br('2026-12-24T10:59:00'))).toBe('');
    expect(foraDoHorario(br('2026-12-24T11:00:00'))).toBe('Hoje o expediente é só até as 11h (Véspera de Natal): a resposta vem por aqui mesmo na segunda-feira, a partir das 7h30.');
    expect(foraDoHorario(br('2026-12-31T12:59:00'))).toBe('');
    expect(foraDoHorario(br('2026-12-31T13:00:00'))).toContain('só até as 13h (Véspera de Ano Novo)');
    expect(quandoAEquipeVolta(br('2026-12-24T06:00:00'))).toBe('hoje, a partir das 7h30');
  });
  it('o dia comum, o ponto facultativo e o feriado nacional de um ano sem decreto', () => {
    expect(foraDoHorario(br('2026-12-22T10:00:00'))).toBe('');
    expect(foraDoHorario(br('2026-12-22T19:00:00'))).toContain('Estamos fora do horário (seg. a qui.');
    expect(foraDoHorario(br('2026-10-30T10:00:00'))).toBe('');
    expect(foraDoHorario(br('2027-04-21T10:00:00'))).toBe('Hoje é feriado: a resposta vem por aqui mesmo amanhã, a partir das 7h30.');
  });
  it('o encerramento sozinho e o prazo de aceite pulam o feriado', () => {
    expect(encerraSozinhoEm(br('2026-12-23T10:00:00'))).toBe(br('2026-12-29T10:00:00'));   // 24, 28 e 29
    expect(encerraSozinhoEm(br('2026-12-25T10:00:00'))).toBe(br('2026-12-31T00:00:00'));   // conta da segunda 0h
    expect(msDeExpediente(br('2026-12-24T10:45:00'), br('2026-12-28T07:45:00'))).toBe(30 * 60000);
  });
  it('a IA sabe dos dias diferentes, mesmo com a semana cheia', () => {
    expect(feriadosPertoPorExtenso(Date.parse('2026-12-22T08:00:00Z'))).toBe(' Nos próximos dias: 24/12 só até as 11h; 25/12 é feriado, sem expediente.');
    expect(feriadosPertoPorExtenso(Date.parse('2026-12-10T08:00:00Z'))).toBe('');
    expect(conversaParaOClaude({ empresa: 'X', agora: br('2026-12-22T08:00:00'), documentos: [], historico: [], recebido: 'abre sexta?' })).toContain('25/12 é feriado, sem expediente');
  });
});
