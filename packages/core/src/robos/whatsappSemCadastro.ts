// O número que não está no cadastro (22/12/2026). O caso real: um celular sem empresa escreveu "Tinha me pedido alguns
// extratos" e a IA respondeu com os documentos que faltavam de uma empresa. O dono: "a pessoa não tá registrada, não era nem pra
// falar que tem extratos faltando". Então, a quem não tem cadastro o robô nunca fala de documento nenhum: pergunta uma vez o
// assunto e passa a conversa para quem cuida dele (ou para a pessoa que ela pedir); sem assunto que ele conheça, fica com quem já
// cuida dos sem cadastro. Depois disso, silêncio por PERGUNTA_VALE_MS.
// Muda a regra de 30/11/2026 ("o robô só responde números de empresas clientes"): agora sai esta pergunta, e só ela.
// No mesmo dia, à tarde, o Vitor testando: "seria melhor não avisar o usuário isso, só me pergunta qual assunto tratar" e "não
// fala setor, você vai pegar pelo assunto": a mensagem não diz que o número não tem cadastro nem cita setor.
// Só a lógica: robo/whatsapp.js manda e grava.
import { pediuOMenu, type PessoaDaEquipe, type SetorQueResponde } from './whatsappParaAPessoa';
import { comQuemQuerFalar, quemFoiCitado, setorDoAssunto, type ComQuemQuerFalar } from './whatsappComQuem';
import { comQuemDoPedido, pedidoDePessoaOuSetor } from './whatsappPedidoDePessoa';
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';

/** por quanto tempo a pergunta (ou a passagem) vale: nesse tempo o robô não pergunta de novo */
export const PERGUNTA_VALE_MS = 24 * 3600000;
/** quem falou com alguém da equipe nestes dias já sabe com quem trata: sem pergunta (a equipe vê a mensagem) */
export const FALOU_COM_A_EQUIPE_MS = 7 * 24 * 3600000;
/** o cumprimento repetido logo depois da pergunta não a repete */
const REPETIR_DEPOIS_DE_MS = 2 * 60000;

export const PERGUNTA_A_QUEM_NAO_TEM_CADASTRO = 'Olá! Qual assunto você gostaria de tratar?';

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

export interface GuardadoSemCadastro { avisoEm?: number; semCadastro?: 'perguntou' | 'passou'; pessoa?: { uid: string; em: number } }

export interface PassoSemCadastro {
  /** o que o cliente recebe */
  responder: string;
  /** para quem a conversa vai (null = fica com quem já cuida dos sem cadastro) */
  alvo: ComQuemQuerFalar | null;
  /** o que guardar na conversa do número */
  guardar: { avisoEm: number; semCadastro: 'perguntou' | 'passou' };
}

// quem pediu uma pessoa lê o nome dela; o setor achado pelo assunto nunca aparece ("não fala setor")
export const avisei = (alvo: ComQuemQuerFalar | null): string =>
  alvo?.nome ? 'Certo! Já avisei *' + alvo.nome + '*, que te responde por aqui.' : 'Certo! Já avisei a equipe, que te responde por aqui.';

/** O que fazer com o texto de quem não tem cadastro; null = nada (o robô fica quieto e a equipe vê a mensagem). */
export function passoSemCadastro(guardada: GuardadoSemCadastro | null | undefined, texto: string, agora: number, equipe: readonly PessoaDaEquipe[]): PassoSemCadastro | null {
  const vale = !!guardada?.semCadastro && agora - Number(guardada.avisoEm || 0) < PERGUNTA_VALE_MS;
  const perguntar: PassoSemCadastro = { responder: PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, alvo: null, guardar: { avisoEm: agora, semCadastro: 'perguntou' } };
  // "menu" recomeça com o robô, como para quem tem cadastro
  if (pediuOMenu(texto)) return perguntar;
  if (vale && guardada?.semCadastro === 'passou') return null;
  const esperando = vale && guardada?.semCadastro === 'perguntou';
  // quem já chega dizendo com quem quer falar não precisa da pergunta; depois dela, basta o nome aparecer ("é com a Ana")
  const pedido = comQuemQuerFalar(texto, equipe) || comQuemDoPedido(pedidoDePessoaOuSetor(texto, equipe), equipe)
    || (esperando ? quemFoiCitado(texto, equipe) : null);
  // o assunto só escolhe o setor de quem não está com ninguém: quem falou com a equipe nestes dias segue com ela
  const comAEquipe = !esperando && !!guardada?.pessoa && agora - guardada.pessoa.em < FALOU_COM_A_EQUIPE_MS;
  const setor = pedido || comAEquipe ? null : setorDeQuemNaoTemCadastro(texto);
  const alvo: ComQuemQuerFalar | null = pedido || (setor ? { uids: [], setor, nome: '' } : null);
  if (!alvo && (comAEquipe || ehOkOuObrigado(texto))) return null;
  // o "oi" e o emoji depois da pergunta não são a resposta dela: continua valendo (o "oi" de minutos depois a repete)
  if (!alvo && esperando && ehSoCumprimento(texto)) return agora - Number(guardada?.avisoEm || 0) < REPETIR_DEPOIS_DE_MS ? null : perguntar;
  if (!alvo && esperando && !/[\p{L}\p{N}]/u.test(texto)) return null;
  if (alvo || esperando) return { responder: avisei(alvo), alvo, guardar: { avisoEm: agora, semCadastro: 'passou' } };
  return perguntar;
}

/** Quem recebe quando a conversa vai para um setor e o número não tem empresa: o setor inteiro. */
export const doSetorSemEmpresa = (equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde | null): string[] =>
  !setor ? [] : equipe.filter(p => p.ativo !== false && !!p.nome && p.departamento === setor).map(p => p.uid);
