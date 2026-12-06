import { describe, expect, it } from 'vitest';
import { faseParada, fraseDoLoteParado } from './loteParado';

const MIN = 60 * 1000;
const agora = Date.parse('2026-01-10T15:00:00.000Z');
const ha = (min: number) => new Date(agora - min * MIN).toISOString();
const lote = (status: string, criadoHa: number, mais: Partial<Parameters<typeof faseParada>[0]> = {}) => ({ status, criadoEm: ha(criadoHa), lidos: 0, pedidoEm: '', agendadoPara: '', ...mais });
const olhar = (semMudanca: number, enviandoAqui = false) => ({ agora, semMudancaMs: semMudanca * MIN, enviandoAqui });

describe('Fiscal e DP: o lote que parou no meio (03/12/2026)', () => {
  it('o envio que ficou de ontem aparece como parado assim que a tela abre', () => {
    expect(faseParada(lote('enviando', 24 * 60), olhar(0))).toBe('envio');
  });
  it('o envio recém-começado ainda não é parado, e só vira depois de 3 minutos sem andar', () => {
    expect(faseParada(lote('enviando', 1), olhar(1))).toBeNull();
    expect(faseParada(lote('enviando', 4), olhar(3))).toBe('envio');
  });
  it('enquanto esta página está mandando as guias, nunca é parado', () => {
    expect(faseParada(lote('enviando', 30), olhar(20, true))).toBeNull();
  });
  it('mais guias num lote antigo: vale o tempo sem mudança, não a idade do lote', () => {
    expect(faseParada(lote('enviando', 24 * 60, { lidos: 3 }), olhar(0))).toBeNull();
    expect(faseParada(lote('pendente', 24 * 60, { lidos: 3 }), olhar(0))).toBeNull();
    expect(faseParada(lote('pendente', 24 * 60, { lidos: 3 }), olhar(5))).toBe('fila');
  });
  it('o robô que não pega o lote, ou que para no meio da leitura', () => {
    expect(faseParada(lote('pendente', 1), olhar(1))).toBeNull();
    expect(faseParada(lote('pendente', 60), olhar(0))).toBe('fila');
    expect(faseParada(lote('lendo', 8), olhar(5))).toBe('leitura');
  });
  it('o disparo conta do pedido; o agendado, da hora marcada', () => {
    expect(faseParada(lote('disparar', 60, { pedidoEm: ha(1) }), olhar(0))).toBeNull();
    expect(faseParada(lote('disparar', 60, { pedidoEm: ha(20) }), olhar(0))).toBe('disparo');
    expect(faseParada(lote('disparar', 600, { pedidoEm: ha(500), agendadoPara: ha(-60) }), olhar(30))).toBeNull();
    expect(faseParada(lote('disparar', 600, { pedidoEm: ha(500), agendadoPara: ha(2) }), olhar(0))).toBeNull();
  });
  it('o que terminou nunca é parado', () => {
    for (const s of ['lido', 'disparado', 'erro']) expect(faseParada(lote(s, 24 * 60), olhar(600))).toBeNull();
  });
  it('a frase do envio diz quantas chegaram', () => {
    expect(fraseDoLoteParado('envio', 0, 3)).toContain('nenhuma guia chegou');
    expect(fraseDoLoteParado('envio', 2, 3)).toContain('só 2 de 3');
    expect(fraseDoLoteParado('envio', 0, 3, 'arquivos')).toContain('nenhum arquivo chegou ao banco');
    expect(fraseDoLoteParado('disparo', 0, 3, 'arquivos')).toContain('histórico de envios do DP');
  });
});
