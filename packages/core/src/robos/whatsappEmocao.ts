// A emoção do cliente na mensagem dele (23/12/2026, o Vitor: "se o cliente estressar, xingar ou comentário negativo, você sempre vai
// direcionar a um atendente o mais rápido possível"; "tenta treinar algo que entende a emoção do cliente na hora, se ele está com
// raiva ou seguindo o fluxo"). Pela frase, na hora, sem esperar a IA: xingou, reclamou da demora ou reclamou. Seguindo o fluxo: null.
// Na dúvida entre reclamação e assunto do dia a dia (reclamação trabalhista, taxa de lixo, cancelar contrato), é o assunto. Só a lógica.
import { foraDoHorario } from './whatsappAtendimento';
import { dizer, type Voz } from './whatsappJeitoDaSona';
import { casoDelicado } from './whatsappTransbordo';

export type Emocao = 'xingou' | 'demora' | 'reclamou';

/** o que usa as mesmas palavras e não é raiva: sai antes de olhar */
const DO_DIA_A_DIA = /\b(taxa|coleta|cesto|saco|recolhimento)s? d[eo] lixo\b|\blixo (hospitalar|reciclavel|industrial|eletronico)\b|\breclama(cao|coes|toria|torias) trabalhistas?\b|\b(nao|nem) (foi|e|esta|ta|achei|ficou) (tao |nada |muito )?(ruim|pessimo|horrivel|absurdo)\b|\b(nao|sem) (quero |queria )?(reclamar|reclamacao|reclamando)\b|\bdemora (quanto|muito)( tempo)? (pra|para)\b|\b(vai|pode|costuma) demorar( muito)?\b|\bdemora muito\?/g;

const XINGOU = [
  /\b(porras?|caralhos?|krl|crl|merdas?|bostas?|pqp|vsf|vtnc|vtmnc|tnc|fdp|puta que pariu|puta merda|filh[oa]s? d[ae] (uma )?puta|vai (se|te|tomar no|pra puta|a merda)( f\w+| cu)?|se f(o|u)d\w*|toma(r)? no cu|foda se|fodase)\b/,
  /\b(idiotas?|imbecil|imbecis|otari[oa]s?|babacas?|arrombad[oa]s?|cuz(ao|oes|ona)|desgracad[oa]s?|vagabund[oa]s?|safad[oa]s?|pilantras?|picaretas?|ladr(ao|oes)|palhac[oa]s?|retardad[oa]s?|inutil|inuteis|incompetentes?|burr[oa]s? demais|sua? burr[oa]|seus? burros|robo burro|corja|canalhas?)\b/,
  /\b(voces|vcs|ces|vc|voce|isso|isto|esse \w+|essa \w+|atendimento) (e|sao|esta|ta|estao|tao|virou) (um |uma |uns |umas )?(lixo|desgraca|piada|porcaria)\b|\bque (lixo|desgraca|porcaria|inferno|palhacada)\b|\bpalhacada\b/,
];
const DEMORA = [
  /\b(que|quanta) demora\b|\bdemora(ndo)? (demais|do caramba|da peste|absurda|tanto|pra caramba)\b|\b(esta|ta|estao|tao|voces|vcs) demora(m|ndo)( muito| demais)?\b|\bdemora(ram|m)? (pra|para) (responder|atender|me atender|resolver)\b/,
  /\bate (agora|hoje) (nada|ninguem|nao)\b|\b(estou|to|tou) (te |a |ha )?(esperando|aguardando) (ha|a|faz|desde|tem) \w+|\b(faz|tem|ha) (horas|dias|semanas|meses) que\b.*\b(espero|esperando|pedi|pedindo|aguardo|aguardando|ninguem)\b/,
  /\bninguem (me )?(responde|respondeu|atende|atendeu|resolve|resolveu|retorna|retornou|fala nada|faz nada)\b|\b(voces|vcs) (nunca|nao) (me )?(respondem|atendem|retornam|responderam|retornaram)\b/,
  /\b(ja|e) (pedi|falei|mandei|liguei|perguntei|cobrei|expliquei|e a)\b.*\b(varias|mil|trocentas|[2-9]|duas|tres|quatro|cinco|dez|muitas|inumeras) (vezes|x)\b|\b(segunda|terceira|quarta|quinta|decima|milesima) vez que (eu )?(peco|falo|mando|pergunto|cobro|ligo|estou|to)\b/,
];
const RECLAMOU = [
  /\b(absurdo|vergonha|vergonhoso|descaso|falta de (respeito|consideracao|profissionalismo|compromisso|educacao)|desrespeito|ridicul[oa]|pessim[oa]|horrivel|lamentavel|inadmissivel|inaceitavel|revoltante|decepcao|decepcionad[oa]|decepcionante|sacanagem)\b/,
  /\b(estou|to|tou|fiquei|ando|ja estou|ja to|bem|muito) (muito |bem |super |ja |ficando |mega )?(irritad[oa]|estressad[oa]|nervos[oa]|revoltad[oa]|indignad[oa]|put[oa]|bravo|brava|chatead[oa]|insatisfeit[oa]|com raiva|com odio|de saco cheio|cansad[oa] (disso|de esperar|de pedir|de falar|de cobrar|de voces|de vcs))\b|\b(com raiva|saco cheio|me irrita|me estressa|paciencia (acabou|esgotou)|perdi a paciencia|perdendo a paciencia|sem paciencia|haja paciencia)\b/,
  /\b(nao aguento mais|cansei (disso|de|dessa|desse|ja)|cansei$|ja deu$|chega disso|assim nao da|desse jeito nao da|nao da mais)\b/,
  /\b(voces|vcs) (nunca|nao) (resolvem|prestam|servem|ajudam|cumprem|sabem (de )?nada|fazem nada|fazem (isso )?direito)\b|\b(voces|vcs) (so|sempre) (erram|enrolam|mentem|atrapalham|atrasam)\b|\b(voces|vcs) (erraram|mentiram|me enrolaram|estao me enrolando|tao me enrolando)\b/,
  /\b(erraram|errou|errado) (de novo|outra vez|novamente|mais uma vez)\b|\bde novo (isso|esse erro|errado)\b|\b(nao resolve(m|u|ram)?|nao adianta|nao serve|nao presta) ?(nada|pra nada|falar|pedir)\b/,
  /\b(nao gostei|nao estou gostando|nao to gostando|odiei|detestei)\b|\b(atendimento|servico|trabalho|suporte|escritorio|robo|sistema|voces|vcs)( \w+){0,2} (e |esta |ta |foi |muito |bem |super |horrivelmente )*(ruim|ruins|fraco|chato|chata|mal feito|a desejar|uma droga|decep\w+)\b|\bmuito ruim (o |esse |este |a )?(atendimento|servico|trabalho|suporte)\b|\bque droga\b/,
  /\b(vou|quero|to pensando em|estou pensando em|penso em|acho que vou) (trocar|mudar|sair|cancelar) (de|da|com|o|a) (contador\w*|contabilidade|escritorio|voces|vcs|contrato com (voces|vcs))\b/,
  /\b(odeio|nao quero|nao vou) (falar|conversar|ficar falando) com (robo|maquina|gravacao)\b|\b(voce|vc) (nao (esta |ta )?(entende|entendendo|entendeu) nada|nao serve|nao me ajuda)\b/,
];
const EMOJI_DE_RAIVA = /[😡🤬😠👿💩🖕👎😤]/u;

/** null = seguindo o fluxo. A ameaça (Procon, justiça) também é caso de passar na hora. */
export function emocaoDoCliente(texto: string): Emocao | null {
  const cru = String(texto || '');
  const t = cru.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1').replace(/[^a-z0-9?]+/g, ' ').replace(/\s*\?+/g, '?').trim()
    .replace(DO_DIA_A_DIA, ' ').replace(/\?/g, ' ').replace(/\s+/g, ' ').trim();
  if (XINGOU.some(r => r.test(t)) || /[🤬🖕]/u.test(cru)) return 'xingou';
  if (DEMORA.some(r => r.test(t))) return 'demora';
  if (RECLAMOU.some(r => r.test(t)) || EMOJI_DE_RAIVA.test(cru) || casoDelicado(cru)) return 'reclamou';
  // "CADÊ MINHA GUIA???": a caixa alta sozinha é costume de muita gente; com a pontuação repetida, é grito
  const letras = cru.replace(/[^\p{L}]/gu, '');
  return letras.length >= 8 && letras === letras.toUpperCase() && /[!?]{2,}/.test(cru) ? 'demora' : null;
}

/** primeiro ela reconhece, sem rebater, sem discutir de quem é a culpa e sem carinha feliz */
export const FRASES_DA_EMOCAO: Record<Emocao, readonly string[]> = {
  xingou: [
    'Eu entendo a sua irritação, e sinto muito por isso.',
    'Sinto muito que tenha chegado a esse ponto, de verdade.',
    'Me desculpa pelo transtorno, eu imagino como isso é chato.',
    'Poxa, sinto muito, não era assim que a gente queria te atender.',
    'Eu te entendo, e peço desculpa por essa situação.',
  ],
  demora: [
    'Me desculpa pela espera, eu sei como isso é ruim.',
    'Sinto muito pela demora, eu entendo a sua preocupação.',
    'Poxa, me desculpa por te deixar esperando.',
    'Eu entendo, esperar assim é muito chato, me desculpa.',
    'Peço desculpa pela demora, vamos cuidar disso com você.',
  ],
  reclamou: [
    'Sinto muito por isso, eu entendo a sua chateação.',
    'Poxa, me desculpa pelo transtorno.',
    'Obrigada por me contar, sinto muito que tenha sido assim.',
    'Eu entendo o seu lado, e sinto muito por essa situação.',
    'Me desculpa por isso, a sua reclamação é muito importante para a gente.',
  ],
};
/** e logo em seguida passa a uma pessoa */
export const FRASES_DO_ATENDENTE: readonly string[] = [
  'Vou te passar agora mesmo para {nome}, para cuidar disso com você.',
  'Vou chamar {nome} agora para falar com você.',
  'Para você não esperar mais, vou chamar {nome} agora mesmo.',
  'Quero que isso se resolva logo, vou te passar agora para {nome}.',
  'Vou pedir para {nome} falar com você o quanto antes.',
];
/** com o escritório fechado, sem prometer "agora" */
export const FRASES_DO_ATENDENTE_DEPOIS: readonly string[] = [
  'O escritório está fechado agora, mas já deixei anotado para {nome} falar com você primeiro.',
  'Agora o escritório está fechado, e vou pedir para {nome} te procurar assim que abrir.',
  'Deixei o seu caso como prioridade, e {nome} fala com você assim que o escritório abrir.',
];
/** As duas mensagens: reconhece e passa a uma pessoa (`nome` vazio = alguém da equipe). */
export function acolher(emocao: Emocao, nome: string, agora: number, voz: Voz): { responder: string; depois: string } {
  const responder = dizer(voz, FRASES_DA_EMOCAO[emocao]);
  return { responder, depois: dizer(voz, foraDoHorario(agora) ? FRASES_DO_ATENDENTE_DEPOIS : FRASES_DO_ATENDENTE, { nome: nome ? '*' + nome + '*' : 'uma pessoa da equipe' }) };
}
/** a primeira linha de quem vai atender (o cliente nunca lê) */
export const avisoDaEmocao = (e: Emocao, texto = ''): string => 'Urgência ALTA: ' + (casoDelicado(texto) ? 'o cliente ' + casoDelicado(texto) : { xingou: 'o cliente está com raiva', demora: 'o cliente reclama da demora', reclamou: 'o cliente está insatisfeito' }[e]);
