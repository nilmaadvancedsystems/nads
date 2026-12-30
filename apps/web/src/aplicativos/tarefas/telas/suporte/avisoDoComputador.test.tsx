// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eComEsta, estaComOutro, novosParaAvisar, RECENTE_MS, umPorConversa, useAvisoDoComputador, type EventoDoZap, paraAvisar } from './avisoDoComputador';
import { tocarAviso } from './gravador';
import { robos } from '@nads/core';
import { textoDoAviso } from './useClientesNoWhatsapp';

vi.mock('./gravador', () => ({ tocarAviso: vi.fn() }));
const criadas: { titulo: string; silent?: boolean; onclick?: () => void; close: () => void }[] = [];
let n = 0, relogio = Date.parse('2026-12-22T12:00:00Z');
const evento = (conversa: string, em = Date.now()): EventoDoZap => ({ chave: conversa + '|' + ++n, conversa, titulo: 'Cliente ' + conversa, texto: 'oi', foto: '', inicial: 'C', em });
const abrir = vi.fn(), aceitar = vi.fn(), responder = vi.fn((_id: string, _t: string) => Promise.resolve(''));
function Tela(p: { eventos: EventoDoZap[]; olhando?: boolean; lendo?: string; som?: boolean }) {
  useAvisoDoComputador({ eventos: p.eventos, olhando: !!p.olhando, lendo: p.lendo || '', som: p.som !== false, toque: 'zap', abrir, aceitar, responder });
  return null;
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(relogio += 3600000);
  criadas.length = 0; vi.mocked(tocarAviso).mockClear(); abrir.mockClear(); localStorage.clear();
  class Falsa { static permission = 'granted'; titulo: string; silent?: boolean; onclick?: () => void; close = vi.fn(); constructor(t: string, o: { silent?: boolean }) { this.titulo = t; this.silent = o.silent; criadas.push(this); } }
  vi.stubGlobal('Notification', Falsa);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const esperar = () => act(async () => { await vi.advanceTimersByTimeAsync(600); });

it('minimizado: notifica no Windows, toca uma vez e o clique abre a conversa', async () => {
  const e = evento('a');
  const { rerender } = render(<Tela eventos={[e]} />);
  await esperar();
  expect(criadas.map(x => x.titulo)).toEqual(['Cliente a']);
  expect(tocarAviso).toHaveBeenCalledTimes(1);
  rerender(<Tela eventos={[e, evento('b')]} />);
  await esperar();
  expect(criadas.map(x => x.titulo)).toEqual(['Cliente a', 'Cliente b']);
  criadas[1].onclick?.();
  expect(abrir).toHaveBeenCalledWith('b');
  rerender(<Tela eventos={[e]} olhando />);
  expect(criadas[0].close).toHaveBeenCalled();
});

it('com o nads na frente: só toca; na conversa que está aberta, nada', async () => {
  const { rerender } = render(<Tela eventos={[evento('a')]} olhando />);
  expect(tocarAviso).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(5000);
  rerender(<Tela eventos={[evento('c')]} olhando lendo="c" />);
  await esperar();
  expect(tocarAviso).toHaveBeenCalledTimes(1);
  expect(criadas).toEqual([]);
});

it('o nads em duas abas avisa uma vez só', async () => {
  const e = evento('a');
  render(<><Tela eventos={[e]} /><Tela eventos={[e]} /></>);
  await esperar();
  expect(criadas).toHaveLength(1);
  expect(tocarAviso).toHaveBeenCalledTimes(1);
});

it('som desligado: a notificação vem calada', async () => {
  render(<Tela eventos={[evento('a')]} som={false} />);
  await esperar();
  expect(criadas[0].silent).toBe(true);
  expect(tocarAviso).not.toHaveBeenCalled();
});

it('o pedido de atendimento ganha da mensagem da mesma conversa', () => {
  const pedido = { ...evento('a'), pedido: true, titulo: 'Novo atendimento' }, msg = evento('a'), outra = evento('b');
  expect(umPorConversa([pedido, msg, outra], [pedido, msg, outra]).map(e => [e.titulo, !!e.pedido])).toEqual([['Novo atendimento', true], ['Cliente b', false]]);
  expect(umPorConversa([msg], [pedido, msg])).toEqual([{ ...msg, pedido: true }]);
});

it('a conversa antiga que já esperava não avisa ao abrir o nads', () => {
  const agora = Date.now();
  expect(novosParaAvisar([evento('a', agora - RECENTE_MS - 1), evento('b', agora)], [], agora).map(e => e.conversa)).toEqual(['b']);
});

it('com o ajudante: botões na notificação; a resposta e o Aceitar chegam só à aba que avisou', async () => {
  const mostradas: { t: string; o: { actions: { action: string }[]; data: { aba: string }; renotify: boolean } }[] = [];
  const sw = Object.assign(new EventTarget(), { register: vi.fn(async () => undefined), ready: Promise.resolve({ showNotification: async (t: string, o: never) => { mostradas.push({ t, o }); }, getNotifications: async () => [] }) });
  Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true });
  vi.resetModules();
  const M = await import('./avisoDoComputador');
  function Nova({ eventos }: { eventos: EventoDoZap[] }) { M.useAvisoDoComputador({ eventos, olhando: false, lendo: '', som: true, toque: 'zap', abrir, aceitar, responder }); return null; }
  render(<Nova eventos={[evento('a'), { ...evento('p'), pedido: true }]} />);
  await esperar();
  expect(mostradas.map(m => m.o.actions.map(a => a.action))).toEqual([['responder', 'abrir'], ['aceitar', 'abrir']]);
  expect(mostradas[0].o.renotify).toBe(true);
  const manda = (d: object) => sw.dispatchEvent(new MessageEvent('message', { data: { tipo: 'nadszap', ...d } }));
  manda({ aba: 'outra', conversa: 'a', acao: 'responder', texto: 'x' });
  expect(responder).not.toHaveBeenCalled();
  manda({ aba: mostradas[0].o.data.aba, conversa: 'a', acao: 'responder', texto: 'já vejo' });
  expect(responder).toHaveBeenCalledWith('a', 'já vejo');
  manda({ aba: mostradas[0].o.data.aba, conversa: 'p', acao: 'aceitar' });
  expect(aceitar).toHaveBeenCalledWith('p');
  responder.mockResolvedValueOnce('sem internet');
  manda({ aba: mostradas[0].o.data.aba, conversa: 'a', acao: 'responder', texto: 'oi' });
  await esperar();
  expect(mostradas.at(-1)?.t).toBe('Não enviei a resposta');
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

it('o texto: a empresa e o setor, e as últimas mensagens em seguida; sem a prévia, só "Mensagem nova"', () => {
  const c = ['robo', 'cliente', 'cliente'].reduce<Record<string, unknown> | null>((x, de, i) => robos.conversaComMensagem(x, '5538999990000', { de: de as 'robo' | 'cliente', texto: 'msg ' + i, em: '2026-12-22T12:00:0' + i + 'Z', wid: 'w' + i }, { codigo: '1', nome: 'PADARIA BOA LTDA', clienteId: '' }), null);
  const conversa = { ...robos.lerConversa('c', c), nome: 'Maria' };
  expect(textoDoAviso(conversa, true)).toBe('Padaria Boa Ltda · 2 mensagens\nmsg 1\nmsg 2');
  expect(textoDoAviso(conversa, false)).not.toContain('msg');
  expect(textoDoAviso(conversa, true, ['DAS de novembro'])).toContain('• DAS de novembro');
});

it('no aplicativo do Windows: o cartão no lugar da notificação; responde pela ponte e a conversa resolvida sai', async () => {
  let agir: (p: { acao: string; conversa: string; texto?: string }) => Promise<string> = async () => '';
  const ponte = { mostrar: vi.fn(), pendentes: vi.fn(), fecharTodas: vi.fn(), aoAgir: (f: typeof agir) => { agir = f; } };
  vi.stubGlobal('nadszapApp', ponte);
  const { rerender } = render(<Tela eventos={[]} />);
  expect(ponte.pendentes).not.toHaveBeenCalled();
  rerender(<Tela eventos={[{ ...evento('a'), partes: { nome: 'Maria', linha: 'Padaria', itens: ['oi'] } }]} />);
  await esperar();
  expect(ponte.mostrar).toHaveBeenCalledWith(expect.objectContaining({ conversa: 'a', nome: 'Maria', itens: ['oi'], pedido: false }));
  expect(criadas).toHaveLength(0);
  responder.mockResolvedValueOnce('sem internet');
  expect(await agir({ acao: 'responder', conversa: 'a', texto: 'já vejo' })).toBe('sem internet');
  rerender(<Tela eventos={[]} />);
  expect(ponte.pendentes).toHaveBeenLastCalledWith([]);
});

it('dá tempo de a IA responder: só avisa se ela não resolveu', async () => {
  const daIa = (c: string) => ({ ...evento(c), aguardaAte: Date.now() + 40000 }), a = daIa('a'), b = daIa('b');
  const { rerender } = render(<Tela eventos={[a, b, evento('c')]} />);
  await esperar();
  expect(criadas.map(x => x.titulo)).toEqual(['Cliente c']);
  rerender(<Tela eventos={[b]} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(41000); });
  expect(criadas.map(x => x.titulo)).toEqual(['Cliente c', 'Cliente b']);
});

it('"Não avisar por 1 hora" no aplicativo: sem toque, e o cartão vai para ele guardar', async () => {
  const ponte = { mostrar: vi.fn(), pendentes: vi.fn(), fecharTodas: vi.fn(), aoAgir: vi.fn(), calado: () => true };
  vi.stubGlobal('nadszapApp', ponte);
  render(<Tela eventos={[evento('a')]} />);
  await esperar();
  expect(ponte.mostrar).toHaveBeenCalledTimes(1);
  expect(tocarAviso).not.toHaveBeenCalled();
});

it('com atendimento aberto, só avisa quem cuida dele', () => {
  const a = (mais = {}) => ({ status: 'aberto', responsaveis: ['vitor'], aceitoPor: null, ...mais });
  expect(eComEsta(null, 'gustavo')).toBe(true);
  expect(eComEsta(a(), 'gustavo')).toBe(false);
  expect(eComEsta(a(), 'vitor')).toBe(true);
  expect(eComEsta(a({ responsaveis: ['vitor', 'ana'], aceitoPor: { uid: 'ana' } }), 'vitor')).toBe(false);
  expect(eComEsta(a({ responsaveis: [] }), 'gustavo')).toBe(true);
  expect(eComEsta(a({ status: 'concluido' }), 'gustavo')).toBe(true);
});

it('quem cuida saiu ou foi desativado: avisa quem vê todas', () => {
  const recebe = (u: string) => u !== 'ana';
  const a = { status: 'aberto', responsaveis: ['ana', 'vitor'], aceitoPor: { uid: 'ana' } };
  expect(eComEsta(a, 'gustavo', recebe)).toBe(true);
  expect(eComEsta({ ...a, aceitoPor: null }, 'gustavo', recebe)).toBe(false); // o vitor ainda recebe
  expect(eComEsta({ ...a, aceitoPor: null, responsaveis: ['ana'] }, 'gustavo', recebe)).toBe(true);
});

it('sem protocolo: com outra pessoa atendendo, quem vê todas não é avisado', () => {
  const em = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  const c = (mais = {}) => ({ esperaDe: ['ana'], mensagens: [{ de: 'cliente', em: em(1) }], ...mais });
  const fora = () => false;
  expect(estaComOutro(c(), 'gustavo')).toBe(false); // sem dono: como sempre
  // o atendimento frequente com uma pessoa
  const ana = { frequente: { pessoa: 'ana' } };
  expect(estaComOutro(c(ana), 'gustavo')).toBe(true);
  expect(estaComOutro(c(ana), 'ana')).toBe(false);
  expect(estaComOutro(c(ana), '')).toBe(false);
  expect(estaComOutro(c({ ...ana, esperaDe: ['gustavo', 'ana'] }), 'gustavo')).toBe(true);
  expect(estaComOutro(c({ ...ana, esperaDe: ['bia'] }), 'gustavo')).toBe(true); // a que cobre as férias
  expect(estaComOutro(c({ ...ana, esperaDe: ['gustavo'] }), 'gustavo')).toBe(false); // cobre ele mesmo
  expect(estaComOutro(c(ana), 'gustavo', fora)).toBe(false);
  expect(estaComOutro(c({ frequente: {} }), 'gustavo')).toBe(false); // só o setor, sem pessoa
  // a redirecionada
  const marca = { redirecionada: { para: ['ana'], em: em(10) } };
  expect(estaComOutro(c(marca), 'gustavo')).toBe(true);
  expect(estaComOutro(c(marca), 'gustavo', fora)).toBe(false);
  // a que a Ana respondeu há pouco é dela; a de ontem, ou respondida pelo celular, não
  const respondida = (min: number, uid?: string) => c({ mensagens: [{ de: 'equipe', em: em(min), uid }, { de: 'cliente', em: em(1) }] });
  expect(estaComOutro(respondida(30, 'ana'), 'gustavo')).toBe(true);
  expect(estaComOutro(respondida(30, 'ana'), 'gustavo', fora)).toBe(false);
  expect(estaComOutro(respondida(24 * 60, 'ana'), 'gustavo')).toBe(false);
  expect(estaComOutro(respondida(30), 'gustavo')).toBe(false);
  // o cliente pediu o menu depois: voltou para a Sona, e o que ela passar à equipe avisa como a sem dono
  expect(estaComOutro(c({ mensagens: [{ de: 'equipe', em: em(30), uid: 'ana' }, { de: 'cliente', em: em(5), texto: 'menu' }, { de: 'cliente', em: em(1), texto: 'quero a guia' }] }), 'gustavo')).toBe(false);
});

it('no aplicativo, a conversa que a IA está respondendo não conta nem deixa cartão; sem resposta dela, volta', async () => {
  const ponte = { mostrar: vi.fn(), pendentes: vi.fn(), fecharTodas: vi.fn(), aoAgir: vi.fn() };
  vi.stubGlobal('nadszapApp', ponte);
  render(<Tela eventos={[{ ...evento('a'), aguardaAte: Date.now() + 40000 }]} />);
  await esperar();
  expect(ponte.pendentes).toHaveBeenLastCalledWith([]);
  expect(ponte.mostrar).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(41000); });
  expect(ponte.mostrar).toHaveBeenCalledTimes(1);
  expect(ponte.pendentes).toHaveBeenLastCalledWith(['a']);
});

describe('o pedido de atendimento avisa sempre (22/12/2026: "Não apareceu")', () => {
  const pedido = { chave: 'pedido|c1|p1|1', conversa: 'c1', titulo: '', texto: '', foto: '', inicial: '', em: 1, pedido: true };
  it('a mensagem já vista: o pedido avisa do mesmo jeito, sem o Aceitar quando o cartão dele está desligado', () => {
    expect(paraAvisar({ pedidos: [pedido], mensagens: [] }, false)).toEqual([{ ...pedido, pedido: false }]);
    expect(paraAvisar({ pedidos: [pedido], mensagens: [] }, true)).toEqual([pedido]);
  });
});
