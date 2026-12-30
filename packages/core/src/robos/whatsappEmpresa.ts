// O assunto "Falar sobre minha empresa" (23/12/2026, o fluxo que o Vitor montou): abrir (qual porte), alterar, fechar ou trocar de
// contador. A pergunta de sim ou não o cliente responde escrevendo ("se a resposta dá pra responder sim ou não, não deixe enquetes").
// Tudo o que segue vai para a Dona; quem não é cliente e não quer conversar recebe a despedida, sem atendimento aberto.
// Anda no mesmo `detalhe` do balancete (whatsappDocumento.ts), como os impostos. Só a lógica.
import { dizer, type Voz } from './whatsappJeitoDaSona';
import { ehSoCumprimento } from './whatsappAtendimento';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import { comecarOImposto, entraNoImposto, posicaoDita } from './whatsappImposto';
import type { Detalhe, PassoDoDetalhe } from './whatsappDocumento';

export type Acao = 'abrir' | 'alterar' | 'fechar' | 'contador';
export interface Empresa {
  acao?: Acao;
  /** o rótulo da opção */
  porte?: string;
  contador?: 'entrar' | 'sair';
  /** já é cliente do escritório? */
  cliente?: boolean;
  /** quer marcar um horário (fechar) ou tem interesse nos serviços (alterar)? */
  quer?: boolean;
  /** já ouviu que só se atende com horário marcado */
  avisei?: boolean;
  /** não entendi a resposta uma vez */
  tentou?: boolean;
  /** quer encerrar o contrato e já disse por quê: "reclama de atraso nas guias e de falta de retorno" */
  queixa?: string;
}
const ACOES: readonly [string, Acao][] = [['Abrir uma empresa', 'abrir'], ['Alterar minha empresa', 'alterar'], ['Fechar minha empresa', 'fechar'], ['Trocar de contador', 'contador']];
const AINDA_NAO_SEI = 'Ainda não sei';
// quem não sabe o porte, do jeito que se escreve ("n sei kkk qual o mais barato?", "no sé", "o que for melhor")
const NAO_SABE_O_PORTE = /\b(nao sei|n sei|nem sei|sei la|no se|nao faco ideia|nao tenho (certeza|ideia)|nao decidi|em duvida|i don t know|don t know|o que for melhor|qual (e )?(o )?(melhor|mais barato|que compensa)|qual a diferenca|tanto faz|voces que sabem)\b/;
const PORTES: readonly { rotulo: string; pedido: string; dito: RegExp }[] = [
  { rotulo: 'MEI', pedido: 'Quer abrir um MEI', dito: /\bmei\b|\bmicroempreendedor\b/ },
  { rotulo: 'Simples Nacional', pedido: 'Quer abrir uma empresa do Simples Nacional', dito: /\bsimples\b/ },
  { rotulo: 'Lucro Presumido', pedido: 'Quer abrir uma empresa do Lucro Presumido', dito: /\bpresumido\b/ },
  { rotulo: 'Lucro Real', pedido: 'Quer abrir uma empresa do Lucro Real', dito: /\breal\b/ },
  { rotulo: AINDA_NAO_SEI, pedido: 'Quer abrir uma empresa e ainda não sabe o porte', dito: NAO_SABE_O_PORTE },
];
const DO_CONTADOR: readonly [string, 'entrar' | 'sair'][] = [['Quero ser cliente de vocês', 'entrar'], ['Quero encerrar meu contrato', 'sair']];
/** as enquetes daqui; as outras perguntas são de sim ou não, por escrito */
export const ENQUETES_DA_EMPRESA = ['empresa', 'porte', 'contador'] as const satisfies readonly TipoDaEnquete[];

export const FRASES_DA_EMPRESA = {
  empresa: ['O que você quer fazer?'],
  empresaDeNovo: ['Me conta de novo, o que você quer fazer?', 'E o que você quer fazer?'],
  abrir: ['Que legal, vamos abrir a sua empresa 😊', 'Que notícia boa, vamos cuidar da sua empresa nova 😊', 'Que ótimo, a gente te ajuda a abrir 😊'],
  alterar: ['Certo, vamos falar da alteração', 'Entendi, você quer alterar a empresa', 'Pode deixar, vamos ver essa alteração'],
  fechar: ['Entendi, vou te ajudar com isso', 'Certo, vamos ver isso com calma', 'Pode deixar, a gente vê isso com você'],
  contador: ['Certo, me conta um pouquinho mais', 'Entendi, vamos falar sobre isso', 'Pode deixar, vou te ajudar com isso'],
  porte: ['Qual seria o porte da empresa?'],
  // "what is porte?", "não entendi o que é porte" (as personas, 23/12/2026): uma linha, e a enquete de novo
  oQueEPorte: ['É o tamanho da empresa, pelo quanto ela vai faturar no ano, se você ainda não souber, tudo bem, é só escolher Ainda não sei'],
  qualCaso: ['Qual seria o seu caso?'],
  cliente: ['Você já é cliente do escritório?', 'Me conta, você já é nosso cliente?'],
  semProblema: ['Sem problema 😊', 'Tudo bem, a gente conversa', 'Certo, sem problema'],
  horario: ['Gostaria de marcar um horário para entendermos melhor o seu caso?'],
  soComHorario: ['Infelizmente, por conta da demanda, só estamos atendendo com horário marcado'],
  // a negação dupla confundia (as personas, 23/12/2026: "não" ganhou protocolo, "tenho certeza sim" também): a pergunta do Vitor
  // fica, e termina numa em que o "sim" marca e o "não" encerra
  certeza: ['Tem certeza que não quer conversar com a gente? Quer que eu marque um horário para você?'],
  soCliente: ['Desculpa, mas só fazemos alteração para quem já é nosso cliente'],
  interesse: ['Você tem interesse nos nossos serviços?'],
  naoEntendi: ['Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho'],
  // "talvez", "não sei": ele não sabe responder, e a pergunta volta de outro jeito, uma vez
  semPressa: ['Sem pressa, eu pergunto de outro jeito', 'Tudo bem, deixa eu perguntar de outro jeito', 'Imagina, vou perguntar de outra forma'],
  clienteDeOutroJeito: ['Hoje a contabilidade da sua empresa já é feita aqui com a gente?', 'A sua empresa já tem contrato com a gente hoje?'],
  horarioDeOutroJeito: ['Quer que eu peça um horário para a gente conversar sobre o seu caso?', 'Posso pedir um horário para você conversar com a gente?'],
  interesseDeOutroJeito: ['Você gostaria de conhecer os nossos serviços?', 'Quer que alguém da equipe te apresente os nossos serviços?'],
  // respondeu ao "tudo bem?" no lugar da pergunta: ela responde, e a pergunta continua valendo
  queBom: ['Que bom 😊', 'Fico feliz 😊', 'Que ótimo 😊'],
  // mudou de assunto no meio (a guia, o imposto)
  outroAssunto: ['Claro, vamos ver isso', 'Pode deixar, vamos falar disso', 'Certo, vamos cuidar disso'],
  // quando a resposta não deixa claro ("isso", "com certeza", "ok"), a pergunta volta na direta
  querMarcar: ['Você quer marcar um horário com a gente?'],
  // o cliente vai para a Dona: {nome} = "a Nilma"
  marcar: ['Quem marca os horários é {nome}, já vou te encaminhar 😊', 'Combinado, é {nome} que cuida disso, irei te encaminhar', 'Quem vai conversar com você é {nome}, já vou te encaminhar 😊'],
  bemVindo: ['Que bom, quem cuida disso é {nome}, já vou te encaminhar 😊', 'Ficamos felizes com o seu interesse, quem vai falar com você é {nome}, irei te encaminhar'],
  saida: ['Poxa, sentimos muito, quem cuida disso é {nome}, irei te encaminhar', 'Entendo, quem cuida disso é {nome}, já vou te encaminhar'],
  tchau: ['Tudo bem, agradeço o seu contato, quando precisar é só me chamar 😊', 'Sem problema, obrigada por falar com a gente, quando quiser é só chamar 😊', 'Entendi, fico à disposição, quando precisar é só mandar uma mensagem 😊'],
} as const;
type Frase = keyof typeof FRASES_DA_EMPRESA;
const frase = (qual: Frase, voz: Voz): string => dizer(voz, FRASES_DA_EMPRESA[qual]);

// ---------- o que ele escreveu ----------
const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const junto = (t: string): string => t.replace(/\s+/g, ' ').trim();
const E_EMPRESA = /\b(empresas?|cnpjs?|firmas?|mei|negocio|ltda)\b/;
// "quero trocar de contador", "rescindir o contrato": muda o assunto; "quero ser cliente" também responde ao "já é cliente?"
const TROCA = /\b(troc|mud)\w* (de |o |a |meu |minha )*(contador\w*|contabilidade|escritorio)\b|\b(encerr\w+|cancel\w+|rescin\w+|romper) (o |meu |esse |este |nosso )*contrato\b/;
// "me cobraram sem eu ser cliente" é reclamação, e não quem quer virar cliente (29/12/2026, as personas)
const NUNCA_FOI = /\b(sem (eu )?(ser |sermos )?|nao (sou|era) |nunca fui )cliente\b|\bsem (eu )?ser cliente\b/;
const VIRAR = /\b(ser|virar) cliente\b|\btrabalhar com (voces|vcs)\b|\bcontratar (voces|vcs|o escritorio)\b/;
// "errei, é pra alterar": a correção vale sem a palavra "empresa"
const CORRIGE = /\b(errei|me enganei|foi engano|na verdade|quis dizer|nao e isso|nao era isso|(e|era|eh) (pra|para))\b/;
/** o que ele quer fazer com a empresa; `solto` = já estamos falando dela, e "fechar" sozinho basta */
export function acaoDaEmpresa(texto: string, solto = false): Acao | undefined {
  const t = limpo(texto), fala = solto || E_EMPRESA.test(t);
  if (TROCA.test(t) || (VIRAR.test(t) && !NUNCA_FOI.test(t))) return 'contador';
  if (fala && /\b(abrir|abertura|constituir)\b/.test(t)) return 'abrir';
  if (fala && /\b(fechar|fechamento|encerrar|encerramento|baixar|dar baixa|baixa)\b/.test(t)) return 'fechar';
  if ((fala || /\b(contrato social|socios?|cnae|razao social)\b/.test(t)) && /\b(alter\w*|mudar|mudanca|trocar|incluir)\b/.test(t)) return 'alterar';
  return undefined;
}
/** o porte; dois citados ou "não sei" = ainda não sabe. `respondendo` = ela acabou de perguntar, e o "não sei" sozinho basta */
function porteDito(t: string, respondendo = false): string | undefined {
  const ditos = PORTES.slice(0, 4).filter(x => x.dito.test(t));
  if (ditos.length > 1 || (NAO_SABE_O_PORTE.test(t) && (respondendo || ditos.length === 1 || /\b(porte|regime|tipo)\b/.test(t)))) return AINDA_NAO_SEI;
  return ditos.length === 1 ? ditos[0]!.rotulo : undefined;
}
const O_QUE_E_PORTE = /\b(o que e|oq e|o q e|que e (isso|porte)|what is|como assim|nao entendi|no entiendo|nao sei o que e)\b|^porte$/;
// o caso de quem troca de contador, dito com todas as letras: só assim a enquete é pulada
const SAIR = /\b(encerr\w+|cancel\w+|rescin\w+|romper|finaliz\w+|termin\w+) (o |meu |esse |este |nosso |com o )*(contrato|servicos?)\b|\bsair d[aoe] (escritorio|contabilidade|voces|vcs)\b|\bdeixar de ser cliente\b|\bnao quero mais (ser cliente|os servicos|a contabilidade|voces|vcs|continuar)\b|\b(ir|mudar|trocar|migrar|vou) (para|pra) outr[oa] (contador\w*|contabilidade|escritorio)\b/;
const ENTRAR = /\b(ser|virar|me tornar) clientes?\b|\btrabalhar com (voces|vcs)\b|\bcontratar (voces|vcs|o escritorio|a contabilidade|os servicos)\b|\b(trazer|passar|levar|migrar) (a |minha |nossa )*(empresa|contabilidade) (para|pra) (voces|vcs|ai)\b|\bquanto\b.*\b(cobra\w*|honorarios?|mensalidade|custa)\b|\bqual (e )?(o |a )?(valor d[ao] )?(honorarios?|mensalidade)\b|\b(vir|ir) (para|pra) (voces|vcs)\b/;
const casoDito = (t: string): Empresa['contador'] => (SAIR.test(t) ? 'sair' : ENTRAR.test(t) && !/\bnao quero (mais )?(ser|virar)\b|\bsem (eu )?ser cliente\b/.test(t) ? 'entrar' : undefined);
// na enquete do caso, uma palavra já basta
const contadorDito = (t: string): Empresa['contador'] => casoDito(t) || (/\b(encerrar|cancelar|rescindir|sair|deixar)\b/.test(t) ? 'sair' : /\b(cliente|trabalhar|contratar|vir para|ir para voces|servicos?)\b/.test(t) ? 'entrar' : undefined);
/** por que ele quer sair, para quem atende: "reclama de atraso nas guias e de falta de retorno" */
function queixaDita(t: string): string {
  const q = [
    /\batras\w+/.test(t) ? 'atraso' + (/\bguias?\b/.test(t) ? ' nas guias' : '') : '',
    /\b(sem|nao (me )?(deu|deram|dao|da)|ninguem (me )?(deu|da)) retorno\b|\b(ninguem|nao) (me )?(respond\w+|atend\w+|retorn\w+)/.test(t) ? 'falta de retorno' : '',
    /\b(erros?|errad[oa]s?)\b/.test(t) ? 'erros' : '',
    /\b(car[oa]|precos?|aument\w+|reajust\w+)\b/.test(t) ? 'preço' : '',
  ].filter(Boolean).map(x => 'de ' + x);
  if (q.length) return 'reclama ' + (q.length > 1 ? q.slice(0, -1).join(', ') + ' e ' + q[q.length - 1] : q[0]);
  return /\b(insatisfeit[oa]s?|nao (estou|to|tou|estamos) (nada )?(satisfeit[oa]s?|content[ea]s?)|pessim[oa]|descaso|decepcionad[oa]s?)\b/.test(t) ? 'reclama do serviço' : '';
}
/** a ação com o que o texto já diz dela (o porte; o caso de quem troca de contador) */
function empresaDita(acao: Acao, t: string, respondendo = false): Empresa {
  const porte = acao === 'abrir' ? porteDito(t, respondendo) : undefined, contador = acao === 'contador' ? casoDito(t) : undefined, queixa = contador === 'sair' ? queixaDita(t) : '';
  return { acao, ...(porte ? { porte } : {}), ...(contador ? { contador } : {}), ...(queixa ? { queixa } : {}) };
}
// ---------- o sim e o não, do jeito que se escreve (as personas, 23/12/2026) ----------
/** a pergunta que está no ar: o mesmo texto não vale igual em todas ("ok" não diz se ele é cliente; "quero ser" diz que não é) */
export type PerguntaDeSimOuNao = 'geral' | 'cliente' | 'horario' | 'interesse' | 'certeza';
/** 'naoSabe' = "talvez", "não sei": perguntar de outro jeito; null = não respondeu (o cumprimento, outra conversa) */
export type RespostaDeSimOuNao = 'sim' | 'nao' | 'naoSabe' | null;
// a resposta ao "tudo bem?" ("tudo bem sim graças a deus", "bem e você"): nunca é a resposta da pergunta seguinte
const CUMPRIMENTO = /\b(?:oi+e?|ola+|opa|bom dia|boa tarde|boa noite|(?:(?:por )?aqui )?(?:(?:esta|estou|to|tou|vou|ta|eu vou|eu estou) )?(?:tudo|td|tdo)(?: (?:bem|bom|otimo|joia|certo|certinho|tranquilo|beleza|blz|em paz|na paz|indo|sim|tambem|tbm))*|(?:eu )?(?:estou|to|tou|vou) (?:muito )?(?:bem|otim[oa]|indo|tranquil[oa])(?: sim| tambem| tbm)?|bem(?: sim)?(?= (?:e (?:voce|vc|ai|contigo|ctg)|obrigad|grat|gracas))|gracas a deus|amem|melhor agora|e (?:voce|vc|ai|contigo|ctg|a senhora|o senhor)|com (?:voce|vc))\b/g;
// o que enfeita a resposta sem mudar o sentido ("não, obrigado", "agora não", "isso mesmo kkk")
const ENFEITE = /\b(?:k{2,}|rs+|(?:ha){2,}|(?:he){2,}|obrigad[oa]|obg|brigad[oa]|valeu|vlw|grat[oa]|por favor|pfv|por gentileza|viu|ne|moca|minha (?:filha|querida|flor)|meu (?:anjo|filho)|querid[oa]|amig[oa]|senhora?|sra?|sona|eu|mesmo|msm|infelizmente|por enquanto|no momento|agora|hoje)\b/g;
const NAO_E_RESPOSTA = /\b(ja fui|depende|nao (entendi|compreendi|ficou claro)|como assim)\b/;
const NAO_SABE = /\b(talvez|nao sei|n sei|nem sei|sei la|quem sabe|mais ou menos|pode ser que|(vou|quero|preciso|deixa eu) pensar|vou ver|(nao|n) tenho certeza|(to|tou|estou|fiquei) (em|na) duvida|i don t know|don t know|no se)\b/;
const NEGA = /\b(nao|n|nem|nunca|jamais) (sou|somos|quero|queremos|queria|gostaria|preciso|precisamos|precisa|tenho|temos|vou|vamos|desejo|fui|posso|pretendo)\b|\b(sou|somos|quero|tenho|temos|precisa|preciso|posso) (nao|n)\b/;
const NAO_NO_COMECO = /^(n+a+o+|naum|nn+|n|nop|nops|nope|nah|nunca|jamais|negativo|nada|ainda (n+a+o+|n|naum)|(claro|acho|creio|penso|acredito|obvio|logico) que (nao|n)|de jeito nenhum|de forma alguma|de modo algum|de maneira alguma|nem pensar|que nada)\b/;
// "no" e "nem" só sozinhos: "no momento sim" começa com "no"
const NAO_SOZINHO = /^(no|nem|no no|no thanks|no gracias)$/;
const SIM_NO_COMECO = /^(s+i+m+|s|ss+|sip|yes|yep|yeah|isso( (mesmo|ai|dai))?|aham|ahan|uhum|uhun|unhum|positivo|afirmativo|claro( que sim)?|logico|obvio|com certeza|com ctz|ctz|sem duvida|exato|exatamente|corret[oa]|(acho|creio|penso|acredito) que sim|ja|pdp|pode pa)\b/;
const SIM_SOZINHO = /^(si|e|eh|e sim|eh sim|sou|somos|certeza)$/;
// aceitar um convite ("pode ser", "bora"): responde ao horário e ao interesse, não ao "já é cliente?"
const ACEITA = /^(pode( ser| sim)?|ok|okay|oks|blz|beleza|bora|por favor|show|joia|ta (bom|otimo|certo)|fechado|combinado|perfeito|otimo|topo|demorou)\b/;
const VERBO = /\b(sou|quero|queria|gostaria|tenho( muito)? interesse|me interess\w+|aceito|desejo|marcar?|agendar?|bora|vamos|com certeza|claro)\b/;
// "só quero saber o valor", "quanto custa?": não é um sim
const OUTRA_COISA = /\b(quero|queria|gostaria( de)?|desejo|preciso) ((so|somente|apenas|tao somente|primeiro|antes|mesmo e) )*(saber|entender|ver|perguntar|o valor|o preco|um orcamento|o orcamento|orcamento|informac\w+)\b|\bquanto (custa|fica|e|sai|cobra\w*|voces|vcs|seria)\b|\bqual (e )?(o )?(valor|preco)\b/;
// desistiu: "então deixa", "esquece", "fica pra próxima"
const DESISTE = /^((entao|ah|a|ok|bom|nao|n) )*(deixa( (pra|para) (la|depois)| quieto| assim| isso)?|esquece|esqueca|desisto|desisti)$|\b(deixa (pra|para) la|deixa quieto|nao precisa|fica (pra|para) (a )?proxima|outra hora|outro dia|depois eu (vejo|falo|volto|chamo))\b/;
// "Você já é cliente do escritório?": de outro escritório, "quero ser" e "ainda não sou" = não
const DE_OUTRO = /\boutr[oa]s? (escritorio|contador\w*|contabilidade)\b|\b(quero|queria|gostaria de|pretendo|vou|penso em|pensando em) (ser|virar|me tornar)\b|\bquero contratar\b|\b(futur[oa]|nov[oa]) cliente\b|\bprimeira vez\b|\bnunca fui\b|\b(nao|n) (sou|somos|e|eh|era|integr\w+|faco parte|fazemos parte|tenho contrato|temos contrato)\b|\b(sou|somos) (nao|n)\b|\bclientes? (ainda )?(nao|n)$/;
const QUER_SER = /\b(quero|queria|gostaria de|pretendo) (ser|virar|me tornar)\b|\bquero contratar\b/;
const E_CLIENTE = /\b(sou|somos|ja sou|ja somos) (sim|clientes?)\b|\b(empresa|sociedade|firma|gente|nos|ela|ele|esposa|marido|pai|mae|socio|socia) (ja )?(e|eh|somos) clientes?\b|^sim .*\bclientes?\b|\bclientes? (sim|de voces|de vcs|do escritorio|da casa|ha|faz|desde|antig[oa])\b|^(ja )?clientes?$|\b(tenho|temos) contrato\b/;
const nega = (n: string): boolean => NEGA.test(n) || NAO_NO_COMECO.test(n) || NAO_SOZINHO.test(n) || /\bainda (nao|n|naum)\b/.test(n);
const afirma = (n: string): boolean => SIM_NO_COMECO.test(n) || SIM_SOZINHO.test(n);
/** só respondeu ao cumprimento ("tudo bem sim graças a deus", "bem, obrigado"): não é sim, não é não, não é porte */
export function ehRespostaDeCumprimento(texto: string): boolean {
  const t = limpo(texto), semOi = junto(t.replace(CUMPRIMENTO, ' '));
  return !!t && semOi !== t && !junto(semOi.replace(ENFEITE, ' '));
}
/**
 * "Tem certeza que não quer conversar com a gente? Quer que eu marque um horário para você?": o que ele quer manda ("quero sim" marca,
 * "não quero" e "tenho certeza" encerram); o "sim" e o "não" secos respondem à última pergunta; "isso" e "com certeza" não dizem qual.
 */
function daCerteza(cru: string, n: string): RespostaDeSimOuNao {
  if (/^n[aã]o\s*[,.;!-]+\s*(eu\s+)?(quero|queria|gostaria|vou querer|pode|vamos)/i.test(cru) && !/\b(encerrar|nada|deixar)\b/.test(n)) return 'sim';
  if (DESISTE.test(n) || /\b(pode|vamos|pode ser) (encerrar|deixar|parar|finalizar)\b/.test(n) || NEGA.test(n)) return 'nao';
  if (/\b(mudei de ideia|pensando bem)\b|\b(quero|queria|gostaria|aceito|topo|marcar?|marque|agendar?|vamos|bora)\b/.test(n)) return 'sim';
  if (/\b(tenho|absoluta|toda)\b.*\bcerteza\b|\bcerteza absoluta\b|^(sim )?tenho( sim)?$/.test(n)) return 'nao';
  if (/\b(isso|exato|exatamente|certeza|ctz|positivo|afirmativo|corret[oa])\b/.test(n)) return null;
  if (NAO_NO_COMECO.test(n) || NAO_SOZINHO.test(n)) return 'nao';
  return SIM_NO_COMECO.test(n) || SIM_SOZINHO.test(n) || /^(pode( ser| sim)?|bora)\b/.test(n) ? 'sim' : null;
}
/**
 * A resposta de uma pergunta de sim ou não, com a gíria e o erro de digitação ("ainda n", "naum", "nop", "com ctz", "yes", "si",
 * "pdp", 👍). Os outros fluxos podem usar: `pergunta` 'geral' serve para qualquer convite ("quer marcar?").
 */
export function lerSimOuNao(texto: string, pergunta: PerguntaDeSimOuNao = 'geral'): RespostaDeSimOuNao {
  const cru = texto.trim(), t = limpo(texto);
  if (/^[👍👌✅]/u.test(cru) || (pergunta === 'geral' && /^🙏/u.test(cru))) return 'sim';
  if (/^👎/u.test(cru)) return 'nao';
  if (!t) return null;
  if (/^((sim|quero|pode|claro) )*(por favor|por gentileza|pfv)$/.test(t)) return pergunta === 'cliente' ? null : 'sim';
  const semOi = junto(t.replace(CUMPRIMENTO, ' ')), n = junto(semOi.replace(ENFEITE, ' '));
  if (!n) return null;
  // "sim, tudo bem" logo depois do "tudo bem?": o sim é do cumprimento
  if (pergunta === 'cliente' && semOi !== t && !n.includes(' ')) return null;
  if (NAO_E_RESPOSTA.test(n)) return null;
  if (NAO_SABE.test(n)) return 'naoSabe';
  if (pergunta === 'certeza') return daCerteza(cru, n);
  if (pergunta === 'cliente') return DE_OUTRO.test(n) ? 'nao' : E_CLIENTE.test(n) ? 'sim' : nega(n) ? 'nao' : afirma(n) ? 'sim' : null;
  if (DESISTE.test(n) || nega(n)) return 'nao';
  if (pergunta !== 'geral' && OUTRA_COISA.test(n)) return null;
  // "Você tem interesse nos nossos serviços?" "tenho sim"
  if (pergunta === 'interesse' && /^(sim )?(tenho|temos|interessa)( sim| muito| bastante)?$/.test(n)) return 'sim';
  return afirma(n) || ACEITA.test(n) || VERBO.test(n) ? 'sim' : null;
}
/** true = sim, false = não, null = não deu para entender (ou ele não sabe) */
export function simOuNao(texto: string): boolean | null {
  const r = lerSimOuNao(texto);
  return r === 'sim' ? true : r === 'nao' ? false : null;
}
/** Na pergunta do "tem certeza": true = quer conversar (marca o horário), false = encerra, null = não deu para saber. */
export function querConversar(texto: string): boolean | null {
  const r = lerSimOuNao(texto, 'certeza');
  return r === 'sim' ? true : r === 'nao' ? false : null;
}
/** depois da despedida: "mudei de ideia", "quero sim", "pode marcar" */
export const mudouDeIdeia = (texto: string): boolean => /\bmudei de ideia\b|^(na verdade |pensando bem |entao |sim )?(eu )?(quero|queria|gostaria|vou querer)( sim| marcar.*| conversar.*)?$|^(entao |ah |ok )?(pode )?(marcar?|agendar?)( sim| um horario.*| por favor)?$/.test(limpo(texto));
/** depois da despedida, isto não recomeça a conversa */
export const soSeDespediu = (texto: string): boolean => /^((tchau|tchauzinho|ate|mais|logo|breve|a|proxima|valeu|vlw|falou|flw|nao|sim|de|nada|igualmente|voce|vc|voces|tambem|tbm|tenha|um|uma|bom|boa|otimo|dia|tarde|noite|semana|fim|por|enquanto|e|isso|so|eu|que|agradeco|obrigad[oa]) ?)+$/.test(limpo(texto));

// ---------- a conversa ----------
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta, opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });
type EtapaDaPergunta = 'cliente' | 'horario' | 'certeza' | 'interesse';
const ehPergunta = (etapa: Detalhe['etapa']): etapa is EtapaDaPergunta => etapa === 'cliente' || etapa === 'horario' || etapa === 'certeza' || etapa === 'interesse';
const DE_OUTRO_JEITO: Readonly<Record<EtapaDaPergunta, Frase>> = { cliente: 'clienteDeOutroJeito', horario: 'horarioDeOutroJeito', interesse: 'interesseDeOutroJeito', certeza: 'querMarcar' };

/** A próxima pergunta que falta, com `responder` antes; sem nenhuma, a Dona ou a despedida. `deOutroJeito` = a pergunta escrita com outras palavras. */
function seguinte(d: Detalhe, e: Empresa, responder: string, voz: Voz, pergunta: 'empresa' | 'empresaDeNovo' = 'empresa', deOutroJeito = false): PassoDoDetalhe {
  const com = (etapa: Detalhe['etapa']): Detalhe => ({ etapa, ...(d.doMenu ? { doMenu: true } : {}), empresa: e });
  const perguntar = (etapa: EtapaDaPergunta, qual: Frase, antes = responder): PassoDoDetalhe => ({ detalhe: com(etapa), responder: antes, depois: frase(deOutroJeito ? DE_OUTRO_JEITO[etapa] : qual, voz) });
  const aDona = (dizerAssim?: Frase): PassoDoDetalhe => ({ detalhe: com('feito'), responder: '', encaminhar: 'dona', ...(dizerAssim ? { comoDizer: FRASES_DA_EMPRESA[dizerAssim] } : {}) });
  const despedir = (): PassoDoDetalhe => ({ detalhe: com('feito'), responder: frase('tchau', voz), encerrar: true });
  if (!e.acao) return { detalhe: com('empresa'), responder, enquete: enquete('empresa', frase(pergunta, voz), [...ACOES.map(([r]) => r), ...(d.doMenu ? [SELECIONEI_ERRADO] : [])]) };
  if (e.acao === 'abrir') return e.porte ? aDona() : { detalhe: com('porte'), responder, enquete: enquete('porte', frase('porte', voz), PORTES.map(p => p.rotulo)) };
  if (e.acao === 'contador') return e.contador ? aDona(e.contador === 'sair' ? 'saida' : 'bemVindo') : { detalhe: com('contador'), responder, enquete: enquete('contador', frase('qualCaso', voz), DO_CONTADOR.map(([r]) => r)) };
  if (e.cliente === undefined) return perguntar('cliente', 'cliente');
  if (e.cliente) return aDona();
  if (e.quer) return aDona(e.acao === 'fechar' ? 'marcar' : 'bemVindo');
  if (e.acao === 'alterar') return e.quer === undefined ? perguntar('interesse', 'interesse', responder || frase('soCliente', voz)) : despedir();
  if (e.quer === undefined) return e.avisei ? perguntar('certeza', 'certeza', responder || frase('soComHorario', voz)) : perguntar('horario', 'horario', responder || frase('semProblema', voz));
  return despedir();
}

/** Tocou em "Falar sobre minha empresa" (ou já escreveu o que quer). */
export function comecarAEmpresa(responder: string, texto: string, voz: Voz, doMenu = false): PassoDoDetalhe {
  const acao = doMenu ? undefined : acaoDaEmpresa(texto);
  // quem já diz que quer rescindir o contrato não recebe a enquete com "Quero ser cliente de vocês" (as personas, 23/12/2026)
  return seguinte({ etapa: 'empresa', ...(doMenu ? { doMenu } : {}) }, acao ? empresaDita(acao, limpo(texto)) : {}, responder, voz);
}
export const repetirAEmpresa = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe => seguinte(d, d.empresa!, responder, voz);
/** "Errei": a primeira pergunta de novo; já nela, null (volta ao menu) */
export const voltarNaEmpresa = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe | null => (d.etapa === 'empresa' ? null : seguinte(d, {}, responder, voz, 'empresaDeNovo'));

const CAMPO = { empresa: 'acao', porte: 'porte', contador: 'contador' } as const;
const ehDaqui = (v: string): v is keyof typeof CAMPO => v in CAMPO;
/** as opções da enquete que está no ar (sem o "Selecionei errado") */
const opcoesDe = (etapa: Detalhe['etapa']): readonly string[] => (etapa === 'empresa' ? ACOES.map(([r]) => r) : etapa === 'porte' ? PORTES.map(p => p.rotulo) : etapa === 'contador' ? DO_CONTADOR.map(([r]) => r) : []);
/** o que o toque escolheu; null = a opção não é desta pergunta (uma enquete velha) */
function doToque(e: Empresa, voto: string, texto: string): Empresa | null {
  const t = texto.trim();
  if (voto === 'empresa') { const a = ACOES.find(([r]) => r === t); return a ? { acao: a[1] } : null; }
  if (voto === 'porte') return e.acao === 'abrir' && PORTES.some(p => p.rotulo === t) ? { acao: 'abrir', porte: t } : null;
  const c = voto === 'contador' && e.acao === 'contador' ? DO_CONTADOR.find(([r]) => r === t) : undefined;
  return c ? { acao: 'contador', contador: c[1] } : null;
}
/** nesta enquete ele já tinha escolhido outra coisa? */
export function mudaAEmpresa(d: Detalhe | undefined, voto: string, texto: string): boolean {
  if (!d?.empresa || !ehDaqui(voto)) return false;
  const novo = doToque(d.empresa, voto, texto), antes = d.empresa[CAMPO[voto]];
  return !!novo && antes !== undefined && novo[CAMPO[voto]] !== antes;
}
/** o texto responde ao que ela perguntou? (senão, pode ser outro assunto) */
export function respondeDaEmpresa(d: Detalhe, texto: string): boolean {
  const t = limpo(texto);
  if (acaoDaEmpresa(texto, d.etapa === 'empresa' || CORRIGE.test(t))) return true;
  if (posicaoDita(texto, opcoesDe(d.etapa).length) !== null) return true;
  if (d.etapa === 'porte') return !!porteDito(t, true) || O_QUE_E_PORTE.test(t);
  if (d.etapa === 'contador') return !!contadorDito(t);
  return ehPergunta(d.etapa) && (lerSimOuNao(texto, d.etapa) !== null || DESISTE.test(t));
}

export function passoDaEmpresa(d: Detalhe, texto: string, voz: Voz, voto?: TipoDaEnquete): PassoDoDetalhe | null {
  const e = d.empresa!;
  if (voto) {
    const novo = doToque(e, voto, texto);
    return !novo || !ehDaqui(voto) || novo[CAMPO[voto]] === e[CAMPO[voto]] ? null : seguinte(d, novo, voto === 'empresa' ? frase(novo.acao!, voz) : '', voz);
  }
  if (ehSoCumprimento(texto)) return null;
  const t = limpo(texto), acao = acaoDaEmpresa(texto, d.etapa === 'empresa' || CORRIGE.test(t));
  // "quero ser cliente" depois de "você já é cliente?" é a resposta, e não o assunto de trocar de contador
  const soResponde = ehPergunta(d.etapa) && acao === 'contador' && !TROCA.test(t);
  // mudou de ideia no meio ("na verdade quero fechar a empresa")
  if (acao && acao !== e.acao && !soResponde) return seguinte(d, empresaDita(acao, t), frase(acao, voz), voz);
  // "preciso da guia do ICMS" no meio destas perguntas: o assunto mudou, e ele segue pelas perguntas de guias e impostos
  if (entraNoImposto(texto) && !respondeDaEmpresa(d, texto)) return comecarOImposto(frase('outroAssunto', voz), texto, voz);
  const perdida = (como: 'naoEntendi' | 'semPressa' | 'oQueEPorte' = 'naoEntendi'): PassoDoDetalhe => {
    // uma vez ela pergunta de novo; na segunda, a pessoa resolve
    if (e.tentou) return { detalhe: { ...d, etapa: 'feito' }, responder: '', encaminhar: 'dona' };
    const direta = d.etapa === 'certeza', p = seguinte(d, { ...e, tentou: true }, frase(como, voz), voz, 'empresa', como === 'semPressa' || direta);
    return direta ? { ...p, detalhe: { ...p.detalhe, etapa: 'horario' } } : p;
  };
  const limpa: Empresa = { ...e, tentou: undefined };
  const escrito = /[a-z0-9]/.test(t), opcoes = opcoesDe(d.etapa), k = posicaoDita(texto, opcoes.length);
  // "2", "a segunda": vale como o toque na opção
  if (k !== null) { const novo = doToque(e, d.etapa, opcoes[k]!); return novo ? seguinte(d, novo, d.etapa === 'empresa' ? frase(novo.acao!, voz) : '', voz) : null; }
  if (d.etapa === 'empresa') return escrito ? perdida() : null;
  if (!ehPergunta(d.etapa) && ehRespostaDeCumprimento(texto)) return null;   // a enquete continua no ar
  if (d.etapa === 'porte') {
    const porte = porteDito(t, true);
    if (O_QUE_E_PORTE.test(t) && (!porte || porte === AINDA_NAO_SEI)) return perdida('oQueEPorte');
    return porte ? seguinte(d, { ...limpa, porte }, '', voz) : escrito ? perdida() : null;
  }
  if (d.etapa === 'contador') {
    const contador = contadorDito(t), queixa = contador === 'sair' ? queixaDita(t) : '';
    return contador ? seguinte(d, { ...limpa, contador, ...(queixa ? { queixa } : {}) }, '', voz) : escrito ? perdida() : null;
  }
  if (!ehPergunta(d.etapa)) return null;
  // as perguntas de sim ou não, por escrito
  const r = lerSimOuNao(texto, d.etapa);
  // respondeu ao "tudo bem?" e não à pergunta: ela continua valendo, sem gastar a tentativa
  if (r === null && ehRespostaDeCumprimento(texto)) return seguinte(d, e, frase('queBom', voz), voz);
  // desistiu antes de dizer se é cliente: a despedida, sem atendimento aberto
  if (d.etapa === 'cliente' && r === null && DESISTE.test(t)) return { detalhe: { ...d, etapa: 'feito' }, responder: frase('tchau', voz), encerrar: true };
  if (r === null) return perdida();
  if (r === 'naoSabe') return perdida('semPressa');
  const sim = r === 'sim';
  // "quero ser": não é cliente e já disse que tem interesse
  if (d.etapa === 'cliente') return seguinte(d, { ...limpa, cliente: sim, ...(!sim && e.acao === 'alterar' && QUER_SER.test(t) ? { quer: true } : {}) }, '', voz);
  // o primeiro "não" ao horário: conta que só se atende assim e pergunta se tem certeza
  if (d.etapa === 'horario' && !sim && !e.avisei) return seguinte(d, { ...limpa, avisei: true }, '', voz);
  return seguinte(d, { ...limpa, quer: sim }, '', voz);
}

/** O pedido numa frase, para quem atende: "É cliente e quer fechar a empresa". */
export function resumoDaEmpresa(e: Empresa): string {
  if (e.acao === 'abrir') return PORTES.find(p => p.rotulo === e.porte)?.pedido || 'Quer abrir uma empresa';
  if (e.acao === 'contador') return e.contador === 'sair' ? 'Quer encerrar o contrato com o escritório' + (e.queixa ? ', ' + e.queixa : '') : e.contador ? 'Quer trocar de contador e ser nosso cliente' : 'Quer trocar de contador';
  if (!e.acao) return '';
  const o = e.acao + ' a empresa';
  if (e.cliente) return 'É cliente e quer ' + o;
  if (e.quer) return e.acao === 'fechar' ? 'Quer marcar um horário para fechar a empresa, ainda não é cliente' : 'Quer alterar a empresa e tem interesse em ser nosso cliente';
  return 'Quer ' + o + (e.cliente === false ? ', ainda não é cliente' : '');
}
/** "vamos voltar a falar de abrir a empresa" */
export const empresaEscolhida = (e: Empresa): string => (e.acao === 'contador' ? 'trocar de contador' : e.acao ? e.acao + ' a empresa' : '');
