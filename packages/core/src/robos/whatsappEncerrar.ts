// O cliente encerra o próprio atendimento (29/12/2026, o Vitor: "eu nao vi a opcao de encerrar o atendimento aqui, precisava"): a
// opção no menu dos assuntos e na pergunta dos 5 minutos, e o pedido escrito em qualquer ponto da conversa. Com protocolo aberto e
// sem ninguém ter aceitado, ele se encerra na hora; o "já resolvi" e o "deixa pra lá" são confirmados por escrito antes. Depois do
// aceite a conversa é da pessoa. Só a lógica: robo/whatsapp.js encerra, avisa a equipe e responde.

import { papoDoCliente } from './whatsappPapo';

/** a opção das enquetes */
export const ENCERRAR_ATENDIMENTO = 'Encerrar atendimento';
/** por quanto tempo a resposta à pergunta "posso encerrar?" vale */
export const CONFIRMA_O_ENCERRAMENTO_MS = 10 * 60000;

const simples = (t: string): string => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b20\d\d-?\d{3,}\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
// o cumprimento, o "por favor" e o "obrigado" em volta não mudam o pedido
const NA_FRENTE = /^((oi+|ola|opa|bom dia|boa tarde|boa noite|entao|ah|ok|ta|certo|sona|moca|por favor|pfv|pf|obrigad[oa]|obg) )+/;
const NO_FIM = /( (por favor|pfv|pf|por gentileza|obrigad[oa]|obg|valeu|vlw|sona|moca|ai|entao|mesmo|agora|ja|viu|ta|ok))+$/;
const semAsBordas = (t: string): string => simples(t).replace(NA_FRENTE, '').replace(NO_FIM, '').trim();

const QUERO = '(?:(?:eu )?(?:ja )?(?:quero|queria|gostaria de|vou|preciso|pode|podem|podemos|pode ja|favor|quero so|so quero) )?(?:ja )?';
const O_QUE = '(?: (?:o |a |este |esse |esta |essa |meu |minha |nosso |nossa )?(?:atendimento|conversa|chamado|protocolo|solicitacao|pedido|chat))';
// "fechar" só com o objeto: "pode fechar" responde a "quer fechar a empresa?"
// "fechar" só com o objeto: "pode fechar" responde a "quer fechar a empresa?"
const PEDE = new RegExp('^' + QUERO + '(?:(?:encerr(?:ar|a|e|o)|finaliz(?:ar|a|e|o)|cancel(?:ar|a|e|o))(?:' + O_QUE + '| tudo| isso)?|fech(?:ar|a|e|o)' + O_QUE + '|desisto|desisti|desistir(?:' + O_QUE + ')?|sair(?: d[oa] (?:atendimento|conversa|chat))?)$');
// quem não quer mais receber mensagem (as personas: abria protocolo e seguia chamando)
const PARA_DE_MANDAR = /\b(para(r|m)?|pare(m)?) (de )?(me )?(mandar|enviar) (mensagem|mensagens|msg|coisa|nada)\b|\bnao (me )?(mande|manda|mandem|envie|enviem) (mais )?(mensagem|mensagens|msg|nada)\b|\bme (tira|tire|tirem|remove|remova|removam) (da|dessa) lista\b/;
const DESISTO = '(?:nao precis[ao](?: mais)?|nao quero (?:mais(?: nada)?|nada)|nao tenho (?:mais )?interesse|deixa(?: (?:pra|para) la| quieto| assim)|esquece(?: isso)?|'
  + 'ja (?:resolvi|consegui|achei|encontrei|deu certo)(?: aqui)?|(?:foi (?:so )?|era )?engano|(?:errei|mandei errado) o numero|(?:numero )?errad[oa] (?:o )?numero|numero errado|'
  + '(?:deixa )?(?:depois|amanha|outra hora) eu (?:falo|vejo|chamo|volto|ligo|mando)(?: com voces| aqui)?|(?:eu )?vou pensar(?: (?:e te falo|melhor|um pouco))?|era so isso|entao deixa|era pr[ao] (?:o |a )?(?:meu|minha) (?:namorad[oa]|marido|esposa|mae|pai|amig[oa]|filh[oa])(?: foi mal)?)';
const DESISTE = new RegExp('^(?:(?:nao|nada|pode|ah|opa|entao|desculp[ae]|ja paguei) )*' + DESISTO + '(?: (?:obrigad[oa]|obg|valeu|desculp[ae]|tchau|pode cancelar|ja (?:resolvi|consegui|achei|encontrei)|nao precis[ao](?: mais)?|aqui|mesmo|nao|numero errado|foi (?:so )?engano))*$');

/** Pediu para ela parar de mandar mensagem? */
export const pedeParaParar = (texto: string): boolean => PARA_DE_MANDAR.test(simples(texto)) && simples(texto).split(' ').length <= 14;
/** 'encerra' = pediu para encerrar; 'confirma' = desistiu do pedido, ela pergunta antes; null = falou de outra coisa. */
export function pedeParaEncerrar(texto: string): 'encerra' | 'confirma' | null {
  if (pedeParaParar(texto)) return 'encerra';
  const t = semAsBordas(texto);
  if (!t || t.split(' ').length > 9) return null;
  if (PEDE.test(t)) return 'encerra';
  return DESISTE.test(t) || DESISTE.test(simples(texto)) ? 'confirma' : null;
}
/** Só se despediu ("tchau", "até mais, obrigado"). */
export const soSeDespede = (texto: string): boolean => /\b(tchau|tchauzinho|ate mais|ate logo)\b/.test(simples(texto))
  && /^((tchau|tchauzinho|ate|mais|logo|valeu|vlw|falou|flw|obrigad[oa]|obg|boa|bom|dia|tarde|noite|entao|ok) ?)+$/.test(simples(texto));
/** Só agradeceu ("muito obrigada pela ajuda"), sem pergunta nem pedido junto. */
export const soAgradeceu = (texto: string): boolean => !texto.includes('?')
  && /^((muito|mto|ok|ta|blz|beleza|certo|show|perfeito|otimo) )*(obrigad[oa]|obg|brigad[oa]|grat[oa]|valeu|vlw|agradec\w+|gratidao|deus (te |lhe )?abencoe|amem)( (muito|demais|mesmo|viu|pela|pelo|por|sua|seu|a|o|de|ajuda|atencao|atendimento|retorno|tudo|voces|vcs|voce|vc|sona|ai|tambem|bom|boa|dia|tarde|noite|querida|moca))*$/.test(simples(texto));
/** A resposta escrita a "posso encerrar?"; null = falou de outra coisa. */
export function respostaDoEncerramento(texto: string): 'sim' | 'nao' | null {
  const t = semAsBordas(texto) || simples(texto);
  if (/^(sim|s|ss|isso|pode|pode sim|sim pode|pode ser|claro|quero|quero sim|com certeza|confirmo|uhum|aham)( (encerrar|fechar))?$/.test(t)) return 'sim';
  return /^(nao|n|nn|ainda nao|nao quero|nao precisa encerrar|nao pode|nao encerra|deixa aberto|pode deixar aberto|continua)( (obrigad[oa]|ainda))?$/.test(t) ? 'nao' : null;
}

// no jeito dela: sem ponto no final, sem dois-pontos; {protocolo} e {nome} vêm em negrito
export const PERGUNTAS_SE_ENCERRA: readonly string[] = [
  'Quer que eu encerre o atendimento {protocolo}? Me responde sim ou não',
  'Posso encerrar o atendimento {protocolo}? Me responde sim ou não',
];
export const FRASES_DE_QUEM_NAO_ENCERRA: readonly string[] = [
  'Combinado, o seu pedido continua com {nome}',
  'Tá bom, o atendimento segue aberto com {nome} 😊',
  'Sem problema, {nome} continua com o seu pedido',
];
export const FRASES_DE_QUEM_PEDE_PARA_PARAR: readonly string[] = [
  'Desculpe o incômodo, vou parar por aqui, quando precisar é só me chamar',
  'Me desculpe pelo incômodo, não vou insistir, se precisar é só me escrever',
];
export const FRASES_DE_NADA: readonly string[] = [
  'Por nada, quando precisar é só me chamar 😊',
  'Eu que agradeço, qualquer coisa é só me escrever 😊',
  'Imagina, estou por aqui se precisar 😊',
];
/** quanto tempo depois do encerramento o "obrigado" ainda é despedida, e não conversa nova */
export const DESPEDIDA_VALE_MS = 12 * 60 * 60000;
/** elogio no lugar do número ("ótimo"): ela pede o número, sem adivinhar a nota */
export const elogioSemNota = (texto: string): boolean => /^(muito )?(otim[oa]|excelente|maravilhos[oa]|perfeit[oa]|muito bom|muito boa|amei|adorei|top|show de bola)$/.test(simples(texto));
export const FRASES_DE_NOTA_RECUSADA: readonly string[] = [
  'Tudo bem, obrigada por falar com a gente 😊',
  'Sem problema, obrigada pelo contato 😊',
];
export const FRASES_DE_NOTA_FORA: readonly string[] = [
  'A nota vai de 1 a 5, qual você quer dar?',
];
/** "não quero avaliar", "prefiro não dar nota" */
export const recusaANota = (texto: string): boolean => /\b(nao (quero|vou|desejo)|prefiro nao|sem) (dar |deixar |fazer )?(nota|notas|avaliar|avaliacao|comentar|comentario|opinar)\b(?! fisca)|^nao quero (avaliar|comentar)$/.test(simples(texto));
/** "10", "nota 10": fora da escala */
export const notaForaDaEscala = (texto: string): boolean => /^(nota )?(0|[6-9]|10|100|1000)$/.test(simples(texto));
// com o pedido esperando alguém aceitar
export const FRASES_DE_ANOTADO: readonly string[] = [
  'Anotei aqui, {nome} vai ver isso também',
  'Já deixei anotado para {nome}',
  'Guardei essa informação, {nome} vai ver junto com o seu pedido',
];
export const FRASES_DO_SEU_ATENDIMENTO: readonly string[] = [
  'O seu atendimento é o {protocolo} e já está com {nome}',
  'Está no protocolo {protocolo}, que já chegou para {nome}',
];
/** "qual meu protocolo?", "como está meu pedido?" */
export const perguntaDoPedido = (texto: string): boolean => /\b(qual|quais)( e| eh)? (o )?(meu |numero do )?(protocolo|numero do (meu )?(atendimento|pedido|chamado))\b|\b(como|onde) (esta|ta|anda|ficou) (o )?(meu|minha) (pedido|atendimento|chamado|solicitacao)\b|\b(meu|o) protocolo\b.*\?/.test(simples(texto) + (texto.includes('?') ? ' ?' : ''))
  // "alguma novidade?", "conseguiram ver?": é cobrança, e a resposta é o protocolo
  // "quero falar com um humano" com o pedido já aberto: a resposta é quem já está com ele
  || /\bfalar com (um |uma )?(humano|gente|pessoa|atendente|alguem)\b/.test(simples(texto))
  || /^((e ai|ola|oi|bom dia|boa tarde|boa noite) )?((ja )?(tem |teve )?(alguma )?(novidade|novidades|retorno|posicao|previsao)\b|(ja )?(conseguiram|consegue|puderam) (ver|olhar)\b|(e )?ai (ja )?(viram|olharam)\b|ja (viram|olharam)\b)/.test(simples(texto));
const CONFUSAO = /\b(nao (entendi|entendo|sei apertar|consigo (apertar|clicar))|como assim|no entiendo|i dont|what is)\b/;
const AGRADO = /^(muito )?(obrigad[oa]|obg|brigad[oa])\b.{0,30}\b(deus|anjo|querid[oa]|jovem)\b|\b(deus (te |lhe )?abencoe|que voz|um amor de pessoa|manda um abraco)\b/;
/** quanto tempo ela espera para avisar de novo que anotou */
export const AVISA_QUE_ANOTOU_MS = 30 * 60000;
/** Tem o que anotar? (não é só "ok", "obrigado", cumprimento ou emoji) */
export function temOQueAnotar(texto: string): boolean {
  const t = simples(texto);
  if (soAgradeceu(texto) || soSeDespede(texto) || pedeParaEncerrar(texto)) return false;
  // o papo, o carinho e quem não entendeu a pergunta não são pedido (nas 390 conversas, "Deus abençoe" virava "anotei")
  if (CONFUSAO.test(t) || AGRADO.test(t) || (papoDoCliente(texto) && !/\b(hoje|urgente|amanha)\b/.test(t))) return false;
  const sobra = t.split(' ').filter(x => x && !/^(ok|okay|ta|sim|nao|s|n|certo|beleza|blz|bom|boa|dia|tarde|noite|oi+|ola|opa|obrigad[oa]|obg|valeu|vlw|aguardo|aguardando|espero|esperando|combinado|entendi|show|perfeito|otimo|joia|tudo|bem|por|favor|alguem|ai|ne|la|aqui|estou|to|no|na|o|a|e|de|da|do|que|kkk+)$/.test(x));
  return sobra.join('').length >= 4;
}

export const FRASES_DO_ENCERRADO_PELO_CLIENTE: readonly string[] = [
  'Pronto, encerrei o atendimento *{protocolo}*, quando precisar é só me chamar 😊',
  'Tudo bem, o atendimento *{protocolo}* foi encerrado, estou por aqui se precisar 😊',
  'Feito, encerrei o atendimento *{protocolo}*, qualquer coisa é só me escrever 😊',
];
