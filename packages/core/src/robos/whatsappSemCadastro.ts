// O número que não está no cadastro (22/12/2026). O caso real: um celular sem empresa escreveu "Tinha me pedido alguns
// extratos" e a IA respondeu com os documentos que faltavam de uma empresa. O dono: "a pessoa não tá registrada, não era nem pra
// falar que tem extratos faltando" e "deixa algo do tipo 'com quem você trata esse assunto'". Então, a quem não tem cadastro o
// robô nunca fala de documento nenhum: pergunta uma vez com quem a pessoa trata e passa a conversa para quem ela disser (o nome
// ou o setor); sem nome que ele conheça, fica com quem já cuida dos sem cadastro. Depois disso, silêncio por PERGUNTA_VALE_MS.
// Muda a regra de 30/11/2026 ("o robô só responde números de empresas clientes"): agora sai esta pergunta, e só ela.
// Só a lógica: robo/whatsapp.js manda e grava.
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import { NOME_DO_SETOR } from './whatsappProtocolo';
import { comQuemQuerFalar, quemFoiCitado, type ComQuemQuerFalar } from './whatsappComQuem';
import { comQuemDoPedido, pedidoDePessoaOuSetor } from './whatsappPedidoDePessoa';
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';

/** por quanto tempo a pergunta (ou a passagem) vale: nesse tempo o robô não pergunta de novo */
export const PERGUNTA_VALE_MS = 24 * 3600000;

export const PERGUNTA_A_QUEM_NAO_TEM_CADASTRO =
  'Olá! Este número ainda não está no nosso cadastro.\n\nCom quem do escritório você trata esse assunto? Pode dizer o nome da pessoa ou o setor (Fiscal, Contábil ou DP).';

/** quem falou com alguém da equipe nestes dias já sabe com quem trata: sem pergunta (a equipe vê a mensagem) */
export const FALOU_COM_A_EQUIPE_MS = 7 * 24 * 3600000;

export interface GuardadoSemCadastro { avisoEm?: number; semCadastro?: 'perguntou' | 'passou'; pessoa?: { uid: string; em: number } }

export interface PassoSemCadastro {
  /** o que o cliente recebe */
  responder: string;
  /** para quem a conversa vai (null = fica com quem já cuida dos sem cadastro) */
  alvo: ComQuemQuerFalar | null;
  /** o que guardar na conversa do número */
  guardar: { avisoEm: number; semCadastro: 'perguntou' | 'passou' };
}

const avisei = (alvo: ComQuemQuerFalar | null): string =>
  !alvo ? 'Certo! Avisei a equipe, que te responde por aqui.'
    : alvo.nome ? 'Certo! Já avisei *' + alvo.nome + '*, que te responde por aqui.'
      : 'Certo! Já avisei o *' + NOME_DO_SETOR[alvo.setor as SetorQueResponde] + '*, alguém de lá te responde por aqui.';

/** O que fazer com o texto de quem não tem cadastro; null = nada (o robô fica quieto e a equipe vê a mensagem). */
export function passoSemCadastro(guardada: GuardadoSemCadastro | null | undefined, texto: string, agora: number, equipe: readonly PessoaDaEquipe[]): PassoSemCadastro | null {
  const vale = !!guardada?.semCadastro && agora - Number(guardada.avisoEm || 0) < PERGUNTA_VALE_MS;
  if (vale && guardada?.semCadastro === 'passou') return null;
  const esperando = vale && guardada?.semCadastro === 'perguntou';
  // quem já chega dizendo com quem quer falar não precisa da pergunta
  const pedido = comQuemQuerFalar(texto, equipe) || comQuemDoPedido(pedidoDePessoaOuSetor(texto, equipe), equipe);
  // depois da pergunta, basta o nome ou o setor aparecer na resposta ("é com a Ana do fiscal")
  const alvo = pedido || (esperando ? quemFoiCitado(texto, equipe) : null);
  // o "oi", o "ok" e o emoji não são a resposta: a pergunta continua valendo (a equipe já vê a conversa)
  if (!alvo && esperando && (ehOkOuObrigado(texto) || ehSoCumprimento(texto) || !/[\p{L}\p{N}]/u.test(texto))) return null;
  if (alvo || esperando) return { responder: avisei(alvo), alvo, guardar: { avisoEm: agora, semCadastro: 'passou' } };
  if (ehOkOuObrigado(texto) || (guardada?.pessoa && agora - guardada.pessoa.em < FALOU_COM_A_EQUIPE_MS)) return null;
  return { responder: PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, alvo: null, guardar: { avisoEm: agora, semCadastro: 'perguntou' } };
}

/** Quem recebe quando o cliente disse só o setor e o número não tem empresa: o setor inteiro. */
export const doSetorSemEmpresa = (equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde | null): string[] =>
  !setor ? [] : equipe.filter(p => p.ativo !== false && !!p.nome && p.departamento === setor).map(p => p.uid);
