// As conversas do chip conectado (21/12/2026): só o que é do chip de agora aparece. Chips de mentira (111 e 222), nunca um número de verdade.
import { describe, expect, it } from 'vitest';
import { chipDasConversas, chipsCom, conversaDoChip, CORTE_DO_CHIP_NOVO, mensagemDoChip, soDoChip } from './whatsappChip';
import { conversaComMensagem, comHistorico, lerConversa, type ConversaNaTela, type MensagemDaConversa } from './whatsappAtendimento';

const NOVO = '111', VELHO = '222';
const ANTES = '2026-12-11T13:00:00.000Z', DEPOIS = '2026-12-19T13:00:00.000Z';
const conversa = (id: string, mensagens: MensagemDaConversa[], chips: string[] = [], naoLidas = 0): ConversaNaTela => {
  const c = lerConversa(id, { numero: '5500000000' + id.length, mensagens, chips, naoLidas });
  const u = mensagens[mensagens.length - 1];
  return { ...c, ultimaEm: u.em, ultimaDe: u.de, ultimaTexto: u.texto };
};

describe('o corte do chip novo', () => {
  it('é 18/12/2026 às 16:04 de Brasília', () => {
    expect(new Date(CORTE_DO_CHIP_NOVO).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })).toBe('18/12/2026, 16:04:00');
  });
});

describe('mensagemDoChip e conversaDoChip', () => {
  it('sem o chip conhecido (janela fechada, nada marcado), vale só o corte: a marcada fica, a sem marca de antes some', () => {
    expect(mensagemDoChip({ em: ANTES, chip: VELHO }, '')).toBe(true);
    expect(mensagemDoChip({ em: ANTES }, '')).toBe(false);
    expect(mensagemDoChip({ em: DEPOIS }, '')).toBe(true);
    expect(conversaDoChip({ ultimaEm: ANTES, chips: [VELHO] }, '')).toBe(true);
    expect(conversaDoChip({ ultimaEm: ANTES, chips: [] }, '')).toBe(false);
    expect(conversaDoChip({ ultimaEm: DEPOIS, chips: [] }, '')).toBe(true);
  });
  it('a marcada vale pela marca; a sem marca, pelo corte', () => {
    expect(mensagemDoChip({ em: ANTES, chip: NOVO }, NOVO)).toBe(true);
    expect(mensagemDoChip({ em: DEPOIS, chip: VELHO }, NOVO)).toBe(false);
    expect(mensagemDoChip({ em: DEPOIS }, NOVO)).toBe(true);
    expect(mensagemDoChip({ em: ANTES }, NOVO)).toBe(false);
    expect(mensagemDoChip({ em: 'sem data' }, NOVO)).toBe(false);
  });
  it('a conversa: marcada com o chip de agora, ou sem marca e mexida depois do corte', () => {
    expect(conversaDoChip({ ultimaEm: ANTES, chips: [VELHO, NOVO] }, NOVO)).toBe(true);
    expect(conversaDoChip({ ultimaEm: DEPOIS, chips: [VELHO] }, NOVO)).toBe(false);
    expect(conversaDoChip({ ultimaEm: DEPOIS, chips: [] }, NOVO)).toBe(true);
    expect(conversaDoChip({ ultimaEm: ANTES, chips: [] }, NOVO)).toBe(false);
  });
});

describe('soDoChip', () => {
  const velha = conversa('a', [{ de: 'cliente', texto: 'oi de 11/12', em: ANTES }], [], 1);
  const doVelho = conversa('bb', [{ de: 'cliente', texto: 'marcada no outro', em: DEPOIS, chip: VELHO }], [VELHO], 1);
  const misturada = conversa('ccc', [
    { de: 'cliente', texto: 'antiga 1', em: ANTES }, { de: 'cliente', texto: 'antiga 2', em: ANTES },
    { de: 'cliente', texto: 'nova sem marca', em: DEPOIS }, { de: 'robo', texto: 'nova marcada', em: '2026-12-21T10:00:00.000Z', chip: NOVO },
  ], [NOVO], 3);
  const nova = conversa('dddd', [{ de: 'cliente', texto: 'chegou hoje', em: DEPOIS }], [], 1);

  it('esconde as conversas do outro número e as mensagens antigas dentro das que ficam', () => {
    const fica = soDoChip([velha, doVelho, misturada, nova], NOVO);
    expect(fica.map(c => c.id)).toEqual(['ccc', 'dddd']);
    expect(fica[0].mensagens.map(m => m.texto)).toEqual(['nova sem marca', 'nova marcada']);
    // as não lidas só contam o que aparece (uma do cliente)
    expect(fica[0].naoLidas).toBe(1);
    expect(fica[0].ultimaTexto).toBe('nova marcada');
    expect(fica[1]).toBe(nova);
  });
  it('sem o chip, a conversa de 11/12 que ainda espera some (não conta no botão nem no aviso); a de depois do corte fica', () => {
    const fica = soDoChip([velha, doVelho, misturada, nova], '');
    expect(fica.map(c => c.id)).toEqual(['bb', 'ccc', 'dddd']);
    expect(fica[1].mensagens.map(m => m.texto)).toEqual(['nova sem marca', 'nova marcada']);
    expect(fica[2]).toBe(nova);
  });
  it('o chip de agora pelas conversas: o da mensagem marcada mais nova; nenhuma marcada = desconhecido', () => {
    expect(chipDasConversas([velha, doVelho, misturada])).toBe(NOVO);
    expect(chipDasConversas([velha, nova])).toBe('');
  });
});

describe('a marca na conversa gravada', () => {
  it('chipsCom junta sem repetir e só com dígitos', () => {
    expect(chipsCom(['222', '', 7], '111')).toEqual(['222', '111']);
    expect(chipsCom(['111'], '111')).toEqual(['111']);
    expect(chipsCom(undefined)).toEqual([]);
  });
  it('conversaComMensagem guarda o chip na mensagem e na conversa (e a conversa sem chip não leva o campo)', () => {
    const sem = conversaComMensagem(null, '5500000001', { de: 'cliente', texto: 'oi', em: ANTES });
    expect('chips' in sem).toBe(false);
    const c1 = conversaComMensagem(sem, '5500000001', { de: 'cliente', texto: 'de novo', em: DEPOIS, chip: NOVO });
    expect(c1.chips).toEqual([NOVO]);
    expect((c1.mensagens as MensagemDaConversa[]).map(m => m.chip)).toEqual([undefined, NOVO]);
    expect(lerConversa('x', c1).chips).toEqual([NOVO]);
    expect(lerConversa('x', c1).mensagens[1].chip).toBe(NOVO);
  });
  it('comHistorico guarda os chips das mensagens que vieram e os de antes', () => {
    const antes = conversaComMensagem(null, '5500000001', { de: 'cliente', texto: 'velha', em: ANTES, chip: VELHO });
    const c = comHistorico(antes, '5500000001', [{ de: 'cliente', texto: 'do celular novo', em: DEPOIS, chip: NOVO }], null, []);
    expect(c.chips).toEqual([VELHO, NOVO]);
    expect((c.mensagens as MensagemDaConversa[]).map(m => m.chip)).toEqual([VELHO, NOVO]);
  });
});
