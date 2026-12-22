// @vitest-environment jsdom
// O aviso na tela e no computador das cobranças, dos documentos e das reuniões (22/12/2026).
import { tarefas } from '@nads/core';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eventosDasReunioes, eventosDasTarefas, useAvisarUmaVez, type EventoDoAviso } from './useAvisosDaEquipe';

const { aviso, notificar, abrirTarefa, abrirCentral } = vi.hoisted(() => ({ aviso: vi.fn(), notificar: vi.fn(), abrirTarefa: vi.fn(), abrirCentral: vi.fn() }));
vi.mock('../dados/repo', () => ({ useReunioes: () => ({}), useTarefasDelegadas: () => ({}) }));
vi.mock('../telas/inicio/useReunioesDoInicio', () => ({ useNivelDoInicio: () => null }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso }) }));
vi.mock('./mesa/alertaDaMesa', () => ({ notificar }));
vi.mock('./mesa/estadoDoPopup', () => ({ abrirTarefaDaNotificacao: abrirTarefa, abrirCentralDeNotificacoes: abrirCentral }));

const d = tarefas.delegadas, r = tarefas.reunioes;
const VITOR = { uid: 'v', nome: 'Vitor' }, CLARA = { uid: 'c', nome: 'Clara' };
const AGORA = new Date('2026-12-22T15:00:00.000Z');
const tarefa = (o: Partial<tarefas.delegadas.TarefaDelegada> = {}): tarefas.delegadas.TarefaDelegada => ({
  id: 't1', numero: 1, titulo: 'Conferir', descricao: '', cliente: null, clientes: [], prioridade: 'normal', prazo: '', prazoHora: '', status: 'pendente',
  criadaPor: VITOR, responsavel: CLARA, criadaEm: '2026-12-01T10:00:00.000Z', concluidaEm: '', atualizadaEm: '', pareceres: [], historico: [], anexos: [], ...o,
});

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
afterEach(cleanup);

describe('os eventos', () => {
  const cobranca = d.notaDaCobranca('', 'Vitor', '2026-12-22T12:00:00.000Z');
  it('a cobrança avisa quem faz, e não quem cobrou; respondida, avisa quem cobrou', () => {
    const t = tarefa({ pareceres: [cobranca] });
    expect(eventosDasTarefas([t], 'c', AGORA).map(e => e.titulo)).toEqual(['Vitor cobrou uma atualização']);
    expect(eventosDasTarefas([t], 'v', AGORA)).toEqual([]);
    const r2 = tarefa({ pareceres: [cobranca, d.notaDoAdiamento(5, 'Já volto', 'Clara', '2026-12-22T12:05:00.000Z'), d.notaDaResposta('Pronto', 'Clara', '2026-12-22T12:10:00.000Z')] });
    expect(eventosDasTarefas([r2], 'v', AGORA).map(e => e.titulo)).toEqual(['Clara respondeu à sua cobrança', 'Clara pediu mais 5 minutos']);
    expect(eventosDasTarefas([r2], 'c', AGORA)).toEqual([]);
  });
  it('os documentos: o envio avisa quem pediu; a contestação, quem manda', () => {
    const docs = (entrega: 'enviada' | 'contestada', texto: string) => tarefa({ tipo: 'documentos', entrega, historico: [{ por: '', em: '2026-12-22T11:00:00.000Z', texto }] });
    const enviada = docs('enviada', 'Enviou os documentos para conferir'), contestada = docs('contestada', 'Contestou os documentos');
    expect([eventosDasTarefas([enviada], 'v', AGORA).length, eventosDasTarefas([enviada], 'c', AGORA).length]).toEqual([1, 0]);
    expect([eventosDasTarefas([contestada], 'v', AGORA).length, eventosDasTarefas([contestada], 'c', AGORA).length]).toEqual([0, 1]);
  });
  it('a reunião diz quem mudou e o que fez', () => {
    const x = r.nova({ titulo: 'Fechamento', pauta: 'x', quando: '2026-12-28T09:00', link: '', participantes: [CLARA], comDiretor: false, tipo: 'equipe', duracao: 60 }, { id: 'r1', por: VITOR, em: '2026-12-22T12:00:00.000Z', direta: true });
    expect(eventosDasReunioes([x], CLARA, AGORA)[0].titulo).toBe('Vitor marcou uma reunião');
    expect(eventosDasReunioes([r.cancelar(x, 'Vitor', '2026-12-22T13:00:00.000Z')], CLARA, AGORA)[0].titulo).toBe('Vitor cancelou a reunião');
    const pedida = r.nova({ titulo: 'Fechamento', pauta: 'x', quando: '2026-12-28T09:00', link: '', participantes: [], comDiretor: false, tipo: 'equipe', duracao: 60 }, { id: 'r2', por: VITOR, em: '2026-12-22T12:00:00.000Z', direta: false });
    expect(eventosDasReunioes([pedida], CLARA, AGORA)).toEqual([]);
    expect(eventosDasReunioes([pedida], CLARA, AGORA, true)[0]).toMatchObject({ titulo: 'Vitor pediu uma reunião', texto: expect.stringContaining('Espera a sua decisão') });
  });
});

describe('avisar uma vez', () => {
  const ev = (id: string, tarefaId?: string): EventoDoAviso => ({ id, icone: 'sino', titulo: 'T' + id, texto: 'x', tarefa: tarefaId });
  const montar = (inicial: EventoDoAviso[], carregado = true) =>
    renderHook(({ l, c }: { l: EventoDoAviso[]; c: boolean }) => useAvisarUmaVez('teste', 'c', c, l, 'avisos'), { initialProps: { l: inicial, c: carregado } });
  it('na primeira vez as que existem ficam vistas; a nova avisa uma vez, na tela e no computador, e o clique abre a tarefa', () => {
    const { rerender, unmount } = montar([], false);
    expect(localStorage.length).toBe(0);
    rerender({ l: [ev('1')], c: true });
    expect(aviso).not.toHaveBeenCalled();
    rerender({ l: [ev('1'), ev('2', 't2')], c: true });
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(notificar).toHaveBeenCalledTimes(1);
    notificar.mock.calls[0][3]();
    expect(abrirTarefa).toHaveBeenCalledWith('t2');
    unmount();
    montar([ev('1'), ev('2', 't2')]);
    expect(aviso).toHaveBeenCalledTimes(1);
  });
  it('várias de uma vez saem num aviso só', () => {
    const { rerender } = montar([]);
    rerender({ l: [ev('1'), ev('2')], c: true });
    expect(aviso.mock.calls.map(c => c[0].titulo)).toEqual(['2 avisos']);
    notificar.mock.calls[0][3]();
    expect(abrirCentral).toHaveBeenCalled();
  });
});
