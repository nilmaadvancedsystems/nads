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
// Só a lógica: robo/whatsapp.js manda e grava.
import { pediuOMenu, type PessoaDaEquipe, type SetorQueResponde } from './whatsappParaAPessoa';
import { comQuemQuerFalar, quemFoiCitado, setorDoAssunto, type ComQuemQuerFalar } from './whatsappComQuem';
import { comQuemDoPedido, pedidoDePessoaOuSetor } from './whatsappPedidoDePessoa';
import { ehOkOuObrigado, ehSoCumprimento, saudacaoDoAtendimento } from './whatsappAtendimento';
import type { EnqueteDoRobo } from './whatsappEnquete';
import { casoDelicado } from './whatsappTransbordo';

/** por quanto tempo a pergunta (ou a passagem) vale: nesse tempo o robô não pergunta de novo */
export const PERGUNTA_VALE_MS = 24 * 3600000;
/** quem falou com alguém da equipe nestes dias já sabe com quem trata: sem pergunta (a equipe vê a mensagem) */
export const FALOU_COM_A_EQUIPE_MS = 7 * 24 * 3600000;
/** o cumprimento repetido logo depois da pergunta não a repete */
const REPETIR_DEPOIS_DE_MS = 2 * 60000;

export const PERGUNTA_A_QUEM_NAO_TEM_CADASTRO = 'Tudo bem? Qual assunto gostaria de tratar?';
// "Olá, boa tarde/bom dia/boa noite" (o Vitor, 22/12/2026)
const ola = (agora: number): string => 'Olá, ' + saudacaoDoAtendimento(agora).toLowerCase() + '!';

// os assuntos da enquete, nas palavras do cliente (nunca o nome do setor); null = ele escreve
const ASSUNTOS: readonly [string, SetorQueResponde | null][] = [
  ['Impostos, guias e notas fiscais', 'fiscal'],
  ['Funcionários, folha e férias', 'dp'],
  ['Balancete, balanço e extratos', 'contabil'],
  ['Abrir, alterar ou fechar empresa', 'contabil'],
  ['Outro assunto', null],
];
export const ENQUETE_DO_ASSUNTO: EnqueteDoRobo = {
  tipo: 'assunto', pergunta: PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, opcoes: ASSUNTOS.map(([rotulo]) => ({ rotulo, digita: rotulo })),
};
/**
 * O reforço do que ele escolheu (22/12/2026, o Vitor: "ao usuário responder, reforce o que ele selecionou de maneira gentil"): as
 * 20 melhores das que mostrei a ele, sem os dois-pontos ("deixa mais natural"). Sai uma por vez, sorteada.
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
  'Que bom que você chamou! Vamos falar de {assunto}.',
  'Pode deixar! Vamos falar sobre {assunto}.',
  'Com certeza! Vamos falar de {assunto}. 😊',
  'Entendido! Vamos conversar sobre {assunto}.',
  'Maravilha! Então é sobre {assunto}.',
  'Obrigada por me contar! Vamos falar de {assunto}.',
  'Ótimo, já entendi! É sobre {assunto}.',
  'Tá certo! Vamos falar de {assunto}. 😊',
  'Tudo bem! Então vamos falar sobre {assunto}.',
  'Claro, com prazer! Vamos falar de {assunto}.',
  'Combinado, então! Vamos conversar sobre {assunto}.',
];
/** quem muda de assunto no meio ("tem o risco dele mudar no meio") */
const FRASE_DA_TROCA = 'Sem problema! Então vamos falar de {assunto}.';
const reforco = (assunto: string, sorteio: number, trocou: boolean): string =>
  (trocou ? FRASE_DA_TROCA : FRASES_DO_REFORCO[Math.min(FRASES_DO_REFORCO.length - 1, Math.floor(Math.max(0, sorteio) * FRASES_DO_REFORCO.length))]!).replace('{assunto}', assunto[0]!.toLowerCase() + assunto.slice(1));
const CONTE_O_ASSUNTO = { responder: 'Claro! 😊', depois: 'Me conta em poucas palavras o que você precisa?' };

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

export interface GuardadoSemCadastro { avisoEm?: number; semCadastro?: 'perguntou' | 'passou'; assunto?: string; pessoa?: { uid: string; em: number } }

export interface PassoSemCadastro {
  /** o que o cliente recebe */
  responder: string;
  /** a segunda mensagem, curta, logo depois */
  depois?: string;
  /** a pergunta que vai logo depois, em outra mensagem: a enquete (sem ela, o texto da pergunta) */
  enquete?: EnqueteDoRobo;
  /** para quem a conversa vai (null = fica com quem já cuida dos sem cadastro) */
  alvo: ComQuemQuerFalar | null;
  /** o que guardar na conversa do número */
  guardar: { avisoEm: number; semCadastro: 'perguntou' | 'passou'; assunto: string };
}

// quem pediu uma pessoa lê o nome dela; o setor achado pelo assunto nunca aparece ("não fala setor")
// quem já chega com o assunto não passou pela saudação: ela vem aqui
export const avisei = (alvo: ComQuemQuerFalar | null, saudacao: string): { responder: string; depois: string } =>
  ({ responder: saudacao || 'Certo, obrigada! 😊', depois: 'Já avisei ' + (alvo?.nome ? '*' + alvo.nome + '*' : 'a equipe') + ', que te responde por aqui.' });

/**
 * O voto trocado depois de a conversa já ter ido para a equipe. Só enquanto ninguém respondeu: `pessoa` com a mesma hora do
 * aviso foi a Sona que marcou; com outra hora, alguém escreveu, a conversa é dela e a Sona não fala por cima.
 */
export const trocouOAssunto = (g: GuardadoSemCadastro | null | undefined, voto: string | undefined): boolean =>
  !!voto && g?.semCadastro === 'passou' && g.assunto !== voto && (!g.pessoa || g.pessoa.em === g.avisoEm);

/** O que fazer com o texto de quem não tem cadastro; null = nada (o robô fica quieto e a equipe vê a mensagem). */
export function passoSemCadastro(guardada: GuardadoSemCadastro | null | undefined, texto: string, agora: number, equipe: readonly PessoaDaEquipe[], { voto, sorteio = 0 }: { voto?: string; sorteio?: number } = {}): PassoSemCadastro | null {
  const vale = !!guardada?.semCadastro && agora - Number(guardada.avisoEm || 0) < PERGUNTA_VALE_MS;
  const perguntar: PassoSemCadastro = { responder: ola(agora), enquete: ENQUETE_DO_ASSUNTO, alvo: null, guardar: { avisoEm: agora, semCadastro: 'perguntou', assunto: '' } };
  // "menu" recomeça com o robô, como para quem tem cadastro
  if (pediuOMenu(texto)) return perguntar;
  const trocou = trocouOAssunto(guardada, voto);
  if (vale && guardada?.semCadastro === 'passou' && !trocou) return null;
  // o toque na enquete (ou o mesmo texto escrito): vale mesmo com a pergunta vencida, a enquete dura mais
  const tocou = ASSUNTOS.find(([rotulo]) => rotulo === texto.trim());
  if (tocou && !tocou[1]) return { ...CONTE_O_ASSUNTO, alvo: null, guardar: { avisoEm: agora, semCadastro: 'perguntou', assunto: '' } };
  if (tocou) { const alvo = { uids: [], setor: tocou[1]!, nome: '' }; return { ...avisei(alvo, reforco(tocou[0], sorteio, trocou)), alvo, guardar: { avisoEm: agora, semCadastro: 'passou', assunto: tocou[0] } }; }
  const esperando = vale && guardada?.semCadastro === 'perguntou';
  // quem já chega dizendo com quem quer falar não precisa da pergunta; depois dela, basta o nome aparecer ("é com a Ana")
  const pedido = comQuemQuerFalar(texto, equipe) || comQuemDoPedido(pedidoDePessoaOuSetor(texto, equipe), equipe)
    || (esperando ? quemFoiCitado(texto, equipe) : null);
  // o assunto só escolhe o setor de quem não está com ninguém: quem falou com a equipe nestes dias segue com ela
  const comAEquipe = !esperando && !!guardada?.pessoa && agora - guardada.pessoa.em < FALOU_COM_A_EQUIPE_MS;
  const setor = pedido || comAEquipe ? null : setorDeQuemNaoTemCadastro(texto);
  const alvo: ComQuemQuerFalar | null = pedido || (setor ? { uids: [], setor, nome: '' } : null);
  if (!alvo && (comAEquipe || ehOkOuObrigado(texto))) return null;
  // a ameaça (Procon, Reclame Aqui, justiça): reconhece o transtorno e passa a uma pessoa, sem enquete
  if (casoDelicado(texto)) return { ...avisei(alvo, 'Sinto muito pelo transtorno.'), alvo, guardar: { avisoEm: agora, semCadastro: 'passou', assunto: '' } };
  // o "oi" e o emoji depois da pergunta não são a resposta dela: continua valendo (o "oi" de minutos depois a repete)
  if (!alvo && esperando && ehSoCumprimento(texto)) return agora - Number(guardada?.avisoEm || 0) < REPETIR_DEPOIS_DE_MS ? null : perguntar;
  if (!alvo && esperando && !/[\p{L}\p{N}]/u.test(texto)) return null;
  if (alvo || esperando) return { ...avisei(alvo, esperando ? '' : ola(agora)), alvo, guardar: { avisoEm: agora, semCadastro: 'passou', assunto: '' } };
  return perguntar;
}

/** Quem recebe quando a conversa vai para um setor e o número não tem empresa: o setor inteiro. */
export const doSetorSemEmpresa = (equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde | null): string[] =>
  !setor ? [] : equipe.filter(p => p.ativo !== false && !!p.nome && p.departamento === setor).map(p => p.uid);
