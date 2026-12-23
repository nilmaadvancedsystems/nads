// O número que não está no cadastro (22/12/2026). O caso real: um celular sem empresa escreveu "Tinha me pedido alguns
// extratos" e a IA respondeu com os documentos que faltavam de uma empresa. O dono: "a pessoa não tá registrada, não era nem pra
// falar que tem extratos faltando". Então, a quem não tem cadastro o robô nunca fala de documento nenhum: pergunta uma vez o
// assunto e passa a conversa para quem cuida dele (ou para a pessoa que ela pedir); sem assunto que ele conheça, fica com quem já
// cuida dos sem cadastro. Depois disso, silêncio por PERGUNTA_VALE_MS.
// Muda a regra de 30/11/2026 ("o robô só responde números de empresas clientes"): agora sai esta pergunta, e só ela.
// No mesmo dia, à tarde, o Vitor testando: "seria melhor não avisar o usuário isso, só me pergunta qual assunto tratar" e "não
// fala setor, você vai pegar pelo assunto": a mensagem não diz que o número não tem cadastro nem cita setor.
// E, vendo no celular: "faça uma saudação ao cliente e seja gentil", "quebra a mensagem, colocando o nome da Sona só na primeira",
// "dessa maneira você já joga a enquete direto", "quebra as mensagens, deixa humano": a saudação vai com o nome e, em seguida, a
// enquete dos assuntos; o que se responde também sai em duas mensagens curtas.
// 23/12/2026: escolhido o assunto, outra enquete pergunta com quem ele prefere falar (os nomes do setor); a escolha abre o
// atendimento, com o agradecimento e o protocolo em mensagens separadas. Saiu o "Já avisei a equipe, que te responde por aqui".
// No mesmo dia, o assunto do balancete ganhou perguntas antes da pessoa: qual deles, para quê e o período
// (whatsappDocumento.ts).
// Só a lógica: robo/whatsapp.js manda e grava.
import { pediuOMenu, type PessoaDaEquipe, type SetorQueResponde } from './whatsappParaAPessoa';
import { comQuemQuerFalar, quemFoiCitado, setorDoAssunto, type ComQuemQuerFalar } from './whatsappComQuem';
import { comQuemDoPedido, pedidoDePessoaOuSetor } from './whatsappPedidoDePessoa';
import { ehOkOuObrigado, ehSoCumprimento, foraDoHorario, saudacaoDoAtendimento } from './whatsappAtendimento';
import { comecarODetalhe, documentosDitos, mudaAFinalidade, oQueEscolheu, passoDoDetalhe, repetirAPergunta, resumoDoDetalhe, voltarAFinalidade, type Detalhe, type PassoDoDetalhe } from './whatsappDocumento';
import { comecarOImposto, ENQUETES_DO_IMPOSTO, esqueceuDePagar, fraseDoEncaminho, impostoDito, mudaOImposto, quemCuidaDoImposto } from './whatsappImposto';
import { acaoDaEmpresa, comecarAEmpresa, ENQUETES_DA_EMPRESA, mudaAEmpresa, mudouDeIdeia, respondeDaEmpresa, soSeDespediu } from './whatsappEmpresa';
import { dizer, noMeioDaFrase, vozDaSona, type Voz } from './whatsappJeitoDaSona';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import { MAX_OPCOES_DA_ENQUETE } from './whatsappEspecial';
import { acolher, emocaoDoCliente, type Emocao } from './whatsappEmocao';
import { BLOQUEIO_MS, FRASES_DA_PRESSA, FRASES_DE_ALERTA, FRASES_DE_CALMA, FRASES_DE_ESCREVER, FRASES_DO_BLOQUEIO, FRASES_DO_PROTOCOLO, fraseDoProtocolo, quandoInsiste, TROCAS_PERMITIDAS, voltaPara, type Trocas } from './whatsappTrocaDeEscolha';

/** por quanto tempo a pergunta (ou a passagem) vale: nesse tempo o robô não pergunta de novo */
export const PERGUNTA_VALE_MS = 24 * 3600000;
/** quem falou com alguém da equipe nestes dias já sabe com quem trata: sem pergunta (a equipe vê a mensagem) */
export const FALOU_COM_A_EQUIPE_MS = 7 * 24 * 3600000;
/** o cumprimento repetido logo depois da pergunta não a repete */
const REPETIR_DEPOIS_DE_MS = 2 * 60000;

/** a pergunta da enquete dos assuntos; 23/12/2026, o Vitor: "faz variações, umas 10" */
export const PERGUNTAS_DO_ASSUNTO: readonly string[] = [
  'Qual assunto gostaria de tratar?',
  'Sobre qual assunto você gostaria de falar?',
  'Me conta, qual assunto você quer tratar?',
  'Em que posso te ajudar hoje?',
  'Qual assunto te trouxe aqui hoje?',
  'Me diz, como posso te ajudar?',
  'Sobre o que vamos conversar hoje?',
  'O que você precisa hoje?',
  'Qual desses assuntos você gostaria de tratar?',
  'Com qual assunto posso te ajudar?',
];
/** tocou na opção errada: ela acolhe e devolve a pergunta (o Vitor, 23/12/2026: "acolhe esse cliente e devolve a pergunta") */
export const FRASES_DO_ENGANO: readonly string[] = [
  'Imagina, acontece com todo mundo. 😊',
  'Não se preocupe, a gente volta rapidinho.',
  'Sem problema nenhum, vamos escolher de novo. 😊',
  'Ah, isso acontece, eu te ajudo a voltar.',
  'Fica em paz, é fácil de arrumar. 😊',
  'Que nada, voltei aqui para você escolher de novo.',
  'Tudo bem, acontece mesmo, vamos de novo. 😊',
  'Pode ficar sem pressa, já voltei a pergunta para você.',
];
/** a pergunta dos assuntos devolvida, com outras palavras ("mudando também a frase qual assunto") */
export const PERGUNTAS_DE_VOLTA: readonly string[] = [
  'E qual seria a opção certa?',
  'Me diz, o que você queria escolher?',
  'Qual dessas opções você queria?',
  'Então me conta, do que você precisa?',
  'Pode escolher de novo, qual delas seria?',
  'Vamos lá, qual dessas é a certa?',
];
export const PERGUNTA_A_QUEM_NAO_TEM_CADASTRO = PERGUNTAS_DO_ASSUNTO[0]!;
/** a primeira mensagem, sempre igual (o Vitor, 23/12/2026: "deixa só o bom dia, boa tarde, boa noite e tudo bem, não faça variação") */
const ola = (agora: number): string => saudacaoDoAtendimento(agora) + ', tudo bem?';

const ASSUNTO_DOS_DOCUMENTOS = 'Balancete, balanço e DRE';
const ASSUNTO_DOS_IMPOSTOS = 'Guias e impostos';
const ASSUNTO_DA_EMPRESA = 'Falar sobre minha empresa';
/** o assunto na fala da Sona: "vamos falar da sua empresa", nunca "de falar sobre minha empresa" */
const naFala = (assunto: string): string => (assunto === ASSUNTO_DA_EMPRESA ? 'a sua empresa' : noMeioDaFrase(assunto));
const juntaODe = (t: string): string => t.replace(/\bde a sua empresa/g, 'da sua empresa');
// os assuntos da enquete, nas palavras do cliente (nunca o nome do setor); null = ele escreve
const ASSUNTOS: readonly [string, SetorQueResponde | null][] = [
  [ASSUNTO_DOS_IMPOSTOS, 'fiscal'],
  ['Notas fiscais', 'fiscal'],
  ['Funcionários', 'dp'],
  [ASSUNTO_DOS_DOCUMENTOS, 'contabil'],
  ['Extratos e comprovantes', 'contabil'],
  [ASSUNTO_DA_EMPRESA, 'contabil'],
  ['Outro assunto', null],
];
/** os nomes de antes (até 23/12/2026): a enquete que já está na conversa do cliente continua valendo */
const DE_ANTES: Readonly<Record<string, string>> = { 'Impostos, guias e notas fiscais': ASSUNTO_DOS_IMPOSTOS, 'Funcionários, folha e férias': 'Funcionários', 'Balancete, balanço e extratos': ASSUNTO_DOS_DOCUMENTOS, 'Extratos e comprovantes bancários': 'Extratos e comprovantes', 'Abrir, alterar ou fechar empresa': ASSUNTO_DA_EMPRESA };
const assuntoDeHoje = (t: string): string => DE_ANTES[t.trim()] || t.trim();
export const ENQUETE_DO_ASSUNTO: EnqueteDoRobo = {
  tipo: 'assunto', pergunta: PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, opcoes: ASSUNTOS.map(([rotulo]) => ({ rotulo, digita: rotulo })),
};
// a Sona pergunta "tudo bem?", e o cliente responde: é conversa, não é o assunto (sem acento nem pontuação)
const TUDO_BEM = /^((oi|ola|opa|sim|s|bom dia|boa tarde|boa noite) )*((por )?aqui )?(((esta|estou|to|tou|vou|ta) )?(tudo|td|tdo|muito)? ?(bem|bom|otim[oa]|joia|certo|certinho|tranquil[oa]|beleza|blz|em paz|na paz)|tudo)( (e|sim|bem|tambem|tbm|muito|demais|obrigad[oa]|obg|gracas a deus|com|voce|vc|ctg|contigo|ai|por|aqui|sona))*$/;
const E_VOCE = /\b(e|com) (voce|vc|ai|por ai|ctg|contigo)\b|\be ctg\b/;
// a resposta curta ao "tudo bem?" que fora dali não diria nada ("sim", "e você?", "graças a Deus")
const SO_RESPONDEU = /^((sim|s|ss|aham|uhum|claro|opa|oi|ola|e voce|e vc|e ai|e por ai|gracas a deus|melhor agora|obrigad[oa]|obg) ?)+$/;
const NAO_VAI_BEM = /^((oi|ola) )?(mais ou menos|nao (estou |to |tou |vou )?(muito |nada )?bem|nada bem|indo|vou indo|ja estive melhor)( (e voce|e vc|obrigad[oa]))?$/;
export const FRASES_DO_BEM = ['Que bom. 😊', 'Que bom, fico feliz. 😊', 'Que ótimo. 😊', 'Fico feliz em saber. 😊', 'Que notícia boa. 😊', 'Maravilha. 😊'];
/** ele perguntou de volta ("e você?"): ela responde a ele (23/12/2026, o Vitor: "pode fazer 10 variações") */
export const FRASES_DO_BEM_E_EU = [
  'Tudo ótimo por aqui, obrigada por perguntar. 😊',
  'Tudo bem também, obrigada. 😊',
  'Por aqui tudo certinho, obrigada por perguntar. 😊',
  'Estou bem também, que gentileza a sua perguntar. 😊',
  'Estou ótima, obrigada pelo carinho. 😊',
  'Que bom, eu também estou bem, graças a Deus. 😊',
  'Tudo tranquilo por aqui também. 😊',
  'Eu estou muito bem, obrigada. 😊',
  'Por aqui vai tudo bem, que bom falar com você. 😊',
  'Tudo joia comigo também, obrigada por perguntar. 😊',
];
const PRAZER = ['Que bom falar com você. 😊', 'É um prazer falar com você. 😊'];
const ESCOLHA = ['Quando quiser, é só escolher o assunto ali em cima.', 'Pode escolher o assunto ali em cima, ou me escrever o que você precisa.', 'Me conta, qual daqueles assuntos você precisa?'];
/**
 * O reforço do que ele escolheu (22/12/2026, o Vitor: "ao usuário responder, reforce o que ele selecionou de maneira gentil"): as
 * melhores das que mostrei a ele, sem os dois-pontos ("deixa mais natural"). Sai uma por vez, sorteada. São as 17 que ele deixou em
 * 23/12/2026 ("deixa somente").
 */
export const FRASES_DO_REFORCO: readonly string[] = [
  'Certinho! Vamos falar de {assunto}.',
  'Perfeito! Vamos falar de {assunto}. 😊',
  'Combinado! Vamos falar sobre {assunto}.',
  'Claro! Vamos conversar sobre {assunto}.',
  'Entendi! Você quer falar de {assunto}.',
  'Ótimo! Então vamos falar de {assunto}.',
  'Certo! Então é sobre {assunto}.',
  'Prontinho! Vamos conversar sobre {assunto}.',
  'Obrigada! Então vamos falar de {assunto}.',
  'Entendido! Vamos conversar sobre {assunto}.',
  'Maravilha! Então é sobre {assunto}.',
  'Obrigada por me contar! Vamos falar de {assunto}.',
  'Ótimo, já entendi! É sobre {assunto}.',
  'Tá certo! Vamos falar de {assunto}. 😊',
  'Tudo bem! Então vamos falar sobre {assunto}.',
  'Claro, com prazer! Vamos falar de {assunto}.',
  'Combinado então! Vamos conversar sobre {assunto}.',
];
/** quem muda de assunto no meio ("tem o risco dele mudar no meio"): a primeira, ou outra se ela acabou de dizer isso */
const FRASES_DA_TROCA = ['Sem problema, então vamos falar de {assunto}.', 'Tranquilo, vamos falar de {assunto}.', 'Tudo bem, a gente fala de {assunto}.'];
const reforco = (assunto: string, voz: Voz, trocou: boolean): string =>
  juntaODe(dizer(voz, trocou ? FRASES_DA_TROCA : FRASES_DO_REFORCO, { assunto: naFala(assunto) }, trocou));
/** O pedido numa frase, para quem atende: as respostas das perguntas do balancete ou, sem elas, o assunto que ele escolheu. */
export const pedidoDeQuemNaoTemCadastro = (g: Pick<GuardadoSemCadastro, 'assunto' | 'detalhe'>): string =>
  resumoDoDetalhe(g.detalhe) || (g.assunto === ASSUNTO_DA_EMPRESA ? 'Quer falar sobre a empresa' : g.assunto ? 'Quer falar de ' + noMeioDaFrase(g.assunto) : '');
/** antes da pergunta, para quem escreveu o que quer */
const PODE = ['Claro! 😊', 'Pode deixar. 😊', 'Com prazer. 😊'];
const CONTE_O_ASSUNTO = 'Me conta em poucas palavras o que você precisa?';

// o assunto dito com as palavras do dia a dia, que o setorDoAssunto (feito para quem tem empresa) deixa para a IA; aqui não há
// IA. A divisão é a da base de conhecimento do escritório (config/whatsappSaber). Sem acento, como o texto abaixo
const DO_DIA_A_DIA: readonly [SetorQueResponde, RegExp][] = [
  ['dp', /\b(contratar|carteira assinada|registrar (um |uma )?(pessoa|menin[oa]|moc[oa])|horas? extras?)\b/],
  ['fiscal', /\b(guias?|das|impostos?|notas?|xmls?|cfops?|ncm|simples|mei|certificados?|taxas?|intimac(ao|oes)|parcelar)\b/],
  ['contabil', /\b((abrir|abertura|fechar|baixar|baixa|encerrar|encerramento)( de| da| do| a| o| uma| um| minha| meu| na| no)* (empresas?|cnpjs?|firmas?)|socios?|alvaras?|licitac(ao|oes)|(declaracao|relacao) de faturamento|informe de rendimentos|contabilidade)\b/],
];
/** O setor de quem não tem cadastro, pelo assunto (null = não dá para saber, ou fala de mais de um: fica com a equipe). */
export function setorDeQuemNaoTemCadastro(texto: string): SetorQueResponde | null {
  const certo = setorDoAssunto(texto);
  if (certo) return certo;
  const limpo = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    // "das" é também "de + as" ("a lista das empresas"): só conta sozinho ou depois do que se pede
    .replace(/\bdas\b/g, (_, i: number, t: string) => (/(^|\b(o|do|meu|guia|boleto|pagar|via) )$/.test(t.slice(0, i)) ? 'das' : ''));
  const achou = DO_DIA_A_DIA.filter(([, r]) => r.test(limpo)).map(([s]) => s);
  return achou.length === 1 ? achou[0] : null;
}

/**
 * Com quem ele prefere falar (23/12/2026, o Vitor: "depois da pessoa selecionar a opção, você vai mandar outra enquete", "a pessoa vai
 * selecionar o colaborador daquele setor"): o setor inteiro pelo nome, sem dizer o setor, e a saída de quem não conhece ninguém.
 */
export const PERGUNTA_DA_PESSOA = 'Quer que eu peça a quem para ver isso para você?';
/** o Vitor, 23/12/2026: "quer falar com alguém em especial" parecia pular uma etapa; a pergunta continua o pedido que ele acabou de fazer */
export const PERGUNTAS_DA_PESSOA: readonly string[] = [
  PERGUNTA_DA_PESSOA, 'Para quem eu peço para ver isso para você?', 'Quem você quer que eu chame para cuidar disso?', 'Quem você prefere que veja isso para você?',
  'Me diz, quem eu chamo para te atender nisso?', 'Você prefere que eu passe isso para quem?',
];
export const SEM_PREFERENCIA = 'Sem preferência';
const nomesDoSetor = (equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde): string[] =>
  [...new Set(equipe.filter(p => p.ativo !== false && !!p.nome && p.departamento === setor).map(p => String(p.nome).trim()))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, MAX_OPCOES_DA_ENQUETE - 2);
/** null = o setor tem uma pessoa só (ou ninguém): não há o que escolher. `logoDepoisDoMenu`: só aí ela tem o "Selecionei errado"
 *  (23/12/2026); depois das perguntas do balancete, não. */
export function enqueteDaPessoa(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde, sorteio = 0, logoDepoisDoMenu = true): EnqueteDoRobo | null {
  const nomes = nomesDoSetor(equipe, setor);
  return nomes.length < 2 ? null : { tipo: 'pessoa', pergunta: PERGUNTAS_DA_PESSOA[Math.min(PERGUNTAS_DA_PESSOA.length - 1, Math.floor(Math.max(0, sorteio) * PERGUNTAS_DA_PESSOA.length))]!, opcoes: [...nomes, SEM_PREFERENCIA, ...(logoDepoisDoMenu ? [SELECIONEI_ERRADO] : [])].map(rotulo => ({ rotulo, digita: rotulo })) };
}
/** a mesma pergunta por escrito, com as opções, quando a enquete não sai */
export const perguntaEmTexto = (e: EnqueteDoRobo): string => e.pergunta + '\n\n' + e.opcoes.map(o => '• ' + o.rotulo).join('\n');

/**
 * Depois da escolha (23/12/2026, o Vitor: "fala que você chamou fulano, que ele já está vindo"). O nome entra sem "ele" nem "ela"; com o
 * escritório fechado, quem vem é na volta, sem prometer "agora".
 */
export const FRASES_DO_AGRADECIMENTO: readonly string[] = [
  'Já chamei {nome}, que está vindo falar com você.',
  'Prontinho, chamei {nome}, e já está vindo te atender. 😊',
  'Obrigada, já chamei {nome}, é só um instante.',
  'Combinado, chamei {nome} aqui, já está vindo.',
  'Maravilha, já pedi para {nome} vir falar com você. 😊',
  'Perfeito, {nome} já está vindo cuidar disso com você.',
  'Certinho, já chamei {nome} para ver isso para você.',
  'Tá bom, chamei {nome}, e já vem falar com você.',
];
export const FRASES_DO_AGRADECIMENTO_DEPOIS: readonly string[] = [
  'Já deixei o recado para {nome}, que fala com você assim que o escritório abrir.',
  'Obrigada, agora o escritório está fechado, e {nome} te procura assim que abrir. 😊',
  'Combinado, {nome} vai ver isso para você assim que o escritório abrir.',
  'Prontinho, seu pedido já está com {nome}, que te responde quando o escritório abrir.',
];
export const agradecimento = (nome: string, voz: Voz = vozDaSona(), agora = 0): string =>
  dizer(voz, agora && foraDoHorario(agora) ? FRASES_DO_AGRADECIMENTO_DEPOIS : FRASES_DO_AGRADECIMENTO, { nome: nome ? '*' + nome + '*' : 'a equipe' });
/** O número, em mensagem separada, sem o setor ("fale que, se perguntar o atendimento, é o número"). `novo` = falso: é o mesmo de antes. */
export const mensagemDoProtocolo = (protocolo: string, novo: boolean): string =>
  'Se perguntarem o número do seu atendimento, ' + (novo ? 'é' : 'continua sendo') + ' *' + protocolo + '*.';

/** 'cumprimentou' = mandou o "tudo bem?" e espera a resposta, sem a enquete; 'encerrou' = ela se despediu, sem passar a ninguém (23/12/2026) */
type Etapa = 'encerrou' | 'cumprimentou' | 'perguntou' | 'detalhando' | 'escolhendo' | 'passou';
export interface GuardadoSemCadastro extends Trocas {
  avisoEm?: number; semCadastro?: Etapa; assunto?: string; pessoa?: { uid: string; em: number };
  /** o setor do assunto, de quem saíram os nomes */
  setor?: SetorQueResponde;
  /** quem ele escolheu ('' = sem preferência) */
  quem?: string;
  /** o que ele escreveu, para quem atende */
  disse?: string;
  /** qual documento, para quê e o período */
  detalhe?: Detalhe;
  /** as últimas mensagens da Sona, para ela não repetir (whatsappJeitoDaSona.ts) */
  ditas?: string[];
  /** ela já acolheu a raiva e passou a uma pessoa: não repete */
  irritado?: boolean;
}

export interface PassoSemCadastro {
  /** clicou demais: a Sona para por 30 minutos, e o pedido vai a todos os do assunto */
  bloqueou?: boolean;
  /** o que o cliente recebe */
  responder: string;
  /** a segunda mensagem, curta, logo depois */
  depois?: string;
  /** a pergunta que vai logo depois, em outra mensagem: a enquete (sem ela, o texto da pergunta) */
  enquete?: EnqueteDoRobo;
  /** falta escolher a pessoa: a enquete dos nomes deste setor (com uma pessoa só, o robô vai direto a ela) */
  escolher?: SetorQueResponde;
  /** para quem a conversa vai (null = fica com quem já cuida dos sem cadastro) */
  alvo: ComQuemQuerFalar | null;
  /** foi a Sona quem disse com quem é (os impostos), e não ele quem pediu */
  indicou?: boolean;
  /** ela se despediu: a conversa sai da espera da equipe */
  encerrou?: boolean;
  /** o cliente está com raiva ou insatisfeito: quem recebe é avisado com urgência */
  urgente?: Emocao;
  /** o que guardar na conversa do número */
  guardar: Trocas & { avisoEm: number; semCadastro: Etapa; assunto: string; setor?: SetorQueResponde; quem?: string; disse?: string; detalhe?: Detalhe; irritado?: boolean };
}

/** ninguém da equipe respondeu ainda: `pessoa` com a mesma hora do aviso foi a Sona que marcou */
const semResposta = (g: GuardadoSemCadastro): boolean => !g.pessoa || g.pessoa.em === g.avisoEm;
/**
 * O voto trocado depois de a conversa já ter ido para a equipe. Só enquanto ninguém respondeu: com a pessoa de outra hora,
 * alguém escreveu, a conversa é dela e a Sona não fala por cima.
 */
export const trocouOAssunto = (g: GuardadoSemCadastro | null | undefined, voto: string | undefined): boolean =>
  !!voto && g?.semCadastro === 'passou' && g.assunto !== voto && semResposta(g);
/** O mesmo, com a pessoa escolhida. */
export const trocouAPessoa = (g: GuardadoSemCadastro | null | undefined, voto: string | undefined): boolean =>
  !!voto && g?.semCadastro === 'passou' && !!g.setor && (g.quem || SEM_PREFERENCIA) !== voto && semResposta(g);

type DoImposto = typeof ENQUETES_DO_IMPOSTO[number];
/** as enquetes das perguntas de um assunto (robo/whatsapp.js manda o voto delas em votoDoDetalhe) */
export const ENQUETES_DO_DETALHE = ['documento', 'finalidade', ...ENQUETES_DO_IMPOSTO, ...ENQUETES_DA_EMPRESA] as const;
type DoDetalhe = typeof ENQUETES_DO_DETALHE[number];
const ehDoImposto = (e: string | undefined): e is DoImposto => (ENQUETES_DO_IMPOSTO as readonly string[]).includes(e || '');
const ehDoDetalhe = (e: string | undefined): e is DoDetalhe => (ENQUETES_DO_DETALHE as readonly string[]).includes(e || '');
/** Nesta enquete ele já tinha escolhido outra coisa? */
const jaEscolheuOutra = (g: GuardadoSemCadastro, enquete: DoDetalhe | 'assunto', texto: string): boolean =>
  ehDoImposto(enquete) ? mudaOImposto(g.detalhe, enquete, texto) : enquete === 'empresa' || enquete === 'porte' || enquete === 'contador' ? mudaAEmpresa(g.detalhe, enquete, texto) : enquete === 'assunto' ? (!!g.assunto || !!g.mexeu?.assunto) && assuntoDeHoje(g.assunto || '') !== assuntoDeHoje(texto)
    : enquete === 'documento' ? !!g.detalhe?.docs?.length && !!documentosDitos(texto).length && documentosDitos(texto).join() !== g.detalhe.docs.join()
      : g.detalhe?.finalidade !== undefined && mudaAFinalidade(g.detalhe, texto);
const TANTO_FAZ = /^(sem preferencia|tanto faz|qualquer (um|uma|pessoa)|nao tenho( preferencia)?|pode ser qualquer (um|uma|pessoa))$/;
const simples = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** o mesmo, escrito: "selecionei errado", "cliquei na opção errada", "errei a opção", "quero voltar" */
const ERROU_AO_ESCOLHER = /^((ops|opa|ai|ah|desculpa?|perdao|nao|eu|acho que) )*((selecion|cliqu|marqu|escolh|toqu|apert|vot)(ei|i) (na |a |o )?(opcao |lugar )?errad[oa]|errei( (a|na) (opcao|escolha|enquete))?|foi engano|foi sem querer|(quero |pode )?voltar?)( (desculpa?|perdao|sem querer|a pergunta|por favor))*$/;

/** Escolhida a pessoa (`nome` vazio = sem preferência: o setor inteiro). `antes` = a frase que já vai na frente. */
export function escolheuAPessoa(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde, nome: string, agora: number, { assunto = '', disse, detalhe, sorteio = 0, ditas }: { assunto?: string; disse?: string; detalhe?: Detalhe; sorteio?: number; ditas?: readonly string[] } = {}): PassoSemCadastro {
  const uids = nome ? equipe.filter(p => p.ativo !== false && p.departamento === setor && String(p.nome || '').trim() === nome).map(p => p.uid).slice(0, 1) : [];
  return { responder: agradecimento(nome, vozDaSona(sorteio, ditas), agora), alvo: { uids, setor, nome }, guardar: { avisoEm: agora, semCadastro: 'passou', assunto, setor, quem: nome, disse, detalhe } };
}
/** O setor de uma pessoa só: o nome dela; senão ''. */
export const unicaDoSetor = (equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde): string => { const n = nomesDoSetor(equipe, setor); return n.length === 1 ? n[0]! : ''; };

/** Quem foi chamado, como ele ouviu ('' = a equipe). */
const quemEleEspera = (g: GuardadoSemCadastro): string => g.chamei?.nome ?? g.quem ?? '';
/** outra pessoa pedida por escrito enquanto espera ("quero falar com o Fernando") */
const outraPessoaPedida = (g: GuardadoSemCadastro, texto: string, equipe: readonly PessoaDaEquipe[]): string => {
  const p = comQuemQuerFalar(texto, equipe);
  return p && p.uids.length && p.nome && p.nome !== quemEleEspera(g) ? p.nome : '';
};
/**
 * Com o pedido já com alguém que ainda não respondeu, esta mensagem mexe na escolha? Então a Sona fala (ou cala, se acabou de pedir para
 * aguardar): o robô tira a conversa do silêncio só nestes casos. 'cala' = mexeu, e ela não repete o aviso.
 */
export function mexeNaEspera(g: GuardadoSemCadastro | null | undefined, r: { enquete?: string; voto?: string; texto: string }, agora: number, equipe: readonly PessoaDaEquipe[] = []): 'fala' | 'cala' | null {
  if (!g || g.semCadastro !== 'passou' || !semResposta(g)) return null;
  if (!r.voto) return g.irritado || (!pediuOMenu(r.texto) && !outraPessoaPedida(g, r.texto, equipe)) ? null : quandoInsiste(g, agora) === 'avisa' ? 'fala' : 'cala';
  if (r.enquete !== 'assunto' && r.enquete !== 'pessoa' && !ehDoDetalhe(r.enquete)) return null;
  if (g.irritado) return 'cala';
  // a mesma escolha outra vez não muda nada (depois do aviso, qualquer toque conta)
  const mesma = r.enquete === 'pessoa' ? !trocouAPessoa(g, r.voto) : r.enquete === 'assunto' ? !trocouOAssunto(g, r.voto) : !jaEscolheuOutra(g, r.enquete, r.texto) && r.texto.trim() !== SELECIONEI_ERRADO;
  if (mesma && !g.avisos) return null;
  return quandoInsiste(g, agora) === 'cala' ? 'cala' : 'fala';
}

/** O que fazer com o texto de quem não tem cadastro; null = nada (o robô fica quieto e a equipe vê a mensagem). */
export function passoSemCadastro(guardada: GuardadoSemCadastro | null | undefined, texto: string, agora: number, equipe: readonly PessoaDaEquipe[], { voto, votoDaPessoa, votoDoDetalhe, afunila = false, sorteio = 0 }: { voto?: string; votoDaPessoa?: string; votoDoDetalhe?: TipoDaEnquete; afunila?: boolean; sorteio?: number } = {}): PassoSemCadastro | null {
  const g = guardada || {};
  const voz = vozDaSona(sorteio, g.ditas);
  const vale = !!g.semCadastro && agora - Number(g.avisoEm || 0) < PERGUNTA_VALE_MS;
  const guardar = (semCadastro: Etapa, mais: Partial<PassoSemCadastro['guardar']> = {}): PassoSemCadastro['guardar'] =>
    ({ avisoEm: agora, semCadastro, assunto: '', setor: undefined, quem: undefined, disse: undefined, detalhe: undefined, irritado: undefined, ...mais });
  const perguntar = (): PassoSemCadastro => ({ responder: ola(agora), enquete: daEnquete(), alvo: null, guardar: guardar('perguntou') });
  const daEnquete = (): EnqueteDoRobo => ({ ...ENQUETE_DO_ASSUNTO, pergunta: dizer(voz, PERGUNTAS_DO_ASSUNTO) });
  // a raiva, o xingamento e a reclamação (23/12/2026): em qualquer ponto da conversa ela para de perguntar, reconhece e passa a uma
  // pessoa. Quem já cuida dele (ou quem ele escolheu) recebe; senão o setor do assunto; sem assunto, a equipe toda
  // "quero trocar de contador" é reclamação, menos quando ela acabou de perguntar se é isso
  const daPergunta = vale && g.semCadastro === 'detalhando' && !!g.detalhe?.empresa && !!acaoDaEmpresa(texto, true);
  const lida = voto || votoDaPessoa || votoDoDetalhe ? null : emocaoDoCliente(texto);
  const emocao = lida === 'reclamou' && daPergunta ? null : lida;
  if (emocao) {
    if (vale && g.semCadastro === 'passou' && (g.irritado || !semResposta(g))) return null;
    const dela = (uid: string | undefined): ComQuemQuerFalar | null => { const p = equipe.find(x => x.uid === uid && x.ativo !== false); return p ? { uids: [p.uid], setor: (p.departamento || null) as ComQuemQuerFalar['setor'], nome: String(p.nome || '') } : null; };
    const cuidou = g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS ? dela(g.pessoa.uid) : null;
    const escolhida = vale && g.quem ? dela(equipe.find(x => x.nome === g.quem && x.departamento === g.setor)?.uid) : null;
    const setor = (vale && g.setor) || setorDeQuemNaoTemCadastro(texto);
    const alvo = comQuemQuerFalar(texto, equipe) || comQuemDoPedido(pedidoDePessoaOuSetor(texto, equipe), equipe) || escolhida || cuidou || (setor ? { uids: [], setor, nome: '' } : null);
    return { ...acolher(emocao, alvo?.nome || '', agora, voz), alvo, urgente: emocao,
      guardar: guardar('passou', { assunto: (vale && g.assunto) || '', setor: alvo?.setor || undefined, quem: alvo?.nome || '', disse: [vale ? g.disse : '', texto.trim()].filter(Boolean).join('\n').slice(0, 600), detalhe: vale ? g.detalhe : undefined, irritado: true }) };
  }
  // com o pedido já com alguém (23/12/2026, o Vitor: "protocolo gerado, você não vai mais aceitar mudança de enquete, você vai falar
  // para aguardar o encerramento do protocolo"); insistiu, o aviso e o bloqueio. O texto só recebe o pedido para aguardar, nunca bloqueia
  const enquete = votoDaPessoa ? 'pessoa' : voto ? 'assunto' : votoDoDetalhe;
  if (vale && g.semCadastro === 'passou' && (enquete || (semResposta(g) && !g.irritado))) {
    if (mexeNaEspera(g, { enquete, voto: enquete ? votoDaPessoa || voto || texto : '', texto }, agora, equipe) !== 'fala') return null;
    const faz = quandoInsiste(g, agora);
    if (faz === 'bloqueia') return bloquear();
    return { responder: faz === 'alerta' ? dizer(voz, FRASES_DE_ALERTA) : fraseDoProtocolo(FRASES_DO_PROTOCOLO, g.chamei?.protocolo || '', voz), alvo: null, guardar: comoEsta(faz === 'alerta' ? 2 : 1) };
  }
  const p = passoDaConversa();
  // outro dia, outra conversa: as trocas voltam a zero
  if (p && !vale) Object.assign(p.guardar, { mexeu: p.guardar.mexeu, avisouEm: undefined, avisos: undefined, bloqueadoAte: undefined, chamei: undefined });
  // chegou a uma pessoa pelo caminho normal: o aviso das enquetes de antes não conta contra ele
  else if (p && p.guardar.semCadastro === 'passou' && !p.bloqueou) Object.assign(p.guardar, { avisouEm: undefined, avisos: undefined });
  return p;

  function passoDaConversa(): PassoSemCadastro | null {
  // "menu" recomeça com o robô, como para quem tem cadastro
  // (o "menu" sem parar conta como o "selecionei errado")
  if (pediuOMenu(texto)) {
    const erros = vale && g.semCadastro !== 'passou' ? (g.mexeu?.errado || 0) + 1 : 0;
    return erros > 3 ? insistiu(erros) : Object.assign(perguntar(), { guardar: guardar('perguntou', { mexeu: { errado: erros } }) });
  }
  // antes de chamar alguém, cada enquete muda uma vez; daí em diante ela segue com a escolha feita e ele pode escrever
  const naEnquete = voto ? 'assunto' as const : ehDoDetalhe(votoDoDetalhe) ? votoDoDetalhe : null;
  if (naEnquete && texto.trim() !== SELECIONEI_ERRADO && jaEscolheuOutra(g, naEnquete, texto)) {
    const vezes = g.mexeu?.[naEnquete] || 0;
    // a terceira escolha (23/12/2026, o Vitor): volta para a segunda, com a pergunta dela; insistiu, o aviso e o bloqueio
    if (vezes >= TROCAS_PERMITIDAS && g.semCadastro !== 'passou') {
      const faz = quandoInsiste(g, agora);
      return faz === 'cala' ? null : faz === 'avisa' ? voltarParaASegunda() : faz === 'alerta' ? { responder: dizer(voz, FRASES_DE_ALERTA), alvo: null, guardar: comoEsta(2) } : bloquear();
    }
    const q = passoDoFluxo();
    if (q) q.guardar.mexeu = { ...g.mexeu, [naEnquete]: vezes + 1 };
    return q;
  }
  return passoDoFluxo();
  }
  /** a conversa fica como estava, só com o aviso anotado */
  function comoEsta(avisos: number): PassoSemCadastro['guardar'] {
    return { avisoEm: Number(g.avisoEm), semCadastro: g.semCadastro!, assunto: g.assunto || '', setor: g.setor, quem: g.quem, disse: g.disse, detalhe: g.detalhe, avisouEm: agora, avisos };
  }
  /** "Selecionei errado" ou "menu" sem parar */
  function insistiu(errado: number): PassoSemCadastro | null {
    return quandoInsiste(g, agora) === 'cala' ? null : errado > 4 ? bloquear() : { responder: dizer(voz, FRASES_DE_ALERTA), alvo: null, guardar: { ...comoEsta(2), mexeu: { errado } } };
  }
  /** Clicou de novo depois do aviso: 30 minutos sem ela, e o pedido vai a todos os do assunto, sem dono. */
  function bloquear(): PassoSemCadastro {
    return { responder: dizer(voz, FRASES_DO_BLOQUEIO), depois: dizer(voz, FRASES_DE_CALMA), alvo: { uids: [], setor: g.setor || null, nome: '' }, bloqueou: true,
      guardar: guardar('passou', { assunto: g.assunto || '', setor: g.setor, quem: '', disse: g.disse, detalhe: g.detalhe, avisouEm: agora, avisos: 3, bloqueadoAte: agora + BLOQUEIO_MS }) };
  }
  function voltarParaASegunda(): PassoSemCadastro {
    const isso = oQueEscolheu(g.detalhe) || naFala(g.assunto || '');
    const responder = juntaODe(dizer(voz, FRASES_DA_PRESSA, { volta: voltaPara(isso) }));
    const fica = { ...comoEsta(1), avisoEm: agora };
    if (g.semCadastro === 'escolhendo' && g.setor) return { responder, escolher: g.setor, alvo: null, guardar: fica };
    if (g.semCadastro === 'detalhando' && g.detalhe) {
      const p = repetirAPergunta(g.detalhe, responder, agora, voz);
      return { responder, ...(p.depois ? { depois: p.depois } : {}), ...(p.enquete ? { enquete: p.enquete } : {}), alvo: null, guardar: { ...fica, detalhe: p.detalhe } };
    }
    return { responder, depois: CONTE_O_ASSUNTO, alvo: null, guardar: fica };
  }
  function passoDoFluxo(): PassoSemCadastro | null {
  // "Selecionei errado" (23/12/2026): acolhe e devolve a pergunta de antes. Da primeira enquete depois do menu, volta ao menu; do
  // período em diante, à finalidade. Depois de já ter passado a uma pessoa, devolve os nomes
  const tocouErrado = (!!votoDaPessoa || !!votoDoDetalhe) && texto.trim() === SELECIONEI_ERRADO;
  if (tocouErrado || (!voto && !votoDaPessoa && !votoDoDetalhe && vale && g.semCadastro !== 'passou' && g.semCadastro !== 'cumprimentou' && (texto.trim() === SELECIONEI_ERRADO || ERROU_AO_ESCOLHER.test(simples(texto))))) {
    const erros = (g.mexeu?.errado || 0) + 1;
    if (tocouErrado && g.semCadastro !== 'passou' && erros > 2 && !(votoDaPessoa && g.semCadastro !== 'escolhendo'))
      return erros > 3 ? insistiu(erros) : { responder: dizer(voz, FRASES_DE_ESCREVER), alvo: null, guardar: guardar('perguntou', { disse: g.disse, mexeu: { errado: erros } }) };
    const voltou = voltarAPergunta(tocouErrado);
    if (voltou) voltou.guardar.mexeu = { errado: erros };   // a pergunta nova pode mudar uma vez, como a primeira
    return voltou;
  }
  return daquiEmDiante();
  }
  function voltarAPergunta(tocouErrado: boolean): PassoSemCadastro | null {
    const engano = dizer(voz, FRASES_DO_ENGANO);
    const comDetalhe = !!g.detalhe && !!g.setor && (g.semCadastro === 'detalhando' || g.semCadastro === 'escolhendo');
    const etapa = g.detalhe?.etapa;
    const onde = votoDaPessoa ? 'pessoa' : votoDoDetalhe || (g.semCadastro === 'escolhendo' ? 'pessoa' : g.semCadastro !== 'detalhando' ? 'assunto' : etapa === 'documento' || etapa === 'finalidade' || etapa === 'ajuda' || etapa === 'empresa' ? etapa : 'periodo');
    if (onde === 'pessoa' && g.semCadastro === 'passou')
      return g.setor && trocouAPessoa(g, SELECIONEI_ERRADO) ? { responder: engano, escolher: g.setor, alvo: null, guardar: guardar('escolhendo', { assunto: g.assunto || '', setor: g.setor, disse: g.disse, detalhe: g.detalhe }) } : null;
    if (tocouErrado && (onde === 'pessoa' ? g.semCadastro !== 'escolhendo' : !comDetalhe)) return null;   // a pergunta já voltou
    const p = comDetalhe && (onde === 'pessoa' || onde === 'periodo') ? voltarAFinalidade(g.detalhe!, engano, voz) : null;
    if (p) {
      return { responder: p.responder, enquete: p.enquete, alvo: null, guardar: guardar('detalhando', { assunto: g.assunto || '', setor: g.setor, disse: g.disse, detalhe: p.detalhe }) };
    }
    return { responder: engano, enquete: { ...ENQUETE_DO_ASSUNTO, pergunta: dizer(voz, PERGUNTAS_DE_VOLTA) }, alvo: null, guardar: guardar('perguntou', { disse: g.disse }) };
  }
  /** os impostos (23/12/2026): a Sona já sabe de quem é, diz o nome e passa, sem a enquete da pessoa */
  function encaminhou(p: PassoDoDetalhe, destino: NonNullable<PassoDoDetalhe['encaminhar']>, mais: Partial<PassoSemCadastro['guardar']>): PassoSemCadastro {
    const { uids, setor, nome, sexo } = quemCuidaDoImposto(equipe, destino);
    const responder = fraseDoEncaminho(destino, { nome, sexo }, voz, p.comoDizer);
    return { responder, ...(foraDoHorario(agora) ? { depois: agradecimento(nome, voz, agora) } : {}), alvo: { uids, setor, nome }, indicou: true, guardar: guardar('passou', { ...mais, setor, quem: nome, detalhe: p.detalhe }) };
  }
  function daquiEmDiante(): PassoSemCadastro | null {
  // o nome tocado na enquete da pessoa (vale mesmo com a pergunta vencida: a enquete dura mais)
  if (votoDaPessoa && g.setor && g.semCadastro !== 'perguntou') {
    if (g.semCadastro === 'passou' && !trocouAPessoa(g, votoDaPessoa)) return null;
    return escolheuAPessoa(equipe, g.setor, votoDaPessoa === SEM_PREFERENCIA ? '' : votoDaPessoa, agora, { assunto: g.assunto, disse: g.disse, detalhe: g.detalhe, sorteio, ditas: g.ditas });
  }
  const noDetalhe = !!g.detalhe && !!g.setor && (g.semCadastro === 'detalhando' || g.semCadastro === 'escolhendo' || g.semCadastro === 'encerrou');
  const detalhou = (p: PassoDoDetalhe, mais: Partial<PassoSemCadastro['guardar']>): PassoSemCadastro => (p.encaminhar ? encaminhou(p, p.encaminhar, mais)
    : p.encerrar ? { responder: p.responder, alvo: null, encerrou: true, guardar: guardar('encerrou', { ...mais, detalhe: p.detalhe }) } : p.detalhe.etapa === 'feito'
    ? { responder: p.responder, escolher: g.setor || 'contabil', alvo: null, guardar: guardar('escolhendo', { ...mais, detalhe: p.detalhe }) }
    : { responder: p.responder, ...(p.depois ? { depois: p.depois } : {}), ...(p.enquete ? { enquete: p.enquete } : {}), alvo: null, guardar: guardar('detalhando', { ...mais, detalhe: p.detalhe }) });
  // o toque numa das enquetes do balancete: vale mesmo com a pergunta vencida e, trocado, refaz a confirmação
  if (votoDoDetalhe) {
    const p = noDetalhe ? passoDoDetalhe(g.detalhe!, texto, agora, { voto: votoDoDetalhe, voz }) : null;
    return p && p !== 'outro' ? detalhou(p, { assunto: g.assunto || '', setor: g.setor, disse: g.disse }) : null;
  }
  // ela já se despediu: o "obrigada" e o "tchau" não recomeçam a conversa; "mudei de ideia" ainda vai para quem cuida
  if (vale && g.semCadastro === 'encerrou' && !voto) {
    if (g.detalhe?.empresa && mudouDeIdeia(texto)) return encaminhou({ responder: '', detalhe: { ...g.detalhe, empresa: { ...g.detalhe.empresa, quer: true } } }, 'dona', { assunto: g.assunto || '', disse: g.disse });
    if (ehOkOuObrigado(texto) || soSeDespediu(texto) || !/[\p{L}\p{N}]/u.test(texto) || (ehSoCumprimento(texto) && agora - Number(g.avisoEm || 0) < REPETIR_DEPOIS_DE_MS)) return null;
  }
  const trocou = trocouOAssunto(g, voto);
  if (vale && g.semCadastro === 'passou' && !trocou) return null;
  const cumprimentou = vale && g.semCadastro === 'cumprimentou';
  const esperando = cumprimentou || (vale && g.semCadastro === 'perguntou');
  const detalhando = vale && g.semCadastro === 'detalhando' && noDetalhe;
  const escolhendo = vale && (g.semCadastro === 'escolhendo' || g.semCadastro === 'detalhando') && !!g.setor;
  // o toque na enquete (ou o mesmo texto escrito): vale mesmo com a pergunta vencida, a enquete dura mais
  const tocou = ASSUNTOS.find(([rotulo]) => rotulo === assuntoDeHoje(texto));
  // o que ele escreveu antes da enquete segue para quem atende
  const antesDela = g.semCadastro === 'perguntou' || g.semCadastro === 'cumprimentou' ? g.disse : undefined;
  if (tocou && !tocou[1]) return { responder: dizer(voz, PODE, {}, true), depois: CONTE_O_ASSUNTO, alvo: null, guardar: guardar('perguntou', { disse: antesDela }) };
  if (tocou) {
    if (escolhendo && assuntoDeHoje(g.assunto || '') === tocou[0]) return null;
    if (afunila && tocou[0] === ASSUNTO_DOS_DOCUMENTOS)
      return detalhou(comecarODetalhe(reforco(tocou[0], voz, trocou || (escolhendo && !!g.assunto)), ASSUNTO_DOS_DOCUMENTOS, agora, voz, true), { assunto: tocou[0], setor: tocou[1]!, disse: antesDela });
    if (afunila && tocou[0] === ASSUNTO_DOS_IMPOSTOS)
      return detalhou(comecarOImposto(reforco(tocou[0], voz, trocou || (escolhendo && !!g.assunto)), '', voz, true), { assunto: tocou[0], setor: tocou[1]!, disse: antesDela });
    if (afunila && tocou[0] === ASSUNTO_DA_EMPRESA)
      return detalhou(comecarAEmpresa(reforco(tocou[0], voz, trocou || (escolhendo && !!g.assunto)), '', voz, true), { assunto: tocou[0], setor: tocou[1]!, disse: antesDela });
    return { responder: reforco(tocou[0], voz, trocou || (escolhendo && !!g.assunto)), escolher: tocou[1]!, alvo: null, guardar: guardar('escolhendo', { assunto: tocou[0], setor: tocou[1]!, disse: antesDela }) };
  }
  const disse = [g.disse, texto.trim()].filter(Boolean).join('\n').slice(0, 600);
  if (escolhendo && !detalhando && TANTO_FAZ.test(simples(texto))) return escolheuAPessoa(equipe, g.setor!, '', agora, { assunto: g.assunto, disse: g.disse, detalhe: g.detalhe, sorteio, ditas: g.ditas });
  // quem já chega dizendo com quem quer falar não precisa da pergunta; depois dela, basta o nome aparecer ("é com a Ana")
  const pedido = comQuemQuerFalar(texto, equipe) || comQuemDoPedido(pedidoDePessoaOuSetor(texto, equipe), equipe)
    || (esperando || escolhendo ? quemFoiCitado(texto, equipe) : null);
  // "tudo bem, e você?" com a conversa já adiante: ela responde, e a pergunta de antes continua valendo
  if (escolhendo && !pedido && TUDO_BEM.test(simples(texto)) && E_VOCE.test(simples(texto)))
    return { responder: dizer(voz, FRASES_DO_BEM_E_EU), alvo: null, guardar: guardar(g.semCadastro!, { assunto: g.assunto || '', setor: g.setor, quem: g.quem, disse: g.disse, detalhe: g.detalhe }) };
  // no meio das perguntas do balancete: a resposta segue nelas, a não ser que ele peça uma pessoa, ameace ou mude de assunto
  if ((detalhando || (escolhendo && g.detalhe)) && !(pedido && pedido.uids.length)) {
    const doImposto = !!g.detalhe!.imposto, daEmpresa = !!g.detalhe!.empresa;
    const outro = !detalhando || g.detalhe!.etapa === 'finalidade' || g.detalhe!.etapa === 'outro' || (doImposto ? !!impostoDito(texto) : daEmpresa ? respondeDaEmpresa(g.detalhe!, texto) : !!documentosDitos(texto).length) ? null : setorDeQuemNaoTemCadastro(texto);
    if (!outro || outro === g.setor) {
      if (detalhando && ehSoCumprimento(texto) && agora - Number(g.avisoEm || 0) >= REPETIR_DEPOIS_DE_MS) return perguntar();
      const p = passoDoDetalhe(g.detalhe!, texto, agora, { voz });
      if (p && p !== 'outro') return detalhou(p, { assunto: g.assunto || '', setor: g.setor, disse: (g.detalhe!.etapa === 'confirma' || daEmpresa) && texto.trim().split(/\s+/).length < 5 ? g.disse : disse });   // o "sim" não interessa a quem atende
      if (detalhando) return null;
    } else if ((doImposto || daEmpresa) && afunila && documentosDitos(texto).some(x => x !== 'Extratos')) return detalhou(comecarODetalhe(dizer(voz, PODE, {}, true), texto, agora, voz), { setor: 'contabil', disse });
    else return { responder: dizer(voz, PODE, {}, true), escolher: outro, alvo: null, guardar: guardar('escolhendo', { setor: outro, disse }) };
  }
  // a resposta ao "tudo bem?" (23/12/2026, o Vitor: "espera o cliente responder o tudo bem"): só agora vai a enquete. Quem já diz o
  // assunto, a pessoa ou reclama segue adiante, sem ela
  if (cumprimentou && !pedido && !(afunila && acaoDaEmpresa(texto)) && !setorDeQuemNaoTemCadastro(texto) && !documentosDitos(texto).length) {
    const dito = simples(texto), perguntaram = E_VOCE.test(dito);
    const responder = NAO_VAI_BEM.test(dito) ? 'Poxa, espero que melhore logo. Vou te ajudar no que eu puder.'
      : perguntaram ? dizer(voz, FRASES_DO_BEM_E_EU)
        : ehSoCumprimento(texto) ? dizer(voz, PRAZER)
          : !dito || TUDO_BEM.test(dito) || SO_RESPONDEU.test(dito) || ehOkOuObrigado(texto) ? dizer(voz, FRASES_DO_BEM) : dizer(voz, PODE, {}, true);
    return { responder, enquete: daEnquete(), alvo: null, guardar: guardar('perguntou', { disse: g.disse }) };
  }
  if (esperando && !pedido && !(ehSoCumprimento(texto) && agora - Number(g.avisoEm || 0) >= REPETIR_DEPOIS_DE_MS)) {
    const dito = simples(texto), vaiBem = TUDO_BEM.test(dito);
    if (vaiBem || NAO_VAI_BEM.test(dito))
      return { responder: vaiBem ? dizer(voz, E_VOCE.test(dito) || /\?/.test(texto) ? FRASES_DO_BEM_E_EU : FRASES_DO_BEM) : 'Poxa, espero que melhore logo. Vou te ajudar no que eu puder.', depois: dizer(voz, ESCOLHA), alvo: null, guardar: guardar('perguntou', { assunto: g.assunto || '', disse: g.disse }) };
  }
  // o assunto só escolhe o setor de quem não está com ninguém: quem falou com a equipe nestes dias segue com ela
  const comAEquipe = !esperando && !escolhendo && !!g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS;
  const setor = pedido || comAEquipe ? null : escolhendo ? g.setor! : setorDeQuemNaoTemCadastro(texto);
  const alvo: ComQuemQuerFalar | null = pedido || (setor ? { uids: [], setor, nome: '' } : null);
  if (ehOkOuObrigado(texto) && (escolhendo || !alvo)) return null;
  if (!alvo && comAEquipe) return null;
  const passou = guardar('passou', { assunto: escolhendo ? g.assunto : '', setor: alvo?.setor || undefined, quem: alvo?.nome || '', disse, detalhe: escolhendo ? g.detalhe : undefined });
  // o "oi" e o emoji depois da pergunta não são a resposta dela: continua valendo (o "oi" de minutos depois a repete)
  if (!pedido && escolhendo && (ehSoCumprimento(texto) || !/[\p{L}\p{N}]/u.test(texto))) return null;
  if (!alvo && esperando && ehSoCumprimento(texto)) return agora - Number(g.avisoEm || 0) < REPETIR_DEPOIS_DE_MS ? null : perguntar();
  if (!alvo && esperando && !/[\p{L}\p{N}]/u.test(texto)) return null;
  // escreveu que quer o balancete ou o balanço (o extrato solto pode ser um que nós pedimos): as mesmas perguntas do toque
  if (afunila && alvo && alvo.setor === 'contabil' && !alvo.uids.length && (!escolhendo || !g.detalhe) && documentosDitos(texto).some(x => x !== 'Extratos'))
    return detalhou(comecarODetalhe(esperando ? dizer(voz, PODE, {}, true) : ola(agora), texto, agora, voz), { setor: 'contabil', disse });
  if (afunila && alvo && (alvo.setor === 'fiscal' || alvo.setor === 'dp') && !alvo.uids.length && !escolhendo && esqueceuDePagar(texto))
    return detalhou(comecarOImposto(esperando ? dizer(voz, PODE, {}, true) : ola(agora), texto, voz), { assunto: ASSUNTO_DOS_IMPOSTOS, setor: 'fiscal', disse });
  if (afunila && !alvo?.uids.length && !escolhendo && !comAEquipe && acaoDaEmpresa(texto))
    return detalhou(comecarAEmpresa(esperando ? dizer(voz, PODE, {}, true) : ola(agora), texto, voz), { assunto: ASSUNTO_DA_EMPRESA, setor: 'contabil', disse });
  // disse o assunto (ou o setor), sem o nome: falta escolher a pessoa
  if (alvo && alvo.setor && !alvo.uids.length && !(escolhendo && alvo.setor === g.setor))
    return { responder: esperando || escolhendo ? dizer(voz, PODE, {}, true) : ola(agora), escolher: alvo.setor, alvo: null, guardar: guardar('escolhendo', { setor: alvo.setor, disse }) };
  if (alvo || esperando) {
    const obrigada = agradecimento(alvo?.nome || '', voz, agora);
    return { ...(esperando || escolhendo ? { responder: obrigada } : { responder: ola(agora), depois: obrigada }), alvo, guardar: passou };
  }
  // o primeiro contato: só o "tudo bem?", e espera. O que ele já escreveu vai junto para quem atender
  return { responder: ola(agora), alvo: null, guardar: guardar('cumprimentou', ehSoCumprimento(texto) || TUDO_BEM.test(simples(texto)) ? {} : { disse: texto.trim().slice(0, 600) }) };
  }
}

/** Quem recebe quando a conversa vai para um setor e o número não tem empresa: o setor inteiro. */
export const doSetorSemEmpresa = (equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde | null): string[] =>
  !setor ? [] : equipe.filter(p => p.ativo !== false && !!p.nome && p.departamento === setor).map(p => p.uid);
