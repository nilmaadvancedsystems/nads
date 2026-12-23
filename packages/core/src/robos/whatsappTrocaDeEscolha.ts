// O cliente que fica mudando o voto nas enquetes (23/12/2026, o Vitor: "o cliente não pode ficar alterando a enquete e ficar
// disparando... ele altera uma vez só, depois, se alterar novamente, você vai falar para aguardar o atendimento"). Com o pedido já com
// alguém, a primeira troca de pessoa vira uma pergunta ("o que você gostaria de falar com Fernando?"): respondeu, o protocolo de antes
// se encerra e abre outro; daí em diante, só o pedido para aguardar. Assim nunca há mais de 2 protocolos sem resolver. Antes de alguém ser
// chamado, cada enquete também muda uma vez; depois ela segue com a escolha feita e convida a escrever. Só a lógica e as frases.
import { dizer, semAcento, vozDaSona, type Voz } from './whatsappJeitoDaSona';

/** quantas vezes ele muda a escolha */
export const TROCAS_PERMITIDAS = 1;
/** protocolos sem resolver ao mesmo tempo ("não pode iniciar mais que 2 protocolos sem resolver") */
export const MAX_PROTOCOLOS_SEM_RESOLVER = 2;
/** o pedido para aguardar não se repete a cada toque: um a cada 5 minutos */
export const AVISA_DE_NOVO_MS = 5 * 60000;
/** por quanto tempo a pergunta "o que você gostaria de falar com ele" espera a resposta */
export const QUER_TROCAR_VALE_MS = 30 * 60000;

/** o que o robô guarda na conversa do número (some quando aceitam ou encerram) */
export interface Trocas {
  /** as trocas depois de alguém ser chamado */
  mudou?: number;
  /** as trocas em cada enquete antes disso */
  mexeu?: Partial<Record<'assunto' | 'documento' | 'finalidade' | 'errado', number>>;
  /** quando ela pediu para aguardar pela última vez */
  avisouEm?: number;
  /** ele quer trocar para esta pessoa, e ela perguntou o assunto */
  querTrocar?: { nome: string; em: number };
  /** quem foi chamado em cada protocolo aberto por ele, e quantos já são */
  chamei?: { protocolo: string; nome: string; abertos: number };
}
/** os campos a esquecer quando a equipe aceita ou encerra */
export const CAMPOS_DAS_TROCAS = ['mudou', 'mexeu', 'avisouEm', 'querTrocar', 'chamei'] as const;
export const avisouHaPouco = (t: Trocas, agora: number): boolean => agora - Number(t.avisouEm || 0) < AVISA_DE_NOVO_MS;

/** a primeira troca: a pergunta, no lugar de trocar na hora */
export const PERGUNTAS_DA_TROCA: readonly string[] = [
  'O que você gostaria de falar com {nome}?',
  'Claro, e o que você precisa com {nome}?',
  'Me conta, qual seria o assunto com {nome}?',
  'Posso chamar {nome} sim, o que você gostaria de tratar?',
  'Tudo bem, me diz o que você quer ver com {nome}?',
];
/** respondeu: encerra um e abre o outro */
export const FRASES_DA_TROCA_DE_PROTOCOLO: readonly string[] = [
  'Tudo bem, vou encerrar o atendimento {velho} e abrir outro com {nome}',
  'Entendi, encerro o atendimento {velho} e já chamo {nome} em um novo',
  'Pode deixar, fecho o atendimento {velho} e abro um novo com {nome} 😊',
  'Combinado, o atendimento {velho} se encerra aqui e {nome} te atende em outro',
];
/** mudou de novo: é só aguardar */
export const FRASES_DE_AGUARDAR: readonly string[] = [
  'Já chamei {nome}, é só aguardar o atendimento 😊',
  'Seu pedido já está com {nome}, aguarda só um pouquinho',
  'O seu pedido já chegou para {nome}, agora é só aguardar',
  'Para não perder a sua vez, vamos aguardar {nome} 😊',
  'Agora é só aguardar, já pedi para {nome} vir te atender',
];
/** desistiu da troca: continua com quem estava */
export const FRASES_DE_CONTINUAR: readonly string[] = [
  'Tudo bem, você continua com {nome}, é só aguardar 😊',
  'Combinado, continuo chamando {nome} para você',
  'Sem problema, seguimos com {nome}, aguarda só um pouquinho',
];
/** antes de chamar alguém, a segunda troca na mesma enquete */
export const FRASES_DE_SEGUIR: readonly string[] = [
  'Vamos seguir com o que você já escolheu, se for outra coisa me escreve aqui 😊',
  'Já anotei a sua escolha, se quiser mudar é só me escrever',
  'Fico com a sua última escolha, se não for isso me conta por escrito',
];
/** o "selecionei errado" pela terceira vez: a enquete não está ajudando */
export const FRASES_DE_ESCREVER: readonly string[] = [
  'Me escreve aqui o que você precisa, que eu te ajudo 😊',
  'Vamos do jeito mais fácil, me conta com as suas palavras o que você precisa',
  'Pode me escrever o que você precisa, que eu resolvo com você 😊',
];
const comMaiuscula = (t: string): string => t.replace(/^(\*?)(\p{Ll})/u, (_, a: string, l: string) => a + l.toUpperCase());
/** `nome` vazio = a equipe toda foi chamada */
export const fraseDaTroca = (frases: readonly string[], nome: string, voz: Voz = vozDaSona(), velho = ''): string =>
  comMaiuscula(dizer(voz, frases, { nome: nome ? '*' + nome + '*' : 'a equipe', velho: '*' + velho + '*' }));

const DESISTIU = /^((nao|nada|opa|ops|oi|ah|desculpa?|perdao|obrigad[oa]|por favor) )*(nao|nada( nao)?|deixa( (pra la|assim|quieto|com (el[ea]|\w+)))?|esquece|errei|cliquei errado|selecionei errado|foi (engano|sem querer)|pode (ser|deixar)( com)? (el[ea] mesm[oa]|o mesmo|a mesma)|continua( com \w+)?|prefiro (continuar|esperar)( com \w+)?|(vou|eu) (aguardar|aguardo|esperar|espero)|quero continuar( com \w+)?)( (desculpa?|obrigad[oa]|por favor|mesmo|entao))*$/;
/** à pergunta da troca, ele respondeu que não quer mais trocar? */
export const desistiuDaTroca = (texto: string): boolean => DESISTIU.test(semAcento(texto).replace(/[^a-z0-9]+/g, ' ').trim());
