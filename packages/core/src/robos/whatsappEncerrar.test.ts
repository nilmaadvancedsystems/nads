import { describe, it, expect } from 'vitest';
import { pedeParaEncerrar, pedeParaParar, soAgradeceu, soSeDespede, temOQueAnotar, perguntaDoPedido, respostaDoEncerramento, recusaANota } from './whatsappEncerrar';
import { errosDaFrase } from './whatsappJeitoDaSona';
import * as E from './whatsappEncerrar';

describe('o cliente encerra o próprio atendimento (29/12/2026)', () => {
  it('entende o pedido de encerrar', () => {
    for (const t of ['encerrar', 'Encerrar atendimento', 'quero encerrar o atendimento', 'pode encerrar', 'cancela por favor', 'cancela', 'cancelar', 'cancela tudo', 'oi, quero cancelar o atendimento 2026-000001', 'finalizar a conversa', 'desisto', 'sair', 'pode fechar o atendimento', 'para de me mandar mensagem, que saco', 'parem de mandar mensagem', 'me tirem da lista'])
      expect([t, pedeParaEncerrar(t)]).toEqual([t, 'encerra']);
  });
  it('quem desistiu é confirmado antes', () => {
    for (const t of ['deixa pra lá', 'já resolvi', 'não precisa mais, já resolvi', 'já paguei, não precisa mais', 'depois eu falo', 'deixa, amanhã eu falo', 'vou pensar', 'errei o número', 'era engano', 'não tenho interesse, obrigado', 'esquece', 'era só isso, obrigado', 'nada não, deixa pra lá', 'depois eu vejo, tchau'])
      expect([t, pedeParaEncerrar(t)]).toEqual([t, 'confirma']);
  });
  it('o pedido de outra coisa não encerra', () => {
    for (const t of ['quero cancelar uma nota fiscal', 'preciso encerrar a minha empresa', 'fechar', 'pode fechar', 'quero fechar a empresa', 'cancelar meu contrato com vocês', 'não', 'nada', 'obrigado', 'tchau', 'vou indo', 'só isso', 'já paguei', 'preciso do balancete', 'como encerrar o MEI?'])
      expect([t, pedeParaEncerrar(t)]).toEqual([t, null]);
    expect(pedeParaParar('para de me mandar mensagem')).toBe(true);
    expect(pedeParaParar('o que acontece se eu parar de pagar')).toBe(false);
  });
  it('a despedida, o agradecimento, o que anotar e a pergunta do protocolo', () => {
    expect(['tchau', 'até mais, obrigado'].map(soSeDespede)).toEqual([true, true]);
    expect(['obrigado', 'tchau, preciso de uma guia'].map(soSeDespede)).toEqual([false, false]);
    expect(['muito obrigada pela ajuda', 'valeu', 'Deus abençoe'].map(soAgradeceu)).toEqual([true, true, true]);
    expect(['obrigado, preciso de outra guia', 'obrigado?'].map(soAgradeceu)).toEqual([false, false]);
    expect(['sofri um acidente e preciso da CAT', 'e a minha guia do ICMS'].map(temOQueAnotar)).toEqual([true, true]);
    expect(['DEUS TE ABENCOE MINHA FILHA', 'como assim não entendi essas bolinhas', 'Que voz bonita você deve ter'].map(temOQueAnotar)).toEqual([false, false, false]);
    expect(['então deixa', 'nao quero nada nao, numero errado', 'era pro meu namorado, foi mal'].map(pedeParaEncerrar)).toEqual(['confirma', 'confirma', 'confirma']);
    expect(['ok', 'obrigado', 'tá bom, aguardo', 'oi', '👍', 'alguém aí?'].map(temOQueAnotar)).toEqual([false, false, false, false, false, false]);
    expect(['qual meu protocolo?', 'como está meu pedido?', 'alguma novidade da nota?', 'e aí, conseguiram ver?'].map(perguntaDoPedido)).toEqual([true, true, true, true]);
    expect(perguntaDoPedido('preciso da nota')).toBe(false);
    expect([respostaDoEncerramento('sim'), respostaDoEncerramento('pode sim'), respostaDoEncerramento('não'), respostaDoEncerramento('quero uma guia')]).toEqual(['sim', 'sim', 'nao', null]);
    expect([recusaANota('não quero dar nota'), recusaANota('prefiro não avaliar'), recusaANota('não quero nota fiscal')]).toEqual([true, true, false]);
  });
  it('as frases no jeito dela', () => {
    for (const [nome, lista] of Object.entries(E)) if (Array.isArray(lista)) for (const f of lista as string[]) expect([nome, f, errosDaFrase(f.replace('{nome}', 'Vitor').replace('{protocolo}', '2026-000001'))]).toEqual([nome, f, '']);
  });
});
