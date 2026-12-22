import { describe, expect, it } from 'vitest';
import { aIaJaRespondeu, aIaResolveuTudo, ESPERA_A_IA_MS, esperaAIaAte } from './whatsappEsperaDaIa';
import type { MensagemDaConversa } from './whatsappAtendimento';

const T = Date.parse('2026-12-22T11:00:00Z');
/** 'c:5:oi' = o cliente, aos 5 segundos, "oi" */
const l = (...falas: string[]): MensagemDaConversa[] => falas.map(f => { const [q, s, ...t] = f.split(':'); return { de: q === 'c' ? 'cliente' : q === 'e' ? 'equipe' : 'robo', em: new Date(T + Number(s) * 1000).toISOString(), texto: t.join(':') }; });

describe('a IA resolveu tudo?', () => {
  it('o caso de 22/12: os pontos, o pedido na vez da equipe, o menu e o pedido de novo', () => {
    const m = l('e:0:.', 'c:5:.', 'c:480:.', 'c:500:Me manda o das', 'c:530:.', 'c:560:Menu', 'r:565:Toque numa opção', 'r:565:Bom dia', 'c:580:Me manda o das', 'r:597:Segue o DAS', 'r:606:(arquivo DAS.pdf)');
    expect(aIaResolveuTudo(m, 'Me manda o das')).toBe(true);
  });
  it('a pergunta que ficou para a pessoa continua esperando', () => {
    expect(aIaResolveuTudo(l('e:0:Oi', 'c:60:Preciso mudar o contrato social', 'c:560:Menu', 'r:565:Bom dia', 'c:580:Me manda o das', 'r:597:Segue'), 'Me manda o das')).toBe(false);
    expect(aIaResolveuTudo(l('c:0:Preciso mudar o contrato', 'c:20000:Me manda o das', 'r:20017:Segue'), 'Me manda o das')).toBe(false);
    // o aviso do dia, horas depois, não é resposta
    expect(aIaResolveuTudo(l('c:0:Preciso mudar o contrato', 'r:9000:Sua guia vence amanhã', 'c:20000:Me manda o das'), 'Me manda o das')).toBe(false);
  });
  it('o que o robô respondeu antes não segura; o áudio e o arquivo, sim', () => {
    const m = l('c:0:Qual o valor da guia?', 'r:15:R$ 10', 'c:100:Me manda o das', 'r:117:Segue');
    expect(aIaResolveuTudo(m, 'Me manda o das')).toBe(true);
    expect(aIaResolveuTudo([{ ...m[0], midia: { id: 'x' } as never }, ...m.slice(1)], 'Me manda o das')).toBe(false);
  });
  it('as que vieram juntas; a que chegou depois da resposta segura', () => {
    expect(aIaResolveuTudo(l('c:0:Bom dia', 'c:2:Me manda o das'), 'Bom dia\nMe manda o das')).toBe(true);
    expect(aIaResolveuTudo(l('c:0:Me manda o das', 'r:17:Segue', 'c:19:E o balancete?'), 'Me manda o das')).toBe(false);
    expect(aIaResolveuTudo([], 'x')).toBe(false);
  });
});

it('o aviso espera a IA só quando é ela que pode responder', () => {
  const c = (mensagens: MensagemDaConversa[], mais = {}) => esperaAIaAte({ mensagens, grupo: false, codigo: '1', atendimento: null, ...mais });
  const m = l('c:10:oi');
  expect(c(m)).toBe(T + 10000 + ESPERA_A_IA_MS);
  expect(c(m, { grupo: true })).toBe(0);
  expect(c(m, { codigo: '' })).toBe(0);
  expect(c(m, { atendimento: { status: 'aberto' } })).toBe(0);
  expect(c(l('e:0:Oi', 'c:10:e o balancete?'))).toBe(0);
  expect(c(l('e:0:Oi', 'c:10:menu', 'r:12:Bom dia', 'c:20:me manda o das'))).toBeGreaterThan(0);
  expect(c(l('e:0:Oi', 'c:14500:me manda o das'))).toBeGreaterThan(0);
});

describe('a IA já respondeu a última mensagem do cliente', () => {
  it('a resposta dela conta; o menu, a mensagem nova do cliente e a conversa sem cliente, não', () => {
    expect(aIaJaRespondeu([{ de: 'cliente' }, { de: 'robo', ia: true }, { de: 'robo' }])).toBe(true);
    expect(aIaJaRespondeu([{ de: 'cliente' }, { de: 'robo' }])).toBe(false);
    expect(aIaJaRespondeu([{ de: 'cliente' }, { de: 'robo', ia: true }, { de: 'cliente' }])).toBe(false);
    expect(aIaJaRespondeu([{ de: 'robo', ia: true }])).toBe(false);
  });
});
