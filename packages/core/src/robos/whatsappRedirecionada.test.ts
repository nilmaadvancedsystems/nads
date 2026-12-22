import { describe, expect, it } from 'vitest';
import { lerRedirecionada, redirecionadaNaTela } from './whatsappProtocolo';
import { conversaComMensagem, lerConversa } from './whatsappAtendimento';

const MARCA = { por: 'Gustavo.S', porUid: 'gus', para: ['fel'], nota: 'Quer o balancete de novembro', em: '2026-12-22T18:00:00.000Z', setor: 'contabil' as const };

describe('redirecionar a conversa sem protocolo (22/12/2026)', () => {
  it('a marca guardada: precisa de para quem e de quando; a nota é cortada', () => {
    expect(lerRedirecionada(MARCA)).toEqual(MARCA);
    expect(lerRedirecionada({ ...MARCA, para: [] })).toBeNull();
    expect(lerRedirecionada({ ...MARCA, em: '' })).toBeNull();
    expect(lerRedirecionada(null)).toBeNull();
    expect(lerRedirecionada({ ...MARCA, setor: 'outro', nota: 'x'.repeat(5000) })?.setor).toBeUndefined();
  });

  it('aparece para quem recebeu (e para quem vê todas), nunca para quem passou', () => {
    const msgs = [{ de: 'cliente', em: '2026-12-22T17:59:00.000Z' }];
    expect(redirecionadaNaTela(MARCA, msgs, 'fel', false)).toEqual(MARCA);
    expect(redirecionadaNaTela(MARCA, msgs, 'ana', false)).toBeNull();
    expect(redirecionadaNaTela(MARCA, msgs, 'ana', true)).toEqual(MARCA);
    expect(redirecionadaNaTela(MARCA, msgs, 'gus', true)).toBeNull();
    expect(redirecionadaNaTela(null, msgs, 'fel', true)).toBeNull();
  });

  it('some quando alguém da equipe responde depois dela; a mensagem do cliente não tira', () => {
    expect(redirecionadaNaTela(MARCA, [{ de: 'cliente', em: '2026-12-22T18:05:00.000Z' }], 'fel', false)).toEqual(MARCA);
    expect(redirecionadaNaTela(MARCA, [{ de: 'equipe', em: '2026-12-22T17:00:00.000Z' }], 'fel', false)).toEqual(MARCA);
    expect(redirecionadaNaTela(MARCA, [{ de: 'equipe', em: '2026-12-22T18:05:00.000Z' }], 'fel', false)).toBeNull();
  });

  it('a marca fica na conversa quando chega mensagem nova, e a tela lê', () => {
    const antes = { tipo: 'whatsapp-conversa', numero: '5538999990000', empresa: 'Padaria Boa', codigo: '123', mensagens: [], redirecionada: MARCA };
    const nova = conversaComMensagem(antes, '5538999990000', { de: 'cliente', texto: 'oi', em: '2026-12-22T18:10:00.000Z' }, null, '');
    expect((nova as { redirecionada?: unknown }).redirecionada).toEqual(MARCA);
    expect(lerConversa('x', nova).redirecionada).toEqual(MARCA);
    expect(lerConversa('x', { ...nova, redirecionada: undefined }).redirecionada).toBeNull();
  });
});

describe('o cliente novo aparece para todo mundo (22/12/2026)', () => {
  it('quem cuida dos sem cadastro: os três setores e os Diretores, só os ativos', async () => {
    const { quemCuidaDosSemCadastro } = await import('./whatsappParaAPessoa');
    const equipe = [
      { uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] },
      { uid: 'ana', nome: 'Ana', roles: ['staff', 'fiscal'] },
      { uid: 'sav', nome: 'Sávio', departamento: 'dp' },
      { uid: 'nil', nome: 'Nilma', nivel: 'dono', roles: ['admin'] },
      { uid: 'boy', nome: 'Jonas', roles: ['office_boy'] },
      { uid: 'ex', nome: 'Pedro', departamento: 'fiscal', ativo: false },
    ];
    expect(quemCuidaDosSemCadastro(equipe)).toEqual(['vit', 'ana', 'sav', 'nil']);
  });
});
