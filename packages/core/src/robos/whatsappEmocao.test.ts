import { describe, expect, it } from 'vitest';
import { acolherAflicao, avisoDaEmocao, avisoDoAcolhimento, emocaoDoCliente, FRASES_DA_EMOCAO, FRASES_DA_PESSOA_NO_ACOLHIMENTO, FRASES_DA_PESSOA_NO_ACOLHIMENTO_DEPOIS, FRASES_DO_ACOLHIMENTO, FRASES_DO_ATENDENTE, FRASES_DO_ATENDENTE_DEPOIS, precisaDeAcolhimento } from './whatsappEmocao';
import { errosDaFrase, vozDaSona } from './whatsappJeitoDaSona';
import { passoSemCadastro, type GuardadoSemCadastro } from './whatsappSemCadastro';

const EQUIPE = [{ uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] }, { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] }, { uid: 'bia', nome: 'Bia', departamento: 'fiscal', roles: ['staff'] }];
const AGORA = Date.UTC(2026, 11, 23, 14);   // quarta, 11h em Brasília
const NOITE = Date.UTC(2026, 11, 24, 1);

describe('a emoção do cliente (23/12/2026)', () => {
  it.each(['vai se foder', 'que merda de atendimento', 'porra, cadê minha guia', 'vocês são uns incompetentes', 'seus idiotas', 'vtnc', 'PQP', 'robô burro', 'bando de palhaços', 'isso é uma palhaçada', 'vocês são um lixo', 'puta que pariu', 'caralhooo', 'vai tomar no cu', 'fdp', '🖕', 'que inferno'])('xingou: %s', t => expect(emocaoDoCliente(t)).toBe('xingou'));
  it.each(['que demora', 'Que demora!!', 'vocês demoram demais', 'até agora nada', 'ninguém me responde', 'tô esperando há 3 dias', 'já pedi 3 vezes', 'já falei mil vezes isso', 'é a terceira vez que peço', 'vocês nunca respondem', 'CADÊ MINHA GUIA???', 'faz dias que eu espero essa guia', 'ninguém resolve nada', 'demora pra responder'])('reclama da demora: %s', t => expect(emocaoDoCliente(t)).toBe('demora'));
  it.each(['isso é um absurdo', 'péssimo atendimento', 'que falta de respeito', 'tô muito irritado', 'estou estressada com isso', 'não aguento mais', 'cansei disso', 'vocês não resolvem nada', 'vocês só erram', 'vocês não fazem nada direito', 'erraram de novo', 'não gostei do atendimento', 'o atendimento de vocês é muito ruim', 'vou trocar de contador', 'quero mudar de contabilidade', '😡', 'vou no Procon', 'vou processar vocês', 'você não entende nada', 'não quero falar com robô', 'fiquei decepcionado', 'atendimento ruim', 'perdi a paciência'])('reclamou: %s', t => expect(emocaoDoCliente(t)).toBe('reclamou'));
  it.each(['oi', 'Bom dia', 'tudo bem, e você?', 'BOM DIA', 'PRECISO DA GUIA DO DAS', 'preciso da guia do das', 'cadê minha guia?', 'oi??', 'Alguém?', 'uma reclamação trabalhista', 'recebi uma reclamatória trabalhista', 'taxa de lixo', 'coleta de lixo hospitalar', 'demora quanto tempo?', 'vai demorar?', 'quanto tempo demora', 'quero cancelar o contrato de trabalho', 'cancelar uma nota', 'emiti uma nota errada', 'a nota saiu com o valor errado', 'multa por atraso', 'não foi ruim', 'nem achei ruim', 'comprei um burro e duas vacas', 'preciso para uma licitação', 'Auditoria está me cobrando', 'o fornecedor está me cobrando', 'não', 'não, é 2024', 'tá errado', 'errado', 'sem problema', 'não tem problema', 'mais ou menos', 'não sei explicar direito', 'último semestre', 'estou esperando o boleto', 'fico aguardando', 'tô aguardando, obrigada', 'quero abrir uma empresa', 'fechar a empresa', 'meu funcionário faltou de novo', 'o funcionário pediu demissão', 'meu advogado pediu o contrato social', 'estou bem', 'tudo ótimo', 'obrigado', 'vocês trabalham amanhã?', 'vocês fazem imposto de renda?', 'vocês sabem o prazo da DEFIS?', 'vocês sempre fazem a folha no dia 5?', 'não recebi a guia', 'não consegui abrir o arquivo', 'o sistema da prefeitura está fora do ar', 'aqui é a Ana da padaria', 'queria falar com o Vitor', 'preciso trocar o sócio', 'mudar de endereço', 'mudar de regime tributário', 'vocês podem me ajudar?', 'isso', 'nada não', 'já pedi a guia ontem', 'já mandei os extratos', 'erro na nota', 'não preciso de nada', 'o preço está bom', 'demissão por justa causa', 'raça de gado', 'inutilizar uma nota', 'dá para fazer hoje?', 'nossa que rápido', 'vocês são ótimos', 'não deu certo', '👍', '😊'])('segue o fluxo: %s', t => expect([t, emocaoDoCliente(t)]).toEqual([t, null]));

  const irritado = (g: GuardadoSemCadastro | null, t = 'que demora, ninguém resolve', agora = AGORA + 5000) => passoSemCadastro(g, t, agora, EQUIPE, { afunila: true });
  it('em qualquer ponto da conversa: reconhece, passa a uma pessoa e não pergunta mais nada', () => {
    const pontos: GuardadoSemCadastro[] = [{}, { avisoEm: AGORA, semCadastro: 'cumprimentou' }, { avisoEm: AGORA, semCadastro: 'perguntou' },
      { avisoEm: AGORA, semCadastro: 'detalhando', setor: 'contabil', detalhe: { etapa: 'periodo', docs: ['Balancete'], finalidade: 'o fornecedor' } }, { avisoEm: AGORA, semCadastro: 'escolhendo', setor: 'fiscal' }];
    for (const g of pontos) {
      const p = irritado(g)!;
      expect(FRASES_DA_EMOCAO.demora).toContain(p.responder);
      expect([p.enquete, p.escolher, p.urgente, p.guardar.semCadastro, p.guardar.irritado]).toEqual([undefined, undefined, 'demora', 'passou', true]);
      if (g.setor) expect(p.alvo?.setor).toBe(g.setor);
      expect(p.depois).toContain('uma pessoa da equipe');
    }
  });
  it('vai para quem já cuida dele, para quem ele escolheu ou para quem ele pede; xingar a Ana não chama a Ana', () => {
    expect(irritado({ pessoa: { uid: 'bia', em: AGORA - 86400000 } })).toMatchObject({ alvo: { uids: ['bia'] }, depois: expect.stringContaining('*Bia*') });
    expect(irritado({ avisoEm: AGORA, semCadastro: 'passou', setor: 'fiscal', quem: 'Ana', pessoa: { uid: 'ana', em: AGORA } })).toMatchObject({ alvo: { uids: ['ana'] } });
    expect(irritado({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'que absurdo, quero falar com o Vitor')).toMatchObject({ alvo: { uids: ['vit'] } });
    expect(irritado({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'a Ana é uma incompetente')?.alvo?.uids ?? []).not.toContain('ana');
  });
  it('acolhe uma vez só, e não fala por cima de quem já respondeu', () => {
    const p = irritado({ avisoEm: AGORA, semCadastro: 'perguntou' })!;
    expect(irritado(p.guardar, 'que merda', AGORA + 60000)).toBeNull();
    expect(irritado({ avisoEm: AGORA, semCadastro: 'passou', setor: 'fiscal', pessoa: { uid: 'ana', em: AGORA + 3000 } })).toBeNull();
  });
  it('com o escritório fechado não promete "agora"', () => {
    const p = irritado({ avisoEm: NOITE - 9000, semCadastro: 'perguntou' }, 'que demora', NOITE)!;
    expect(FRASES_DO_ATENDENTE_DEPOIS.map(f => f.replace('{nome}', 'uma pessoa da equipe'))).toContain(p.depois);
  });
  it('as frases são gentis: sem carinha, sem rebater, sem setor, vírgula e ponto', () => {
    for (const f of [...Object.values(FRASES_DA_EMOCAO).flat(), ...FRASES_DO_ATENDENTE, ...FRASES_DO_ATENDENTE_DEPOIS]) {
      expect([f, errosDaFrase(f.replace('{nome}', 'x'))]).toEqual([f, '']);
      expect(f).not.toMatch(/😊|calma|você está errad|mas você/i);
    }
    expect(avisoDaEmocao('reclamou', 'vou no Procon')).toBe('Urgência ALTA: o cliente falou em Procon');
    expect(avisoDaEmocao('xingou', 'porra')).toBe('Urgência ALTA: o cliente está com raiva');
  });
});

// As 50 personas de teste (23/12/2026): os textos são os que elas escreveram, sem mexer
const EMAIL_DO_FORNECEDOR = 'Recebi isto do fornecedor hoje cedo:\n\nPrezados, reiteramos pela TERCEIRA VEZ a solicitação do balancete de verificação de janeiro a novembro de 2026 e do balanço patrimonial com DRE de 2025, assinados pelo contador. A ausência dos documentos até 28/12/2026 implicará o bloqueio imediato dos pedidos, o protesto dos títulos em aberto e as medidas judiciais cabíveis, sem novo aviso. É um absurdo termos de cobrar tantas vezes. Att, Jurídico e Crédito, Distribuidora Minas Aço.';
describe('a raiva que não é com o escritório (as personas)', () => {
  it.each([
    EMAIL_DO_FORNECEDOR,
    'Boa tarde. Segue abaixo o e-mail que recebi do fornecedor, preciso atender até sexta.\n\nDe: cadastro@fornecedor.exemplo\nAssunto: Renovação de cadastro\n\nPrezado Marcos, é inadmissível a demora, vamos processar vocês.',
    'O cliente me escreveu: "isso é um absurdo, vou no procon contra a sua loja"',
    'ESSE GOVERNO E UM ABSURDO MINHA FILHA SO SABE COBRAR IMPOSTO DA GENTE QUE TRABALHA MAS VAMOS LA EU QUERO A GUIA DO MEI DESSE MES',
    'NAO MINHA FILHA NAO TO BRAVA COM VOCE NAO',
    'mano do céu q burocracia da porra kkkk só qro vender minhas roupa em paz',
    'kkkkk relaxa n to bravo n, é mei msm',
    '👎', 'não 👎',
    'Compreendo. É lamentável, mas agradeço.',
    'bom dia, quero mudar de contador. quanto vcs cobram por mês?',
    'esse imposto é um absurdo', 'que governo ridículo', 'Esse governo é uma vergonha. Um absurdo.', 'que absurdo esse imposto novo', 'o preço da gasolina tá um absurdo',
    'o sistema da prefeitura é muito ruim', 'péssimo atendimento da prefeitura', 'o atendimento do banco é péssimo', 'to puto com o banco', 'a Receita é uma palhaçada', 'esse governo filho da puta',
    'o fornecedor é um picareta', 'o ex-contador era um ladrão', 'meu antigo contador era um incompetente, quero mudar pra vocês',
    'porra kkkk esqueci de novo', 'rsrs caralho que rápido', 'nossa que rápido', 'vocês são ótimos', 'parabéns pelo atendimento',
    'meu funcionário atrasou três vezes este mês', 'tenho só 3 dias pra pagar', 'quero rescindir o contrato do funcionário', 'quero mudar o contrato com vocês', 'quero sair do mei', 'qual o seu nome completo? e seu CRC?',
    'Bom dia. Gostaria de encerrar o contrato de prestação de serviços com o escritório. Como procedo?',
    'fui assaltado e registrei um B.O., preciso dar baixa nas notas', 'vou colocar a empresa no Google, preciso do CNPJ', 'quero pedir a restituição do imposto pago a mais',
  ])('segue o fluxo: %s', t => expect([t, emocaoDoCliente(t)]).toEqual([t, null]));

  it('quem ainda não é cliente e quer trocar de contador é interessado, não reclamação', () => {
    for (const t of ['quero mudar de contador', 'quero trocar de contabilidade', 'vou trocar de contador', 'to pensando em sair do escritório', 'meu contador é um incompetente, quero trocar', 'minha contabilidade é péssima']) {
      expect([t, emocaoDoCliente(t)]).not.toEqual([t, null]);
      expect([t, emocaoDoCliente(t, { interessado: true })]).toEqual([t, null]);
    }
    // com mais alguma coisa de raiva, continua raiva
    expect(emocaoDoCliente('quero trocar de contador, vocês são péssimos', { interessado: true })).toBe('reclamou');
    expect(emocaoDoCliente('quero mudar de contador, que demora pra responder', { interessado: true })).toBe('demora');
    expect(emocaoDoCliente('vou no Procon', { interessado: true })).toBe('reclamou');
    // e quem pergunta o preço na mesma mensagem já se mostra interessado
    for (const t of ['quero trocar de contador, qual o valor da mensalidade?', 'quero mudar de contabilidade e vir pra vocês', 'vou trocar de contador, quero contratar vocês']) expect([t, emocaoDoCliente(t)]).toEqual([t, null]);
  });

  it('a raiva com o governo junto com a raiva daqui continua raiva', () => {
    expect(emocaoDoCliente('ISSO É UM ABSURDO!!! RECEBI UMA MULTA DA RECEITA POR CULPA DE VOCES')).toBe('reclamou');
    expect(emocaoDoCliente('esse governo é um absurdo e vocês são uns incompetentes')).toBe('xingou');
    expect(emocaoDoCliente('o banco ligou e vocês são uns incompetentes')).toBe('xingou');
    expect(emocaoDoCliente('que absurdo esse imposto, vocês erraram de novo')).toBe('reclamou');
    expect(emocaoDoCliente('O governo aumentou o imposto. Péssimo atendimento.')).toBe('reclamou');
    expect(emocaoDoCliente('o preço de vocês é um absurdo')).toBe('reclamou');
    expect(emocaoDoCliente('vcs são uma merda kkkk')).toBe('xingou');
    expect(emocaoDoCliente('recebi multa da receita, seus incompetentes')).toBe('xingou');
    expect(emocaoDoCliente('Olha o que vocês me mandaram:\nguia vencida. Isso é um absurdo!')).toBe('reclamou');
    expect(emocaoDoCliente('Bom dia. O imposto desse mês veio um ABSURDO, quase o triplo do mês passado. Isso tá errado, quero que revejam!!')).toBe('reclamou');
  });
});

describe('a raiva de verdade que passava (as personas)', () => {
  it.each(['meu advogado vai entrar em contato com vocês sobre o imposto errado', 'meu advogado vai entrar em contato', 'Meu advogado já está ciente. Vou processar o escritório.', 'vou no CRC', 'vou denunciar vocês no CRC', 'E vou denunciar vocês no CRC', 'vou denunciar no conselho',
    'isso é estelionato, vou chamar a polícia', 'vou chamar a polícia', 'vou registrar um B.O.', 'quero meu dinheiro de volta', 'A dúvida é simples: quem vai me ressarcir do ICMS calculado errado? Vou acionar meu advogado.', 'quero ressarcimento',
    'vou expor vocês no instagram', 'vou expor no Instagram', 'vou expor nas redes', 'vou colocar no Google', 'vou entrar com processo contra esse escritório, imposto calculado errado pelo terceiro mês', 'amanhã cedo estou no procon', 'e no reclame aqui também',
    'Não estou satisfeita com o serviço. As guias atrasaram três vezes este ano e ninguém me deu retorno. Quero rescindir o contrato.', 'não estou satisfeita, as guias atrasaram três vezes, quero rescindir o contrato', 'Quero cancelar o contrato com vocês', 'quero cancelar o contrato com vocês',
    'vou rescindir o contrato com o escritório', 'quero encerrar com vocês', 'to pensando em sair de vocês', 'as guias atrasaram três vezes este ano', 'EXIJO UMA EXPLICACAO AGORA', 'a multa veio errada de novo', 'essa multa é culpa de vocês', 'to puto', 'pessimo', 'vocês são péssimos',
  ])('reclamou: %s', t => expect([t, emocaoDoCliente(t)]).toEqual([t, 'reclamou']));
  it.each(['LIXO DE ESCRITORIO', 'UM LIXO, NINGUEM RESOLVEU NADA', 'QUE PORRA É ESSA DE MULTA DE 800 REAIS???? VCS SAO UNS INCOMPETENTES', 'NAO QUERO SABER DE DESCULPA, QUERO SABER QUEM VAI PAGAR ESSA MERDA', 'CADE??? NINGUEM RESPONDE NESSA BOSTA', 'VAO TOMAR NO CU',
    'EU NAO ESQUECI PORRA NENHUMA VCS QUE NAO MANDARAM A GUIA', 'vai se fuder', 'BANDO DE LADRAO', 'NAO VOU TOCAR EM ENQUETE NENHUMA SUA IDIOTA', 'QUE PORRA DE GUIA É ESSA COM MULTA???', 'vcs são uns incompetentes, paguei multa por culpa de vcs',
  ])('xingou: %s', t => expect([t, emocaoDoCliente(t)]).toEqual([t, 'xingou']));
  it.each(['que demora hein, to esperando faz tempo', 'vcs nunca respondem, que descaso com fornecedor', '2 demoraram muito para me responder o ano todo', 'demorou demais e não resolveu, o comprovante que mandaram era de outro mês', '1 péssimo, ninguém resolveu', 'ninguém me atendeu ontem', 'que demora, isso é um absurdo',
    'E AI??? JA ABRIU, CADE A EXPLICACAO', 'ninguém me deu retorno',
    // a ironia que tem marca
    'tudo ótimo, melhor impossível, esperando a guia desde o dia 10', 'que maravilha esperar', 'nossa, que eficiência, só 13 dias pra mandar uma guia', 'nossa que rapidez de vocês, parabéns, só duas semanas esperando', 'claro, aguardo sim, não tenho mais nada pra fazer da vida mesmo',
    'bom dia, tudo maravilhoso, só falta a guia que vocês prometeram semana passada né', 'mas imagina, sem pressa nenhuma, o vencimento é só hoje', 'nota 10 pela demora, parabéns',
  ])('reclama da demora: %s', t => expect([t, emocaoDoCliente(t)]).toEqual([t, 'demora']));

  it('a primeira linha de quem atende traz todas as ameaças e, em maiúsculas, as palavras de urgência dele', () => {
    expect(avisoDaEmocao('reclamou', 'Bom dia. O imposto de novembro foi calculado errado e eu paguei a mais. Se não resolverem hoje vou no Procon e abro Reclame Aqui.')).toBe('Urgência ALTA: o cliente falou em Procon e em Reclame Aqui, citou PARA HOJE');
    expect(avisoDaEmocao('xingou', 'QUE PORRA É ESSA DE MULTA DE 800 REAIS???? VCS SAO UNS INCOMPETENTES')).toBe('Urgência ALTA: o cliente está com raiva, citou MULTA');
    expect(avisoDaEmocao('demora', 'CADÊ MINHA GUIA??? VENCE HOJE E VAI BLOQUEAR MEU CNPJ')).toBe('Urgência ALTA: o cliente reclama da demora, citou VENCE HOJE e BLOQUEIO');
    expect(avisoDaEmocao('demora', 'que demora, preciso até 28/12 senão protestam')).toBe('Urgência ALTA: o cliente reclama da demora, citou PROTESTO e ATÉ 28/12');
    expect(avisoDaEmocao('reclamou', 'Não estou satisfeita com o serviço. As guias atrasaram três vezes este ano e ninguém me deu retorno. Quero rescindir o contrato.')).toBe('Urgência ALTA: o cliente está insatisfeito e fala em encerrar o contrato');
    expect(avisoDaEmocao('reclamou', 'quero trocar de contador')).toBe('Urgência ALTA: o cliente está insatisfeito e fala em trocar de contador');
    expect(avisoDaEmocao('reclamou', 'vou denunciar vocês no CRC e chamar a polícia, quero meu dinheiro de volta')).toBe('Urgência ALTA: o cliente falou em denunciar ao CRC, em polícia e em dinheiro de volta');
    // sem palavra de urgência, a frase de sempre
    expect(avisoDaEmocao('reclamou', 'isso é um absurdo')).toBe('Urgência ALTA: o cliente está insatisfeito');
  });
});

describe('o sofrimento não é raiva: ela acolhe e passa a uma pessoa na hora (as personas)', () => {
  it.each(['moça eu to desesperado, preciso fechar minha firma, as dividas tao me matando', 'to desesperado', 'não sei mais o que fazer', 'nao ta nada bem nao moça. minha empresa ta quebrando, to devendo banco, fornecedor, nao sei mais o que fazer',
    'tô muito triste, perdi meu marido e preciso resolver a empresa dele', 'minha mulher ta pra me largar por causa dessas divida', 'vcs não fazem de graça? to falido',
    'MINHA FILHA PELO AMOR DE DEUS ME AJUDA QUE EU NAO SEI SE O MEI TA ATRASADO E TENHO MEDO DE PERDER A APOSENTADORIA EU SOU COSTUREIRA E PRECISO DO BOLETO DESSE MES',
  ])('aflito: %s', t => expect([t, precisaDeAcolhimento(t)]).toEqual([t, 'aflito']));
  it.each(['to pensando em fazer besteira', 'vou acabar fazendo uma besteira', 'tenho vontade de sumir', 'quero sumir', 'to pensando em acabar com tudo', 'não aguento mais viver', 'não vejo mais saída', 'queria morrer'])('grave: %s', t => expect([t, precisaDeAcolhimento(t)]).toEqual([t, 'grave']));
  it.each(['oi', 'Bom dia', 'preciso da guia do das', 'NAO TA NADA BEM', 'fiz besteira na nota', 'vou acabar fazendo besteira na declaração', 'meu contador sumiu', 'a nota sumiu', 'vou morrer de tanto pagar imposto', 'to morrendo de rir', 'to desesperado kkkk atrás dessa guia',
    'recebi uma notificação e não sei o que fazer', 'meu funcionário está desesperado', 'a máquina da loja está quebrada', 'tenho medo de errar a nota', 'gente pelo amor de deus, quanto tempo demora?', 'não tenho dinheiro pra pagar consulta nenhuma', 'quero fechar a empresa',
    'to puto', 'que demora', 'vou no Procon', 'vou sumir com essa dívida', EMAIL_DO_FORNECEDOR,
  ])('não é o caso: %s', t => expect([t, precisaDeAcolhimento(t)]).toEqual([t, null]));

  it('as duas mensagens: acolhe sem carinha e sem minimizar, e chama uma pessoa', () => {
    const p = acolherAflicao('grave', '', AGORA, vozDaSona(0.3));
    expect(FRASES_DO_ACOLHIMENTO.grave).toContain(p.responder);
    expect(FRASES_DA_PESSOA_NO_ACOLHIMENTO.grave.map(f => f.replace('{nome}', 'uma pessoa da equipe'))).toContain(p.depois);
    expect(acolherAflicao('aflito', 'Nilma', AGORA, vozDaSona(0)).depois).toContain('*Nilma*');
    // com o escritório fechado não promete "agora"
    const noite = acolherAflicao('grave', 'Nilma', NOITE, vozDaSona(0));
    expect(FRASES_DA_PESSOA_NO_ACOLHIMENTO_DEPOIS.grave.map(f => f.replace('{nome}', '*Nilma*'))).toContain(noite.depois);
    expect(noite.depois).not.toMatch(/\bagora mesmo\b|chamando/);
  });
  it('as frases são cuidadosas: sem carinha, sem minimizar, sem conselho e sem telefone', () => {
    const todas = [FRASES_DO_ACOLHIMENTO, FRASES_DA_PESSOA_NO_ACOLHIMENTO, FRASES_DA_PESSOA_NO_ACOLHIMENTO_DEPOIS].flatMap(g => [...g.aflito, ...g.grave]);
    expect(todas.length).toBeGreaterThanOrEqual(18);
    for (const f of todas) {
      expect([f, errosDaFrase(f.replace('{nome}', 'x'))]).toEqual([f, '']);
      expect(f).not.toMatch(/\p{Extended_Pictographic}|calma|tranquil|relaxa|n[aã]o se preocup|vai (dar|ficar) tudo (certo|bem)|n[aã]o [eé] nada|vai passar|ele\(a\)|\d|m[eé]dic|psic[oó]log|terapia|rem[eé]dio|ligue|telefone/iu);
      expect(f.length).toBeLessThan(90);
    }
  });
  it('quem atende lê primeiro a urgência; no caso grave, que é para ligar', () => {
    expect(avisoDoAcolhimento('grave', 'to pensando em fazer besteira')).toBe('Urgência ALTA: o cliente parece estar muito abalado, ligue para ele');
    expect(avisoDoAcolhimento('aflito', 'to desesperado, a guia vence hoje')).toBe('Urgência ALTA: o cliente está aflito e precisa de atenção, citou VENCE HOJE');
    expect(avisoDoAcolhimento('aflito')).toBe('Urgência ALTA: o cliente está aflito e precisa de atenção');
  });
});
