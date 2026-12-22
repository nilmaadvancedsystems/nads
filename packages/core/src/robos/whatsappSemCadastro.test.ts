import { describe, expect, it } from 'vitest';
import { doSetorSemEmpresa, passoSemCadastro, setorDeQuemNaoTemCadastro, ENQUETE_DO_ASSUNTO, FRASES_DO_REFORCO, type GuardadoSemCadastro, PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, PERGUNTA_VALE_MS } from './whatsappSemCadastro';
import { quemFoiCitado } from './whatsappComQuem';

const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'bia', nome: 'Bia', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'sav', nome: 'Sávio', departamento: 'dp', roles: ['staff'] },
  { uid: 'ex', nome: 'Pedro', departamento: 'fiscal', roles: ['staff'], ativo: false },
];
const AGORA = Date.UTC(2026, 11, 22, 17, 48);
const SAUDACAO = 'Olá, boa tarde!';

describe('o número sem cadastro: "qual assunto você gostaria de tratar?" (22/12/2026)', () => {
  it('a primeira mensagem recebe só a pergunta: sem falar do cadastro, de setor nem de documento', () => {
    expect(passoSemCadastro(null, 'Oi', AGORA, EQUIPE)).toEqual({ responder: SAUDACAO, enquete: ENQUETE_DO_ASSUNTO, alvo: null, guardar: { avisoEm: AGORA, semCadastro: 'perguntou', assunto: '' } });
    expect(ENQUETE_DO_ASSUNTO.pergunta).toBe('Tudo bem? Qual assunto gostaria de tratar?');
    expect(SAUDACAO + PERGUNTA_A_QUEM_NAO_TEM_CADASTRO).not.toMatch(/cadastro|setor|fiscal|cont[aá]bil|DP|extrato|guia|boleto/i);
  });

  it('o assunto acha o setor, e o cliente não lê o setor', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    for (const [t, setor] of [['a guia do DAS', 'fiscal'], ['preciso do das', 'fiscal'], ['uma nota que emiti errada', 'fiscal'], ['imposto', 'fiscal'], ['sou MEI e quero uma ajuda', 'fiscal'],
      ['férias de uma funcionária', 'dp'], ['quero contratar uma pessoa', 'dp'], ['folha', 'dp'],
      ['imposto de renda', 'contabil'], ['quero abrir uma empresa', 'contabil'], ['dar baixa no CNPJ', 'contabil'], ['extrato do banco', 'contabil']] as const) {
      expect([t, passoSemCadastro(perguntou, t, AGORA + 60000, EQUIPE)]).toEqual([t, {
        responder: 'Certo, obrigada! 😊', depois: 'Já avisei a equipe, que te responde por aqui.', alvo: { uids: [], setor, nome: '' }, guardar: { avisoEm: AGORA + 60000, semCadastro: 'passou', assunto: '' },
      }]);
    }
    // não dá para saber, ou fala de dois: fica com a equipe
    for (const t of ['preciso de ajuda', 'cadê a lista das empresas', 'a folha não bate com o extrato', '']) expect([t, setorDeQuemNaoTemCadastro(t)]).toEqual([t, null]);
  });

  it('quem já chega com o assunto não recebe a pergunta', () => {
    expect(passoSemCadastro(null, 'Tinha me pedido alguns extratos', AGORA, EQUIPE)).toMatchObject({ responder: 'Olá, boa tarde!', depois: 'Já avisei a equipe, que te responde por aqui.', alvo: { setor: 'contabil' }, guardar: { semCadastro: 'passou' } });
  });

  it('quem falou com alguém da equipe nestes dias segue com a pessoa, mesmo dizendo o assunto', () => {
    const comEla = { avisoEm: 0, pessoa: { uid: 'ana', em: AGORA - 3600000 } };
    expect(passoSemCadastro(comEla, 'segue o extrato', AGORA, EQUIPE)).toBeNull();
    expect(passoSemCadastro(comEla, 'oi', AGORA, EQUIPE)).toBeNull();
  });

  it('o "oi" depois da pergunta não conta como resposta, e o "menu" recomeça', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    expect(passoSemCadastro(perguntou, 'tudo bem?', AGORA + 30000, EQUIPE)).toBeNull();
    expect(passoSemCadastro(perguntou, 'oi', AGORA + 5 * 60000, EQUIPE)?.enquete).toBe(ENQUETE_DO_ASSUNTO);
    expect(passoSemCadastro(perguntou, 'ok', AGORA + 30000, EQUIPE)).toBeNull();
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'passou' }, 'menu', AGORA + 60000, EQUIPE)?.guardar.semCadastro).toBe('perguntou');
  });

  it('a resposta com o nome ou com o setor passa a conversa', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    const depois = AGORA + 60000;
    expect(passoSemCadastro(perguntou, 'é com a Ana do fiscal', depois, EQUIPE)).toEqual({
      responder: 'Certo, obrigada! 😊', depois: 'Já avisei *Ana*, que te responde por aqui.', alvo: { uids: ['ana'], setor: 'fiscal', nome: 'Ana' }, guardar: { avisoEm: depois, semCadastro: 'passou', assunto: '' },
    });
    expect(passoSemCadastro(perguntou, 'sempre falo com o savio', depois, EQUIPE)?.alvo?.uids).toEqual(['sav']);
    expect(passoSemCadastro(perguntou, 'com o pessoal do DP', depois, EQUIPE)).toMatchObject({ responder: 'Certo, obrigada! 😊', depois: 'Já avisei a equipe, que te responde por aqui.', alvo: { uids: [], setor: 'dp' } });
    expect(passoSemCadastro(perguntou, 'departamento pessoal', depois, EQUIPE)?.alvo?.setor).toBe('dp');
  });

  it('sem nome que o robô conheça, fica com a equipe e ele não insiste', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    expect(passoSemCadastro(perguntou, 'não sei explicar direito', AGORA + 1, EQUIPE)).toEqual({
      responder: 'Certo, obrigada! 😊', depois: 'Já avisei a equipe, que te responde por aqui.', alvo: null, guardar: { avisoEm: AGORA + 1, semCadastro: 'passou', assunto: '' },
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
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'bom dia', AGORA + PERGUNTA_VALE_MS + 1, EQUIPE)?.enquete).toBe(ENQUETE_DO_ASSUNTO);
  });

  it('quem já chega pedindo a pessoa não recebe a pergunta; o "obrigado" solto, nada', () => {
    expect(passoSemCadastro(null, 'Queria falar com o Vitor', AGORA, EQUIPE)).toMatchObject({ responder: 'Olá, boa tarde!', depois: 'Já avisei *Vitor*, que te responde por aqui.', guardar: { semCadastro: 'passou' } });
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

  it('a saudação segue a hora de Brasília', () => {
    const as = (h: number) => passoSemCadastro(null, 'oi', Date.UTC(2026, 11, 22, h + 3), EQUIPE)?.responder.split('!')[0];
    expect([as(9), as(15), as(20)]).toEqual(['Olá, bom dia', 'Olá, boa tarde', 'Olá, boa noite']);
  });

  it('o toque na enquete leva ao setor do assunto, sem o cliente ler o setor; "Outro assunto" pede para contar', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    const setores = ENQUETE_DO_ASSUNTO.opcoes.map(o => passoSemCadastro(perguntou, o.digita, AGORA + 1, EQUIPE)?.alvo?.setor);
    expect(setores).toEqual(['fiscal', 'dp', 'contabil', 'contabil', undefined]);
    expect(ENQUETE_DO_ASSUNTO.opcoes.map(o => o.rotulo).join(' ')).not.toMatch(/setor|departamento|\bDP\b/i);
    const outro = passoSemCadastro(perguntou, 'Outro assunto', AGORA + 1, EQUIPE);
    expect(outro).toEqual({ responder: 'Claro! 😊', depois: 'Me conta em poucas palavras o que você precisa?', alvo: null, guardar: { avisoEm: AGORA + 1, semCadastro: 'perguntou', assunto: '' } });
    // depois de contar, vai para a equipe
    expect(passoSemCadastro(outro!.guardar, 'é um caso complicado', AGORA + 2, EQUIPE)?.guardar.semCadastro).toBe('passou');
    // já passou: o segundo toque não chama de novo
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'passou' }, 'Funcionários, folha e férias', AGORA + 1, EQUIPE)).toBeNull();
  });

  it('o "oi" e o "ok" depois da pergunta não a encerram', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    for (const t of ['oi', 'ok', '👍', '?']) expect(passoSemCadastro(perguntou, t, AGORA + 1, EQUIPE)).toBeNull();
  });
});

describe('o reforço do assunto escolhido (22/12/2026, "reforce o que ele selecionou de maneira gentil")', () => {
  const toque = (g: GuardadoSemCadastro, voto: string, agora: number, sorteio = 0) => passoSemCadastro(g, voto, agora, EQUIPE, { voto, sorteio });
  const BALANCETE = 'Balancete, balanço e extratos', FOLHA = 'Funcionários, folha e férias';
  const perguntou: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou' };

  it('são 20 frases diferentes, sem dois-pontos, cada uma com o assunto', () => {
    expect(new Set(FRASES_DO_REFORCO).size).toBe(20);
    for (const f of FRASES_DO_REFORCO) { expect(f.split('{assunto}')).toHaveLength(2); expect(f).not.toContain(':'); }
  });
  it('repete o que ele escolheu, natural, e o sorteio alcança da primeira à última', () => {
    expect(toque(perguntou, BALANCETE, AGORA + 1)).toMatchObject({ responder: 'Certinho! Vamos falar de balancete, balanço e extratos.', depois: 'Já avisei a equipe, que te responde por aqui.' });
    expect(toque(perguntou, FOLHA, AGORA + 1, 0.999)?.responder).toBe('Combinado, então! Vamos conversar sobre funcionários, folha e férias.');
  });
  it('mudou de assunto no meio: confirma a troca e vai para quem cuida do novo; o mesmo voto de novo, nada', () => {
    const g: GuardadoSemCadastro = { ...toque(perguntou, BALANCETE, AGORA + 1)!.guardar, pessoa: { uid: 'ana', em: AGORA + 1 } };
    expect(toque(g, BALANCETE, AGORA + 5000)).toBeNull();
    expect(toque(g, FOLHA, AGORA + 5000)).toMatchObject({ responder: 'Sem problema! Então vamos falar de funcionários, folha e férias.', alvo: { setor: 'dp' }, guardar: { assunto: FOLHA } });
    expect(toque(g, 'Outro assunto', AGORA + 5000)?.responder).toBe('Claro! 😊');
  });
  it('alguém da equipe já respondeu: a conversa é dela, a Sona não fala por cima', () => {
    expect(toque({ avisoEm: AGORA, semCadastro: 'passou', assunto: BALANCETE, pessoa: { uid: 'ana', em: AGORA + 4000 } }, FOLHA, AGORA + 5000)).toBeNull();
  });
});
