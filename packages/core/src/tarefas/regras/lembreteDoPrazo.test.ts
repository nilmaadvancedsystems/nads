// o lembrete do prazo (10/12/2026): a hora em que toca e quem vê nas Notificações
import { describe, expect, it } from 'vitest';
import { horaDoLembrete, lembretesQueTocaram, lerTarefa, proximoLembrete, type TarefaDelegada } from './delegadas';

const eu = { uid: 'eu', nome: 'Eu' }, outro = { uid: 'o', nome: 'Outro' };
const t = (x: Partial<TarefaDelegada>): TarefaDelegada => ({
  id: 'a', numero: 1, titulo: 'T', descricao: '', cliente: null, clientes: [], prioridade: 'normal', prazo: '2026-12-11', prazoHora: '10:00',
  status: 'pendente', criadaPor: outro, responsavel: eu, criadaEm: '', concluidaEm: '', atualizadaEm: '', pareceres: [], historico: [], anexos: [], ...x,
});

describe('lembrete do prazo', () => {
  it('toca os minutos antes do prazo, e o prazo sem hora conta às 18:00', () => {
    expect(horaDoLembrete(t({ lembreteMin: 60 }))).toBe('2026-12-11T09:00');
    expect(horaDoLembrete(t({ lembreteMin: 1440 }))).toBe('2026-12-10T10:00');
    expect(horaDoLembrete(t({ prazoHora: '', lembreteMin: 30 }))).toBe('2026-12-11T17:30');
    expect(horaDoLembrete(t({}))).toBe('');
  });
  it('aparece para quem faz, depois da hora, até concluir', () => {
    const a = t({ lembreteMin: 60 });
    expect(lembretesQueTocaram([a], 'eu', '2026-12-11T08:59')).toHaveLength(0);
    expect(lembretesQueTocaram([a], 'eu', '2026-12-11T09:00')).toHaveLength(1);
    expect(lembretesQueTocaram([a], 'o', '2026-12-11T09:30')).toHaveLength(0);
    expect(lembretesQueTocaram([t({ lembreteMin: 60, status: 'concluida' })], 'eu', '2026-12-11T09:30')).toHaveLength(0);
  });
  it('o que vem do banco traz o lembrete, e ele toca', () => {
    const { id, ...doc } = t({ lembreteMin: 60 });
    const lida = lerTarefa(id, doc as unknown as Record<string, unknown>);
    expect(lida.lembreteMin).toBe(60);
    expect(lembretesQueTocaram([lida], 'eu', '2026-12-11T09:00')).toHaveLength(1);
  });
  it('o valor torto não vira lembrete', () => {
    const { id, ...doc } = t({});
    for (const lembreteMin of [0, -5, 1.5, NaN, Infinity, 1e300, 43201, '30', 'x', null, {}]) {
      expect(lerTarefa(id, { ...doc, lembreteMin } as unknown as Record<string, unknown>)).not.toHaveProperty('lembreteMin');
      expect(horaDoLembrete(t({ lembreteMin: lembreteMin as number }))).toBe('');
    }
    expect(horaDoLembrete(t({ prazo: 'x', lembreteMin: 60 }))).toBe('');
    expect(proximoLembrete([t({ prazo: 'x', lembreteMin: 60 })], 'eu', '2026-12-11T09:00')).toBe('');
  });
});
