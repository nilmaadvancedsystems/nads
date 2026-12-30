// O cliente esperando quem foi chamado (23/12/2026, o Vitor): "se demorar mais de 2 minutos, a Sona vai falar: hmmm, irei chamar o Vitor
// novamente"; "com 5 minutos, parece que o Vitor não está disponível agora, consegue aguardar mais 5 minutos?", com as duas respostas; e
// "se o Vitor estiver em outro atendimento, vai falar que está em fila", com a mesma pergunta aos 5 minutos. Vale até alguém aceitar, só
// dentro do expediente. Só a lógica: robo/whatsapp.js guarda a espera no arquivo local, olha o relógio e manda.
import { foraDoHorario } from './whatsappAtendimento';
import { ENCERRAR_ATENDIMENTO } from './whatsappEncerrar';
import type { EnqueteDoRobo } from './whatsappEnquete';
import { dizer, semAcento, vozDaSona, type Voz } from './whatsappJeitoDaSona';
import type { AtendimentoComProtocolo } from './whatsappProtocolo';

export const CHAMA_DE_NOVO_MS = 2 * 60000;
export const PERGUNTA_SE_ESPERA_MS = 5 * 60000;
/** depois disto a espera guardada não vale mais (o robô ficou fora, ou o cliente não respondeu à pergunta) */
export const ESPERA_VALE_MS = 2 * 3600000;

export interface EsperaDoAceite {
  numero: string; protocolo: string;
  /** quem o cliente espera, como ele ouviu ('' = a equipe) */
  nome: string;
  /** de quando contam os 2 e os 5 minutos */
  desde: number;
  chamou?: boolean; perguntou?: boolean;
  /** já ouviu que está na fila */
  fila?: boolean;
}

/** O que fazer agora: 'chamar' (2 min), 'perguntar' (5 min), 'parar' (fechou o escritório, ou venceu) ou nada. */
export function passoDaEspera(e: EsperaDoAceite, agora: number, tempos?: { chamarDeNovoMin: number; perguntarMin: number }): 'chamar' | 'perguntar' | 'parar' | null {
  // os tempos que o dono ajusta na tela (whatsappAjustes.ts); sem eles, os de sempre
  const chama = tempos ? tempos.chamarDeNovoMin * 60000 : CHAMA_DE_NOVO_MS, pergunta = tempos ? tempos.perguntarMin * 60000 : PERGUNTA_SE_ESPERA_MS;
  const ms = agora - e.desde;
  if (foraDoHorario(agora) || ms >= ESPERA_VALE_MS) return 'parar';
  if (e.perguntou) return null;
  return ms >= pergunta ? 'perguntar' : ms >= chama && !e.chamou ? 'chamar' : null;
}
/** Ainda é a mesma espera: o protocolo aberto, sem aceite, e ninguém da equipe escreveu desde então. */
export const esperaOAceite = (a: AtendimentoComProtocolo | null, e: EsperaDoAceite, mensagens: readonly { de: string; em: string }[]): boolean =>
  !!a && a.status === 'aberto' && !a.aceitoPor && a.protocolo === e.protocolo && !mensagens.some(m => m.de === 'equipe' && Date.parse(m.em) > e.desde);
/** Todos os que podem atender estão com outro cliente (aceito e ainda não encerrado)? */
export const todosOcupados = (uids: readonly string[], outros: readonly (AtendimentoComProtocolo | null)[]): boolean =>
  uids.length > 0 && uids.every(u => outros.some(a => a?.status === 'aberto' && a.aceitoPor?.uid === u));

// sem "ele" nem "ela": {nome} é a pessoa, ou "a equipe"
export const FRASES_DE_CHAMAR_DE_NOVO: readonly string[] = [
  'Hmmm, irei chamar {nome} novamente',
  'Hmmm, deixa eu chamar {nome} de novo, só um instante',
  'Só um minutinho, vou chamar {nome} outra vez',
  'Ainda não tive retorno, já estou chamando {nome} novamente',
  'Obrigada por esperar, estou chamando {nome} de novo',
  'Vou avisar {nome} mais uma vez, só um momento',
];
export const FRASES_DA_FILA: readonly string[] = [
  '{nome} está em outro atendimento agora, já deixei você na fila',
  'Só um pouquinho, {nome} está atendendo outra pessoa, você já está na fila 😊',
  'Você já está na fila, {nome} está terminando um atendimento',
  '{nome} está com outro cliente, guardei o seu lugar na fila',
  'Coloquei você na fila, {nome} está em outro atendimento',
];
export const PERGUNTAS_DA_ESPERA: readonly string[] = [
  'Parece que {nome} não está disponível agora, consegue aguardar mais 5 minutos?',
  'Ainda não consegui falar com {nome}, você consegue aguardar mais 5 minutos?',
  'Acho que {nome} se afastou por um instante, consegue aguardar mais 5 minutinhos?',
  '{nome} ainda não me respondeu, você pode aguardar mais 5 minutos?',
];
export const PERGUNTAS_DA_ESPERA_NA_FILA: readonly string[] = [
  '{nome} ainda está em outro atendimento, consegue aguardar mais 5 minutos?',
  'O atendimento antes do seu ainda não terminou, você consegue aguardar mais 5 minutos?',
  'Você continua na fila com {nome}, pode aguardar mais 5 minutinhos?',
];
/** "sim, eu aguardo" */
export const FRASES_DE_QUEM_AGUARDA: readonly string[] = [
  'Obrigada pela paciência, vou chamar {nome} de novo 😊',
  'Combinado, já estou chamando {nome} outra vez',
  'Que gentileza a sua, vou insistir com {nome}, só mais um pouquinho',
  'Tá bom, continuo chamando {nome} para você',
];
export const FRASES_DE_QUEM_AGUARDA_NA_FILA: readonly string[] = [
  'Obrigada pela paciência, o seu lugar na fila está guardado 😊',
  'Combinado, você continua na fila com {nome}',
  'Tá bom, assim que {nome} terminar, já fala com você',
];
/** "não posso, me encaminha": todos os que cuidam do assunto são chamados */
export const FRASES_DE_ENCAMINHAR: readonly string[] = [
  'Eu entendo, já encaminhei você para a equipe',
  'Claro, já chamei a equipe toda para você',
  'Sem problema, já pedi para a equipe vir falar com você 😊',
  'Pode deixar, já encaminhei você para a equipe',
];
/** não há mais ninguém para quem encaminhar */
export const FRASES_SEM_OUTRA_PESSOA: readonly string[] = [
  'Eu entendo, só {nome} cuida disso, já estou chamando de novo',
  'Eu entendo, quem cuida disso é {nome}, vou continuar chamando',
];
/** a equipe toda já foi chamada, e ele não pode esperar */
export const FRASES_DE_QUEM_NAO_ESPERA_A_EQUIPE: readonly string[] = [
  'Tudo bem, seu pedido está guardado com a equipe',
  'Eu entendo, a equipe te procura assim que puder 😊',
];
/** quem o cliente espera, pelo cadastro da equipe (nunca pelo nome); sem o cadastro preenchido, o próprio nome */
export type SexoDeQuemAtende = 'masculino' | 'feminino';
/** o pronome certo (23/12/2026, o Vitor: "você colocou ele(a), faz isso não, coloca o pronome corretamente") */
export const euAguardo = (nome: string, sexo?: SexoDeQuemAtende | null): string =>
  'Sim, eu aguardo, seria só com ' + (sexo === 'feminino' ? 'ela' : sexo === 'masculino' ? 'ele' : nome);
export const ME_ENCAMINHA = 'Não posso, me encaminha por favor';
/** esperando a equipe toda, não há "só com ele" nem para quem encaminhar */
export const AGUARDO_A_EQUIPE = 'Sim, eu aguardo';
export const NAO_POSSO_AGORA = 'Não posso agora';

const comMaiuscula = (t: string): string => t.replace(/^(\*?)(\p{Ll})/u, (_, a: string, l: string) => a + l.toUpperCase());
/** a frase com o nome em negrito (sem nome, "a equipe") */
export const fraseDaEspera = (frases: readonly string[], nome: string, voz: Voz = vozDaSona()): string => comMaiuscula(dizer(voz, frases, { nome: nome ? '*' + nome + '*' : 'a equipe' }));
export function enqueteDaEspera(e: Pick<EsperaDoAceite, 'nome'>, naFila: boolean, voz: Voz = vozDaSona(), sexo?: SexoDeQuemAtende | null, minutos = 5): EnqueteDoRobo {
  const pergunta = comMaiuscula(dizer(voz, naFila ? PERGUNTAS_DA_ESPERA_NA_FILA : PERGUNTAS_DA_ESPERA, { nome: e.nome || 'a equipe' })).replace('5 minutos', minutos + ' minutos');
  return { tipo: 'espera', pergunta, opcoes: [...(e.nome ? [euAguardo(e.nome, sexo), ME_ENCAMINHA] : [AGUARDO_A_EQUIPE, NAO_POSSO_AGORA]), ENCERRAR_ATENDIMENTO].map(rotulo => ({ rotulo, digita: rotulo })) };
}

const NAO_ESPERA = /\b(nao (posso|consigo|da|quero|vou|tenho)|encaminh\w*|outra pessoa|outro atendente|qualquer (um|uma|pessoa)|pressa|urgente|urgencia)\b/;
const ESPERA_SIM = /\b(aguardo|espero|aguardar|esperar|so com el[ea]|so (quero|falo) com)\b/;
const SO_SIM = /^((sim|s|ss|ok|okay|ta|tudo|bem|bom|claro|posso|pode|ser|consigo|beleza|blz|certo|combinado|sem problema|obrigad[oa]|por favor) ?)+$/;
/** A resposta à pergunta, tocada ou escrita; null = falou de outra coisa. */
export function respostaDaEspera(texto: string): 'aguarda' | 'encaminha' | null {
  const t = semAcento(texto).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!t || t.split(' ').length > 15) return null;
  // o número da opção no lugar do toque (29/12/2026)
  if (t === '1' || t === '2') return t === '1' ? 'aguarda' : 'encaminha';
  if (NAO_ESPERA.test(t)) return 'encaminha';
  if (ESPERA_SIM.test(t) || SO_SIM.test(t)) return 'aguarda';
  return /^(nao|n|nn)( obrigad[oa])?$/.test(t) ? 'encaminha' : null;
}

/** O "Agora não" do cartão esconde o pedido por 15 min; se a Sona chamou de novo depois dele, o cartão volta. */
export const ADIA_O_PEDIDO_MS = 15 * 60000;
export function pedidoAdiado(a: Pick<AtendimentoComProtocolo, 'passos'> | null | undefined, ate: number, agora: number): boolean {
  if (!(ate > agora)) return false;
  const ultimo = a?.passos[a.passos.length - 1];
  return !(ultimo?.tipo === 'chamado' && Date.parse(ultimo.em) > ate - ADIA_O_PEDIDO_MS);
}
