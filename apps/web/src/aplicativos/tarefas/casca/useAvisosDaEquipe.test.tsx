// @vitest-environment jsdom
// O aviso na tela e no computador das cobranças, dos documentos e das reuniões (22/12/2026).
import { tarefas } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRelogioDosLembretes, useToqueDoLembrete } from './relogioDosLembretes';
import { ESPERA_DA_ATUALIZACAO, eventosDasAtualizacoes, eventosDasReunioes, eventosDasTarefas, eventosDosLembretes, MAIOR_ESPERA_DA_ATUALIZACAO, useAvisarAtualizacoes, useAvisarUmaVez, useAvisoDasReunioes, useAvisoDasTarefas, useAvisoDosLembretesEAtualizacoes, type EventoDoAviso } from './useAvisosDaEquipe';

const { banco, novidade, aviso, notificar, abrirTarefa, abrirCentral } = vi.hoisted(() => ({ banco: { lista: { carregadas: true, tarefas: [] as unknown[], erro: undefined as string | undefined }, reunioes: { carregadas: true, reunioes: [] as unknown[], erro: undefined as string | undefined } }, novidade: vi.fn(() => true), aviso: vi.fn(), notificar: vi.fn(), abrirTarefa: vi.fn(), abrirCentral: vi.fn() }));
vi.mock('../dados/repo', () => ({ useReunioes: () => ({ lista: () => banco.reunioes }), useTarefasDelegadas: () => ({ eu: () => ({ uid: 'v', nome: 'Vitor' }), lista: () => banco.lista }) }));
vi.mock('../../../comum/novidades', () => ({ useNovidade: novidade }));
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

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); novidade.mockReturnValue(true); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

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

describe('o lembrete do prazo', () => {
  const comLembrete = tarefa({ criadaPor: CLARA, prazo: '2026-12-22', prazoHora: '15:00', lembreteMin: 30 });
  it('avisa quem faz, com o prazo; mudou o prazo, é outro; o de semanas atrás não avisa', () => {
    expect(eventosDosLembretes([comLembrete], 'c', new Date(2026, 11, 22, 14, 29))).toEqual([]);
    const [e] = eventosDosLembretes([comLembrete], 'c', new Date(2026, 11, 22, 14, 30));
    expect(e).toMatchObject({ id: 't1|lembrete|2026-12-22T14:30', titulo: 'Prazo chegando', tarefa: 't1' });
    expect(eventosDosLembretes([comLembrete], 'v', new Date(2026, 11, 22, 14, 30))).toEqual([]);
    expect(eventosDosLembretes([comLembrete], 'c', new Date(2026, 11, 22, 16, 0))[0].titulo).toBe('Prazo vencido');
    expect(eventosDosLembretes([comLembrete], 'c', new Date(2027, 0, 10, 9, 0))).toEqual([]);
  });
  it('o relógio redesenha sozinho quando o lembrete toca, passa para o próximo e, sem mais nenhum, para', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 22, 14, 20));
    const lista = [comLembrete, { ...comLembrete, id: 't2', prazoHora: '15:10' }];
    const sino = renderHook(() => useToqueDoLembrete());
    const antes = sino.result.current;
    renderHook(() => useRelogioDosLembretes(lista, 'c'));
    act(() => { vi.advanceTimersByTime(9 * 60_000); });
    expect(sino.result.current).toBe(antes);
    act(() => { vi.advanceTimersByTime(2 * 60_000); });
    expect(sino.result.current).toBe(antes + 1);
    act(() => { vi.advanceTimersByTime(10 * 60_000); });
    expect(sino.result.current).toBe(antes + 2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('as atualizações da tarefa', () => {
  const nota = (s: number, texto: string, por = 'Clara') => ({ por, em: new Date(AGORA.getTime() + s * 1000).toISOString(), texto });
  const novidades = (historico: ReturnType<typeof nota>[], id = 't1') => d.novidadesDasTarefas([tarefa({ id, historico })], 'v', 'Vitor', AGORA.toISOString());

  it('diz o que foi feito; várias da mesma tarefa viram uma', () => {
    expect(eventosDasAtualizacoes(novidades([nota(0, 'Iniciou a tarefa')]))[0].titulo).toBe('Clara iniciou "Conferir"');
    const juntas = eventosDasAtualizacoes(novidades([nota(0, 'Anexou o arquivo a.pdf'), nota(5, 'Mudou o status de Em andamento para Concluída')]));
    expect(juntas).toHaveLength(1);
    expect(juntas[0]).toMatchObject({ titulo: 'Clara concluiu "Conferir"', texto: 'Anexou o arquivo a.pdf' });
    expect(eventosDasAtualizacoes(novidades([nota(0, 'Iniciou a tarefa'), nota(5, 'Escreveu um parecer', 'Felipe')]))[0].titulo).toBe('2 atualizações em "Conferir"');
  });

  it('espera a sequência acabar e sai um aviso só, uma vez; a notificação some sozinha', () => {
    vi.useFakeTimers();
    const montar = (l: ReturnType<typeof novidades>) => renderHook(({ n }) => useAvisarAtualizacoes('v', true, n), { initialProps: { n: l } });
    const velha = nota(-60, 'Pausou a tarefa');
    const { rerender, unmount } = montar(novidades([velha]));
    act(() => { vi.advanceTimersByTime(MAIOR_ESPERA_DA_ATUALIZACAO); });
    expect(aviso).not.toHaveBeenCalled();
    const passos = [velha];
    for (let i = 0; i < 3; i++) {
      passos.push(nota(i * 10, 'Anexou o arquivo ' + i + '.pdf'));
      rerender({ n: novidades([...passos]) });
      act(() => { vi.advanceTimersByTime(10_000); });
    }
    expect(aviso).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(ESPERA_DA_ATUALIZACAO); });
    expect(aviso.mock.calls.map(c => c[0].titulo)).toEqual(['Clara anexou 3 arquivos em "Conferir"']);
    expect(notificar.mock.calls[0][4]).toBe(false);
    unmount();
    montar(novidades([...passos]));
    act(() => { vi.advanceTimersByTime(MAIOR_ESPERA_DA_ATUALIZACAO); });
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it('quem não para de mexer não segura o aviso para sempre', () => {
    vi.useFakeTimers();
    const { rerender } = renderHook(({ n }) => useAvisarAtualizacoes('v', true, n), { initialProps: { n: novidades([]) } });
    const passos: ReturnType<typeof nota>[] = [];
    for (let i = 0; i < 7; i++) {
      passos.push(nota(i * 20, 'Anexou o arquivo ' + i + '.pdf'));
      rerender({ n: novidades([...passos]) });
      act(() => { vi.advanceTimersByTime(20_000); });
    }
    expect(aviso).toHaveBeenCalledTimes(1);
  });
});

describe('a primeira vez de verdade', () => {
  const doBanco = (tarefasDoBanco: unknown[], erro?: string) => { banco.lista = { carregadas: true, tarefas: tarefasDoBanco, erro }; };
  const montar = () => renderHook(() => { useAvisoDasTarefas(); useAvisoDosLembretesEAtualizacoes(); });
  const chaves = () => Object.keys(localStorage).sort();

  it('com o banco em erro não guarda nada visto; quando volta, o que já existia não avisa', () => {
    vi.useFakeTimers();
    vi.setSystemTime(AGORA);
    doBanco([], 'o banco recusou');
    const { rerender } = montar();
    expect(chaves()).toEqual([]);
    doBanco([tarefa({ historico: [{ por: 'Clara', em: '2026-12-22T12:00:00.000Z', texto: 'Iniciou a tarefa' }] })]);
    rerender();
    act(() => { vi.advanceTimersByTime(MAIOR_ESPERA_DA_ATUALIZACAO); });
    expect(chaves()).toEqual(['nads-atualizacoes-avisadas:v', 'nads-cobrancas-avisadas:v', 'nads-lembretes-avisadas:v']);
    expect(aviso).not.toHaveBeenCalled();
  });
  it('as reuniões: em erro não guarda nada visto; quando voltam, as que existiam não avisam, e a nova avisa', () => {
    vi.useFakeTimers();
    vi.setSystemTime(AGORA);
    const reuniao = (id: string) => r.nova({ titulo: 'Fechamento', pauta: 'x', quando: '2026-12-28T09:00', link: '', participantes: [VITOR], comDiretor: false, tipo: 'equipe', duracao: 60 }, { id, por: CLARA, em: '2026-12-22T12:00:00.000Z', direta: true });
    banco.reunioes = { carregadas: true, reunioes: [], erro: 'o banco recusou' };
    const { rerender } = renderHook(() => useAvisoDasReunioes());
    expect(chaves()).toEqual([]);
    banco.reunioes = { carregadas: true, reunioes: [reuniao('r1')], erro: undefined };
    rerender();
    expect(chaves()).toEqual(['nads-reunioes-avisadas:v']);
    expect(aviso).not.toHaveBeenCalled();
    banco.reunioes = { carregadas: true, reunioes: [reuniao('r1'), reuniao('r2')], erro: undefined };
    rerender();
    expect(aviso.mock.calls.map(c => c[0].titulo)).toEqual(['Clara marcou uma reunião']);
  });
  it('a novidade desligada também não conta como a primeira vez', () => {
    novidade.mockReturnValue(false);
    doBanco([]);
    montar();
    expect(chaves()).toEqual(['nads-cobrancas-avisadas:v']);
  });
  it('cheia, a guarda perde os mais velhos, e não os mais novos', () => {
    const muitas = Array.from({ length: 1001 }, (_, i) => ({ tarefa: tarefa(), nota: { por: 'Clara', em: 'n' + i, texto: 'Iniciou a tarefa' } }));
    renderHook(() => useAvisarAtualizacoes('v', true, muitas));
    const ids = JSON.parse(localStorage.getItem('nads-atualizacoes-avisadas:v')!) as string[];
    expect([ids.length, ids.at(-1), ids.includes('t1|n1000|Clara')]).toEqual([1000, 't1|n0|Clara', false]);
  });
});
