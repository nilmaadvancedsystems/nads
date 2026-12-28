// O papo leve com a Sona (28/12/2026, o dono: "oh bixa seca essa Sona, né"). Depois do "tudo bem?" ele perguntou "Animada?" e ouviu
// "Entendi" com o menu atrás. Aqui ela reconhece a conversa que não é pedido (como ela está, a brincadeira, o elogio, a data, o dia
// puxado) e responde àquilo, numa mensagem curta; a pergunta do assunto vem logo depois. Só a lógica: quem chama já viu que a
// mensagem não traz assunto, pessoa nem reclamação.
import { dizer, semAcento, type Voz } from './whatsappJeitoDaSona';

export type Papo = 'animada' | 'comoVai' | 'riso' | 'elogio' | 'saudade' | 'festa' | 'puxado' | 'pergunta';

export const FRASES_DO_PAPO: Readonly<Record<Papo, readonly string[]>> = {
  animada: ['Animadíssima, e pronta para te ajudar. 😊', 'Sempre animada, ainda mais com você por aqui. 😊', 'Muito, hoje eu acordei com a corda toda. 😊', 'Demais, pode mandar que eu dou conta. 😊', 'Estou sim, e com vontade de resolver coisa. 😊'],
  comoVai: ['Estou ótima, obrigada por perguntar. 😊', 'Por aqui vai tudo bem, que bom falar com você. 😊', 'Muito bem, e feliz que você apareceu. 😊', 'Tudo joia comigo, obrigada pelo carinho. 😊'],
  riso: ['Haha, adorei. 😄', 'Kkkk, você me diverte. 😄', 'Haha, começamos bem o papo. 😄', 'Rindo aqui também. 😄'],
  elogio: ['Ah, assim eu fico até sem jeito. 😊', 'Que gentileza, ganhei o dia. 😊', 'Você que é um amor. 😊', 'Fiquei toda boba aqui, obrigada. 😊'],
  saudade: ['Eu também estava com saudade. 😊', 'Olha quem apareceu, que alegria. 😊', 'Estava aqui te esperando. 😊', 'Senti sua falta por aqui. 😊'],
  festa: ['Obrigada, tudo de bom para você e sua família. 😊', 'Para você também, com muita saúde e paz. 😊', 'Que carinho, desejo o mesmo a você e aos seus. 😊'],
  // sem carinha: pode ser um desabafo
  puxado: ['Imagino, então deixa comigo que a gente resolve rapidinho', 'Nossa, sei como é, vou facilitar para você', 'Poxa, espero que o dia alivie, no que eu puder eu ajudo'],
  // uma pergunta que ela não sabe responder: ela diz isso, em vez de "Entendi"
  pergunta: ['Essa eu não sei te responder, mas posso chamar quem sabe', 'Boa pergunta, essa eu fico devendo, mas posso chamar alguém que sabe', 'Hmm, isso eu não sei dizer, mas a equipe te responde'],
};
/** o que ela não reconheceu e não é pergunta: acolhe, sem carinha (pode ser um desabafo) */
export const FRASES_DO_QUE_ELE_CONTOU: readonly string[] = ['Entendi, obrigada por me contar', 'Certo, pode contar comigo', 'Tudo bem, estou aqui para te ajudar'];

// o começo que não muda nada ("opa sona, ...") e o fim ("... hoje", "... sona")
const ANTES = '^(?:(?:e ai|e|oi+|ola|opa|eita|nossa|uai|bom dia|boa tarde|boa noite|hoje|sona+|voce|vc|tu|ta|esta|muito|toda|bem|ai|entao|mas|kk+) )*';
const DEPOIS = '(?: (?:hoje|ai|sona+|voce|vc|ne|tambem|demais|muito|hein|em|viu|menina|para trabalhar|pra trabalhar|por ai|kk+))*$';
const so = (meio: string): RegExp => new RegExp(ANTES + '(?:' + meio + ')' + DEPOIS);
// na ordem: o riso puro só conta quando não há mais nada
const PAPOS: readonly [Papo, RegExp][] = [
  ['festa', /^(?:[a-z]+ ){0,4}?(?:(?:feliz|bom|otimo|prospero) (?:natal|ano|ano novo|2\d{3}|feriado|fim de semana|final de semana|fds)|boas festas|boa virada|bom restinho de ano)\b/],
  ['animada', so('animad(?:a|inha|issima)|empolgada|disposta|no pique|com pique')],
  ['comoVai', so('como (?:(?:e que |que )?(?:voce|vc|tu|ce) )?(?:ta|esta|vai|anda|estamos|vamos|vao as coisas)|como (?:ta|esta|vai|anda) (?:voce|vc|tu|ce|a vida|as coisas|o dia|seu dia)|dormiu bem|descansou|de boa|tranquila|beleza|firme|cansada|ocupada|trabalhando muito|muito trabalho|(?:e )?novidades')],
  ['elogio', so('(?:voce |vc |tu )?(?:e |eh |esta |ta )?(?:muito |uma |tao )?(?:linda|fofa|querida|maravilhosa|gente boa|simpatica|gentil|um amor|amor|demais|top|show|a melhor|inteligente|esperta|engracada)|te (?:amo|adoro)|adoro (?:voce|vc)|gost(?:o|ei) (?:muito )?(?:de |da )?(?:voce|vc|sona)')],
  ['saudade', so('(?:que |to com |estou com |estava com |tava com )?saudades?(?: (?:de|da) (?:voce|vc|sona))?|sumida|sumiu|lembra de mim|voltei|cheguei')],
  ['puxado', /^(?:[a-z]+ ){0,5}?(?:puxad[oa]|corrid[oa]|correria|cansativ[oa]|pesad[oa]|(?:to|estou|tou) (?:morto|morta|exaust[oa]|cansad[oa]|sem tempo))(?: (?:demais|hoje|viu|aqui|muito|por aqui|ne))*$/],
  ['riso', /^(?:(?:k{2,}|(?:ha|he|hi|rs|ah)+(?:h|s)?|rsrs+|risos|hu(?:hu)+e?) ?)+$/],
];
const limpo = (t: string): string => semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim();
const PALAVRAS = 9;

/** Que papo é este (null = nenhum que ela reconheça). `naoReconhecida`: a pergunta solta também conta. */
export function papoDoCliente(texto: string, naoReconhecida = false): Papo | null {
  const t = limpo(texto), palavras = t.split(' ').filter(Boolean).length;
  if (/^\s*[\p{Extended_Pictographic}\u{FE0F}\s]*[😂🤣😄😆😅][\p{Extended_Pictographic}\u{FE0F}\s]*$/u.test(texto)) return 'riso';
  if (!t) return null;
  const achou = palavras <= PALAVRAS ? PAPOS.find(([, r]) => r.test(t))?.[0] : undefined;
  return achou || (naoReconhecida && /\?\s*[\p{Extended_Pictographic}\u{FE0F}\s]*$/u.test(texto) ? 'pergunta' : null);
}
/** A mensagem inteira é papo ("animada pra trabalhar?"): nem uma palavra que lembre um assunto muda isso. A festa e o dia puxado podem trazer um pedido junto. */
export const soPapo = (texto: string): boolean => { const p = papoDoCliente(texto); return !!p && p !== 'festa' && p !== 'puxado'; };
/** A resposta dela ao papo, sem repetir as últimas mensagens. */
export const responderAoPapo = (papo: Papo, voz: Voz): string => dizer(voz, FRASES_DO_PAPO[papo]);
