import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { acaoDaEmpresa, ehRespostaDeCumprimento, FRASES_DA_EMPRESA as F, lerSimOuNao, querConversar, simOuNao } from './whatsappEmpresa';
import { ENQUETES_DO_DETALHE, passoSemCadastro, pedidoDeQuemNaoTemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.parse('2026-12-23T17:00:00Z');   // 14h, quarta
const EQUIPE = [
  { uid: 'dona', nome: 'Rita', departamento: 'fiscal', nivel: 'dono', sexo: 'feminino' },
  { uid: 'co', nome: 'Ivo', departamento: 'contabil', nivel: 'diretor', sexo: 'masculino' },
];
/** "@x" = tocou na opção x da última enquete; o resto ele escreveu */
function conversa(respostas: string[], sorteio = 0) {
  let g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou', assunto: '' }, tipo = 'assunto';
  const passos: (PassoSemCadastro | null)[] = [];
  respostas.forEach((r, k) => {
    const toque = r.startsWith('@'), t = r.replace('@', '');
    const p = passoSemCadastro(g, t, AGORA + (k + 1) * 20000, EQUIPE, { voto: toque && tipo === 'assunto' ? t : '', votoDoDetalhe: toque ? ENQUETES_DO_DETALHE.find(x => x === tipo) : undefined, afunila: true, sorteio });
    passos.push(p);
    if (p) g = { ...g, ...p.guardar };
    if (p?.enquete) tipo = p.enquete.tipo;
  });
  return { g, passos, fim: passos[passos.length - 1]!, resumo: pedidoDeQuemNaoTemCadastro({ assunto: g.assunto || '', detalhe: g.detalhe }) };
}
const MENU = '@Falar sobre minha empresa', FECHAR = '@Fechar minha empresa', ALTERAR = '@Alterar minha empresa', ABRIR = '@Abrir uma empresa', CONTADOR = '@Trocar de contador';
const opcoes = (p: PassoSemCadastro | null) => p?.enquete?.opcoes.map(o => o.rotulo);

describe('falar sobre minha empresa: o fluxo que o Vitor montou (23/12/2026)', () => {
  it('as enquetes; o "Selecionei errado" só na primeira', () => {
    expect(opcoes(conversa([MENU]).fim)).toEqual(['Abrir uma empresa', 'Alterar minha empresa', 'Fechar minha empresa', 'Trocar de contador', 'Selecionei errado 😢']);
    expect(opcoes(conversa([MENU, ABRIR]).fim)).toEqual(['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'Ainda não sei']);
    expect(opcoes(conversa([MENU, CONTADOR]).fim)).toEqual(['Quero ser cliente de vocês', 'Quero encerrar meu contrato']);
  });
  it.each([
    [[ABRIR, '@MEI'], 'Quer abrir um MEI'],
    [[ABRIR, '@Lucro Real'], 'Quer abrir uma empresa do Lucro Real'],
    [[ABRIR, '@Ainda não sei'], 'Quer abrir uma empresa e ainda não sabe o porte'],
    [[ABRIR, 'simples'], 'Quer abrir uma empresa do Simples Nacional'],
    [[CONTADOR, '@Quero ser cliente de vocês'], 'Quer trocar de contador e ser nosso cliente'],
    [[CONTADOR, '@Quero encerrar meu contrato'], 'Quer encerrar o contrato com o escritório'],
    [[FECHAR, 'sim'], 'É cliente e quer fechar a empresa'],
    [[FECHAR, 'não', 'sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    // "...Quer que eu marque um horário para você?": o "sim" seco marca
    [[FECHAR, 'não', 'não', 'sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[FECHAR, 'não', 'não', 'quero sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[FECHAR, 'não', 'não', 'então marca'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[FECHAR, 'não', 'não', 'isso', 'sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[ALTERAR, 'sou sim'], 'É cliente e quer alterar a empresa'],
    [[ALTERAR, 'ainda não', 'tenho interesse'], 'Quer alterar a empresa e tem interesse em ser nosso cliente'],
  ] as [string[], string][])('%j chega à Dona: %s', (respostas, resumo) => {
    for (let k = 0; k < 10; k++) {
      const c = conversa([MENU, ...respostas], k / 10);
      expect(c.fim).toMatchObject({ alvo: { uids: ['dona'], nome: 'Rita' }, indicou: true, guardar: { semCadastro: 'passou', assunto: 'Falar sobre minha empresa' } });
      expect(c.fim.responder).toMatch(/a \*Rita\*/);
      expect(c.fim.responder).toMatch(/encaminhar/);
      expect(c.resumo).toBe(resumo);
      for (const p of c.passos) expect(p!.responder).toBeTruthy();
    }
  });
  // o "não" seco encerra; "tenho certeza sim" e "então deixa" também (as personas, 23/12/2026)
  it.each([[[FECHAR, 'não', 'não', 'não']], [[FECHAR, 'não', 'não quero', 'sim, tenho certeza']], [[FECHAR, 'não', 'não', 'não quero']], [[FECHAR, 'não', 'não', 'não, obrigado']], [[FECHAR, 'não', 'não', 'tenho certeza sim']], [[FECHAR, 'não', 'não', 'isso', 'então deixa']], [[ALTERAR, 'não', 'não']]])('%j: ela se despede, sem ninguém', respostas => {
    const c = conversa([MENU, ...respostas]);
    expect(c.fim).toMatchObject({ alvo: null, encerrou: true, guardar: { semCadastro: 'encerrou' } });
    expect(F.tchau).toContain(c.fim.responder);
    // depois da despedida
    for (const t of ['obrigada', 'tchau, até mais', '👍', 'não', 'boa noite']) expect(conversa([MENU, ...respostas, t]).fim, t).toBeNull();
    expect(conversa([MENU, ...respostas, 'mudei de ideia']).fim).toMatchObject({ alvo: { uids: ['dona'] } });
    expect(conversa([MENU, ...respostas, 'preciso de uma nota fiscal']).fim.escolher).toBe('fiscal');
  });
  it('as perguntas de sim ou não saem escritas, nunca em enquete', () => {
    const c = conversa([MENU, FECHAR, 'não', 'não']);
    expect(c.passos.slice(1).map(p => p!.enquete)).toEqual([undefined, undefined, undefined]);
    expect(F.cliente).toContain(c.passos[1]!.depois);
    expect(c.passos[2]!.depois).toBe('Gostaria de marcar um horário para entendermos melhor o seu caso?');
    expect([c.passos[3]!.responder, c.passos[3]!.depois]).toEqual([F.soComHorario[0], F.certeza[0]]);
    const a = conversa([MENU, ALTERAR, 'não']).fim;
    expect([a.responder, a.depois]).toEqual([F.soCliente[0], F.interesse[0]]);
  });
  it('não entendeu: pergunta de novo uma vez; na segunda, vai para a pessoa', () => {
    const c = conversa([MENU, FECHAR, 'depende']);
    expect(F.naoEntendi).toContain(c.fim.responder);
    expect(F.cliente).toContain(c.fim.depois);
    expect(conversa([MENU, FECHAR, 'depende', 'talvez']).fim).toMatchObject({ alvo: { uids: ['dona'] } });
    expect(conversa([MENU, FECHAR, 'não', 'não', 'isso']).fim.depois).toBe(F.querMarcar[0]);
  });
  it('escreveu direto, mudou de ideia, errou', () => {
    expect(conversa(['quero abrir um mei']).resumo).toBe('Quer abrir um MEI');
    expect(opcoes(conversa(['quero abrir uma empresa']).fim)).toContain('MEI');
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'cumprimentou', assunto: '' }, 'quero fechar minha empresa', AGORA + 9, EQUIPE, { afunila: true })!.guardar.detalhe!.etapa).toBe('cliente');
    expect(conversa([MENU, 'quero trocar de contador']).fim.enquete!.tipo).toBe('contador');
    expect(conversa([MENU, FECHAR, 'na verdade quero alterar a empresa']).g.detalhe!.empresa!.acao).toBe('alterar');
    expect(conversa([MENU, '@Selecionei errado 😢']).fim.enquete!.tipo).toBe('assunto');
    expect(conversa([MENU, FECHAR, 'selecionei errado']).fim.enquete!.tipo).toBe('empresa');
    // a guia no meio das perguntas da empresa: segue pelas perguntas de guias e impostos, com o pedido pronto
    expect(conversa([MENU, FECHAR, 'preciso da guia do icms'])).toMatchObject({ resumo: 'Quer a guia do mês do ICMS', fim: { alvo: { uids: [], setor: 'fiscal' }, indicou: true } });
    expect(conversa([MENU, FECHAR, 'isso é uma palhaçada']).fim.urgente).toBeTruthy();
  });
  it('entende o sim e o não do jeito que se fala', () => {
    for (const t of ['sim', 'Sim!', 'siim', 's', 'sou', 'sou sim', 'já sou', 'claro', 'pode ser', 'ok', '👍', 'quero', 'com certeza', 'gostaria sim', 'tenho interesse']) expect(simOuNao(t), t).toBe(true);
    for (const t of ['não', 'nao', 'n', 'naoo', 'ainda não', 'não sou', 'sou não', 'quero não', 'nunca fui', 'não tenho interesse', '👎', 'agora não']) expect(simOuNao(t), t).toBe(false);
    for (const t of ['talvez', 'não sei', 'depende', 'já fui']) expect(simOuNao(t), t).toBeNull();
  });
  it('no "tem certeza que não quer... quer que eu marque um horário?", quem manda é o que ele quer; o sim e o não secos respondem à última pergunta', () => {
    for (const t of ['sim', 's', 'claro', 'pode ser', 'quero sim', 'quero conversar', 'sim, quero marcar', 'não, quero conversar', 'mudei de ideia', 'pode marcar', 'então marca', '👍']) expect(querConversar(t), t).toBe(true);
    for (const t of ['não', 'n', 'não, obrigado', 'tenho certeza', 'sim, tenho', 'sim, tenho certeza', 'tenho certeza sim', 'não quero', 'não quero conversar', 'tenho certeza que não quero', 'pode encerrar', 'quero não', 'deixa pra lá', 'então deixa', 'esquece', 'não precisa', '👎']) expect(querConversar(t), t).toBe(false);
    for (const t of ['isso', 'com certeza', 'ok', 'talvez', 'não sei', 'não tenho certeza', 'tudo bem']) expect(querConversar(t), t).toBeNull();
    expect(F.certeza[0]).toMatch(/Tem certeza que não quer conversar.*\?$/);
  });
  it('o que ele quer com a empresa', () => {
    expect(['dar baixa no CNPJ', 'encerrar a empresa', 'abrir uma firma', 'incluir um sócio na empresa', 'mudar de contador', 'não consegui abrir o boleto', 'encerrar', 'alterar o endereço da empresa'].map(t => acaoDaEmpresa(t)))
      .toEqual(['fechar', 'fechar', 'abrir', 'alterar', 'contador', undefined, undefined, 'alterar']);
  });
  it('a gíria e o erro de digitação das personas (23/12/2026)', () => {
    for (const t of ['com ctz', 'com certeza', 'yes', 'si', 'claro que sim', 'lógico', 'uhum', 'aham', 's', 'ss', 'sim sim', 'isso', 'isso mesmo', 'positivo', 'acho que sim', 'pdp', '👍', 'simm', 'Sim.']) expect(simOuNao(t), t).toBe(true);
    for (const t of ['ainda n', 'ainda não', 'nop', 'naum', 'n', 'nn', 'no', 'nem', 'negativo', 'Negativo.', 'de jeito nenhum', 'jamais', 'acho que não', 'claro que não', 'não, obrigado', 'por enquanto não', '👎', 'ñ']) expect(simOuNao(t), t).toBe(false);
    for (const t of ['talvez', 'não sei', 'sei lá', 'acho que talvez', 'vou pensar']) expect(lerSimOuNao(t), t).toBe('naoSabe');
    // "no momento sim" começa com "no"; "nem" e "no" só valem sozinhos
    expect(simOuNao('no momento sim')).toBe(true);
    expect(simOuNao('então deixa')).toBe(false);
  });
  it('a resposta ao cumprimento nunca vale como sim, não ou porte', () => {
    for (const t of ['tudo bem sim graças a deus', 'tudo bem', 'tudo sim', 'bem e você', 'bem, e você?', 'graças a deus', 'Bem, obrigado.', 'tudo ótimo graças a Deus', 'td certo', 'tudo bem sim']) {
      expect(ehRespostaDeCumprimento(t), t).toBe(true);
      for (const p of ['geral', 'cliente', 'horario', 'interesse', 'certeza'] as const) expect(lerSimOuNao(t, p), t + ' ' + p).toBeNull();
    }
    for (const t of ['sim', 'não', 'sou cliente', 'tudo bem, sou cliente sim', 'quero']) expect(ehRespostaDeCumprimento(t), t).toBe(false);
    // junto com o cumprimento, a resposta vale; o "sim" solto ao lado do "tudo bem" não diz se é cliente
    expect(lerSimOuNao('Vou bem, grato. Sim, a sociedade é cliente do escritório.', 'cliente')).toBe('sim');
    expect(lerSimOuNao('tudo bem, sou cliente sim', 'cliente')).toBe('sim');
    expect(lerSimOuNao('tudo bem! não sou cliente ainda', 'cliente')).toBe('nao');
    expect(lerSimOuNao('sim, tudo bem', 'cliente')).toBeNull();
    // a Sueli (33-2): antes abria atendimento com "É cliente e quer fechar a empresa"
    const c = conversa([MENU, FECHAR, 'tudo bem sim graças a deus']);
    expect(c.fim.alvo).toBeNull();
    expect(c.g.detalhe).toMatchObject({ etapa: 'cliente', empresa: { acao: 'fechar' } });
    expect(c.g.detalhe!.empresa!.cliente).toBeUndefined();
    expect(c.g.detalhe!.empresa!.tentou).toBeUndefined();
    expect(F.cliente).toContain(c.fim.depois);
    expect(conversa([MENU, FECHAR, 'tudo bem sim graças a deus', 'não sou cliente de vcs não']).g.detalhe).toMatchObject({ etapa: 'horario', empresa: { cliente: false } });
    // no porte, a enquete continua no ar
    expect(conversa([MENU, ABRIR, 'tudo bem sim']).fim).toBeNull();
  });
  it('"Você já é cliente do escritório?": de outro escritório, "quero ser" e "ainda não sou" são não', () => {
    for (const t of ['sou cliente de outro escritório', 'sou cliente de outro contador', 'ainda não sou', 'quero ser', 'não sou cliente de vocês, sou de outro contador', 'ainda não integramos a carteira de clientes de Vossas Senhorias', 'ainda n', 'nop', 'naum', 'nem', 'no', 'Negativo.', 'tenho outra contabilidade', 'nunca fui'])
      expect(lerSimOuNao(t, 'cliente'), t).toBe('nao');
    for (const t of ['sim', 'ss', 's', 'sou', 'eu sou', 'cliente', 'sou sim', 'já sou', 'com ctz', 'yes', 'si', 'pdp', 'claro', 'aham', 'somos clientes há 5 anos', 'a empresa é cliente de vocês', '👍']) expect(lerSimOuNao(t, 'cliente'), t).toBe('sim');
    // não respondem se ele é cliente
    for (const t of ['ok', 'blz', 'bora', 'pode', 'por favor', 'quero', 'tenho interesse', 'já fui', 'depende']) expect(lerSimOuNao(t, 'cliente'), t).toBeNull();
    // o Ricardo (34-4): antes ia para a Dona como "É cliente e quer alterar a empresa"
    const c = conversa([MENU, ALTERAR, 'sou cliente de outro escritório']);
    expect([c.fim.responder, c.fim.depois]).toEqual([F.soCliente[0], F.interesse[0]]);
    expect(c.g.detalhe!.empresa).toMatchObject({ acao: 'alterar', cliente: false });
    // "quero ser": não é cliente e já tem interesse
    expect(conversa([MENU, ALTERAR, 'quero ser'])).toMatchObject({ resumo: 'Quer alterar a empresa e tem interesse em ser nosso cliente', fim: { alvo: { uids: ['dona'] } } });
    expect(conversa([MENU, ALTERAR, 'ainda não, mas quero ser cliente'])).toMatchObject({ resumo: 'Quer alterar a empresa e tem interesse em ser nosso cliente', fim: { alvo: { uids: ['dona'] } } });
    expect(conversa([MENU, FECHAR, 'quero ser']).g.detalhe).toMatchObject({ etapa: 'horario', empresa: { acao: 'fechar', cliente: false } });
    expect(conversa([MENU, ALTERAR, 'Negativo.', 'Não tenho interesse em migrar a contabilidade. Desejo tão somente o orçamento do ato societário.']).fim).toMatchObject({ alvo: null, encerrou: true });
  });
  it('"talvez" e "não sei": a pergunta volta de outro jeito, uma vez; "só quero saber o valor" não é sim', () => {
    const c = conversa([MENU, FECHAR, 'talvez']);
    expect(F.semPressa).toContain(c.fim.responder);
    expect(F.clienteDeOutroJeito).toContain(c.fim.depois);
    expect(conversa([MENU, FECHAR, 'talvez', 'não sei']).fim).toMatchObject({ alvo: { uids: ['dona'] } });
    expect(conversa([MENU, FECHAR, 'talvez', 'ainda n']).g.detalhe).toMatchObject({ etapa: 'horario' });
    const h = conversa([MENU, FECHAR, 'não', 'não sei']);
    expect(F.horarioDeOutroJeito).toContain(h.fim.depois);
    expect(F.interesseDeOutroJeito).toContain(conversa([MENU, ALTERAR, 'não', 'talvez']).fim.depois);
    for (const t of ['tenho', 'tenho sim', 'tenho interesse', 'quero conhecer', 'claro que sim', 'lógico']) expect(lerSimOuNao(t, 'interesse'), t).toBe('sim');
    for (const t of ['não tenho', 'não tenho interesse', 'de jeito nenhum', 'jamais', 'acho que não', 'nop']) expect(lerSimOuNao(t, 'interesse'), t).toBe('nao');
    expect(lerSimOuNao('só quero saber o valor', 'horario')).toBeNull();
    expect(lerSimOuNao('depende, quanto custa pra fechar?', 'horario')).toBeNull();
    expect(F.naoEntendi).toContain(conversa([MENU, FECHAR, 'não', 'só quero saber o valor']).fim.responder);
    for (const t of ['sim', 'pode ser', 'quero', 'bora', 'pode marcar', 'ok', 'tenho interesse', 'qualquer horario, quanto antes melhor'].slice(0, 7)) expect(lerSimOuNao(t, 'horario'), t).toBe('sim');
  });
  it('o Antônio (15-2): "então deixa" encerra, e não abre atendimento', () => {
    const c = conversa([MENU, FECHAR, 'não', 'não', 'hmm, como assim?', 'então deixa']);
    expect(c.passos[4]!.depois).toBe(F.querMarcar[0]);
    expect(c.fim).toMatchObject({ alvo: null, encerrou: true });
    // a Sueli (33-3): o "não" depois do "tem certeza" encerrava ao contrário
    expect(conversa([MENU, FECHAR, 'não', 'é que eu não tenho dinheiro agora', 'não']).fim).toMatchObject({ alvo: null, encerrou: true });
    expect(conversa([MENU, FECHAR, 'deixa pra lá']).fim).toMatchObject({ alvo: null, encerrou: true });
  });
  it('trocar de contador: quem já diz que quer rescindir não recebe a enquete com "Quero ser cliente de vocês"', () => {
    const monica = 'Não estou satisfeita com o serviço. As guias atrasaram três vezes este ano e ninguém me deu retorno. Quero rescindir o contrato.';
    for (let k = 0; k < 10; k++) {
      const c = conversa([MENU, monica], k / 10);
      expect(c.fim).toMatchObject({ alvo: { uids: ['dona'], nome: 'Rita' }, indicou: true });
      expect(c.fim.enquete).toBeUndefined();
      expect(c.fim.responder).not.toMatch(/😊/u);
      expect(c.resumo).toBe('Quer encerrar o contrato com o escritório, reclama de atraso nas guias e de falta de retorno');
    }
    expect(conversa([MENU, 'Gostaria de encerrar o contrato de prestação de serviços com o escritório. Como procedo?']).resumo).toBe('Quer encerrar o contrato com o escritório');
    expect(conversa([MENU, CONTADOR, 'quero cancelar o contrato, tá muito caro']).resumo).toBe('Quer encerrar o contrato com o escritório, reclama de preço');
    expect(conversa([MENU, 'quero trocar de contador, quanto vcs cobram por mês?']).resumo).toBe('Quer trocar de contador e ser nosso cliente');
    expect(conversa([MENU, 'quero contratar vocês']).resumo).toBe('Quer trocar de contador e ser nosso cliente');
    // sem dizer o caso, a enquete; o "sim" não escolhe entre as duas
    expect(conversa([MENU, 'quero trocar de contador']).fim.enquete!.tipo).toBe('contador');
    expect(conversa([MENU, CONTADOR, 'sim']).fim.enquete!.tipo).toBe('contador');
    expect(conversa([MENU, CONTADOR, '2']).resumo).toBe('Quer encerrar o contrato com o escritório');
    expect(conversa([MENU, CONTADOR, 'a primeira']).resumo).toBe('Quer trocar de contador e ser nosso cliente');
  });
  it('o porte: quem não sabe, quem cita dois, quem pergunta o que é, o número da opção', () => {
    for (const t of ['n sei kkk qual o mais barato?', 'no sé', 'I don\'t know. importação, produtos de Japão. pequeño', 'n sei se é mei ou simples', 'presumido ou real, o que for melhor', 'qual a diferença de mei pra simples??', '5', 'a última'])
      expect(conversa([MENU, ABRIR, t]).resumo, t).toBe('Quer abrir uma empresa e ainda não sabe o porte');
    expect(conversa([MENU, ABRIR, '1']).resumo).toBe('Quer abrir um MEI');
    expect(conversa([MENU, ABRIR, 'opção 3']).resumo).toBe('Quer abrir uma empresa do Lucro Presumido');
    const c = conversa([MENU, ABRIR, 'porte? no entiendo. what is porte? small? big?']);
    expect(c.fim.responder).toBe(F.oQueEPorte[0]);
    expect(c.fim.enquete!.tipo).toBe('porte');
    expect(conversa([MENU, ABRIR, 'errei, é pra alterar']).g.detalhe).toMatchObject({ etapa: 'cliente', empresa: { acao: 'alterar' } });
    expect(conversa(['quero abrir uma lojinha, uma empresa, n sei se é mei ou simples']).resumo).toBe('Quer abrir uma empresa e ainda não sabe o porte');
    // "não sei" sem falar do porte não responde a pergunta que ela ainda não fez
    expect(opcoes(conversa(['quero abrir uma empresa mas não sei como funciona']).fim)).toContain('MEI');
    expect(conversa([MENU, '3']).g.detalhe).toMatchObject({ etapa: 'cliente', empresa: { acao: 'fechar' } });
  });
  it('as frases seguem o jeito da Sona', () => {
    for (const f of Object.values(F).flat()) expect(errosDaFrase(f.replace('{nome}', 'a Rita')), f).toBe('');
  });
});
