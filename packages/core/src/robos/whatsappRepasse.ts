// O repassar do atendimento (23/12/2026, o Vitor): "ele só pode repassar para outro setor; só deixa repassar para o colega do mesmo setor
// antes de aceitar", "no repassar, deixa para todos também" e "fala que o Vitor está ocupado, ou algum feedback para o cliente ficar
// tranquilo". Só a lógica: a tela mostra só o que pode, e robo/whatsapp.js recusa o resto e avisa o cliente.
import type { SetorQueResponde } from './whatsappParaAPessoa';
import type { AtendimentoComProtocolo } from './whatsappProtocolo';
import { foraDoHorario } from './whatsappAtendimento';
import { dizer, vozDaSona, type Voz } from './whatsappJeitoDaSona';

/** Aceito, só para outro setor; antes do aceite, também para o colega (ou todos) do mesmo. */
export const podeRepassar = (a: Pick<AtendimentoComProtocolo, 'setor' | 'aceitoPor'>, setor: SetorQueResponde): boolean => a.setor !== setor || !a.aceitoPor;
export const NAO_PODE_REPASSAR = 'atendimento já aceito só passa para outro setor';
/** Quem cuida sozinho ('' = ninguém ou mais de uma pessoa): não recebe de novo o que está passando. */
export const quemCuidaSozinho = (a: Pick<AtendimentoComProtocolo, 'responsaveis' | 'aceitoPor'>): string => a.aceitoPor?.uid || (a.responsaveis.length === 1 ? a.responsaveis[0]! : '');

// sem "ele" nem "ela", sem setor; {de} é quem o cliente esperava, {para} quem vem
/** o colega do mesmo setor, antes do aceite: quem ia atender não pode agora */
export const FRASES_DO_REPASSE: readonly string[] = [
  '{de} não consegue te atender agora, mas não se preocupe, já chamei {para} para cuidar disso com você. 😊',
  'Só um instante, {de} está em outro atendimento, e já pedi para {para} vir te ajudar.',
  'Para você não ficar esperando, já chamei {para}, porque {de} não pode vir agora.',
  '{de} não pode vir agora, mas você não fica sem atendimento, {para} já vem falar com você.',
  'Fica com calma, {de} precisou resolver outra coisa, e {para} vem cuidar disso com você.',
  'Para você não ficar esperando, já chamei {para} para cuidar disso com você. 😊',
  'Não se preocupe, já chamei {para}, que vem te atender.',
];
/** outro assunto, outra pessoa: o pedido vai junto */
export const FRASES_DO_REPASSE_DE_ASSUNTO: readonly string[] = [
  '{de} passou o seu pedido para {para}, que cuida desse assunto, e já está tudo anotado.',
  '{de} me pediu para chamar {para}, que cuida dessa parte, e você não precisa repetir nada. 😊',
  'Para resolver isso direitinho, já chamei {para}, que vem falar com você, e não precisa repetir nada.',
  'Fica com calma, quem cuida dessa parte é {para}, já está tudo anotado, é só um instante.',
];
/** o escritório fechado: ninguém "já vem" */
export const FRASES_DO_REPASSE_DEPOIS: readonly string[] = [
  '{de} não vai conseguir te atender, mas não se preocupe, {para} fala com você assim que o escritório abrir.',
  'Fica com calma, já deixei o seu pedido com {para}, e a conversa continua assim que o escritório abrir. 😊',
  'Seu pedido agora está com {para}, já está tudo anotado, e a resposta vem assim que o escritório abrir.',
];
/** O que o cliente lê no repasse. `de` ou `para` vazios: sem o nome de quem saiu; "a equipe" (todos do setor). */
export function textoDoRepasse(d: { de?: string; para?: string; mudouDeSetor: boolean }, voz: Voz = vozDaSona(), agora = 0): string {
  const frases = agora && foraDoHorario(agora) ? FRASES_DO_REPASSE_DEPOIS : d.mudouDeSetor ? FRASES_DO_REPASSE_DE_ASSUNTO : FRASES_DO_REPASSE;
  return dizer(voz, frases.filter(f => d.de || !f.includes('{de}')), { de: '*' + d.de + '*', para: d.para ? '*' + d.para + '*' : d.mudouDeSetor ? 'outra pessoa da equipe' : 'a equipe' });
}
