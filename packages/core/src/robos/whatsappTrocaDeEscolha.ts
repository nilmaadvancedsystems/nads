// O anti-spam das enquetes (23/12/2026, o Vitor: "muito perigoso o cliente clicar em várias coisas"). Antes do protocolo, em cada enquete:
// a 1ª escolha e uma troca seguem; a 3ª volta para a 2ª; no toque seguinte a Sona avisa que mais um bloqueia; no outro, 30 minutos sem
// resposta dela, com a equipe toda do assunto chamada. Com o protocolo gerado, nenhuma enquete muda mais: aguardar o encerramento dele, o
// aviso e o bloqueio. Só a lógica e as frases.
import { dizer, noMeioDaFrase, vozDaSona, type Voz } from './whatsappJeitoDaSona';

/** quantas vezes ele muda a escolha */
export const TROCAS_PERMITIDAS = 1;
/** os toques que ele dá enquanto a Sona ainda escreve o aviso não são insistência */
export const GRACA_DO_AVISO_MS = 10000;
/** os toques e os avisos valem por este tempo; depois a contagem recomeça */
export const TOQUES_VALEM_MS = 30 * 60000;
/** por quanto tempo a Sona para de responder */
export const BLOQUEIO_MS = 30 * 60000;

/** o que o robô guarda na conversa do número (some quando aceitam ou encerram) */
export interface Trocas {
  /** as trocas em cada enquete antes de alguém ser chamado */
  mexeu?: Partial<Record<'assunto' | 'documento' | 'finalidade' | 'ajuda' | 'imposto' | 'duvida' | 'empresa' | 'porte' | 'contador' | 'tema' | 'reforma' | 'errado', number>>;
  /** quando ela avisou pela última vez */
  avisouEm?: number;
  /** 1 = pediu para seguir com a escolha; 2 = avisou do bloqueio; 3 = bloqueou */
  avisos?: number;
  /** até quando ela não responde */
  bloqueadoAte?: number;
  /** o protocolo aberto por ele, e quem foi chamado */
  chamei?: { protocolo: string; nome: string };
}
/** os campos a esquecer quando a equipe aceita ou encerra */
export const CAMPOS_DAS_TROCAS = ['mexeu', 'avisouEm', 'avisos', 'bloqueadoAte', 'chamei'] as const;
/** Tocou além do limite: 'avisa', depois 'alerta' (mais um bloqueia), depois 'bloqueia'. 'cala' = ela acabou de falar, ou já bloqueou. */
export function quandoInsiste(t: Pick<Trocas, 'avisouEm' | 'avisos'>, agora: number): 'avisa' | 'alerta' | 'bloqueia' | 'cala' {
  const faz = agora - Number(t.avisouEm || 0);
  if (faz >= TOQUES_VALEM_MS) return 'avisa';
  if (faz < GRACA_DO_AVISO_MS) return 'cala';
  return (['avisa', 'alerta', 'bloqueia'] as const)[t.avisos || 0] ?? 'cala';
}

/** Os toques na mesma enquete, para as que não passam pela conversa de quem não tem cadastro (o menu, a nota, a espera). */
export interface Toques { vezes: number; em: number; ultima: string }
/** `trocas`: quantas ainda se aceitam (0 = só a primeira escolha; -1 = nenhuma, o protocolo já foi gerado). "Encerrar" passa sempre. */
export function contarToque(antes: Toques | null | undefined, rotulo: string, agora: number, trocas = TROCAS_PERMITIDAS): { passa: boolean; toques: Toques } {
  const t = antes && agora - antes.em < TOQUES_VALEM_MS ? antes : { vezes: 0, em: agora, ultima: '' };
  if (/^0️?⃣/u.test(rotulo)) return { passa: true, toques: t };
  const passa = t.vezes <= trocas;
  return { passa, toques: { vezes: t.vezes + 1, em: agora, ultima: passa ? rotulo : t.ultima } };
}
/** "5️⃣ Falar sobre balancete (balanço, extratos, contabilidade)" → "balancete" */
export const assuntoDoRotulo = (rotulo: string): string => {
  return noMeioDaFrase(rotulo.replace(/^\d️?⃣\s*/u, '').replace(/\s*\(.*\)\s*$/, '').replace(/^falar sobre\s+/i, '').trim());
};

/** mudou de novo: é só aguardar */
export const FRASES_DE_AGUARDAR: readonly string[] = [
  'Já chamei {nome}, é só aguardar o atendimento 😊',
  'Seu pedido já está com {nome}, aguarda só um pouquinho',
  'O seu pedido já chegou para {nome}, agora é só aguardar',
  'Para não perder a sua vez, vamos aguardar {nome} 😊',
  'Agora é só aguardar, já pedi para {nome} vir te atender',
];
/** o protocolo já foi gerado: nenhuma enquete muda mais */
export const FRASES_DO_PROTOCOLO: readonly string[] = [
  'Já abri o protocolo {protocolo} para você, para mudar de opção é preciso aguardar o encerramento dele',
  'O seu pedido já está no protocolo {protocolo}, vamos aguardar o encerramento dele para falar de outra coisa 😊',
  'Agora não dá mais para mudar de opção, é só aguardar o encerramento do protocolo {protocolo} 😊',
  'Por segurança, as opções não mudam mais, vamos aguardar o encerramento do protocolo {protocolo}',
];
/** o toque seguinte ao aviso: mais um e bloqueia */
export const FRASES_DE_ALERTA: readonly string[] = [
  'Infelizmente, se você mudar de opção mais uma vez, o sistema vai bloquear o atendimento por 30 minutos',
  'Preciso te avisar, com mais um clique o sistema bloqueia o atendimento por 30 minutos, infelizmente é automático 😢',
  'Só mais um clique e o sistema vai bloquear o atendimento por 30 minutos, infelizmente eu não consigo evitar',
];
/** clicou de novo: bloqueou, e a equipe toda do assunto é chamada */
export const FRASES_DO_BLOQUEIO: readonly string[] = [
  'O sistema bloqueou o atendimento por 30 minutos, mas o seu pedido já está com a equipe',
  'Infelizmente o sistema bloqueou o atendimento por 30 minutos, a equipe já recebeu o seu pedido',
];
export const FRASES_DE_CALMA: readonly string[] = [
  'Respira com calma, toma uma água com açúcar, e quando estiver melhor manda uma mensagem pra gente, que vamos te atender com todo prazer 😊',
  'Toma uma água com açúcar, descansa um pouquinho, e quando estiver com mais calma me chama aqui, que vamos te atender com todo prazer 😊',
];
/** voltou depois dos 30 minutos, com o protocolo ainda aberto */
export const FRASES_DE_VOLTA: readonly string[] = [
  'Que bom que você voltou 😊 O seu protocolo {protocolo} continua aberto, e já chamei a equipe de novo',
  'Oi de novo 😊 Já chamei a equipe outra vez, o seu protocolo {protocolo} continua aberto',
];
/** a terceira escolha na mesma enquete (a frase do Vitor): volta para a segunda, com a pergunta que estava no ar */
export const FRASES_DA_PRESSA: readonly string[] = [
  'Eu entendo que você está com pressa, mas você já selecionou 3 vezes as opções, {volta}',
  'Entendo a sua pressa, só que você já escolheu 3 vezes, {volta} 😊',
  'Sei que você quer resolver logo, mas já foram 3 escolhas na mesma pergunta, {volta}',
];
/** a nota tocada pela terceira vez */
export const FRASES_DA_NOTA_ANOTADA: readonly string[] = ['A sua nota já está anotada, obrigada 😊', 'Já anotei a sua nota, muito obrigada 😊'];
/** "vamos voltar a falar de balanço e balancete"; sem o assunto, de onde pararam */
export const voltaPara = (isso: string): string => (isso ? 'vamos voltar a falar de ' + isso : 'vamos continuar de onde paramos');
/** o "selecionei errado" pela terceira vez: a enquete não está ajudando */
export const FRASES_DE_ESCREVER: readonly string[] = [
  'Me escreve aqui o que você precisa, que eu te ajudo 😊',
  'Vamos do jeito mais fácil, me conta com as suas palavras o que você precisa',
  'Pode me escrever o que você precisa, que eu resolvo com você 😊',
];
const comMaiuscula = (t: string): string => t.replace(/^(\*?)(\p{Ll})/u, (_, a: string, l: string) => a + l.toUpperCase());
/** `nome` vazio = a equipe toda foi chamada */
export const fraseDaTroca = (frases: readonly string[], nome: string, voz: Voz = vozDaSona()): string =>
  comMaiuscula(dizer(voz, frases, { nome: nome ? '*' + nome + '*' : 'a equipe' }));
/** a frase com o número do protocolo; sem número (o assunto que ninguém conhece), é só aguardar a equipe */
export const fraseDoProtocolo = (frases: readonly string[], protocolo: string, voz: Voz = vozDaSona()): string =>
  protocolo ? dizer(voz, frases, { protocolo: '*' + protocolo + '*' }) : fraseDaTroca(FRASES_DE_AGUARDAR, '', voz);
