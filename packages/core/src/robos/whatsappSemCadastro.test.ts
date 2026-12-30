import { vozDaSona } from './whatsappJeitoDaSona';
import { describe, expect, it } from 'vitest';
import { agradecimento, doSetorSemEmpresa, enqueteDaPessoa, escolheuAPessoa, FRASES_DO_AGRADECIMENTO, mensagemDoProtocolo, passoSemCadastro, pedidoDeQuemNaoTemCadastro, SEM_PREFERENCIA, setorDeQuemNaoTemCadastro, ENQUETE_DO_ASSUNTO, PERGUNTAS_DO_ASSUNTO, FRASES_DO_REFORCO, type GuardadoSemCadastro, PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, PERGUNTA_VALE_MS } from './whatsappSemCadastro';
import { quemFoiCitado } from './whatsappComQuem';

const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'bia', nome: 'Bia', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'sav', nome: 'Sávio', departamento: 'dp', roles: ['staff'] },
  { uid: 'ex', nome: 'Pedro', departamento: 'fiscal', roles: ['staff'], ativo: false },
];
const AGORA = Date.UTC(2026, 11, 22, 17, 48);
const SAUDACAO = 'Boa tarde, tudo bem?';
const CUMPRIMENTOU = { avisoEm: AGORA, semCadastro: 'cumprimentou' as const };

describe('o número sem cadastro: "qual assunto você gostaria de tratar?" (22/12/2026)', () => {
  it('a primeira mensagem é só o "tudo bem?", e a Sona espera: sem falar do cadastro, de setor nem de documento', () => {
    expect(passoSemCadastro(null, 'Oi', AGORA, EQUIPE)).toEqual({ responder: SAUDACAO, alvo: null, guardar: { avisoEm: AGORA, semCadastro: 'cumprimentou', assunto: '' } });
    expect(ENQUETE_DO_ASSUNTO.pergunta).toBe('Qual assunto gostaria de tratar?');
    expect(SAUDACAO + PERGUNTA_A_QUEM_NAO_TEM_CADASTRO).not.toMatch(/cadastro|setor|fiscal|cont[aá]bil|DP|extrato|guia|boleto/i);
  });

  it('o assunto acha o setor, e o cliente não lê o setor', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    for (const [t, setor] of [['a guia do DAS', 'fiscal'], ['preciso do das', 'fiscal'], ['uma nota que emiti errada', 'fiscal'], ['imposto', 'fiscal'], ['sou MEI e quero uma ajuda', 'fiscal'],
      ['férias de uma funcionária', 'dp'], ['quero contratar uma pessoa', 'dp'], ['folha', 'dp'],
      ['imposto de renda', 'contabil'], ['quero abrir uma empresa', 'contabil'], ['dar baixa no CNPJ', 'contabil'], ['extrato do banco', 'contabil']] as const) {
      expect([t, passoSemCadastro(perguntou, t, AGORA + 60000, EQUIPE)]).toEqual([t, {
        responder: 'Claro! 😊', escolher: setor, alvo: null, guardar: { avisoEm: AGORA + 60000, semCadastro: 'escolhendo', assunto: '', setor, disse: t },
      }]);
    }
    // não dá para saber, ou fala de dois: fica com a equipe
    for (const t of ['preciso de ajuda', 'cadê a lista das empresas', 'a folha não bate com o extrato', '']) expect([t, setorDeQuemNaoTemCadastro(t)]).toEqual([t, null]);
  });

  it('quem já chega com o assunto não recebe a pergunta', () => {
    expect(passoSemCadastro(null, 'Tinha me pedido alguns extratos', AGORA, EQUIPE)).toMatchObject({ responder: SAUDACAO, escolher: 'contabil', alvo: null, guardar: { semCadastro: 'escolhendo', disse: 'Tinha me pedido alguns extratos' } });
  });

  it('quem falou com alguém da equipe nestes dias segue com a pessoa, mesmo dizendo o assunto', () => {
    const comEla = { avisoEm: 0, pessoa: { uid: 'ana', em: AGORA - 3600000 } };
    expect(passoSemCadastro(comEla, 'segue o extrato', AGORA, EQUIPE)).toBeNull();
    expect(passoSemCadastro(comEla, 'oi', AGORA, EQUIPE)).toBeNull();
  });

  it('o "oi" depois da pergunta não conta como resposta, e o "menu" recomeça', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    expect(passoSemCadastro(perguntou, 'oi, bom dia', AGORA + 30000, EQUIPE)).toBeNull();
    expect(passoSemCadastro(perguntou, 'oi', AGORA + 5 * 60000, EQUIPE)?.enquete).toEqual(ENQUETE_DO_ASSUNTO);
    expect(passoSemCadastro(perguntou, 'ok', AGORA + 30000, EQUIPE)).toBeNull();
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'passou' }, 'menu', AGORA + 60000, EQUIPE)?.guardar.semCadastro).toBe('passou');   // com alguém chamado, é aguardar
  });

  it('a resposta com o nome ou com o setor passa a conversa', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    const depois = AGORA + 60000;
    expect(passoSemCadastro(perguntou, 'é com a Ana do fiscal', depois, EQUIPE)).toEqual({
      responder: 'Já chamei *Ana*, que está vindo falar com você.', alvo: { uids: ['ana'], setor: 'fiscal', nome: 'Ana' }, guardar: { avisoEm: depois, semCadastro: 'passou', assunto: '', setor: 'fiscal', quem: 'Ana', disse: 'é com a Ana do fiscal' },
    });
    expect(passoSemCadastro(perguntou, 'sempre falo com o savio', depois, EQUIPE)?.alvo?.uids).toEqual(['sav']);
    expect(passoSemCadastro(perguntou, 'com o pessoal do DP', depois, EQUIPE)).toMatchObject({ responder: 'Claro! 😊', escolher: 'dp', alvo: null });
    expect(passoSemCadastro(perguntou, 'departamento pessoal', depois, EQUIPE)?.escolher).toBe('dp');
  });

  it('sem nome que o robô conheça, fica com a equipe e ele não insiste', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    // 23/12/2026 (as personas): o "já chamei a equipe" sem protocolo deixava o cliente sem saída; agora o atendimento abre
    expect(passoSemCadastro(perguntou, 'não sei explicar direito', AGORA + 1, EQUIPE)).toEqual({
      responder: 'Já chamei a equipe, que está vindo falar com você.', alvo: { uids: [], setor: 'contabil', nome: '' }, guardar: { avisoEm: AGORA + 1, semCadastro: 'passou', assunto: '', setor: 'contabil', quem: '', disse: 'não sei explicar direito' },
    });
    // com poucas palavras, ela pede uma vez para contar de novo; na segunda, abre com o que ele escreveu
    const pediu = passoSemCadastro(perguntou, 'isso', AGORA + 1, EQUIPE)!;
    expect(pediu).toMatchObject({ depois: 'Pode me contar com outras palavras o que você precisa?', alvo: null, guardar: { semCadastro: 'perguntou', naoEntendi: true } });
    expect(passoSemCadastro(pediu.guardar, 'aquilo lá', AGORA + 9000, EQUIPE)).toMatchObject({ alvo: { uids: [], setor: 'contabil' }, guardar: { semCadastro: 'passou', disse: 'isso\naquilo lá' } });
    // o número da opção vale como o toque
    expect(passoSemCadastro(perguntou, '3', AGORA + 1, EQUIPE)?.guardar).toMatchObject({ setor: 'dp' });
    expect(passoSemCadastro(perguntou, 'opção 3', AGORA + 1, EQUIPE)?.guardar).toMatchObject({ setor: 'dp' });
    // quem saiu da equipe não conta
    expect(passoSemCadastro(perguntou, 'com o Pedro', AGORA + 1, EQUIPE)?.alvo).toBeNull();
  });

  it('depois de passar, silêncio por um dia; no dia seguinte a pergunta volta', () => {
    const passou = { avisoEm: AGORA, semCadastro: 'passou' as const };
    // quem espera e pergunta se tem alguém ouve que ela está ali (23/12/2026), no máximo a cada 2 minutos
    const aqui = passoSemCadastro(passou, 'alguém?', AGORA + 3600000, EQUIPE)!;
    expect(aqui).toMatchObject({ alvo: null, guardar: { semCadastro: 'passou', avisoEm: AGORA, aquiEm: AGORA + 3600000 } });
    expect(passoSemCadastro({ ...passou, ...aqui.guardar }, 'alguém?', AGORA + 3600000 + 30000, EQUIPE)).toBeNull();
    expect(passoSemCadastro(passou, 'segue o comprovante', AGORA + 3600000, EQUIPE)).toBeNull();
    for (const t of ['bom dia, alguém já pode me atender?', 'oi, receberam os documentos que mandei ontem?', '?', 'e agora?', 'alguma novidade', 'MINHA FILHA A FABIANA NAO VEM']) expect([t, passoSemCadastro(passou, t, AGORA + 3600000, EQUIPE)?.guardar.aquiEm]).toEqual([t, AGORA + 3600000]);
    expect(passoSemCadastro(passou, 'queria falar com o Vitor', AGORA + 3600000, EQUIPE)).toMatchObject({ alvo: null, guardar: { semCadastro: 'passou', avisos: 1 } });
    expect(passoSemCadastro(passou, 'oi', AGORA + PERGUNTA_VALE_MS + 1, EQUIPE)?.guardar.semCadastro).toBe('cumprimentou');
    // a pergunta sem resposta também vence: a mensagem do dia seguinte não é tratada como resposta
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'bom dia', AGORA + PERGUNTA_VALE_MS + 1, EQUIPE)).toMatchObject({ responder: SAUDACAO, guardar: { semCadastro: 'cumprimentou' } });
  });

  it('quem já chega pedindo a pessoa não recebe a pergunta; o "obrigado" solto, nada', () => {
    expect(passoSemCadastro(null, 'Queria falar com o Vitor', AGORA, EQUIPE)).toMatchObject({ responder: SAUDACAO, depois: 'Já chamei *Vitor*, que está vindo falar com você.', guardar: { semCadastro: 'passou' } });
    expect(passoSemCadastro(null, 'obrigado', AGORA, EQUIPE)).toBeNull();
    // na primeira mensagem, o nome no meio da frase não é pedido
    expect(passoSemCadastro(null, 'a Ana me mandou um boleto ontem e não consegui abrir', AGORA, EQUIPE)?.guardar).toMatchObject({ semCadastro: 'cumprimentou', disse: 'a Ana me mandou um boleto ontem e não consegui abrir' });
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
    expect(passoSemCadastro(null, 'não quero falar com o Felipe', AGORA, E)?.guardar.semCadastro).toBe('cumprimentou');
  });

  it('a primeira mensagem é sempre a mesma; só a pergunta do assunto varia, em 10 (23/12/2026)', () => {
    const saiu = Array.from({ length: 100 }, (_, k) => passoSemCadastro(CUMPRIMENTOU, 'sim', AGORA, EQUIPE, { sorteio: (k * 0.6180339) % 1 })!);
    expect(new Set(saiu.map((_, k) => passoSemCadastro(null, 'oi', AGORA, EQUIPE, { sorteio: k / 100 })!.responder))).toEqual(new Set([SAUDACAO]));
    expect([new Set(saiu.map(p => p.enquete!.pergunta)).size, new Set(PERGUNTAS_DO_ASSUNTO).size]).toEqual([10, 10]);
    for (const p of saiu) expect(p.responder + p.enquete!.pergunta).not.toMatch(/[{}:"!]|setor|cadastro/);
  });
  it('espera a resposta ao "tudo bem?" e só então manda a enquete (23/12/2026)', () => {
    const diz = (t: string) => passoSemCadastro(CUMPRIMENTOU, t, AGORA + 30000, EQUIPE);
    for (const [t, r] of [['Tudo bem, e você?', 'Tudo ótimo por aqui, obrigada por perguntar. 😊'], ['e vc?', 'Tudo ótimo por aqui, obrigada por perguntar. 😊'], ['tudo sim', 'Que bom. 😊'], ['Sim', 'Que bom. 😊'],
      ['graças a Deus', 'Que bom. 😊'], ['👍', 'Que bom. 😊'], ['ok', 'Que bom. 😊'], ['Oi', 'Que bom falar com você. 😊'], ['bom dia', 'Que bom falar com você. 😊']] as const)
      expect([t, diz(t)]).toEqual([t, { responder: r, enquete: { ...ENQUETE_DO_ASSUNTO, pergunta: expect.any(String) }, alvo: null, guardar: { avisoEm: AGORA + 30000, semCadastro: 'perguntou', assunto: '' } }]);
    expect(diz('mais ou menos')).toMatchObject({ responder: expect.stringMatching(/^Poxa/), enquete: { tipo: 'assunto' } });
    // o pedido que ela não reconhece segue para quem atender (23/12/2026); o desabafo não leva "claro" nem carinha
    expect(diz('queria uma informação')).toMatchObject({ responder: 'Claro! 😊', enquete: { tipo: 'assunto' }, guardar: { semCadastro: 'perguntou', disse: 'queria uma informação' } });
    expect(diz('hoje o dia tá puxado demais')).toMatchObject({ responder: expect.stringMatching(/^(Imagino|Nossa|Poxa)/), enquete: { tipo: 'assunto' } });
    expect(diz('na luta')).toMatchObject({ responder: expect.stringMatching(/^Poxa/) });
    expect(diz('você é um robô?')).toMatchObject({ responder: 'Sou a assistente virtual do escritório 😊', enquete: { tipo: 'assunto' }, guardar: { semCadastro: 'perguntou' } });
    // quem já diz o que quer, com quem, ou reclama, segue sem a enquete dos assuntos
    expect(diz('tudo bem, preciso de uma guia')).toMatchObject({ responder: 'Claro! 😊', escolher: 'fiscal' });
    expect(diz('quero falar com a Bia')?.alvo?.uids).toEqual(['bia']);
    expect(diz('vou no Procon')?.urgente).toBe('reclamou');
    // o que ele escreveu antes da enquete chega a quem atende
    const antes = passoSemCadastro(null, 'queria uma informação', AGORA, EQUIPE)!;
    const pergunta = passoSemCadastro(antes.guardar, 'tudo bem', AGORA + 9000, EQUIPE)!;
    expect(passoSemCadastro(pergunta.guardar, 'Funcionários', AGORA + 20000, EQUIPE)?.guardar).toMatchObject({ setor: 'dp', disse: 'queria uma informação' });
    // o "menu" não espera: a saudação e a enquete
    expect(passoSemCadastro(null, 'menu', AGORA, EQUIPE)).toMatchObject({ responder: SAUDACAO, enquete: { tipo: 'assunto' } });
  });
  it('ele responde ao "tudo bem?": a Sona conversa, e a pergunta continua valendo', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    const diz = (t: string) => passoSemCadastro(perguntou, t, AGORA + 30000, EQUIPE);
    for (const t of ['Tudo bem, e você?', 'tudo bem?', 'Tudo ótimo e vc', 'estou bem, obrigado, e você?', 'Tudo bem graças a Deus, e com você?', 'Boa tarde, tudo bem?'])
      expect([t, diz(t)?.responder, diz(t)?.guardar.semCadastro, diz(t)?.alvo]).toEqual([t, 'Tudo ótimo por aqui, obrigada por perguntar. 😊', 'perguntou', null]);
    for (const t of ['tudo bem', 'Tudo bem sim', 'td bem', 'tudo joia', 'Bem, graças a Deus', 'tudo certo, obrigada', 'estou bem', 'Sim, tudo bem'])
      expect([t, diz(t)?.responder, diz(t)?.depois]).toEqual([t, 'Que bom. 😊', 'Quando quiser, é só escolher o assunto ali em cima.']);
    expect(diz('mais ou menos')?.responder).toMatch(/^Poxa/);
    // o assunto junto vale como assunto
    expect(diz('tudo bem, preciso de uma guia')?.escolher).toBe('fiscal');
    expect(passoSemCadastro(diz('tudo bem')!.guardar, 'férias', AGORA + 60000, EQUIPE)?.escolher).toBe('dp');
    expect(diz('ok')).toBeNull();
    // já escolhendo a pessoa, a conversa não vai para a equipe por causa disso
    const adiante = passoSemCadastro(null, 'preciso de uma guia', AGORA, EQUIPE)!;
    expect(adiante).toMatchObject({ responder: SAUDACAO, escolher: 'fiscal' });
    expect(passoSemCadastro(adiante.guardar, 'Tudo bem, e você?', AGORA + 9000, EQUIPE)).toMatchObject({ responder: 'Tudo ótimo por aqui, obrigada por perguntar. 😊', alvo: null, guardar: { semCadastro: 'escolhendo', setor: 'fiscal', disse: 'preciso de uma guia' } });
  });

  it('a saudação segue a hora de Brasília', () => {
    const as = (h: number) => passoSemCadastro(null, 'oi', Date.UTC(2026, 11, 22, h + 3), EQUIPE)?.responder;
    expect([as(9), as(15), as(20)]).toEqual(['Bom dia, tudo bem?', 'Boa tarde, tudo bem?', 'Boa noite, tudo bem?']);
  });

  it('o toque na enquete leva ao setor do assunto, sem o cliente ler o setor; "Outro assunto" pede para contar', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    const setores = ENQUETE_DO_ASSUNTO.opcoes.map(o => passoSemCadastro(perguntou, o.digita, AGORA + 1, EQUIPE)?.escolher);
    expect(setores).toEqual(['fiscal', 'fiscal', 'dp', 'contabil', 'contabil', 'fiscal', undefined, undefined]);
    // as opções do Vitor (23/12/2026)
    expect(ENQUETE_DO_ASSUNTO.opcoes.map(o => o.rotulo)).toEqual(['Guias e impostos', 'Notas fiscais', 'Funcionários', 'Balancete, balanço e DRE', 'Extratos e comprovantes', 'Falar sobre minha empresa', 'Outro assunto', 'Encerrar atendimento']);
    // a enquete de antes, que já está na conversa do cliente, continua valendo
    expect(['Impostos, guias e notas fiscais', 'Funcionários, folha e férias', 'Balancete, balanço e extratos', 'Extratos e comprovantes bancários', 'Abrir, alterar ou fechar empresa'].map(v => passoSemCadastro(perguntou, v, AGORA + 1, EQUIPE, { voto: v })?.guardar.assunto)).toEqual(['Guias e impostos', 'Funcionários', 'Balancete, balanço e DRE', 'Extratos e comprovantes', 'Falar sobre minha empresa']);
    const daEmpresa = Array.from({ length: 40 }, (_, k) => passoSemCadastro(perguntou, 'Falar sobre minha empresa', AGORA + 1, EQUIPE, { voto: 'Falar sobre minha empresa', sorteio: k / 40 })!);
    for (const p of daEmpresa) expect(p.responder).toMatch(/(falar da|sobre a) sua empresa/);
    expect(pedidoDeQuemNaoTemCadastro(daEmpresa[0]!.guardar)).toBe('Quer falar sobre a empresa');
    expect(ENQUETE_DO_ASSUNTO.opcoes.map(o => o.rotulo).join(' ')).not.toMatch(/setor|departamento|\bDP\b/i);
    const outro = passoSemCadastro(perguntou, 'Outro assunto', AGORA + 1, EQUIPE);
    expect(outro).toEqual({ responder: 'Claro! 😊', depois: 'Me conta em poucas palavras o que você precisa?', alvo: null, guardar: { avisoEm: AGORA + 1, semCadastro: 'perguntou', assunto: '' } });
    // depois de contar, vai para a equipe
    expect(passoSemCadastro(outro!.guardar, 'é um caso complicado', AGORA + 2, EQUIPE)?.guardar.semCadastro).toBe('passou');
    // já passou: o segundo toque não chama de novo
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'passou' }, 'Funcionários', AGORA + 1, EQUIPE)).toBeNull();
  });

  it('o "oi" e o "ok" depois da pergunta não a encerram', () => {
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    for (const t of ['oi', 'ok', '👍', '?']) expect(passoSemCadastro(perguntou, t, AGORA + 1, EQUIPE)).toBeNull();
  });
});

describe('o reforço do assunto escolhido (22/12/2026, "reforce o que ele selecionou de maneira gentil")', () => {
  const toque = (g: GuardadoSemCadastro, voto: string, agora: number, sorteio = 0) => passoSemCadastro(g, voto, agora, EQUIPE, { voto, sorteio });
  const BALANCETE = 'Balancete, balanço e DRE', FOLHA = 'Funcionários';
  const perguntou: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou' };

  it('são 17 frases diferentes, sem dois-pontos, cada uma com o assunto', () => {
    expect(new Set(FRASES_DO_REFORCO).size).toBe(17);
    for (const f of FRASES_DO_REFORCO) { expect(f.split('{assunto}')).toHaveLength(2); expect(f).not.toContain(':'); }
  });
  it('repete o que ele escolheu, natural, e o sorteio alcança da primeira à última', () => {
    expect(toque(perguntou, BALANCETE, AGORA + 1)).toMatchObject({ responder: 'Certinho! Vamos falar de balancete, balanço e DRE.', escolher: 'contabil', alvo: null });
    expect(toque(perguntou, FOLHA, AGORA + 1, 0.999)?.responder).toBe('Combinado então! Vamos conversar sobre funcionários.');
  });
  it('mudou de assunto com alguém já chamado: só aguardar, e a escolha fica; o mesmo voto de novo, nada', () => {
    const g: GuardadoSemCadastro = { ...toque(perguntou, BALANCETE, AGORA + 1)!.guardar, semCadastro: 'passou', pessoa: { uid: 'ana', em: AGORA + 1 } };
    expect(toque(g, BALANCETE, AGORA + 5000)).toBeNull();
    expect(toque(g, FOLHA, AGORA + 5000)).toMatchObject({ alvo: null, guardar: { assunto: BALANCETE, semCadastro: 'passou', avisos: 1 } });
  });
  it('alguém da equipe já respondeu: a conversa é dela, a Sona não fala por cima', () => {
    expect(toque({ avisoEm: AGORA, semCadastro: 'passou', assunto: BALANCETE, pessoa: { uid: 'ana', em: AGORA + 4000 } }, FOLHA, AGORA + 5000)).toBeNull();
  });
});

describe('com quem ele prefere falar (23/12/2026, "vai mandar outra enquete ... o colaborador daquele setor")', () => {
  const GUIAS = 'Guias e impostos', BALANCETE = 'Balancete, balanço e DRE';
  const escolhendo: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'escolhendo', assunto: GUIAS, setor: 'fiscal' };
  const vota = (g: GuardadoSemCadastro, nome: string, em = AGORA + 1000) => passoSemCadastro(g, nome, em, EQUIPE, { votoDaPessoa: nome });

  it('a enquete traz os ativos do setor, em ordem, e "Sem preferência" no fim; setor de uma pessoa só não pergunta', () => {
    const e = enqueteDaPessoa([...EQUIPE].reverse(), 'fiscal')!;
    expect([e.tipo, e.pergunta, e.opcoes.map(o => o.rotulo)]).toEqual(['pessoa', 'Quer que eu peça a quem para ver isso para você?', ['Ana', 'Bia', SEM_PREFERENCIA, 'Selecionei errado 😢']]);
    // o "Selecionei errado" só logo depois do menu
    expect(enqueteDaPessoa(EQUIPE, 'fiscal', 0, false)!.opcoes.map(o => o.rotulo)).toEqual(['Ana', 'Bia', SEM_PREFERENCIA]);
    expect(enqueteDaPessoa(EQUIPE, 'dp')).toBeNull();
    const muitos = Array.from({ length: 20 }, (_, i) => ({ uid: 'x' + i, nome: 'Pessoa ' + String(i).padStart(2, '0'), departamento: 'dp' }));
    expect(enqueteDaPessoa(muitos, 'dp')!.opcoes).toHaveLength(12);
  });
  it('tocou no nome: agradece e passa para a pessoa; "Sem preferência" e "tanto faz" passam para o setor', () => {
    expect(vota(escolhendo, 'Bia')).toEqual({ responder: 'Já chamei *Bia*, que está vindo falar com você.', alvo: { uids: ['bia'], setor: 'fiscal', nome: 'Bia' }, guardar: { avisoEm: AGORA + 1000, semCadastro: 'passou', assunto: GUIAS, setor: 'fiscal', quem: 'Bia' } });
    expect(vota(escolhendo, SEM_PREFERENCIA)).toMatchObject({ responder: 'Já chamei a equipe, que está vindo falar com você.', alvo: { uids: [], setor: 'fiscal', nome: '' } });
    expect(passoSemCadastro(escolhendo, 'tanto faz', AGORA + 1000, EQUIPE)?.alvo).toEqual({ uids: [], setor: 'fiscal', nome: '' });
    // a enquete vale 3 dias, mais que a pergunta
    expect(vota(escolhendo, 'Bia', AGORA + PERGUNTA_VALE_MS * 2)?.alvo?.uids).toEqual(['bia']);
  });
  it('escreveu em vez de tocar: o nome vale; o detalhe vai ao setor com o que ele disse; "oi" e "ok" não encerram', () => {
    expect(passoSemCadastro(escolhendo, 'pode ser a Bia', AGORA + 1000, EQUIPE)?.alvo?.uids).toEqual(['bia']);
    expect(passoSemCadastro(escolhendo, 'é a guia de novembro', AGORA + 1000, EQUIPE)).toMatchObject({ alvo: { uids: [], setor: 'fiscal' }, guardar: { semCadastro: 'passou', assunto: GUIAS, disse: 'é a guia de novembro' } });
    for (const x of ['oi', 'ok', '👍', 'obrigada']) expect([x, passoSemCadastro(escolhendo, x, AGORA + 1000, EQUIPE)]).toEqual([x, null]);
  });
  it('mudou de assunto antes de escolher: confirma a troca e pergunta de novo com os nomes do outro setor', () => {
    expect(passoSemCadastro(escolhendo, BALANCETE, AGORA + 1000, EQUIPE, { voto: BALANCETE })).toMatchObject({ responder: 'Sem problema, então vamos falar de balancete, balanço e DRE.', escolher: 'contabil' });
    expect(passoSemCadastro(escolhendo, GUIAS, AGORA + 1000, EQUIPE, { voto: GUIAS })).toBeNull();
  });
  it('mudou de pessoa: só aguardar enquanto ninguém respondeu; o mesmo voto, ou alguém já respondeu, nada', () => {
    const g: GuardadoSemCadastro = { ...vota(escolhendo, 'Bia')!.guardar, pessoa: { uid: 'bia', em: AGORA + 1000 } };
    expect(vota(g, 'Bia', AGORA + 5000)).toBeNull();
    expect(vota(g, 'Ana', AGORA + 5000)).toMatchObject({ alvo: null, guardar: { quem: g.quem, avisos: 1 } });
    expect(vota({ ...g, pessoa: { uid: 'bia', em: AGORA + 4000 } }, 'Ana', AGORA + 5000)).toBeNull();
  });
  it('a ameaça no meio da escolha não espera a enquete', () => {
    expect(passoSemCadastro(escolhendo, 'vou no Procon', AGORA + 1000, EQUIPE)).toMatchObject({ urgente: 'reclamou', depois: expect.stringContaining('uma pessoa da equipe'), alvo: { setor: 'fiscal' } });
  });
  it('as frases: todas com o nome, nenhuma com setor, "já avisei" nem promessa de que é a pessoa que escreve; duas seguidas não começam igual', () => {
    expect(new Set(FRASES_DO_AGRADECIMENTO).size).toBe(FRASES_DO_AGRADECIMENTO.length);
    for (const f of FRASES_DO_AGRADECIMENTO) { expect(f.split('{nome}')).toHaveLength(2); expect(f).not.toMatch(/setor|j[aá] avisei|te responde|:/i); }
    for (let i = 0; i < 1; i += 0.05) expect(agradecimento('Bia', vozDaSona(i, ['Obrigada! Então vamos falar de folha.']))).not.toMatch(/^Obrigada/);
    expect(agradecimento('', vozDaSona(0.999))).toBe('Tá bom, chamei a equipe, e já vem falar com você.');
    // com o escritório fechado, ninguém "está vindo"
    for (let i = 0; i < 1; i += 0.1) expect(agradecimento('Bia', vozDaSona(i), Date.UTC(2026, 11, 24, 1))).toMatch(/\*Bia\*.*(abrir)/);
    expect(escolheuAPessoa(EQUIPE, 'dp', 'Sávio', AGORA).alvo?.uids).toEqual(['sav']);
  });
  it('o protocolo sai separado e sem o setor', () => {
    expect(mensagemDoProtocolo('2026-000001', true)).toBe('Se perguntarem o número do seu atendimento, é *2026-000001*.');
    expect(mensagemDoProtocolo('2026-000001', false)).toBe('Se perguntarem o número do seu atendimento, continua sendo *2026-000001*.');
  });
  it('a mãozinha de oi sozinha é um cumprimento; o joinha e o obrigado em emoji seguem calados (23/12/2026, as personas)', () => {
    for (const t of ['👋', '👋🏽', '🙋‍♀️']) expect([t, passoSemCadastro(null, t, AGORA, EQUIPE)?.guardar.semCadastro]).toEqual([t, 'cumprimentou']);
    for (const t of ['👍', '🙏', '😂']) expect([t, passoSemCadastro(null, t, AGORA, EQUIPE)]).toEqual([t, null]);
  });
  it('reforma, honorários e proposta vão direto para a Dona, com o assunto no resumo, mesmo com "simples" ou "MEI" na frase (23/12/2026, as personas)', () => {
    const COM_DONA = [...EQUIPE, { uid: 'nil', nome: 'Nilma', departamento: 'fiscal', nivel: 'dono', roles: ['staff'], sexo: 'feminino' }];
    const perguntou = { avisoEm: AGORA, semCadastro: 'perguntou' as const };
    for (const [t, assunto] of [['o que muda no simples com a reforma tributária?', 'Quer falar de reforma tributária'], ['quanto vocês cobram de mensalidade para um MEI?', 'Quer falar de honorários e proposta do escritório'],
      ['queria mudar de regime, vale a pena?', 'Quer falar de planejamento e regime tributário']] as const) {
      const p = passoSemCadastro(perguntou, t, AGORA + 60000, COM_DONA, { afunila: true });
      expect([t, p?.alvo?.nome, p?.guardar.semCadastro, p?.enquete, p && pedidoDeQuemNaoTemCadastro(p.guardar)]).toEqual([t, 'Nilma', 'passou', undefined, assunto]);
    }
    // na primeira mensagem ela cumprimenta e já chama, sem cair na enquete das guias
    const primeira = passoSemCadastro(null, 'boa tarde, queria uma proposta para a contabilidade da minha loja', AGORA, COM_DONA, { afunila: true });
    expect([primeira?.responder, /\*Nilma\*/.test(primeira?.depois || ''), primeira?.alvo?.nome, primeira?.enquete]).toEqual([SAUDACAO, true, 'Nilma', undefined]);
    // a guia continua no fluxo das guias
    expect(passoSemCadastro(perguntou, 'preciso da guia do simples', AGORA + 60000, COM_DONA, { afunila: true })?.guardar.assunto).toBe('Guias e impostos');
  });
  it('corrigiu o período com o protocolo aberto: ela anota e o resumo de quem atende muda (23/12/2026, as personas)', () => {
    let g: Parameters<typeof passoSemCadastro>[0] = { avisoEm: AGORA, semCadastro: 'perguntou' };
    const fala = (t: string, mais = {}) => { const p = passoSemCadastro(g, t, AGORA + 60000, EQUIPE, { afunila: true, ...mais }); if (p) g = { ...g, ...p.guardar }; return p; };
    fala('Balancete, balanço e DRE', { voto: 'Balancete, balanço e DRE' });
    fala('Fornecedor me pediu', { votoDoDetalhe: 'finalidade' });
    fala('de janeiro de 2024 a junho de 2026');
    fala('sim');
    const fim = fala('Vitor', { votoDaPessoa: 'Vitor' });
    expect([fim?.alvo?.nome, g?.semCadastro, pedidoDeQuemNaoTemCadastro(g!)]).toEqual(['Vitor', 'passou', 'Um fornecedor pediu o balancete, o balanço e a DRE de 01/2024 a 06/2026']);
    const antes = pedidoDeQuemNaoTemCadastro(g!);
    const corrigiu = fala('Na verdade preciso até 11/2026, pode corrigir?');
    expect([corrigiu?.alvo, corrigiu?.corrigiu, /11\/2026/.test(corrigiu?.responder || ''), pedidoDeQuemNaoTemCadastro(g!)]).toEqual([null, { de: antes }, true, 'Um fornecedor pediu o balancete, o balanço e a DRE de 01/2024 a 11/2026']);
    // depois que alguém da equipe respondeu, a correção é com a pessoa
    expect(passoSemCadastro({ ...g!, pessoa: { em: AGORA + 90000 } } as typeof g, 'na verdade é até 10/2026', AGORA + 120000, EQUIPE, { afunila: true })).toBeNull();
  });
  it('a primeira mensagem sempre cumprimenta, mesmo quando ela já resolve o assunto (23/12/2026, a saudação tinha sumido)', () => {
    const COM_DONA = [...EQUIPE, { uid: 'nil', nome: 'Nilma', departamento: 'fiscal', nivel: 'dono', roles: ['staff'], sexo: 'feminino' }];
    for (const t of ['preciso da guia do simples', 'bom dia, preciso da guia do icms', 'esqueci de pagar o das', 'quero marcar uma consultoria', 'quero uma proposta']) {
      const p = passoSemCadastro(null, t, AGORA, COM_DONA, { afunila: true });
      expect([t, p?.responder]).toEqual([t, SAUDACAO]);
    }
    // no meio da conversa ela não cumprimenta de novo
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'preciso da guia do simples', AGORA + 60000, COM_DONA, { afunila: true })?.responder).not.toBe(SAUDACAO);
  });
  it('a pergunta "para quem eu peço" continua mesmo quando só um do setor abre a Sona (23/12/2026)', () => {
    const contabil = [...EQUIPE, { uid: 'cla', nome: 'Clara', departamento: 'contabil', roles: ['staff'] }];
    const abrem = contabil.filter(p => p.uid !== 'cla');
    expect(enqueteDaPessoa(abrem, 'contabil', 0, false, contabil)?.opcoes.map(o => o.rotulo)).toEqual(['Vitor', 'Sem preferência']);
    // setor de uma pessoa só: não há o que perguntar
    expect(enqueteDaPessoa(abrem, 'dp', 0, false, contabil)).toBeNull();
  });
});
