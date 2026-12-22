// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { novosParaAvisar, RECENTE_MS, useAvisoDoComputador, type EventoDoZap } from './avisoDoComputador';
import { tocarAviso } from './gravador';

vi.mock('./gravador', () => ({ tocarAviso: vi.fn() }));
const criadas: { titulo: string; silent?: boolean; onclick?: () => void; close: () => void }[] = [];
let n = 0, relogio = Date.parse('2026-12-22T12:00:00Z');
const evento = (conversa: string, em = Date.now()): EventoDoZap => ({ chave: conversa + '|' + ++n, conversa, titulo: 'Cliente ' + conversa, texto: 'oi', foto: '', em });
const abrir = vi.fn();
function Tela(p: { eventos: EventoDoZap[]; olhando?: boolean; lendo?: string; som?: boolean }) {
  useAvisoDoComputador({ eventos: p.eventos, olhando: !!p.olhando, lendo: p.lendo || '', som: p.som !== false, toque: 'zap', abrir });
  return null;
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(relogio += 3600000);
  criadas.length = 0; vi.mocked(tocarAviso).mockClear(); abrir.mockClear(); localStorage.clear();
  class Falsa { static permission = 'granted'; titulo: string; silent?: boolean; onclick?: () => void; close = vi.fn(); constructor(t: string, o: { silent?: boolean }) { this.titulo = t; this.silent = o.silent; criadas.push(this); } }
  vi.stubGlobal('Notification', Falsa);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const esperar = () => act(() => { vi.advanceTimersByTime(600); });

it('minimizado: notifica no Windows, toca uma vez e o clique abre a conversa', () => {
  const e = evento('a');
  const { rerender } = render(<Tela eventos={[e]} />);
  esperar();
  expect(criadas.map(x => x.titulo)).toEqual(['Cliente a']);
  expect(tocarAviso).toHaveBeenCalledTimes(1);
  rerender(<Tela eventos={[e, evento('b')]} />);
  esperar();
  expect(criadas.map(x => x.titulo)).toEqual(['Cliente a', 'Cliente b']);
  criadas[1].onclick?.();
  expect(abrir).toHaveBeenCalledWith('b');
  rerender(<Tela eventos={[e]} olhando />);
  expect(criadas[0].close).toHaveBeenCalled();
});

it('com o nads na frente: só toca; na conversa que está aberta, nada', () => {
  const { rerender } = render(<Tela eventos={[evento('a')]} olhando />);
  expect(tocarAviso).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(5000);
  rerender(<Tela eventos={[evento('c')]} olhando lendo="c" />);
  esperar();
  expect(tocarAviso).toHaveBeenCalledTimes(1);
  expect(criadas).toEqual([]);
});

it('o nads em duas abas avisa uma vez só', () => {
  const e = evento('a');
  render(<><Tela eventos={[e]} /><Tela eventos={[e]} /></>);
  esperar();
  expect(criadas).toHaveLength(1);
  expect(tocarAviso).toHaveBeenCalledTimes(1);
});

it('som desligado: a notificação vem calada', () => {
  render(<Tela eventos={[evento('a')]} som={false} />);
  esperar();
  expect(criadas[0].silent).toBe(true);
  expect(tocarAviso).not.toHaveBeenCalled();
});

it('a conversa antiga que já esperava não avisa ao abrir o nads', () => {
  const agora = Date.now();
  expect(novosParaAvisar([evento('a', agora - RECENTE_MS - 1), evento('b', agora)], [], agora).map(e => e.conversa)).toEqual(['b']);
});
