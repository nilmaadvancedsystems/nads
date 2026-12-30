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
import { ehOkOuObrigado, ehSoCumprimento, foraDoHorario, quandoAEquipeVolta, saudacaoDoAtendimento } from './whatsappAtendimento';
import { comecarODetalhe, documentosDitos, mudaAFinalidade, oQueEscolheu, passoDoDetalhe, repetirAPergunta, resumoDoDetalhe, voltarAFinalidade, type Detalhe, type PassoDoDetalhe, correcaoDoPedido } from './whatsappDocumento';
import { comecarOImposto, ENQUETES_DO_IMPOSTO, esqueceuDePagar, fraseDoEncaminho, impostoDito, mudaOImposto, entraNoImposto } from './whatsappImposto';
import { caminhoDoImposto, equipeDoAssunto, quemDoCaminho, type AjustesDaSona } from './whatsappAjustes';
import { acaoDaEmpresa, comecarAEmpresa, ENQUETES_DA_EMPRESA, mudaAEmpresa, mudouDeIdeia, respondeDaEmpresa, soSeDespediu } from './whatsappEmpresa';
import { comecarAConsultoria, convidarParaAConsultoria, ENQUETES_DA_CONSULTORIA, mudaAConsultoria, pediuConsultoria, respondeDaConsultoria, SEM_CONSULTORIA, type OfertaDeConsultoria } from './whatsappConsultoria';
import { comecarADuvida, comecarAReforma, ENQUETES_DA_DUVIDA, falaDaReforma, respondeDaDuvida, temasDaReforma, type DaDuvida } from './whatsappDuvida';
import type { ItemDoSaber } from './whatsappSaber';
import { ENCERRAR_ATENDIMENTO, FRASES_DE_QUEM_PEDE_PARA_PARAR, pedeParaEncerrar, pedeParaParar, soSeDespede } from './whatsappEncerrar';
import { expedienteDoDia, feriadosPertoPorExtenso, HORARIO_DA_EQUIPE } from './whatsappExpediente';
import { dizer, noMeioDaFrase, vozDaSona, type Voz } from './whatsappJeitoDaSona';
import { FRASES_DO_QUE_ELE_CONTOU, papoDoCliente, responderAoPapo, soPapo } from './whatsappPapo';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import { MAX_OPCOES_DA_ENQUETE } from './whatsappEspecial';
import { acolher, acolherAflicao, emocaoDoCliente, precisaDeAcolhimento, type Acolhimento, type Emocao } from './whatsappEmocao';
import { BLOQUEIO_MS, FRASES_DA_PRESSA, FRASES_DE_ALERTA, FRASES_DE_CALMA, FRASES_DE_ESCREVER, FRASES_DO_BLOQUEIO, FRASES_DO_PROTOCOLO, fraseDoProtocolo, quandoInsiste, TROCAS_PERMITIDAS, voltaPara, type Trocas } from './whatsappTrocaDeEscolha';

/** por quanto tempo a pergunta (ou a passagem) vale: nesse tempo o robô não pergunta de novo */
export const PERGUNTA_VALE_MS = 24 * 3600000;
/** quem falou com alguém da equipe nestes dias já sabe com quem trata: sem pergunta (a equipe vê a mensagem) */
export const FALOU_COM_A_EQUIPE_MS = 7 * 24 * 3600000;
/** o cumprimento repetido logo depois da pergunta não a repete */
export const REPETIR_DEPOIS_DE_MS = 2 * 60000;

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

/**
 * Ninguém respondeu ao "tudo bem?" (29/12/2026, o dono: "coloca 30s de cooldown, se a pessoa nao responder, ela responde automatico
 * gentilmente e vai as principais questoes"): em 30 segundos ela segue sozinha, com o menu. Passados uns minutos (o robô ficou fora),
 * não manda mais.
 */
export const ESPERA_O_TUDO_BEM_MS = 30000;
const TARDE_DEMAIS_PARA_SEGUIR_MS = 5 * 60000;
export const FRASES_SEM_RESPOSTA: readonly string[] = [
  'Sem pressa, vou deixar aqui os principais assuntos para te ajudar',
  'Para adiantar, já separei aqui os assuntos que mais me pedem',
  'Fica à vontade, vou deixar as opções aqui para você',
  'Para facilitar, deixo aqui embaixo os principais assuntos',
  'Quando puder, é só escolher aqui embaixo o que você precisa',
  'Enquanto isso, já vou deixando os assuntos aqui para facilitar',
  'Não se preocupe, deixo as opções aqui e você responde com calma',
  'Vou adiantar os assuntos por aqui, é só tocar no que precisar',
];
export function ficouSemResposta(g: GuardadoSemCadastro | null | undefined, agora: number): boolean {
  if (g?.semCadastro !== 'cumprimentou') return false;
  const passou = agora - Number(g.avisoEm || 0);
  // alguém da equipe escreveu depois do cumprimento, ou ele está bloqueado: ela fica quieta
  if (g.pessoa && g.pessoa.em >= Number(g.avisoEm || 0)) return false;
  if (Number(g.bloqueadoAte || 0) > agora) return false;
  return passou >= ESPERA_O_TUDO_BEM_MS && passou < TARDE_DEMAIS_PARA_SEGUIR_MS;
}

const ASSUNTO_DOS_DOCUMENTOS = 'Balancete, balanço e DRE';
const ASSUNTO_DOS_IMPOSTOS = 'Guias e impostos';
const ASSUNTO_DA_EMPRESA = 'Falar sobre minha empresa';
/** o assunto na fala da Sona: "vamos falar da sua empresa", nunca "de falar sobre minha empresa" */
/** só aparecem no menu quando há o que oferecer: a consultoria ligada pelo escritório e os temas da reforma aprovados na base */
const ASSUNTO_DA_REFORMA = 'Reforma tributária';
const ASSUNTO_DA_CONSULTORIA = 'Marcar uma consultoria';
const naFala = (assunto: string): string => (assunto === ASSUNTO_DA_EMPRESA ? 'a sua empresa' : assunto === ASSUNTO_DA_CONSULTORIA ? 'consultoria' : noMeioDaFrase(assunto));
const juntaODe = (t: string): string => t.replace(/\bde a sua empresa/g, 'da sua empresa');
// os assuntos da enquete, nas palavras do cliente (nunca o nome do setor); null = ele escreve
const ASSUNTOS: readonly [string, SetorQueResponde | null][] = [
  [ASSUNTO_DOS_IMPOSTOS, 'fiscal'],
  ['Notas fiscais', 'fiscal'],
  ['Funcionários', 'dp'],
  [ASSUNTO_DOS_DOCUMENTOS, 'contabil'],
  ['Extratos e comprovantes', 'contabil'],
  [ASSUNTO_DA_EMPRESA, 'fiscal'],
  [ASSUNTO_DA_REFORMA, 'fiscal'],
  [ASSUNTO_DA_CONSULTORIA, 'fiscal'],
  ['Outro assunto', null],
];
/** os nomes de antes (até 23/12/2026): a enquete que já está na conversa do cliente continua valendo */
const DE_ANTES: Readonly<Record<string, string>> = { 'Impostos, guias e notas fiscais': ASSUNTO_DOS_IMPOSTOS, 'Funcionários, folha e férias': 'Funcionários', 'Balancete, balanço e extratos': ASSUNTO_DOS_DOCUMENTOS, 'Extratos e comprovantes bancários': 'Extratos e comprovantes', 'Abrir, alterar ou fechar empresa': ASSUNTO_DA_EMPRESA };
const assuntoDeHoje = (t: string): string => DE_ANTES[t.trim()] || t.trim();
export const ENQUETE_DO_ASSUNTO: EnqueteDoRobo = {
  tipo: 'assunto', pergunta: PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, opcoes: [...ASSUNTOS.filter(([rotulo]) => rotulo !== ASSUNTO_DA_REFORMA && rotulo !== ASSUNTO_DA_CONSULTORIA).map(([rotulo]) => rotulo), ENCERRAR_ATENDIMENTO].map(rotulo => ({ rotulo, digita: rotulo })),
};
// a Sona pergunta "tudo bem?", e o cliente responde: é conversa, não é o assunto (sem acento nem pontuação)
const TUDO_BEM = /^((oi|ola|opa|sim|s|bom dia|boa tarde|boa noite) )*((por )?aqui )?(((esta|estou|to|tou|vou|ta) )?(tudo|td|tdo|tud|muito)? ?(bem|bm|bom|otim[oa]|joia|certo|certinho|tranquil[oa]|beleza|blz|em paz|na paz)|tudo|td|tdb)( (e|sim|bem|tambem|tbm|muito|demais|obrigad[oa]|obg|gracas a deus|com|voce|vc|ctg|contigo|ai|por|aqui|sona))*$/;
// (no fim da frase: em "quem é você" e "e você ignorou" ninguém perguntou como ela está; 28/12/2026)
const E_VOCE = /(?<!\b(quem|que) )\b(e|com) (voce|vc|ai|por ai|ctg|contigo)( (sona+|ai|hoje|tudo|bem|bom|como|vai|ta|esta|por ai))*$/;
// a resposta curta ao "tudo bem?" que fora dali não diria nada ("sim", "e você?", "graças a Deus")
const SO_RESPONDEU = /^((sim|s|ss|aham|uhum|claro|opa|oi|ola|e voce|e vc|e ai|e por ai|gracas a deus|melhor agora|obrigad[oa]|obg) ?)+$/;
const NAO_VAI_BEM = /^((oi|ola) )?(mais ou menos|nao|nao muito|nao (esta |estou |to |tou |vou |ta )?(muito |nada )?bem|nada bem|indo|vou indo|ja estive melhor|na luta|na correria|na batalha|cansad[oa]|levando|ta dificil|dificil|complicado|ruim)( (e voce|e vc|obrigad[oa]))?$/;
const POXA = 'Poxa, espero que melhore logo, vou te ajudar no que eu puder';
/** a resposta ao "tudo bem?" quando a pergunta seguinte foi junto */
/** depois do "tudo bem?" ele já pede algo ("queria uma informação"): aí cabe o "claro" */
const PEDE_ALGO = /\b(quer(o|ia)|preciso|precisava|gostaria|pode(ria)?|consegue|tenho uma|duvida|informacao|ajuda|me ajuda)\b/;
const respondeAoTudoBem = (texto: string): boolean => { const d = simples(texto); return TUDO_BEM.test(d) || NAO_VAI_BEM.test(d) || (/^((eu )?(vou|estou|to|tou) |tudo )?(muito )?(bem|otimo|tranquilo)\b/.test(d) && d.split(' ').length <= 7); };
const E_ROBO = /\b(voce|vc|tu|isso|aqui|sona) (e|eh) (um |uma )?(robo|bot|ia|maquina|inteligencia artificial|gente|humano|humana|pessoa( de verdade)?|atendente virtual|automatic[oa])\b|^(e|eh) (um |uma )?(robo|bot|ia)$|^o que (e |eh )(voce|vc|isso|a sona)$|\b(e|eh) (um |uma )?(pessoa|gente|humano) ou (um |uma )?(maquina|robo|bot|ia)\b|\bfalando com (um |uma )?(robo|bot|maquina|ia|pessoa|humano|gente)\b|\batendimento (e |eh )?automatico\b|\bquem (e|eh|sao) (voce|vc|voces|vcs|tu)\b|^(com )?quem (eu )?(estou |to )?fal(o|a|ando)( comigo)?$|\bo que (e que )?(voce|vc) (pode fazer|faz|sabe fazer|consegue fazer)\b/;
const SOU_ASSISTENTE = ['Sou a assistente virtual do escritório 😊', 'Quando precisar, eu chamo uma pessoa da equipe para você'] as const;
/** quando ela não entende o assunto, uma vez */
const NAO_ENTENDI = ['Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho'];
const CONTE_DE_NOVO = 'Pode me contar com outras palavras o que você precisa?';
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
  ['fiscal', /\b(guias?|das|impostos?|notas?|xmls?|cfops?|ncm|simples|mei|certificados?|taxas?|estoque|inventario|intimac(ao|oes)|parcelar|malha fina|divida ativa|notificac(ao|oes) d[ao] (receita|sefaz|fisco)|receita federal)\b/],
  ['contabil', /\b((abrir|abertura|fechar|baixar|baixa|encerrar|encerramento)( de| da| do| a| o| uma| um| minha| meu| na| no)* (empresas?|cnpjs?|firmas?)|socios?|alvaras?|licitac(ao|oes)|(declaracao|relacao) de faturamento|faturamento d[oe]s? ([a-z0-9]+ )*(mes|meses|ano|anos)|informe de rendimentos|contabilidade)\b/],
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
export function enqueteDaPessoa(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde, sorteio = 0, logoDepoisDoMenu = true,
  doSetor: readonly PessoaDaEquipe[] = equipe): EnqueteDoRobo | null {
  // `equipe` = quem pode ser chamado (quem abre a Sona); `doSetor` = o setor inteiro. Com mais de um no setor ela pergunta, mesmo que
  // só um abra a Sona (23/12/2026, o Vitor: a pergunta tinha sumido do balancete e das notas)
  const nomes = nomesDoSetor(equipe, setor);
  return !nomes.length || nomesDoSetor(doSetor, setor).length < 2 ? null : { tipo: 'pessoa', pergunta: PERGUNTAS_DA_PESSOA[Math.min(PERGUNTAS_DA_PESSOA.length - 1, Math.floor(Math.max(0, sorteio) * PERGUNTAS_DA_PESSOA.length))]!, opcoes: [...nomes, SEM_PREFERENCIA, ...(logoDepoisDoMenu ? [SELECIONEI_ERRADO] : [])].map(rotulo => ({ rotulo, digita: rotulo })) };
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
  /** o "tudo bem?" saiu junto com outra pergunta (ele chegou dizendo o assunto): a resposta a ele não é a resposta da pergunta */
  saudou?: boolean;
  /** ela já pediu uma vez para ele contar o assunto de novo */
  naoEntendi?: boolean;
  /** a última vez que ela disse "estou por aqui" a quem espera o aceite */
  aquiEm?: number;
  /** já acolhi a fala grave e avisei a equipe (uma vez por protocolo) */
  grave?: boolean;
}

export interface PassoSemCadastro {
  /** clicou demais: a Sona para por 30 minutos, e o pedido vai a todos os do assunto */
  bloqueou?: boolean;
  /** o que o cliente recebe */
  responder: string;
  /** mensagens entre a primeira e a segunda (a resposta de uma dúvida, a oferta da consultoria) */
  mais?: string[];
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
  /** o cliente abalado ou aflito (23/12/2026, as personas): ela acolhe e chama uma pessoa na hora; o aviso é o avisoDoAcolhimento */
  acolhimento?: Acolhimento;
  /** corrigiu o pedido com o protocolo aberto (o período, o documento): o resumo `de` do atendimento passa a ser o novo */
  corrigiu?: { de: string };
  /** o que guardar na conversa do número */
  guardar: Trocas & { avisoEm: number; semCadastro: Etapa; assunto: string; setor?: SetorQueResponde; quem?: string; disse?: string; detalhe?: Detalhe; irritado?: boolean; saudou?: boolean; naoEntendi?: boolean; aquiEm?: number; grave?: boolean };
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
export const ENQUETES_DO_DETALHE = ['documento', 'finalidade', ...ENQUETES_DO_IMPOSTO, ...ENQUETES_DA_EMPRESA, ...ENQUETES_DA_CONSULTORIA, ...ENQUETES_DA_DUVIDA] as const;
type DoDetalhe = typeof ENQUETES_DO_DETALHE[number];
const ehDoImposto = (e: string | undefined): e is DoImposto => (ENQUETES_DO_IMPOSTO as readonly string[]).includes(e || '');
const ehDoDetalhe = (e: string | undefined): e is DoDetalhe => (ENQUETES_DO_DETALHE as readonly string[]).includes(e || '');
/** Nesta enquete ele já tinha escolhido outra coisa? */
const jaEscolheuOutra = (g: GuardadoSemCadastro, enquete: DoDetalhe | 'assunto', texto: string): boolean =>
  ehDoImposto(enquete) ? mudaOImposto(g.detalhe, enquete, texto) : enquete === 'tema' ? mudaAConsultoria(g.detalhe, enquete, texto) : enquete === 'reforma' ? false : enquete === 'empresa' || enquete === 'porte' || enquete === 'contador' ? mudaAEmpresa(g.detalhe, enquete, texto) : enquete === 'assunto' ? (!!g.assunto || !!g.mexeu?.assunto) && assuntoDeHoje(g.assunto || '') !== assuntoDeHoje(texto)
    : enquete === 'documento' ? !!g.detalhe?.docs?.length && !!documentosDitos(texto).length && documentosDitos(texto).join() !== g.detalhe.docs.join()
      : g.detalhe?.finalidade !== undefined && mudaAFinalidade(g.detalhe, texto);
/** fala de guia ou de imposto, sem ser de nota fiscal: entra nas perguntas de Guias e impostos */
const DA_DONA = /\b(reforma tributaria|ibs|cbs|split payment|cashback|planejamento tributario|regime tributario|trocar de regime|mudar de regime|consultoria|honorarios?|mensalidade|orcamento|proposta|quanto (voces |vcs )?cobram|quanto (custa|e|fica) (a |o |pra ter |para ter |ter )?(contabilidade|contador|servicos?)( de voces)?|boletos? (de|do) (voces|vcs|escritorio)|ser cliente|contratar (voces|vcs|o escritorio|a contabilidade))\b/;
/** o assunto da Dona dito por escrito, para quem atende ler o que o cliente quer (as personas, 23/12/2026: o resumo chegava vazio) */
const assuntoDaDona = (texto: string): string => {
  const d = simples(texto);
  if (/\b(reforma tributaria|ibs|cbs|split payment|cashback)\b/.test(d)) return 'Reforma tributária';
  if (/\b(planejamento tributario|regime tributario|trocar de regime|mudar de regime)\b/.test(d)) return 'Planejamento e regime tributário';
  if (/\b(honorarios?|mensalidade|orcamento|proposta|quanto (voces |vcs )?cobram|quanto (custa|e|fica)|boletos?)\b/.test(d)) return 'Honorários e proposta do escritório';
  if (/\b(ser cliente|contratar)\b/.test(d)) return 'Contratação do escritório';
  return '';
};
/** quem espera o aceite e pergunta se tem alguém */
const cobraResposta = (texto: string): boolean => {
  // sem o cumprimento da frente: "bom dia, alguém já pode me atender?"
  const t = simples(texto).replace(/^((bom dia|boa tarde|boa noite|oi+|ola|opa|ei|alo|e ai|gente|pessoal|sona) )+/, '');
  return ehSoCumprimento(texto) || (!t && /\?/.test(texto)) || !t
    || /^(tem )?(alguem|ninguem|cade|e agora|vai demorar|demora muito|ainda (estou|to|tou) (aqui|esperando|aguardando)|(estou|to|tou) (aqui|esperando|aguardando|no aguardo)|me respond\w+|pode(m)? me atender|consegue(m)? me atender|ja (viram|chamou|chamaram|receberam|pode|podem)|receberam|viram|chegou|algum retorno|alguma novidade|novidades?|alguma posicao|tem previsao|qual a previsao)\b/.test(t)
    // no meio da frase: "minha filha, a Fabiana não vem", "até agora ninguém respondeu"
    || /\b(nao vem|nao veio|nao apareceu|ninguem (vem|veio|responde|respondeu|atende|atendeu|apareceu|fala|falou)|ate agora nada|(to|tou|estou|continuo) (esperando|aguardando|no aguardo)|vai demorar|ta demorando|esta demorando)\b/.test(t);
};
const ESTOU_AQUI = ['Estou por aqui, o seu pedido já está com {nome}', 'Oi, estou aqui com você, {nome} já recebeu o seu pedido', 'Estou acompanhando por aqui, o seu pedido já chegou para {nome}'];
const ESTOU_AQUI_FECHADO = ['O escritório está fechado agora, o seu pedido já está guardado para {nome}', 'Agora o escritório está fechado, mas o seu pedido já ficou com {nome} para quando abrir'];
/** desistiu, resolveu sozinho ou errou o número: a mensagem inteira diz isso, sem outro pedido junto */
const DESISTIU = /^((oi|opa|ah|desculp[ae]|nao|pode|ok|entao) )*(deixa( (pra|para) la| quieto)?|esquec[ea]( isso)?|(foi|era) (so |sem )?(engano|querer)|(mandei |numero )?errad[oa] (o )?numero|numero errado|ja (achei|resolvi|consegui|encontrei|deu certo)|nao precis[ao] mais|nao quero (mais )?nada)( (ja (achei|resolvi|consegui|encontrei|deu certo)|obrigad[oa]|obg|valeu|desculp[ae]|nao precis[ao] mais|a guia|aqui))*$/;
export const FRASES_DE_QUEM_DESISTIU = ['Tudo bem, quando precisar é só me chamar 😊', 'Sem problema, estou por aqui se precisar', 'Combinado, qualquer coisa é só me escrever 😊'];
const QUER_VAGA = /\b(meu curriculo|(enviar|mandar|deixar|entregar) (o |um )?curriculo|trabalhar (no escritorio|com voces|com vcs|ai com voces|na nilma)|(voces|vcs) (estao |tao )?contratando|vagas? (de emprego |de estagio )?(no escritorio|com voces|ai))\b/;
export const FRASES_DA_VAGA = ['Que bom que você quer trabalhar com a gente, pode mandar o currículo por aqui 😊', 'Fico feliz com o seu interesse, pode enviar o currículo por aqui mesmo 😊'];
const NAO_ENTRA = /\b(esqueci|perdi|trocar|recuperar|mudar)( a| minha| de)* senha\b|\bnao (consigo|estou conseguindo|to conseguindo) (entrar|acessar|abrir)\b.*\b(area do cliente|site|aplicativo|app|portal|conta)\b/;
const QUER_LIGACAO = /^((oi|ola|bom dia|boa tarde|voces|vcs|voce|vc|alguem|tem como|queria que|pode(m|ria)?|consegue(m)?|por favor) )*(me lig(a|ar|ue|uem|am)|lig(a|ar|ue) (pra|para) mim)( (por favor|agora|hoje|amanha|urgente))*$/;
const O_HORARIO = /\bhorario (de |do )?(voces|vcs|atendimento|funcionamento|escritorio)\b|\bque horas? (que )?(voces |vcs |o escritorio )?(abre|fecha|atende|funciona)m?\b|\b(voces |vcs |escritorio )?(estao|tao|esta|ta) (abert|fechad)[oa]s?( (hoje|agora|amanha))?$|\b(voces|vcs|escritorio) (nao )?(abre|atende|funciona|trabalha)m? (hoje|amanha|sabado|domingo|feriado|(no|de|aos) (sabado|domingo|feriado)s?|ate que horas)\b/;
export const perguntaOHorario = (texto: string): boolean => O_HORARIO.test(simples(texto)) && simples(texto).split(' ').length <= 12 && !entraNoImposto(texto) && !setorDeQuemNaoTemCadastro(texto);
/** As mensagens dela sobre o horário, pelo expediente e pelos feriados do calendário. */
export function oHorario(texto: string, agora: number): string[] {
  const dia = agora - 3 * 3600000, volta = quandoAEquipeVolta(agora), hoje = expedienteDoDia(dia), h = HORARIO_DA_EQUIPE;
  const sempre = 'Atendemos de segunda a quinta, das ' + h[1]!.inicio + ' às ' + h[1]!.fim + ', e na sexta, das ' + h[5]!.inicio + ' às ' + h[5]!.fim;
  const perto = feriadosPertoPorExtenso(dia).trim().replace(/: /, ', ').replace(/;/g, ',').replace(/\.$/, '');
  const agoraEsta = volta ? 'Agora estamos fechados, e a equipe volta ' + volta : 'Estamos abertos agora, hoje até as ' + hoje!.fim + ' 😊';
  return /\b(hoje|agora|abert[oa]s?|fechad[oa]s?)\b/.test(simples(texto)) ? [agoraEsta] : [sempre, ...(perto ? [perto] : [])];
}
const AQUI_NO_MENU = ['Estou por aqui 😊', 'Oi, estou aqui 😊', 'Estou aqui com você 😊'];
const ORDINAIS = ['primeir', 'segund', 'terceir', 'quart', 'quint', 'sext', 'setim', 'oitav', 'non'];
/** "1", "opção 2", "numero 3", "a segunda": o número da opção (0 = não é isso) */
export const numeroDaOpcao = (texto: string): number => {
  const t = simples(texto);
  const m = /^(?:e |eh |seria |quero )?(?:a |o )?(?:opcao|op|numero|num|n|item|alternativa)? ?([1-9])(?: por favor| pfv| pf)?$/.exec(t);
  if (m) return Number(m[1]);
  const o = /^(?:a |o )?(\w+?)[ao](?: opcao| alternativa| item)?$/.exec(t);
  return o ? ORDINAIS.indexOf(o[1]!) + 1 : 0;
};
const TANTO_FAZ = /^(sem preferencia|tanto faz|qualquer (um|uma|pessoa)|nao tenho( preferencia)?|pode ser qualquer (um|uma|pessoa))$/;
const simples = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** o mesmo, escrito: "selecionei errado", "cliquei na opção errada", "errei a opção", "quero voltar" */
const ERROU_AO_ESCOLHER = /^((ops|opa|ai|ah|desculpa?|perdao|nao|eu|acho que) )*((selecion|cliqu|marqu|escolh|toqu|apert|vot)(ei|i) (na |a |o )?(opcao |lugar )?errad[oa]|(marqu|cliqu|escolh|selecion|toqu|apert)ei (a |na |o |no )?(parte |assunto |opcao )?(de |do |da )?[a-z]+ errad[oa]|errei( (a|na) (opcao|escolha|enquete))?|foi engano|foi sem querer|(quero |pode )?voltar?)( (desculpa?|perdao|sem querer|a pergunta|por favor))*$/;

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
export function passoSemCadastro(guardada: GuardadoSemCadastro | null | undefined, texto: string, agora: number, equipe: readonly PessoaDaEquipe[], { voto, votoDaPessoa, votoDoDetalhe, afunila = false, semResposta: calou = false, sorteio = 0, consultoria = SEM_CONSULTORIA, saber = [], ajustes }: { voto?: string; votoDaPessoa?: string; votoDoDetalhe?: TipoDaEnquete; afunila?: boolean; sorteio?: number; /** a oferta do escritório (config/whatsapp › consultoria) */ consultoria?: OfertaDeConsultoria; /** a base do escritório (só os aprovados respondem) */ ajustes?: AjustesDaSona; semResposta?: boolean; saber?: readonly ItemDoSaber[] } = {}): PassoSemCadastro | null {
  const g = guardada || {};
  // o nome do escritório não é o assunto nem a pessoa (28/12/2026: "vim pelo site da Nilma Contabilidade" ia para o Contábil)
  texto = texto.replace(/(?:\b([dn])a |\ba )?\bnilma\s+contabilidade\b/gi, (_, d?: string) => (d || '') + 'o escritório');
  const voz = vozDaSona(sorteio, g.ditas);
  // quem faz a consultoria: a Dona, com o artigo do cadastro ("a Nilma")
  const dona = quemDoCaminho(equipe, ajustes, 'empresa', 'dona');
  // no caminho em que o cliente escolhe o nome, a equipe "do setor" é a que o dono escolheu (whatsappAjustes.ts)
  const vista = (assunto: string | undefined, docs: readonly string[] | undefined, setor: SetorQueResponde | null | undefined) => equipeDoAssunto(equipe, ajustes, assunto, docs, setor);
  const k: DaDuvida = { oferta: afunila ? consultoria : SEM_CONSULTORIA, itens: afunila ? saber : [], quem: dona.nome ? (dona.sexo === 'feminino' ? 'a ' : dona.sexo === 'masculino' ? 'o ' : '') + dona.nome : '' };
  // o menu de hoje: a reforma e a consultoria só entram quando há o que oferecer
  const opcoesDoMenu = (): EnqueteDoRobo['opcoes'] => [...ASSUNTOS.filter(([rotulo]) => (rotulo !== ASSUNTO_DA_REFORMA || temasDaReforma(k.itens).length > 0) && (rotulo !== ASSUNTO_DA_CONSULTORIA || k.oferta.ativa)).map(([rotulo]) => rotulo), ENCERRAR_ATENDIMENTO].map(rotulo => ({ rotulo, digita: rotulo }));
  // o protocolo aberto que ninguém respondeu ainda vale depois de um dia (23/12/2026, as personas: sábado à noite, e na segunda
  // ela cumprimentava de novo e abria outro protocolo); encerrado, o robô apaga a conversa e a pergunta volta
  const comProtocolo = g.semCadastro === 'passou' && !!g.chamei?.protocolo && semResposta(g);
  const vale = !!g.semCadastro && (agora - Number(g.avisoEm || 0) < PERGUNTA_VALE_MS || comProtocolo);
  // a mãozinha de oi sozinha é um cumprimento (as personas: quem chegava só com 👋 nunca era recebido); os outros emojis seguem calados
  if (!voto && !votoDaPessoa && !votoDoDetalhe && /^(?:👋|🙋|🖐|✋|\p{Emoji_Modifier}|\ufe0f|\u200d|♀|♂|\s)+$/u.test(texto) && /👋|🙋|🖐|✋/u.test(texto)) texto = 'oi';
  // o número da opção escrito no lugar do toque ("1", "opção 2", "a segunda"): vale como o toque na enquete do assunto
  if (vale && g.semCadastro === 'perguntou' && !voto && !votoDaPessoa && !votoDoDetalhe) {
    const n = numeroDaOpcao(texto), opcao = n ? opcoesDoMenu()[n - 1] : undefined;
    if (opcao) { voto = opcao.rotulo; texto = opcao.rotulo; }
  }
  const guardar = (semCadastro: Etapa, mais: Partial<PassoSemCadastro['guardar']> = {}): PassoSemCadastro['guardar'] =>
    ({ avisoEm: agora, semCadastro, assunto: '', setor: undefined, quem: undefined, disse: undefined, detalhe: undefined, irritado: undefined, saudou: undefined, naoEntendi: undefined, ...mais });
  const perguntar = (): PassoSemCadastro => ({ responder: ola(agora), enquete: daEnquete(), alvo: null, guardar: guardar('perguntou') });
  // quem volta depois de um tempo e só cumprimenta: ela cumprimenta e espera a resposta, como no primeiro contato
  const cumprimentar = (): PassoSemCadastro => ({ responder: ola(agora), alvo: null, guardar: guardar('cumprimentou') });
  const daEnquete = (): EnqueteDoRobo => ({ ...ENQUETE_DO_ASSUNTO, opcoes: opcoesDoMenu(), pergunta: dizer(voz, PERGUNTAS_DO_ASSUNTO) });
  // ninguém respondeu ao "tudo bem?": uma frase gentil e o menu; o que ele tinha escrito segue para quem atender
  if (calou) return ficouSemResposta(g, agora) ? { responder: dizer(voz, FRASES_SEM_RESPOSTA), enquete: daEnquete(), alvo: null, guardar: guardar('perguntou', { disse: g.disse, mexeu: g.mexeu }) } : null;
  // a raiva, o xingamento e a reclamação (23/12/2026): em qualquer ponto da conversa ela para de perguntar, reconhece e passa a uma
  // pessoa. Quem já cuida dele (ou quem ele escolheu) recebe; senão o setor do assunto; sem assunto, a equipe toda
  // "quero trocar de contador" é reclamação, menos quando ela acabou de perguntar se é isso
  const daPergunta = vale && g.semCadastro === 'detalhando' && !!g.detalhe?.empresa && !!acaoDaEmpresa(texto, true);
  const votou = !!(voto || votoDaPessoa || votoDoDetalhe);
  // quem quer vir para o escritório e fala mal do contador de antes não está com raiva da gente
  const interessado = vale && (!!g.detalhe?.empresa || !!g.detalhe?.consultoria);
  const lida = votou ? null : emocaoDoCliente(texto, { interessado });
  const emocao = lida === 'reclamou' && daPergunta ? null : lida;
  // o cliente abalado: o grave vem antes de tudo; o aflito, só quando não há raiva
  const aflicao = votou ? null : precisaDeAcolhimento(texto);
  const acolhe: Acolhimento | null = aflicao === 'grave' ? 'grave' : emocao ? null : aflicao;
  if (emocao || acolhe) {
    // já passou com urgência: ela não repete; a fala grave de quem espera é a exceção, uma vez (as personas: ficava no silêncio)
    const graveNaEspera = acolhe === 'grave' && !g.grave;
    if (vale && g.semCadastro === 'passou' && (!semResposta(g) || (g.irritado && !graveNaEspera))) return null;
    const dela = (uid: string | undefined): ComQuemQuerFalar | null => { const p = equipe.find(x => x.uid === uid && x.ativo !== false); return p ? { uids: [p.uid], setor: (p.departamento || null) as ComQuemQuerFalar['setor'], nome: String(p.nome || '') } : null; };
    const cuidou = g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS ? dela(g.pessoa.uid) : null;
    const escolhida = vale && g.quem ? dela(vista(g.assunto, g.detalhe?.docs, g.setor).find(x => x.nome === g.quem && x.departamento === g.setor)?.uid) : null;
    const setor = (vale && g.setor) || setorDeQuemNaoTemCadastro(texto);
    // o assunto da empresa é da Dona; sem assunto nenhum, também é ela quem recebe (antes, ninguém era chamado e não havia protocolo)
    const daDona: ComQuemQuerFalar = dona.nome ? { uids: dona.uids, setor: dona.setor, nome: dona.nome } : { uids: [], setor: 'contabil', nome: '' };
    const daEmpresa = (vale && (!!g.detalhe?.empresa || !!g.detalhe?.consultoria || g.assunto === ASSUNTO_DA_EMPRESA)) || !!acaoDaEmpresa(texto);
    const alvo = comQuemQuerFalar(texto, equipe) || comQuemDoPedido(pedidoDePessoaOuSetor(texto, equipe), equipe) || escolhida || cuidou || (daEmpresa ? daDona : null) || (setor ? { uids: [], setor, nome: '' } : daDona);
    return { ...(acolhe ? acolherAflicao(acolhe, alvo?.nome || '', agora, voz) : acolher(emocao!, alvo?.nome || '', agora, voz)), alvo, ...(acolhe ? { acolhimento: acolhe } : { urgente: emocao! }),
      guardar: { ...guardar('passou', { assunto: (vale && g.assunto) || '', setor: alvo?.setor || undefined, quem: alvo?.nome || '', disse: [vale ? g.disse : '', texto.trim()].filter(Boolean).join('\n').slice(0, 600), detalhe: vale ? g.detalhe : undefined, irritado: true }), ...(acolhe === 'grave' ? { grave: true } : {}) } };
  }
  // pediu para encerrar antes de o protocolo existir (29/12/2026): ela se despede e a conversa sai da espera da equipe
  const semNadaAberto = vale ? g.semCadastro !== 'encerrou' && !g.chamei?.protocolo && semResposta(g) : !(g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS);
  if (semNadaAberto && !votoDaPessoa && !votoDoDetalhe && (pedeParaEncerrar(voto || texto) === 'encerra' || (vale && /^\s*0\s*$/.test(texto))))
    return { responder: dizer(voz, pedeParaParar(texto) ? FRASES_DE_QUEM_PEDE_PARA_PARAR : FRASES_DE_QUEM_DESISTIU), alvo: null, encerrou: true, guardar: guardar('encerrou', { assunto: g.assunto || '' }) };
  // com o pedido já com alguém (23/12/2026, o Vitor: "protocolo gerado, você não vai mais aceitar mudança de enquete, você vai falar
  // para aguardar o encerramento do protocolo"); insistiu, o aviso e o bloqueio. O texto só recebe o pedido para aguardar, nunca bloqueia
  if (vale && g.semCadastro === 'passou') {
    // a correção do pedido enquanto ninguém respondeu ("na verdade preciso até 11/2026"): ela anota e o resumo de quem atende muda
    const correcao = !voto && !votoDaPessoa && !votoDoDetalhe && semResposta(g) ? correcaoDoPedido(g.detalhe, texto, agora, voz) : null;
    if (correcao) return { responder: correcao.responder, alvo: null, corrigiu: { de: pedidoDeQuemNaoTemCadastro(g) },
      guardar: { ...guardar('passou', { assunto: g.assunto || '', setor: g.setor, quem: g.quem, disse: g.disse, detalhe: correcao.detalhe, irritado: g.irritado, mexeu: g.mexeu }), avisoEm: Number(g.avisoEm || agora) } };
    // esperando alguém aceitar e perguntando se tem gente ("alguém aí?", "?", "oi"): ela responde, no máximo a cada 2 minutos (antes era
    // silêncio); depois que a pessoa entrou na conversa, é com ela
    if (!voto && !votoDaPessoa && !votoDoDetalhe && semResposta(g) && cobraResposta(texto) && agora - Math.max(Number(g.aquiEm || 0), Number(g.avisoEm || 0)) >= REPETIR_DEPOIS_DE_MS) {
      const nome = quemEleEspera(g);
      return { responder: dizer(voz, foraDoHorario(agora) ? ESTOU_AQUI_FECHADO : ESTOU_AQUI, { nome: nome ? '*' + nome + '*' : 'a equipe' }), alvo: null,
        guardar: { ...guardar('passou', { assunto: g.assunto || '', setor: g.setor, quem: g.quem, disse: g.disse, detalhe: g.detalhe, irritado: g.irritado, mexeu: g.mexeu }), avisoEm: Number(g.avisoEm || agora), aquiEm: agora } };
    }
  }
  const enquete = votoDaPessoa ? 'pessoa' : voto ? 'assunto' : votoDoDetalhe;
  if (vale && g.semCadastro === 'passou' && (enquete || (semResposta(g) && !g.irritado))) {
    if (mexeNaEspera(g, { enquete, voto: enquete ? votoDaPessoa || voto || texto : '', texto }, agora, equipe) !== 'fala') return null;
    const faz = quandoInsiste(g, agora);
    if (faz === 'bloqueia') return bloquear();
    return { responder: faz === 'alerta' ? dizer(voz, FRASES_DE_ALERTA) : fraseDoProtocolo(FRASES_DO_PROTOCOLO, g.chamei?.protocolo || '', voz), alvo: null, guardar: comoEsta(faz === 'alerta' ? 2 : 1) };
  }
  let p = passoDaConversa();
  // conversa nova: o "tudo bem?" vem sempre na frente, também quando ela já resolve o assunto na primeira mensagem (23/12/2026, o
  // Vitor: a saudação sumia na guia e na consultoria). Menos para quem chega bravo ou abalado, que ela já acolhe
  const comAEquipeAgora = !!g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS;
  if (p && !vale && !comAEquipeAgora && !p.urgente && !p.acolhimento && !p.bloqueou && !p.encerrou && p.responder && p.responder !== ola(agora)) {
    const resto = [p.responder, ...(p.mais || [])];
    const depois = p.depois || resto.pop();
    p = { ...p, responder: ola(agora), ...(resto.length ? { mais: resto } : { mais: undefined }), depois };
    if (!p.mais) delete p.mais;
  }
  // o "tudo bem?" que saiu junto com outra pergunta fica anotado: a resposta a ele não responde à pergunta (as personas, 23/12/2026)
  if (p && p.responder === ola(agora) && p.guardar.semCadastro !== 'cumprimentou' && p.guardar.semCadastro !== 'passou' && (p.enquete || p.depois || p.escolher || p.mais?.length)) p.guardar.saudou = true;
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
    // no meio da conversa ela não cumprimenta de novo
    const denovo = vale && simples(texto) !== 'menu' ? { responder: dizer(voz, PODE, {}, true) } : {};
    return erros > 3 ? insistiu(erros) : Object.assign(perguntar(), denovo, { guardar: guardar('perguntou', { mexeu: { errado: erros } }) });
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
      const p = repetirAPergunta(g.detalhe, responder, agora, voz, k);
      return { responder, ...(p.depois ? { depois: p.depois } : {}), ...(p.enquete ? { enquete: p.enquete } : {}), alvo: null, guardar: { ...fica, detalhe: p.detalhe } };
    }
    return { responder, depois: CONTE_O_ASSUNTO, alvo: null, guardar: fica };
  }
  function passoDoFluxo(): PassoSemCadastro | null {
  // "Selecionei errado" (23/12/2026): acolhe e devolve a pergunta de antes. Da primeira enquete depois do menu, volta ao menu; do
  // período em diante, à finalidade. Depois de já ter passado a uma pessoa, devolve os nomes
  const tocouErrado = (!!votoDaPessoa || !!votoDoDetalhe) && texto.trim() === SELECIONEI_ERRADO;
  if (tocouErrado || (!voto && !votoDaPessoa && !votoDoDetalhe && vale && g.semCadastro !== 'passou' && g.semCadastro !== 'cumprimentou' && (texto.trim() === SELECIONEI_ERRADO || ERROU_AO_ESCOLHER.test(simples(texto).replace(/ sona+$/, ''))))) {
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
    const p = comDetalhe && (onde === 'pessoa' || onde === 'periodo') ? voltarAFinalidade(g.detalhe!, engano, voz, k) : null;
    if (p) {
      return { responder: p.responder, ...(p.mais?.length ? { mais: p.mais } : {}), ...(p.depois ? { depois: p.depois } : {}), ...(p.enquete ? { enquete: p.enquete } : {}), alvo: null, guardar: guardar('detalhando', { assunto: g.assunto || '', setor: g.setor, disse: g.disse, detalhe: p.detalhe }) };
    }
    return { responder: engano, enquete: { ...ENQUETE_DO_ASSUNTO, opcoes: opcoesDoMenu(), pergunta: dizer(voz, PERGUNTAS_DE_VOLTA) }, alvo: null, guardar: guardar('perguntou', { disse: g.disse }) };
  }
  /** os impostos (23/12/2026): a Sona já sabe de quem é, diz o nome e passa, sem a enquete da pessoa */
  function encaminhou(p: PassoDoDetalhe, destino: NonNullable<PassoDoDetalhe['encaminhar']>, mais: Partial<PassoSemCadastro['guardar']>): PassoSemCadastro {
    const imposto = p.detalhe.imposto, caminho = destino !== 'dona' ? caminhoDoImposto(imposto?.qual) : imposto?.qual === 'Imposto de Renda' && !p.detalhe.empresa ? 'ir' : 'empresa';
    const { uids, setor, nome, sexo } = quemDoCaminho(equipe, ajustes, caminho, destino);
    const encaminho = fraseDoEncaminho(destino, { nome, sexo }, voz, p.comoDizer);
    const responder = p.responder || encaminho;
    return { responder, ...(p.responder ? { mais: [encaminho] } : {}), ...(foraDoHorario(agora) ? { depois: agradecimento(nome, voz, agora) } : {}), alvo: { uids, setor, nome }, indicou: true, guardar: guardar('passou', { ...mais, setor, quem: nome, detalhe: p.detalhe }) };
  }
  function daquiEmDiante(): PassoSemCadastro | null {
  // o nome tocado na enquete da pessoa (vale mesmo com a pergunta vencida: a enquete dura mais)
  if (votoDaPessoa && g.setor && g.semCadastro !== 'perguntou') {
    if (g.semCadastro === 'passou' && !trocouAPessoa(g, votoDaPessoa)) return null;
    return escolheuAPessoa(vista(g.assunto, g.detalhe?.docs, g.setor), g.setor, votoDaPessoa === SEM_PREFERENCIA ? '' : votoDaPessoa, agora, { assunto: g.assunto, disse: g.disse, detalhe: g.detalhe, sorteio, ditas: g.ditas });
  }
  const noDetalhe = !!g.detalhe && !!g.setor && (g.semCadastro === 'detalhando' || g.semCadastro === 'escolhendo' || g.semCadastro === 'encerrou');
  const detalhou = (p0: PassoDoDetalhe, mais0: Partial<PassoSemCadastro['guardar']>): PassoSemCadastro => {
    // quem vai abrir empresa ouve da consultoria antes de ir para a Dona (23/12/2026: "abertura de empresa, que dá pra marcar uma
    // consultoria usando diretamente o chat"); não quis, segue para ela como antes
    const p = p0.encaminhar === 'dona' && p0.detalhe.empresa?.acao === 'abrir' && !p0.detalhe.consultoria && k.oferta.ativa ? convidarParaAConsultoria(p0.detalhe, 'Abrir minha empresa', 'empresa', p0.responder, voz) : p0;
    // a dúvida é do setor do item que ela respondeu
    const mais = p.detalhe.duvida?.setor ? { ...mais0, setor: p.detalhe.duvida.setor } : mais0;
    // as mensagens na ordem, sem buraco: a primeira é o `responder`, a última o `depois`
    const ditas = [p.responder, ...(p.mais || []), p.depois].filter((x): x is string => !!x);
    const falas = { responder: ditas[0] || '', ...(ditas.length > 2 ? { mais: ditas.slice(1, -1) } : {}), ...(ditas.length > 1 ? { depois: ditas[ditas.length - 1] } : {}) };
    return p.encaminhar ? encaminhou(p, p.encaminhar, mais)
      : p.encerrar ? { ...falas, alvo: null, encerrou: true, guardar: guardar('encerrou', { ...mais, detalhe: p.detalhe }) } : p.detalhe.etapa === 'feito'
        ? { ...falas, escolher: mais.setor || g.setor || 'contabil', alvo: null, guardar: guardar('escolhendo', { ...mais, detalhe: p.detalhe }) }
        : { ...falas, ...(p.enquete ? { enquete: p.enquete } : {}), alvo: null, guardar: guardar('detalhando', { ...mais, detalhe: p.detalhe }) };
  };
  // o toque numa das enquetes do balancete: vale mesmo com a pergunta vencida e, trocado, refaz a confirmação
  if (votoDoDetalhe) {
    const p = noDetalhe ? passoDoDetalhe(g.detalhe!, texto, agora, { voto: votoDoDetalhe, voz, k }) : null;
    return p && p !== 'outro' ? detalhou(p, { assunto: g.assunto || '', setor: g.setor, disse: g.disse }) : null;
  }
  // o "tudo bem?" saiu junto com outra pergunta: ela responde a ele e a pergunta continua valendo
  // "não" a "você já é cliente?" responde a ela, e não ao "tudo bem?" (28/12/2026)
  const naoDaPergunta = g.detalhe?.etapa === 'cliente' && /^(ainda )?(nao|n)$/.test(simples(texto));
  if (vale && g.saudou && !naoDaPergunta && !voto && respondeAoTudoBem(texto) && (g.semCadastro === 'detalhando' || g.semCadastro === 'escolhendo') && g.setor) {
    const dito = simples(texto);
    const responder = NAO_VAI_BEM.test(dito) ? POXA : dizer(voz, E_VOCE.test(dito) ? FRASES_DO_BEM_E_EU : FRASES_DO_BEM);
    const de = g.semCadastro === 'detalhando' && g.detalhe ? repetirAPergunta(g.detalhe, responder, agora, voz, k) : null;
    // a enquete que já está na conversa não vai de novo; a pergunta escrita, sim
    return { responder, ...(de && !de.enquete && de.depois ? { depois: de.depois } : {}), alvo: null, guardar: guardar(g.semCadastro, { assunto: g.assunto || '', setor: g.setor, disse: g.disse, detalhe: g.detalhe, mexeu: g.mexeu }) };
  }
  // "você é um robô?": a verdade, e a pergunta de antes continua valendo
  const semNinguem = !vale && !(g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS);
  if (semNinguem && !voto && E_ROBO.test(simples(texto)))
    return { responder: SOU_ASSISTENTE[0], depois: SOU_ASSISTENTE[1], enquete: daEnquete(), alvo: null, guardar: guardar('perguntou') };
  const livre = !voto && !votoDaPessoa && !votoDoDetalhe && (semNinguem || (vale && (g.semCadastro === 'cumprimentou' || g.semCadastro === 'perguntou')));
  // "qual o horário de vocês?", "estão abertos hoje?" (28/12/2026: ela dizia que não sabia)
  if (livre && perguntaOHorario(texto)) {
    const [responder, depois] = oHorario(texto, agora);
    return { responder: responder!, ...(depois ? { depois } : {}), enquete: daEnquete(), alvo: null, guardar: guardar('perguntou', { assunto: g.assunto || '', disse: g.disse }) };
  }
  // o que só uma pessoa resolve: a senha da Área do Cliente e a ligação
  const comGente = livre ? (NAO_ENTRA.test(simples(texto)) ? 'Acesso à Área do Cliente' : QUER_LIGACAO.test(simples(texto)) ? 'Uma ligação do escritório' : '') : '';
  if (comGente)
    return { responder: agradecimento('', voz, agora), alvo: { uids: [], setor: 'contabil', nome: '' }, guardar: guardar('passou', { assunto: comGente, setor: 'contabil', quem: '', disse: [g.disse, texto.trim()].filter(Boolean).join('\n').slice(0, 600) }) };
  // quem quer trabalhar aqui (28/12/2026, o botão do site): recebe a resposta certa e vai para a equipe, sem a pergunta dos nomes
  if (!voto && (semNinguem || (vale && (g.semCadastro === 'cumprimentou' || g.semCadastro === 'perguntou'))) && QUER_VAGA.test(simples(texto)))
    return { responder: dizer(voz, FRASES_DA_VAGA), depois: agradecimento('', voz, agora), alvo: { uids: [], setor: 'contabil', nome: '' }, guardar: guardar('passou', { assunto: 'Vaga de trabalho', setor: 'contabil', quem: '', disse: [g.disse, texto.trim()].filter(Boolean).join('\n').slice(0, 600) }) };
  if (vale && !voto && E_ROBO.test(simples(texto)) && g.semCadastro && g.semCadastro !== 'passou' && g.semCadastro !== 'encerrou') {
    const fica = guardar(g.semCadastro === 'cumprimentou' ? 'perguntou' : g.semCadastro, { assunto: g.assunto || '', setor: g.setor, disse: g.disse, detalhe: g.detalhe, mexeu: g.mexeu, naoEntendi: g.naoEntendi });
    return { responder: SOU_ASSISTENTE[0], depois: SOU_ASSISTENTE[1], ...(g.semCadastro === 'cumprimentou' ? { enquete: daEnquete() } : {}), alvo: null, guardar: fica };
  }
  // ela já se despediu: o "obrigada" e o "tchau" não recomeçam a conversa; "mudei de ideia" ainda vai para quem cuida
  if (vale && g.semCadastro === 'encerrou' && !voto) {
    if (g.detalhe?.consultoria && mudouDeIdeia(texto)) return detalhou(comecarAConsultoria('', g.detalhe.consultoria.tema || '', voz, k, false, g.detalhe.consultoria.de), { assunto: g.assunto || '', setor: g.setor || 'fiscal', disse: g.disse });
    if (g.detalhe?.empresa && mudouDeIdeia(texto)) return encaminhou({ responder: '', detalhe: { ...g.detalhe, empresa: { ...g.detalhe.empresa, quer: true } } }, 'dona', { assunto: g.assunto || '', disse: g.disse });
    if (ehOkOuObrigado(texto) || soSeDespediu(texto) || soSeDespede(texto) || pedeParaEncerrar(texto) || /^\s*0\s*$/.test(texto) || /^desculp[ae]\b/.test(simples(texto)) && simples(texto).split(' ').length < 4 || !/[\p{L}\p{N}]/u.test(texto) || (ehSoCumprimento(texto) && agora - Number(g.avisoEm || 0) < REPETIR_DEPOIS_DE_MS)) return null;
  }
  // "esquece, já achei", "foi engano" (28/12/2026): ela se despede, e ninguém é chamado à toa
  // (a empresa, a consultoria e a dúvida têm a despedida delas)
  const comDespedida = vale && !!(g.detalhe?.empresa || g.detalhe?.consultoria || g.detalhe?.duvida);
  // "depois eu falo", "vou pensar", "era engano", "tchau" (29/12/2026, as personas: viravam protocolo)
  const saindo = DESISTIU.test(simples(texto)) || (semNadaAberto && !!(vale || pedeParaEncerrar(texto)) && (pedeParaEncerrar(texto) === 'confirma' || soSeDespede(texto)));
  // nas perguntas da empresa e da consultoria, o "não precisa" é resposta delas; a saída clara não é
  const saidaClara = /\b(esquec\w+|deixa (pra|para) la|engano|desist\w+|tchau|depois eu)\b/.test(simples(texto));
  if (!voto && !votoDaPessoa && !votoDoDetalhe && (!comDespedida || (saindo && saidaClara && !g.detalhe?.consultoria)) && !(vale && g.semCadastro === 'passou' && !semNadaAberto) && saindo && !(!vale && !!g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS))
    return vale && g.semCadastro === 'encerrou' ? null : { responder: dizer(voz, FRASES_DE_QUEM_DESISTIU), alvo: null, encerrou: true, guardar: guardar('encerrou', { assunto: g.assunto || '' }) };
  const trocou = trocouOAssunto(g, voto);
  if (vale && g.semCadastro === 'passou' && !trocou) {
    return null;
  }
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
    if (afunila && tocou[0] === ASSUNTO_DA_CONSULTORIA)
      return detalhou(comecarAConsultoria(reforco(tocou[0], voz, trocou || (escolhendo && !!g.assunto)), '', voz, k, true), { assunto: tocou[0], setor: tocou[1]!, disse: antesDela });
    const daReforma = afunila && tocou[0] === ASSUNTO_DA_REFORMA ? comecarAReforma(reforco(tocou[0], voz, trocou || (escolhendo && !!g.assunto)), voz, k, true) : null;
    if (daReforma) return detalhou(daReforma, { assunto: tocou[0], setor: tocou[1]!, disse: antesDela });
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
    const daConsultoria = !!g.detalhe!.consultoria, daDuvida = !!g.detalhe!.duvida, doImposto = !daConsultoria && !!g.detalhe!.imposto, daEmpresa = !daConsultoria && !!g.detalhe!.empresa;
    const outro = !detalhando || g.detalhe!.etapa === 'finalidade' || g.detalhe!.etapa === 'outro' || (daConsultoria ? respondeDaConsultoria(g.detalhe!, texto) : daDuvida ? respondeDaDuvida(g.detalhe!, texto) : doImposto ? !!impostoDito(texto) : daEmpresa ? respondeDaEmpresa(g.detalhe!, texto) : !!documentosDitos(texto).length) ? null : setorDeQuemNaoTemCadastro(texto);
    if (!outro || outro === g.setor) {
      if (detalhando && ehSoCumprimento(texto) && agora - Number(g.avisoEm || 0) >= REPETIR_DEPOIS_DE_MS) return cumprimentar();
      const p = passoDoDetalhe(g.detalhe!, texto, agora, { voz, k });
      if (p && p !== 'outro') return detalhou(p, { assunto: g.assunto || '', setor: g.setor, disse: (g.detalhe!.etapa === 'confirma' || daEmpresa || daConsultoria || daDuvida) && texto.trim().split(/\s+/).length < 5 ? g.disse : disse });   // o "sim" não interessa a quem atende
      if (detalhando) return null;
    } else if ((doImposto || daEmpresa) && afunila && documentosDitos(texto).some(x => x !== 'Extratos')) return detalhou(comecarODetalhe(dizer(voz, PODE, {}, true), texto, agora, voz), { setor: 'contabil', disse });
    else return { responder: dizer(voz, PODE, {}, true), escolher: outro, alvo: null, guardar: guardar('escolhendo', { setor: outro, disse }) };
  }
  // a consultoria, as dúvidas que a base aprovada responde e a reforma tributária (23/12/2026): fora das perguntas de um assunto e
  // de quem já está com a equipe, ela mesma cuida
  if (afunila && !(pedido && pedido.uids.length) && !(g.detalhe && (detalhando || escolhendo)) && !(!cumprimentou && !(vale && g.semCadastro === 'perguntou') && !escolhendo && !!g.pessoa && agora - g.pessoa.em < FALOU_COM_A_EQUIPE_MS)) {
    const jaFalou = cumprimentou || (vale && g.semCadastro === 'perguntou') || escolhendo;
    // só na hora de usar: a frase escolhida fica guardada para não repetir, e não pode ser gasta à toa
    const abre = (): string => (jaFalou ? dizer(voz, PODE, {}, true) : ola(agora));
    if (pediuConsultoria(texto)) return detalhou(comecarAConsultoria(k.oferta.ativa ? abre() : '', texto, voz, k), { assunto: ASSUNTO_DA_CONSULTORIA, setor: 'fiscal', disse });
    const duvida = comecarADuvida(jaFalou ? '' : ola(agora), texto, voz, k);
    if (duvida) return detalhou(duvida, { assunto: 'Dúvida', setor: duvida.detalhe.duvida?.setor || 'fiscal', disse });
    const reforma = falaDaReforma(texto) ? comecarAReforma(abre(), voz, k) : null;
    if (reforma) return detalhou(reforma, { assunto: ASSUNTO_DA_REFORMA, setor: 'fiscal', disse });
  }
  // a resposta ao "tudo bem?" (23/12/2026, o Vitor: "espera o cliente responder o tudo bem"): só agora vai a enquete. Quem já diz o
  // assunto, a pessoa ou reclama segue adiante, sem ela
  if (cumprimentou && !pedido && !(dona.nome && DA_DONA.test(simples(texto))) && (soPapo(texto) || (!(afunila && acaoDaEmpresa(texto)) && !setorDeQuemNaoTemCadastro(texto) && !documentosDitos(texto).length))) {
    const dito = simples(texto), perguntaram = E_VOCE.test(dito), pede = PEDE_ALGO.test(dito), papo = pede ? null : papoDoCliente(texto, true);
    // só "?": ele está chamando, e não dizendo que vai bem
    const responder = (!dito || /^(ah|ahn?|han|hein|oi|que|como|como assim)$/.test(dito)) && /\?/.test(texto) ? dizer(voz, AQUI_NO_MENU) : NAO_VAI_BEM.test(dito) ? POXA
      : papo && soPapo(texto) ? responderAoPapo(papo, voz) : perguntaram ? dizer(voz, FRASES_DO_BEM_E_EU)
        : ehSoCumprimento(texto) ? dizer(voz, PRAZER)
          : !dito || TUDO_BEM.test(dito) || SO_RESPONDEU.test(dito) || ehOkOuObrigado(texto) ? (papo && papo !== 'pergunta' ? responderAoPapo(papo, voz) : dizer(voz, FRASES_DO_BEM))
            : pede ? dizer(voz, PODE, {}, true) : papo ? responderAoPapo(papo, voz) : dizer(voz, FRASES_DO_QUE_ELE_CONTOU);
    // o que ele escreveu e ela não reconheceu segue para quem atender
    const escreveu = dito && !TUDO_BEM.test(dito) && !SO_RESPONDEU.test(dito) && !NAO_VAI_BEM.test(dito) && !ehSoCumprimento(texto) && !ehOkOuObrigado(texto) && (!papo || papo === 'pergunta') ? disse : g.disse;
    return { responder, enquete: daEnquete(), alvo: null, guardar: guardar('perguntou', { disse: escreveu }) };
  }
  if (esperando && !pedido && !(ehSoCumprimento(texto) && agora - Number(g.avisoEm || 0) >= REPETIR_DEPOIS_DE_MS)) {
    const dito = simples(texto), vaiBem = TUDO_BEM.test(dito);
    if (vaiBem || NAO_VAI_BEM.test(dito))
      return { responder: vaiBem ? dizer(voz, E_VOCE.test(dito) || /\?/.test(texto) ? FRASES_DO_BEM_E_EU : FRASES_DO_BEM) : POXA, depois: dizer(voz, ESCOLHA), alvo: null, guardar: guardar('perguntou', { assunto: g.assunto || '', disse: g.disse }) };
    // o papo leve com o menu já na tela (28/12/2026): ela responde a ele, em vez de "não entendi"
    const papo = !soPapo(texto) && (PEDE_ALGO.test(dito) || setorDeQuemNaoTemCadastro(texto) || documentosDitos(texto).length) ? null : papoDoCliente(texto);
    if (papo) return { responder: responderAoPapo(papo, voz), depois: dizer(voz, ESCOLHA), alvo: null, guardar: guardar('perguntou', { assunto: g.assunto || '', disse: g.disse, naoEntendi: g.naoEntendi }) };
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
  // o "oi" de novo e o "?" no meio do menu: nos primeiros 2 minutos, nada; até 1 hora, ela diz que está ali e manda a pergunta de novo;
  // depois disso é outro dia de conversa, e ela cumprimenta e espera
  const soChamou = ehSoCumprimento(texto) || (!/[\p{L}\p{N}]/u.test(texto) && /\?/.test(texto));
  if (!alvo && esperando && soChamou) {
    const faz = agora - Number(g.avisoEm || 0);
    return faz < REPETIR_DEPOIS_DE_MS ? null : faz < 3600000 ? { responder: dizer(voz, AQUI_NO_MENU), enquete: daEnquete(), alvo: null, guardar: guardar('perguntou', { disse: g.disse, naoEntendi: g.naoEntendi }) } : cumprimentar();
  }
  if (!alvo && esperando && !/[\p{L}\p{N}]/u.test(texto)) return null;
  // escreveu que quer o balancete ou o balanço (o extrato solto pode ser um que nós pedimos): as mesmas perguntas do toque
  if (afunila && alvo && alvo.setor === 'contabil' && !alvo.uids.length && (!escolhendo || !g.detalhe) && documentosDitos(texto).some(x => x !== 'Extratos'))
    return detalhou(comecarODetalhe(esperando ? dizer(voz, PODE, {}, true) : ola(agora), texto, agora, voz), { setor: 'contabil', disse });
  // reforma tributária, planejamento, regime, preço e consultoria são da Dona (antes de cair nas guias por causa do "simples")
  if (!pedido?.uids.length && !alvo?.uids.length && !escolhendo && !comAEquipe && dona.nome && DA_DONA.test(simples(texto)) && !acaoDaEmpresa(texto)) {
    const chamei = agradecimento(dona.nome, voz, agora);
    return { ...(esperando ? { responder: chamei } : { responder: ola(agora), depois: chamei }), alvo: { uids: dona.uids, setor: dona.setor, nome: dona.nome }, indicou: true,
      guardar: guardar('passou', { assunto: assuntoDaDona(texto), setor: dona.setor, quem: dona.nome, disse }) };
  }
  if (afunila && !alvo?.uids.length && !escolhendo && !comAEquipe && (esqueceuDePagar(texto) || (entraNoImposto(texto) && !acaoDaEmpresa(texto))))
    return detalhou(comecarOImposto(esperando ? dizer(voz, PODE, {}, true) : ola(agora), texto, voz), { assunto: ASSUNTO_DOS_IMPOSTOS, setor: 'fiscal', disse });
  if (afunila && !alvo?.uids.length && !escolhendo && !comAEquipe && acaoDaEmpresa(texto))
    return detalhou(comecarAEmpresa(esperando ? dizer(voz, PODE, {}, true) : ola(agora), texto, voz), { assunto: ASSUNTO_DA_EMPRESA, setor: dona.setor, disse });
  // disse o assunto (ou o setor), sem o nome: falta escolher a pessoa
  if (alvo && alvo.setor && !alvo.uids.length && !(escolhendo && alvo.setor === g.setor))
    return { responder: esperando || escolhendo ? dizer(voz, PODE, {}, true) : ola(agora), escolher: alvo.setor, alvo: null, guardar: guardar('escolhendo', { setor: alvo.setor, disse }) };
  // não deu para saber o assunto (23/12/2026, as personas: o "já chamei a equipe" sem protocolo deixava o cliente sem saída): com
  // poucas palavras, ela pede uma vez para ele contar de novo; depois disso, ou com o pedido inteiro, o atendimento abre com o que
  // ele escreveu, para quem cuida de quem não tem cadastro
  if (!alvo && esperando) {
    if (simples(texto).split(' ').filter(Boolean).length < 4 && !g.naoEntendi)
      return { responder: dizer(voz, NAO_ENTENDI, {}, true), depois: CONTE_DE_NOVO, alvo: null, guardar: guardar('perguntou', { disse, naoEntendi: true }) };
    // reforma tributária, planejamento, regime e consultoria são da Dona, mesmo sem ela responder ainda por conta própria
    if (DA_DONA.test(simples(texto)) && dona.nome) return { responder: agradecimento(dona.nome, voz, agora), alvo: { uids: dona.uids, setor: dona.setor, nome: dona.nome }, guardar: guardar('passou', { assunto: assuntoDaDona(texto), setor: dona.setor, quem: dona.nome, disse }) };
    return { responder: agradecimento('', voz, agora), alvo: { uids: [], setor: 'contabil', nome: '' }, guardar: guardar('passou', { setor: 'contabil', quem: '', disse }) };
  }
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
