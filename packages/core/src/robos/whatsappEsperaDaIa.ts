// A espera e a IA (22/12/2026, o dono: "como vamos gerenciar essa notify com a IA atendendo?"): a conversa que esperava alguém e
// a IA resolveu deixa de esperar (o robô tira a espera), e o aviso da tela dá um tempo para a IA responder antes de aparecer.
// Na dúvida, a conversa continua esperando: pior que um aviso a mais é um cliente esquecido. Só a lógica: robo/whatsapp.js grava.
import { ehOkOuObrigado, type ConversaNaTela, type MensagemDaConversa } from './whatsappAtendimento';
import { FICA_COM_A_PESSOA_MS, pediuOMenu } from './whatsappParaAPessoa';

type Fala = Pick<MensagemDaConversa, 'de' | 'texto' | 'em' | 'midia' | 'apagada'>;
const ms = (m: { em: string }) => Date.parse(m.em) || 0;
const semRotulo = (t: string) => t.replace(/^\(áudio, transcrito\) /, '').trim();
/** o que não pede resposta: o ponto, o emoji, o "ok", o "menu" */
const semPedido = (m: Fala) => !!m.apagada || (!m.midia && (!/[\p{L}\p{N}]/u.test(m.texto) || ehOkOuObrigado(m.texto) || pediuOMenu(m.texto)));
/** as que o cliente mandou em seguida o robô junta numa só */
const JUNTAS_MS = 60000;
/** a fala do robô que vem depois disso não é resposta àquela mensagem (é um aviso do dia, um envio) */
const RESPONDE_ATE_MS = 10 * 60000;

/**
 * A IA respondeu a `respondido`: não sobrou nada do cliente sem resposta desde a última vez que a equipe falou? A mensagem que
 * ficou para a pessoa (nas 4 h dela, o áudio que não deu para ouvir, o arquivo) continua esperando, mesmo que a IA tenha
 * resolvido outra coisa depois.
 */
export function aIaResolveuTudo(mensagens: readonly Fala[], respondido: string): boolean {
  const l = mensagens.slice(mensagens.map(m => m.de).lastIndexOf('equipe') + 1);
  const foi = (m: Fala) => !m.midia && respondido.includes(semRotulo(m.texto));
  if (!l.some(m => m.de === 'cliente' && foi(m))) return false;
  return l.every((m, i) => {
    if (m.de !== 'cliente' || semPedido(m) || foi(m)) return true;
    if (m.midia) return false;
    // a última da vez do cliente, a que o robô respondeu: se foi o "menu", ele só mostrou o menu, e o de antes ficou no ar
    const fala = l.findIndex((x, j) => j > i && x.de !== 'cliente'), ultima = l[fala - 1];
    return fala > 0 && !pediuOMenu(ultima.texto) && ms(ultima) - ms(m) <= JUNTAS_MS && ms(l[fala]) - ms(ultima) <= RESPONDE_ATE_MS;
  });
}

/**
 * A IA já respondeu a última mensagem do cliente (22/12/2026): passar a mesma pergunta de novo faria o cliente receber duas
 * respostas. A mensagem nova do cliente volta a valer. O menu e o "não entendi" não contam: só o que a IA escreveu.
 */
export function aIaJaRespondeu(mensagens: readonly Pick<MensagemDaConversa, 'de' | 'ia'>[]): boolean {
  const doCliente = mensagens.map(m => m.de).lastIndexOf('cliente');
  return doCliente >= 0 && mensagens.slice(doCliente + 1).some(m => m.de === 'robo' && !!m.ia);
}

/** quanto o aviso espera a IA (ela costuma levar uns 20 s) */
export const ESPERA_A_IA_MS = 40000;

/** Até quando o aviso desta conversa espera a IA, em ms (0 = é com a equipe: avisa já). */
export function esperaAIaAte(c: Pick<ConversaNaTela, 'mensagens' | 'grupo' | 'codigo' | 'frequente' | 'atendimento'>): number {
  if (c.grupo || !c.codigo || c.frequente || c.atendimento?.status === 'aberto') return 0;
  const equipe = c.mensagens.map(m => m.de).lastIndexOf('equipe'), depois = c.mensagens.slice(equipe + 1);
  const ultima = [...depois].reverse().find(m => m.de === 'cliente');
  if (!ultima || ultima.midia) return 0;
  // nas 4 h de quem respondeu, o robô fica quieto; ele volta com o "menu"
  const daPessoa = equipe >= 0 && ms(ultima) - ms(c.mensagens[equipe]) < FICA_COM_A_PESSOA_MS && !depois.some(m => m.de === 'cliente' && pediuOMenu(m.texto));
  return daPessoa ? 0 : ms(ultima) + ESPERA_A_IA_MS;
}
