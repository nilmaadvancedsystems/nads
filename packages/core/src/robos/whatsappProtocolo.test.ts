import { describe, expect, it } from 'vitest';
import { conversaComMensagem, lerConversa } from './whatsappAtendimento';
import { comNomeDaPessoa } from './whatsappParaAPessoa';
import * as P from './whatsappProtocolo';
import {
  atendimentoAberto, atendimentoEncaminhado, atendimentoEncerrado, deveEncerrarSozinho, ENCERRA_SEM_RESPOSTA_MS, lerAtendimento, protocoloFormatado,
  proximoProtocolo, quemRecebeOAtendimento, textoDoEncaminhado, textoDoEncerrado, textoDoProtocoloAberto,
} from './whatsappProtocolo';

const EQUIPE = [
  { uid: 'ana', nome: 'Ana Souza', departamento: 'fiscal' },
  { uid: 'bia', nome: 'Bia', departamento: 'fiscal' },
  { uid: 'caio', nome: 'Caio', departamento: 'contabil' },
  { uid: 'savio', nome: 'Savio', departamento: 'dp' },
  { uid: 'dona', nome: 'Nilma', nivel: 'diretor' },
  { uid: 'velho', nome: 'Velho', departamento: 'fiscal', ativo: false },
];
const AGORA = new Date('2026-12-10T13:00:00.000Z');

describe('o protocolo do atendimento (10/12/2026)', () => {
  it('o número: um contador por ano, que recomeça na virada (pela hora de Brasília)', () => {
    expect(protocoloFormatado(2026, 123)).toBe('2026-000123');
    expect(proximoProtocolo(null, AGORA)).toEqual({ protocolo: '2026-000001', contador: { ano: 2026, proximo: 2 } });
    expect(proximoProtocolo({ ano: 2026, proximo: 57 }, AGORA).protocolo).toBe('2026-000057');
    expect(proximoProtocolo({ ano: 2025, proximo: 900 }, AGORA).protocolo).toBe('2026-000001');
    // 1º de janeiro às 0h30 UTC ainda é 31/12 em Brasília
    expect(proximoProtocolo({ ano: 2026, proximo: 10 }, new Date('2027-01-01T00:30:00.000Z')).protocolo).toBe('2026-000010');
  });

  it('quem recebe: o responsável da empresa no setor; sem ele, o setor inteiro; sem ninguém, um Diretor', () => {
    expect(quemRecebeOAtendimento(EQUIPE, 'fiscal', 'Ana Souza')).toEqual(['ana']);
    expect(quemRecebeOAtendimento(EQUIPE, 'fiscal', '')).toEqual(['ana', 'bia']);
    // o responsável de outro setor não vale: vai o setor inteiro
    expect(quemRecebeOAtendimento(EQUIPE, 'fiscal', 'Caio')).toEqual(['ana', 'bia']);
    expect(quemRecebeOAtendimento(EQUIPE.filter(p => p.departamento !== 'contabil'), 'contabil', '')).toEqual(['dona']);
  });

  it('abrir, encaminhar e encerrar guardam os passos; o protocolo não muda', () => {
    const a = atendimentoAberto('2026-000007', 'fiscal', ['ana'], AGORA);
    expect(a).toMatchObject({ protocolo: '2026-000007', setor: 'fiscal', status: 'aberto', responsaveis: ['ana'] });
    const b = atendimentoEncaminhado(a, 'contabil', ['caio'], new Date(AGORA.getTime() + 60000), 'Ana Souza');
    expect([b.protocolo, b.setor, b.responsaveis, b.passos.map(p => p.tipo)]).toEqual(['2026-000007', 'contabil', ['caio'], ['aberto', 'encaminhado']]);
    const c = atendimentoEncerrado(b, new Date(AGORA.getTime() + 120000), 'Caio', 'equipe');
    expect([c.status, c.motivo, c.encerradoPor, c.passos.length]).toEqual(['encerrado', 'equipe', 'Caio', 3]);
    expect(lerAtendimento(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(lerAtendimento({ protocolo: 'x', setor: 'fiscal' })).toBeNull();
    expect(lerAtendimento({ protocolo: '2026-000001', setor: 'rh' })).toBeNull();
  });

  it('encerra sozinho só quando a última mensagem é da equipe e faz 3 dias', () => {
    const a = atendimentoAberto('2026-000008', 'dp', ['savio'], AGORA);
    const depois = (ms: number) => new Date(AGORA.getTime() + ms).toISOString();
    const daEquipe = [{ de: 'cliente', em: depois(1000) }, { de: 'equipe', em: depois(2000) }];
    expect(deveEncerrarSozinho(a, daEquipe, AGORA.getTime() + 2000 + ENCERRA_SEM_RESPOSTA_MS)).toBe(true);
    expect(deveEncerrarSozinho(a, daEquipe, AGORA.getTime() + ENCERRA_SEM_RESPOSTA_MS - 1)).toBe(false);
    // o robô falou depois: não muda nada. E só o robô falou: ninguém da equipe respondeu, não fecha
    expect(deveEncerrarSozinho(a, [...daEquipe, { de: 'robo', em: depois(3000) }], AGORA.getTime() + 2000 + ENCERRA_SEM_RESPOSTA_MS)).toBe(true);
    expect(deveEncerrarSozinho(a, [{ de: 'cliente', em: depois(0) }, { de: 'robo', em: depois(1000) }], AGORA.getTime() + 30 * 86400000)).toBe(false);
    // a última do cliente: ele espera a equipe, mesmo com o robô respondendo depois
    expect(deveEncerrarSozinho(a, [...daEquipe, { de: 'cliente', em: depois(3000) }, { de: 'robo', em: depois(4000) }], AGORA.getTime() + 10 * 86400000)).toBe(false);
    expect(deveEncerrarSozinho(a, [...daEquipe, { de: 'cliente', em: depois(3000) }], AGORA.getTime() + 10 * 86400000)).toBe(false);
    // sem mensagem depois de aberto, e encerrado, não fecha
    expect(deveEncerrarSozinho(a, [{ de: 'equipe', em: depois(-5000) }], AGORA.getTime() + 10 * 86400000)).toBe(false);
    expect(deveEncerrarSozinho(atendimentoEncerrado(a, AGORA, 'x', 'equipe'), daEquipe, AGORA.getTime() + 10 * 86400000)).toBe(false);
  });

  it('os textos ao cliente levam o número, o setor e quem responde', () => {
    const t = textoDoProtocoloAberto({ protocolo: '2026-000009', setor: 'fiscal', nomes: ['Ana Souza'], fora: '' });
    expect(t).toContain('Abrimos o atendimento *nº 2026-000009* com o *Fiscal*. Ana vai te responder por aqui.');
    expect(t).toContain('Guarde o número do protocolo');
    expect(textoDoProtocoloAberto({ protocolo: '2026-000009', setor: 'contabil', nomes: [], fora: 'Estamos fora do horário.', naoEntendi: true }))
      .toMatch(/^Desculpe, não consegui entender\. .*A equipe vai te responder por aqui\. Estamos fora do horário\./);
    expect(textoDoProtocoloAberto({ protocolo: '2026-000009', setor: 'dp', nomes: ['Savio', 'Ana'], fora: '', jaAberto: true })).toContain('continua aberto: avisamos de novo Savio e Ana');
    expect(textoDoEncaminhado('2026-000009', 'contabil', ['Caio'])).toBe('O seu atendimento *nº 2026-000009* foi encaminhado para o *Contábil*, com Caio. A resposta continua vindo por aqui.');
    expect(textoDoEncerrado('2026-000009', 'sem-resposta')).toContain('3 dias sem resposta');
  });

  it('a conversa guarda o atendimento quando chega mensagem, e a tela lê', () => {
    const a = atendimentoAberto('2026-000010', 'fiscal', ['ana'], AGORA);
    const doc = conversaComMensagem({ numero: '5538999991234', atendimento: a, atendimentos: [] }, '5538999991234', { de: 'cliente', texto: 'oi', em: AGORA.toISOString() });
    expect(doc.atendimento).toEqual(a);
    const tela = lerConversa('whatsapp-conversa-553899991234', doc);
    expect(tela.atendimento?.protocolo).toBe('2026-000010');
    expect(tela.atendimentos).toEqual([]);
  });

  it('o pedido na tela: aceito, fica com a pessoa e o nome "Contábil · Felipe"; transferido, pede de novo', () => {
    const agora = new Date('2026-12-10T18:40:00Z');
    const nomeDe = (u: string) => ({ u1: 'Felipe Souza', u2: 'Ana', u3: 'Bruno' } as Record<string, string>)[u] || '';
    const aberto = P.atendimentoAberto('2026-000001', 'contabil', ['u1'], agora);
    expect(P.pedidoNaTela(aberto, 'u1')).toBe(true);
    expect(P.pedidoNaTela(aberto, 'u2')).toBe(false);
    expect(P.nomeDoAtendimento(aberto, nomeDe)).toBe('Contábil · Felipe');
    expect(P.nomeDoAtendimento(P.atendimentoAberto('2026-000001', 'fiscal', ['u2', 'u3'], agora), nomeDe)).toBe('Fiscal');
    const aceito = P.atendimentoAceito(P.atendimentoAberto('2026-000001', 'contabil', ['u1', 'u3'], agora), { uid: 'u3', nome: 'Bruno Lima' }, agora);
    expect(aceito.responsaveis).toEqual(['u3']);
    expect(P.pedidoNaTela(aceito, 'u3')).toBe(false);
    expect(P.nomeDoAtendimento(aceito, nomeDe)).toBe('Contábil · Bruno');
    expect(aceito.passos.map(p => p.tipo)).toEqual(['aberto', 'aceito']);
    // gravado e lido de volta
    expect(P.lerAtendimento(JSON.parse(JSON.stringify(aceito)))?.aceitoPor).toEqual({ uid: 'u3', nome: 'Bruno Lima', em: agora.toISOString() });
    const passado = P.atendimentoEncaminhado(aceito, 'fiscal', ['u2'], agora, 'Bruno');
    expect(passado.aceitoPor).toBeUndefined();
    expect(P.pedidoNaTela(passado, 'u2')).toBe(true);
    expect(P.textoDoAceito('2026-000001', 'contabil', 'Felipe Souza')).toBe('✅ *Felipe*, do *Contábil*, já está com o seu atendimento *nº 2026-000001*. Pode falar por aqui.');
  });

  it('a assinatura da resposta leva o setor do atendimento aberto', () => {
    expect(comNomeDaPessoa('oi', 'Felipe Souza', 'Contábil')).toBe('*Felipe · Contábil · Nilma Contabilidade*\n\noi');
    expect(comNomeDaPessoa('oi', 'Felipe Souza')).toBe('*Felipe · Nilma Contabilidade*\n\noi');
  });
});
