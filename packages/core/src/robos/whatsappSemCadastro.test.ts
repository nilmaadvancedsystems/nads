import { describe, expect, it } from 'vitest';
import { doSetorSemEmpresa, passoSemCadastro, PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, PERGUNTA_VALE_MS } from './whatsappSemCadastro';
import { quemFoiCitado } from './whatsappComQuem';

const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'bia', nome: 'Bia', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'sav', nome: 'Sávio', departamento: 'dp', roles: ['staff'] },
  { uid: 'ex', nome: 'Pedro', departamento: 'fiscal', roles: ['staff'], ativo: false },
];
const AGORA = Date.UTC(2026, 11, 22, 17, 48);

describe('o número sem cadastro: "com quem você trata esse assunto?" (22/12/2026)', () => {
  it('a primeira mensagem recebe só a pergunta, nunca nada de documento', () => {
    const p = passoSemCadastro(null, 'Tinha me pedido alguns extratos', AGORA, EQUIPE);
    expect(p).toEqual({ responder: PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, alvo: null, guardar: { avisoEm: AGORA, semCadastro: 'perguntou' } });
    expect(PERGUNTA_A_QUEM_NAO_TEM_CADASTRO).toMatch(/Com quem do escritório você trata esse assunto\?/);
    expect(PERGUNTA_A_QUEM_NAO_TEM_CADASTRO).not.toMatch(/extrato|guia|boleto/i);
  });

  it('a resposta com o nome ou com o setor passa a conversa', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    const depois = AGORA + 60000;
    expect(passoSemCadastro(perguntou, 'é com a Ana do fiscal', depois, EQUIPE)).toEqual({
      responder: 'Certo! Já avisei *Ana*, que te responde por aqui.', alvo: { uids: ['ana'], setor: 'fiscal', nome: 'Ana' }, guardar: { avisoEm: depois, semCadastro: 'passou' },
    });
    expect(passoSemCadastro(perguntou, 'sempre falo com o savio', depois, EQUIPE)?.alvo?.uids).toEqual(['sav']);
    expect(passoSemCadastro(perguntou, 'com o pessoal do DP', depois, EQUIPE)).toMatchObject({ responder: 'Certo! Já avisei o *DP*, alguém de lá te responde por aqui.', alvo: { uids: [], setor: 'dp' } });
    expect(passoSemCadastro(perguntou, 'departamento pessoal', depois, EQUIPE)?.alvo?.setor).toBe('dp');
  });

  it('sem nome que o robô conheça, fica com a equipe e ele não insiste', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    expect(passoSemCadastro(perguntou, 'não sei, é sobre abrir uma empresa', AGORA + 1, EQUIPE)).toEqual({
      responder: 'Certo! Avisei a equipe, que te responde por aqui.', alvo: null, guardar: { avisoEm: AGORA + 1, semCadastro: 'passou' },
    });
    // quem saiu da equipe não conta
    expect(passoSemCadastro(perguntou, 'com o Pedro', AGORA + 1, EQUIPE)?.alvo).toBeNull();
  });

  it('depois de passar, silêncio por um dia; no dia seguinte a pergunta volta', () => {
    const passou = { avisoEm: AGORA, semCadastro: 'passou' as const };
    expect(passoSemCadastro(passou, 'alguém?', AGORA + 3600000, EQUIPE)).toBeNull();
    expect(passoSemCadastro(passou, 'queria falar com o Vitor', AGORA + 3600000, EQUIPE)).toBeNull();
    expect(passoSemCadastro(passou, 'oi', AGORA + PERGUNTA_VALE_MS + 1, EQUIPE)?.guardar.semCadastro).toBe('perguntou');
    // a pergunta sem resposta também vence: a mensagem do dia seguinte não é tratada como resposta
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'bom dia', AGORA + PERGUNTA_VALE_MS + 1, EQUIPE)?.responder).toBe(PERGUNTA_A_QUEM_NAO_TEM_CADASTRO);
  });

  it('quem já chega pedindo a pessoa não recebe a pergunta; o "obrigado" solto, nada', () => {
    expect(passoSemCadastro(null, 'Queria falar com o Vitor', AGORA, EQUIPE)).toMatchObject({ responder: 'Certo! Já avisei *Vitor*, que te responde por aqui.', guardar: { semCadastro: 'passou' } });
    expect(passoSemCadastro(null, 'obrigado', AGORA, EQUIPE)).toBeNull();
    // na primeira mensagem, o nome no meio da frase não é pedido
    expect(passoSemCadastro(null, 'a Ana me mandou um boleto ontem e não consegui abrir', AGORA, EQUIPE)?.guardar.semCadastro).toBe('perguntou');
  });

  it('o setor sem empresa é o setor inteiro, só os ativos', () => {
    expect(doSetorSemEmpresa(EQUIPE, 'fiscal')).toEqual(['ana', 'bia']);
    expect(doSetorSemEmpresa(EQUIPE, null)).toEqual([]);
  });

  it('quemFoiCitado: a pessoa vale mais que o setor, e a frase sem ninguém é null', () => {
    expect(quemFoiCitado('é do fiscal, com a Bia', EQUIPE)).toEqual({ uids: ['bia'], setor: 'fiscal', nome: 'Bia' });
    expect(quemFoiCitado('contabilidade', EQUIPE)).toEqual({ uids: [], setor: 'contabil', nome: '' });
    expect(quemFoiCitado('não lembro o nome', EQUIPE)).toBeNull();
  });

  it('o nome recusado, o do próprio cliente e o de lugar não levam a conversa (a prova das 186 frases)', () => {
    const E = [...EQUIPE, { uid: 'fel', nome: 'Felipe', departamento: 'fiscal' }, { uid: 'an2', nome: 'Ana Clara', departamento: 'dp' }, { uid: 'vic', nome: 'Vitória', departamento: 'dp' }];
    for (const t of ['não é com o Felipe', 'menos o Felipe', 'aqui é o Vitor da padaria', 'sou a Ana, da loja de roupas', 'meu nome é Felipe', 'moro em Vitória da Conquista', 'Mercado Vitória', 'é a rescisão da Ana, minha funcionária', 'não é o fiscal']) expect([t, quemFoiCitado(t, E)]).toEqual([t, null]);
    const quem = (t: string) => { const c = quemFoiCitado(t, E); return c?.uids.join() || c?.setor; };
    expect(quem('não é com o Felipe, é com o Vitor')).toBe('vit');
    expect(quem('não, é com o Vitor')).toBe('vit');
    expect(quem('aqui é com o Vitor')).toBe('vit');
    expect(quem('não é fiscal, é contábil')).toBe('contabil');
    expect(quem('o Felipe saiu de férias, quero a Bia')).toBe('bia');
    // duas Anas: o setor dito escolhe
    expect(quem('é com a Ana do fiscal')).toBe('ana');
    expect(quem('a Ana da folha')).toBe('an2');
    expect(quem('pessoal da folha')).toBe('dp');
    expect(passoSemCadastro(null, 'não quero falar com o Felipe', AGORA, E)?.guardar.semCadastro).toBe('perguntou');
  });

  it('o "oi" e o "ok" depois da pergunta não a encerram', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    for (const t of ['oi', 'ok', '👍', '?']) expect(passoSemCadastro(perguntou, t, AGORA + 1, EQUIPE)).toBeNull();
  });
});
