import { describe, expect, it } from 'vitest';
import { cadastroDeExemplo, horaDeBrasilia, podeBaterPeloNads, juntarBatidasDoNads, mesVazio, montarFolha, novoHorario, proximaBatida, type MesDoPonto } from '.';

describe('o ponto batido no nads', () => {
  it('a hora do servidor vira a hora de Brasília', () => {
    expect(horaDeBrasilia('2026-03-02T11:05:30.000Z')).toEqual({ data: '2026-03-02', minuto: 8 * 60 + 5 });
    // 01:30 em UTC ainda é a noite do dia anterior em Brasília
    expect(horaDeBrasilia('2026-03-03T01:30:00.000Z')).toEqual({ data: '2026-03-02', minuto: 22 * 60 + 30 });
  });

  it('entra na folha junto do relógio, sem repetir a mesma batida', () => {
    const meses: Record<string, MesDoPonto> = { '2026-03': { batidas: { 1: { '2026-03-02': [420] } }, ajustes: {} } };
    const c = cadastroDeExemplo('2026-03-31');
    const r = juntarBatidasDoNads(meses, c, [
      { funcionario: '1', em: '2026-03-02T10:00:00.000Z' }, // 07:00, já veio do relógio
      { funcionario: '1', em: '2026-03-02T14:00:00.000Z' }, // 11:00
      { funcionario: '2', em: '2026-03-02T11:00:00.000Z' }, // 08:00
    ]);
    expect(r['2026-03']?.batidas).toEqual({ 1: { '2026-03-02': [420, 660] }, 2: { '2026-03-02': [480] } });
    expect(meses['2026-03']?.batidas[2]).toBeUndefined();
  });

  it('sem batida do nads, os meses voltam como estavam', () => {
    const meses = { '2026-03': mesVazio() };
    expect(juntarBatidasDoNads(meses, cadastroDeExemplo(''), [])).toEqual(meses);
  });

  it('meio período: entrada e saída fecham o dia de 4 horas', () => {
    const c = cadastroDeExemplo('2026-03-31');
    c.horarios.push(novoHorario('9', 'Meio período', [480, 720]));
    c.escalas[0]!.semana = c.escalas[0]!.semana.map(d => (d.tipo === 'folga' ? d : { tipo: 'horario', horario: '9' }));
    const meses = juntarBatidasDoNads({}, c, [{ funcionario: '1', em: '2026-03-02T11:02:00.000Z' }, { funcionario: '1', em: '2026-03-02T15:01:00.000Z' }]);
    const folha = montarFolha({ cadastro: c, funcionario: c.funcionarios[0]!, inicio: '2026-03-02', fim: '2026-03-02', mes: m => meses[m], banco: [] });
    expect(folha.dias[0]).toMatchObject({ trabalhadas: 240, descontos: 0, extras: 0, incompleto: false });
  });

  it('só o Felipe e o Gustavo.S batem pelo nads; nem o outro Gustavo', () => {
    expect(['Felipe Souza', 'felipe.souza', 'Gustavo.S', 'gustavo.s'].every(podeBaterPeloNads)).toBe(true);
    expect(['Gustavo', 'Felipe', 'Nilma', 'Clara', '', null].some(podeBaterPeloNads)).toBe(false);
  });

  it('a próxima batida', () => {
    expect([0, 1, 2, 3].map(proximaBatida)).toEqual(['entrada', 'saida', 'entrada', 'saida']);
  });
});
