// A emoção do cliente na mensagem dele (23/12/2026, o Vitor: "se o cliente estressar, xingar ou comentário negativo, você sempre vai
// direcionar a um atendente o mais rápido possível"; "tenta treinar algo que entende a emoção do cliente na hora, se ele está com
// raiva ou seguindo o fluxo"). Pela frase, na hora, sem esperar a IA: xingou, reclamou da demora ou reclamou. Seguindo o fluxo: null.
// Na dúvida entre reclamação e assunto do dia a dia (reclamação trabalhista, taxa de lixo, cancelar contrato), é o assunto. Só a lógica.
// As 50 personas de teste (23/12/2026) ensinaram três coisas: a raiva com terceiros e o texto colado não são raiva com o escritório;
// a ameaça e a reclamação educada também são raiva; e o sofrimento é outra leitura (precisaDeAcolhimento), que vem antes da raiva.
import { foraDoHorario } from './whatsappAtendimento';
import { dizer, type Voz } from './whatsappJeitoDaSona';
import { casoDelicado, casosDelicados, citouUrgencia, falaDoCliente } from './whatsappTransbordo';

export type Emocao = 'xingou' | 'demora' | 'reclamou';
/** `interessado`: quem ainda não é cliente. "Quero mudar de contador" dele é venda, e o contador de quem ele reclama é o outro. */
export interface DaEmocao { interessado?: boolean }

/** o que usa as mesmas palavras e não é raiva: sai antes de olhar */
const DO_DIA_A_DIA = new RegExp([
  /\b(taxa|coleta|cesto|saco|recolhimento)s? d[eo] lixo\b|\blixo (hospitalar|reciclavel|industrial|eletronico)\b|\breclama(cao|coes|toria|torias) trabalhistas?\b|\b(nao|nem) (foi|e|esta|ta|achei|ficou) (tao |nada |muito )?(ruim|pessimo|horrivel|absurdo)\b|\b(nao|sem) (quero |queria )?(reclamar|reclamacao|reclamando)\b|\bdemora (quanto|muito)( tempo)? (pra|para)\b|\b(vai|pode|costuma) demorar( muito)?\b|\bdemora muito\?/,
  // "não tô brava com você não", "relaxa, n to bravo n" (as personas, 23/12/2026)
  /\b(nao|n|nem|num) (estou|to|tou|fiquei|sou|esta|ta) (\w+ )?(brav[oa]|irritad[oa]|chatead[oa]|nervos[oa]|estressad[oa]|put[oa]|com raiva|insatisfeit[oa]|reclamando|brigando|xingando)\b/,
  // "Compreendo. É lamentável, mas agradeço.": quem lamenta e agradece está se despedindo, não brigando
  /\b(lamentavel|uma pena|chato)( \w+){0,3} mas (eu )?(agradeco|obrigad[oa]|tudo bem|entendo|compreendo|sem problemas?)\b/,
].map(r => r.source).join('|'), 'g');

// A raiva com terceiros não é raiva com o escritório (as personas: "esse governo é um absurdo", "burocracia da porra", "o sistema da
// prefeitura é muito ruim"). Com quem é sempre outro (governo, banco, fornecedor, o contador de antes), a frase inteira perde as
// palavras de queixa, a não ser que fale do escritório; com o que pode ser erro daqui (imposto, taxa, preço), só a queixa colada nele
const OUTRO_CONTADOR = '(?:ex|antig[oa]|outr[oa]|ultim[oa]|atual|primeir[oa]) (?:contador\\w*|contabilidade|escritorio)|(?:contador\\w*|contabilidade|escritorio) (?:antig[oa]|anterior|passad[oa]|de antes|atual)';
const SEMPRE_OUTRO = 'govern\\w+|presidente|prefeit\\w+|politic\\w+|deputad\\w+|pais|brasil|receita(?: federal)?|fisco|sefaz|burocracia|leis?|legislacao|reforma tributaria|bancos?|bradesco|itau|santander|sicoob|sicredi|nubank|fornecedor\\w*|' + OUTRO_CONTADOR;
const TALVEZ_DAQUI = 'impost\\w+|tribut\\w+|taxas?|tarifas?|juros|precos?|aliquotas?|icms|iss|inss|fgts|irpf';
const O_CONTADOR_DELE = '(?:meu|minha|nosso|nossa) (?:contador\\w*|contabilidade|escritorio)';
const QUEIXA = '(?:absurd\\w*|vergonh\\w+|descaso|falta de (?:respeito|consideracao|profissionalismo|compromisso|educacao)|desrespeito|ridicul\\w+|pessim\\w+|horrivel|horriveis|lamentavel|inadmissivel|inaceitavel|revoltante|decepc\\w+|sacanagem|palhacada|lixo|porcaria|piada|desgraca|inferno|droga|ruim|ruins|fraco|porras?|caralhos?|krl|crl|merdas?|bostas?|pqp|cacete|ladr(?:ao|oes|a)|incompetentes?|corja|canalhas?|vagabund[oa]s?|safad[oa]s?|pilantras?|picaretas?|idiotas?|imbecil|imbecis|palhac[oa]s?|inutil|inuteis|burr[oa]s?|fdp|filh[oa]s? d[ae] (?:uma )?puta|desgracad[oa]s?)';
const SENTE = '(?:irritad[oa]|revoltad[oa]|indignad[oa]|put[oa]|brav[oa]|chatead[oa]|estressad[oa]|nervos[oa]|insatisfeit[oa]|com raiva|com odio|de saco cheio|cansad[oa])';
/** fala do escritório: aí a queixa pode ser com ele */
const DAQUI = /\b(voces|vcs|ces|voce|vc|tu|seus?|suas?|escritorio|atendimento|sona|robo|nads)\b/;
const SEM_SER_DAQUI = '(?! d[eoa] (?:voces|vcs|escritorio|contabilidade)\\b)';
const NO_MEIO = '(?: (?!voces\\b|vcs\\b|atendimento\\b|escritorio\\b|isso\\b|isto\\b)\\w+)';
function deTerceiros(interessado: boolean) {
  const sempre = SEMPRE_OUTRO + (interessado ? '|' + O_CONTADOR_DELE : '');
  const T = '(?:' + sempre + '|' + TALVEZ_DAQUI + ')' + SEM_SER_DAQUI;
  return {
    sempre: new RegExp('\\b(?:' + sempre + ')\\b'),
    // [o que fica, o que sai]: "esse imposto é um ABSURDO", "governo RIDÍCULO", "burocracia da PORRA", "que ABSURDO esse imposto", "IRRITADO com o banco"
    coladas: [
      [new RegExp('(\\b' + T + NO_MEIO + '{0,4}? (?:e|eh|sao|esta|ta|estao|tao|veio|vem|vieram|ficou|anda|virou|era|eram|foi|foram|so tem|tem|parece)(?: (?:um|uma|uns|umas|muito|mt|tao|bem|so|mesmo|realmente|mais|cada vez mais))*) ' + QUEIXA + '\\b', 'g'), '$1 '],
      [new RegExp('(\\b' + T + ' (?:d[aeo] )?)' + QUEIXA + '\\b', 'g'), '$1 '],
      [new RegExp('\\b' + QUEIXA + '((?: e| eh)?(?: (?!voces\\b|vcs\\b)\\w+){0,2}? (?:d?ess[ea]s?|d?est[ea]s?|[oa]s?|d[oa]s?|de|n?ess[ea]s?) ' + T + '\\b)', 'g'), ' $1'],
      [new RegExp('\\b' + SENTE + '( (?:com|d[eoa]s?|n[oa]s?|pel[oa]s?|por causa d[eoa]s?) (?:(?:ess[ea]s?|est[ea]s?|[oa]s?|meu|minha|tal) )?' + T + '\\b)', 'g'), ' $1'],
    ] as [RegExp, string][],
  };
}
const TERCEIROS = deTerceiros(false), TERCEIROS_DO_INTERESSADO = deTerceiros(true);
const TODA_QUEIXA = new RegExp('\\b' + QUEIXA + '\\b', 'g');
/** frase a frase, tira a queixa que é com outro; a frase curta logo depois ("Um absurdo.") segue a de antes */
function semRaivaDeTerceiros(frases: string[], interessado: boolean): string[] {
  const R = interessado ? TERCEIROS_DO_INTERESSADO : TERCEIROS;
  let antes = false;
  return frases.map(f => {
    let s = f;
    for (let i = 0; i < 2; i++) for (const [r, fica] of R.coladas) s = s.replace(r, fica);
    antes = !DAQUI.test(f) && (R.sempre.test(f) || (antes && f.split(' ').length <= 3));
    return antes ? s.replace(TODA_QUEIXA, ' ') : s;
  });
}

// rindo, o palavrão é gíria ("burocracia da porra kkkk"), a não ser que fale do escritório
const RISADA = /\bk{2,}\b|\b(?:rs){2,}\b|\b(?:ha|he|hua|hau){2,}h?\b|[😂🤣😅😆😹]/iu;
const GIRIA = /\b(porras?|caralhos?|krl|crl|merdas?|bostas?|pqp|cacete|puta que pariu|puta merda)\b/g;

const XINGOU = [
  /\b(porras?|caralhos?|krl|crl|merdas?|bostas?|pqp|vsf|vtnc|vtmnc|tnc|fdp|puta que pariu|puta merda|filh[oa]s? d[ae] (uma )?puta|vai (se|te|tomar no|pra puta|a merda)( f\w+| cu)?|se f(o|u)d\w*|toma(r)? no cu|foda se|fodase)\b/,
  /\b(idiotas?|imbecil|imbecis|otari[oa]s?|babacas?|arrombad[oa]s?|cuz(ao|oes|ona)|desgracad[oa]s?|vagabund[oa]s?|safad[oa]s?|pilantras?|picaretas?|ladr(ao|oes)|palhac[oa]s?|retardad[oa]s?|inutil|inuteis|incompetentes?|burr[oa]s? demais|sua? burr[oa]|seus? burros|robo burro|corja|canalhas?)\b/,
  /\b(voces|vcs|ces|vc|voce|isso|isto|esse \w+|essa \w+|atendimento) (e|sao|esta|ta|estao|tao|virou) (um |uma |uns |umas )?(lixo|desgraca|piada|porcaria)\b|\bque (lixo|desgraca|porcaria|inferno|palhacada)\b|\bpalhacada\b/,
  // "LIXO DE ESCRITORIO", "UM LIXO, NINGUEM RESOLVEU NADA" (as personas)
  /\b(lixo|porcaria|droga|desgraca) de (escritorio|contabilidade|atendimento|servico|suporte|contador\w*|robo|empresa)\b|\b(um|uma) (lixo|porcaria)\b/,
];
const DEMORA = [
  /\b(que|quanta) demora\b|\bdemora(ndo)? (demais|do caramba|da peste|absurda|tanto|pra caramba)\b|\b(esta|ta|estao|tao|voces|vcs) demora(m|ndo)( muito| demais)?\b|\bdemora(ram|m)? (pra|para) (responder|atender|me atender|resolver)\b/,
  /\bate (agora|hoje) (nada|ninguem|nao)\b|\b(estou|to|tou) (te |a |ha )?(esperando|aguardando) (ha|a|faz|desde|tem) \w+|\b(faz|tem|ha) (horas|dias|semanas|meses) que\b.*\b(espero|esperando|pedi|pedindo|aguardo|aguardando|ninguem)\b/,
  /\bninguem (me |nos )?(responde|respondeu|atende|atendeu|resolve|resolveu|retorna|retornou|fala nada|faz nada|(da|deu|dava) (retorno|resposta|satisfacao|atencao))\b|\b(voces|vcs) (nunca|nao) (me )?(respondem|atendem|retornam|responderam|retornaram)\b/,
  /\b(ja|e) (pedi|falei|mandei|liguei|perguntei|cobrei|expliquei|e a)\b.*\b(varias|mil|trocentas|[2-9]|duas|tres|quatro|cinco|dez|muitas|inumeras) (vezes|x)\b|\b(segunda|terceira|quarta|quinta|decima|milesima) vez que (eu )?(peco|falo|mando|pergunto|cobro|ligo|estou|to)\b/,
  // "demoraram muito para me responder", "demorou demais e não resolveu", "esperando a guia desde o dia 10" (as personas)
  /\bdemora(ram|m|ndo) (muito |demais |tanto )?(pra|para) (me |nos )?(responder|atender|resolver|retornar|mandar|enviar)\b|\bdemor(ou|aram) (demais|tanto|uma eternidade)\b|\b(esperando|aguardando)( \w+){0,3} (desde|(ha|faz) (mais de )?(\d+|dias|semanas|meses|horas|tempo))\b/,
  // a ironia que tem marca: "nota 10 pela demora", "que eficiência, só 13 dias", "sem pressa nenhuma, o vencimento é só hoje"
  /\b(parabens|nota (10|dez|mil)|obrigad[oa]) (pela|pelo|por) (a |essa |tanta )?(demora|atraso|espera|enrolacao|descaso)\b|\b(rapidez|eficiencia|agilidade|maravilha)\b.*\b(so|apenas) (\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta) (dias?|semanas?|mes|meses|horas?)\b|\bque (maravilha|delicia|beleza|otimo|bom) (esperar|ficar esperando|aguardar)\b|\bnao tenho (mais )?nada (pra|para) fazer( da vida)?\b|\bsem pressa nenhuma\b.*\b(venc\w+|prazo)\b|\b(voces|vcs) (prometeram|ficaram de \w+)\b.*\b(semana passada|ontem|anteontem|mes passado|ha (dias|semanas)|e nada|ate agora)\b/,
];
const QUER = '(vou|quero|queria|to pensando em|estou pensando em|penso em|pensando em|acho que vou)';
/** "quero mudar de contador": de quem é cliente, é queixa; de quem ainda não é, é o assunto dele */
const TROCAR_DE_CONTADOR = new RegExp('\\b' + QUER + ' (trocar|mudar|sair|cancelar) (de|da|do|com|o|a) (contador\\w*|contabilidade|escritorio)\\b');
/** "quero cancelar o contrato com vocês", "vou rescindir com o escritório" */
const SAIR_DAQUI = new RegExp('\\b' + QUER + ' ((trocar|mudar|sair) (de|da|do) (voces|vcs)|(cancelar|rescindir|encerrar|romper) ((o |meu |nosso |esse |este )?contrato )?com (voces|vcs|o escritorio|a contabilidade|ess[ea] (escritorio|contabilidade)))\\b');
/** ele mesmo diz que quer vir para cá: "quanto vocês cobram?", "quero contratar vocês" */
const QUER_SER_CLIENTE = /\bquanto (voces |vcs |vc |ces )?(cobra\w*|custa|fica|sai)\b|\bqual (e )?(o )?(valor|preco|honorario)\b|\b(orcamento|proposta|mensalidade|honorarios?)\b|\bquero (contratar|ser cliente)\b|\b(vir|ir|passar|mudar|trocar) (pra|para|com) (voces|vcs|ca|ai)\b|\b(sou|somos) cliente de outr[oa]\b|\bnao (sou|somos) cliente\b/;
const INSATISFEITO = /\bnao (estou|to|tou|fiquei|estamos|ficamos|ando) (nada |muito |nem um pouco |mais )?(satisfeit[oa]s?|content[ea]s?|feliz|felizes)\b|\binsatisf\w+\b/;
const RECLAMOU = [
  // "te mandei uma mensagem e você ignorou" (28/12/2026)
  /\b(voces?|vcs?|me|sona) (me |nem |so )?ignor(ou|aram|ando)\b|\bignor(ou|aram) (a )?minhas?\b/,
  /\b(absurdo|vergonha|vergonhoso|descaso|falta de (respeito|consideracao|profissionalismo|compromisso|educacao)|desrespeito|ridicul[oa]s?|pessim[oa]s?|horrivel|horriveis|lamentavel|inadmissivel|inaceitavel|revoltante|decepcao|decepcionad[oa]|decepcionante|sacanagem)\b/,
  /\b(estou|to|tou|fiquei|ando|ja estou|ja to|bem|muito) (muito |bem |super |ja |ficando |mega )?(irritad[oa]|estressad[oa]|nervos[oa]|revoltad[oa]|indignad[oa]|put[oa]|bravo|brava|chatead[oa]|insatisfeit[oa]|com raiva|com odio|de saco cheio|cansad[oa] (disso|de esperar|de pedir|de falar|de cobrar|de voces|de vcs))\b|\b(com raiva|saco cheio|me irrita|me estressa|paciencia (acabou|esgotou)|perdi a paciencia|perdendo a paciencia|sem paciencia|haja paciencia)\b/,
  /\b(nao aguento mais|cansei (disso|de|dessa|desse|ja)|cansei$|ja deu$|chega disso|assim nao da|desse jeito nao da|nao da mais)\b/,
  /\b(voces|vcs) (nunca|nao) (resolvem|prestam|servem|ajudam|cumprem|sabem (de )?nada|fazem nada|fazem (isso )?direito)\b|\b(voces|vcs) (so|sempre) (erram|enrolam|mentem|atrapalham|atrasam)\b|\b(voces|vcs) (erraram|mentiram|me enrolaram|estao me enrolando|tao me enrolando)\b/,
  /\b(erraram|errou|errad[oa]s?) (de novo|outra vez|novamente|mais uma vez)\b|\bde novo (isso|esse erro|errado)\b|\b(nao resolve(m|u|ram)?|nao adianta|nao serve|nao presta) ?(nada|pra nada|falar|pedir)\b/,
  /\b(nao gostei|nao estou gostando|nao to gostando|odiei|detestei)\b|\b(atendimento|servico|trabalho|suporte|escritorio|robo|sistema|voces|vcs)( \w+){0,2} (e |esta |ta |foi |muito |bem |super |horrivelmente )*(ruim|ruins|fraco|chato|chata|mal feito|a desejar|uma droga|decep\w+)\b|\bmuito ruim (o |esse |este |a )?(atendimento|servico|trabalho|suporte)\b|\bque droga\b/,
  /\b(odeio|nao quero|nao vou) (falar|conversar|ficar falando) com (robo|maquina|gravacao)\b|\b(voce|vc) (nao (esta |ta )?(entende|entendendo|entendeu) nada|nao serve|nao me ajuda)\b/,
  // a reclamação firme e educada (as personas): "não estou satisfeita, as guias atrasaram três vezes", "por culpa de vocês", "exijo uma explicação"
  /\b(guias?|impostos?|boletos?|folhas?|holerites?|notas?|balancetes?|documentos?|voces|vcs)( \w+){0,2} atras(ou|aram|am)( \w+){0,3} (vezes|de novo|outra vez|novamente)\b/,
  /\bculpa (e |foi )?(de (voces|vcs|voce|vc)|sua|d[oa] (escritorio|contabilidade)|dess[ea] (escritorio|contabilidade))\b|\b(prejuizo|multa)( \w+){0,3} por (causa|erro) (de (voces|vcs)|d[oa] (escritorio|contabilidade))\b|\bexijo\b|\bquero que (voces |vcs )?(revejam|corrijam|refacam|consertem|arrumem)\b|\b(voces|vcs|ninguem|e) nao resolve(u|ram)\b/,
];
// 👎 saiu daqui: sozinho, é a resposta "não" (as personas)
const EMOJI_DE_RAIVA = /[😡🤬😠👿💩🖕😤]/u;

const limpa = (f: string): string => f.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1').replace(/[^a-z0-9?]+/g, ' ').replace(/\s*\?+/g, '?').trim();
/** o texto dele pronto para ler: sem o que foi colado, sem a queixa com terceiros e sem o que é do dia a dia */
function paraLer(texto: string, interessado: boolean): { cru: string; t: string } {
  const cru = falaDoCliente(String(texto || ''));
  const frases = cru.split(/(?<=\?)\s+|[.!;\n]+/).map(limpa).filter(Boolean);
  let t = semRaivaDeTerceiros(frases, interessado).join(' ').replace(DO_DIA_A_DIA, ' ').replace(/\?/g, ' ').replace(/\s+/g, ' ').trim();
  if (RISADA.test(cru) && !DAQUI.test(t)) t = t.replace(GIRIA, ' ').replace(/\s+/g, ' ').trim();
  return { cru, t };
}
/** quer sair do escritório (ou trocar de contador, e não é o interessado perguntando o preço) */
const querSair = (t: string, interessado: boolean): boolean => SAIR_DAQUI.test(t) || (!interessado && TROCAR_DE_CONTADOR.test(t) && !QUER_SER_CLIENTE.test(t));

/**
 * null = seguindo o fluxo. A ameaça (Procon, justiça, CRC, polícia, rede social) também é caso de passar na hora.
 * Só a fala dele conta: o e-mail colado e a queixa com o governo, o banco ou o contador de antes não são raiva com o escritório.
 */
export function emocaoDoCliente(texto: string, { interessado = false }: DaEmocao = {}): Emocao | null {
  const { cru, t } = paraLer(texto, interessado);
  if (XINGOU.some(r => r.test(t)) || /[🤬🖕]/u.test(cru)) return 'xingou';
  // quem diz que não está satisfeito ou que vai sair reclama do escritório, mesmo citando a demora no meio
  if (INSATISFEITO.test(t) || querSair(t, interessado)) return 'reclamou';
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
/**
 * A primeira linha de quem vai atender (o cliente nunca lê): o motivo, todas as ameaças ("falou em Procon e em Reclame Aqui") e, em
 * maiúsculas, as palavras de urgência que ele usou (", citou MULTA e VENCE HOJE").
 */
export const avisoDaEmocao = (e: Emocao, texto = ''): string => {
  const delicado = casosDelicados(texto), { t } = paraLer(texto, false);
  const sai = SAIR_DAQUI.test(t) || /\b(rescindir|cancelar|encerrar|romper) (o |meu |nosso |esse |este )?contrato\b/.test(t) ? ' e fala em encerrar o contrato' : TROCAR_DE_CONTADOR.test(t) ? ' e fala em trocar de contador' : '';
  return 'Urgência ALTA: ' + (delicado ? 'o cliente ' + delicado : { xingou: 'o cliente está com raiva', demora: 'o cliente reclama da demora', reclamou: 'o cliente está insatisfeito' }[e] + sai) + citouUrgencia(texto);
};

// O sofrimento não é raiva (as personas, 23/12/2026: "to desesperado, as dívidas tão me matando" recebeu "Boa tarde, tudo bem?", e
// "to pensando em fazer besteira" ficou sem resposta). Leitura separada: ela acolhe com cuidado, sem carinha, sem minimizar e sem
// conselho, e passa a uma pessoa na hora. `grave` = fala de se machucar ou de sumir: quem atende liga para ele.
export type Acolhimento = 'aflito' | 'grave';
const GRAVE = [
  /\b(vou|vo|quero|queria|posso|capaz de|pensando em|penso em|pensei em|vontade de|acabar|acabo) (\w+ ){0,2}?faz(er|endo) (uma |alguma )?(besteira|bobagem|loucura|bobeira)\b(?! (n[oa]s?|com [oa]s?|d[oa]s?) (nota|notas|declaracao|lancamento|imposto|guia|sistema|folha|contrato|boleto|planilha|cadastro)\b)/,
  /\b(vou|quero|queria|prefiro|penso em|pensando em|pensei em|vontade de|so penso em|melhor) (eu )?(me matar|sumir|desaparecer|acabar com tudo|acabar com (a )?minha vida|tirar (a )?minha vida|dar (um )?fim (em|n[ao]) (tudo|minha vida)|me jogar)\b(?! (de|com|d[aeo]s?) )/,
  /\b(quero|queria|prefiro|penso em|pensando em|pensei em|vontade de|so penso em|melhor) (eu )?morrer\b(?! de )/,
  /\bnao (quero|aguento|consigo|vejo sentido em|tenho vontade de) (mais )?viver\b|\bnao aguento mais (viver|essa vida|a vida|minha vida)\b|\bnao vejo (mais )?(saida|sentido)\b|\bsuicid\w+\b|\b(a vida|viver) nao (tem|faz) (mais )?sentido\b/,
];
const AFLITO = [
  /\b(estou|to|tou|ando|fiquei|ficando) (muito |tao |bem |super |mega |completamente |totalmente )?(desesperad[oa]|aflit[oa]|angustiad[oa]|apavorad[oa]|em panico|em desespero|sem chao|sem rumo|arrasad[oa]|destruid[oa]|no fundo do poco|deprimid[oa]|com depressao|abalad[oa]|sem saida|sem dormir|falid[oa]|triste|chorando(?! de rir))\b|\bque desespero\b/,
  /\bnao sei mais (o que|oq|como|a quem|pra quem|para quem|pra onde|para onde)\b/,
  /\b(me matando|acabando comigo|me enlouquecendo|tirando (o )?meu sono)\b/,
  /\b(empresa|firma|loja|negocio|oficina|comercio)( \w+)? (ta|esta|vai) (quebrando|falindo|afundando|quebrar|falir|fechar as portas)\b|\bindo (a|pra|para a) falencia\b|\b(vou|vamos) (quebrar|falir|perder tudo)\b|\bperdi tudo\b/,
  /\bperdi (o |a )?(meu|minha) (marido|esposa|esposo|mulher|pai|mae|filh[oa]|irma|irmao|soci[oa]|companheir[oa]|namorad[oa])\b|\b(meu|minha) (marido|esposa|esposo|mulher|pai|mae|filh[oa]|irma|irmao|soci[oa]|companheir[oa]) (faleceu|morreu|se foi|partiu)\b|\bfiquei viuv[oa]\b|\b(estou|to|estamos) de luto\b/,
  /\bpelo amor de deus\b.*\b(me ajud\w+|ajuda|socorro|medo)\b|\b(me ajud\w+|socorro)\b.*\bpelo amor de deus\b|\bsocorro\b/,
  /\b(tenho|to com|estou com) (muito |tanto )?medo de (perder|ser pres[oa]|ir pres[oa]|falir|quebrar)\b|\bmorrendo de medo\b|\b(to|estou) com muito medo\b/,
  /\b(mulher|marido|esposa|esposo) (ta pra|esta pra|vai|quer|ameaca) me (largar|deixar)\b/,
];
/** null = não é o caso. O `grave` vem antes de tudo, até da raiva; o `aflito`, só quando não há raiva (quem ri não está aflito). */
export function precisaDeAcolhimento(texto: string): Acolhimento | null {
  const cru = falaDoCliente(String(texto || '')), t = limpa(cru).replace(/\?/g, ' ').replace(/\s+/g, ' ').trim();
  if (GRAVE.some(r => r.test(t))) return 'grave';
  return !RISADA.test(cru) && AFLITO.some(r => r.test(t)) ? 'aflito' : null;
}
/** primeiro ela acolhe: sem carinha, sem dizer que vai passar, sem conselho e sem telefone */
export const FRASES_DO_ACOLHIMENTO: Record<Acolhimento, readonly string[]> = {
  aflito: [
    'Sinto muito que você esteja passando por isso.',
    'Poxa, imagino como isso está pesado para você.',
    'Eu entendo a sua aflição, e a gente vai olhar isso junto com você.',
    'Obrigada por me contar, eu sei que não é fácil.',
    'Sinto muito por esse momento difícil, de verdade.',
  ],
  grave: [
    'Eu sinto muito que você esteja se sentindo assim, obrigada por me contar.',
    'O que você está sentindo importa muito para a gente.',
    'Sinto muito por tudo isso que está pesando em você, de verdade.',
  ],
};
/** e chama uma pessoa na hora */
export const FRASES_DA_PESSOA_NO_ACOLHIMENTO: Record<Acolhimento, readonly string[]> = {
  aflito: [
    'Vou chamar {nome} agora para ver isso com você.',
    'Vou te passar agora para {nome}, para cuidar disso com você.',
    'Quero que você tenha ajuda logo, vou chamar {nome} agora.',
  ],
  grave: [
    'Estou chamando {nome} agora, para falar com você com toda a atenção.',
    'Vou pedir para {nome} falar com você agora mesmo.',
    'Quero que você tenha com quem conversar, estou chamando {nome} agora.',
  ],
};
/** com o escritório fechado, sem prometer "agora" */
export const FRASES_DA_PESSOA_NO_ACOLHIMENTO_DEPOIS: Record<Acolhimento, readonly string[]> = {
  aflito: [
    'O escritório está fechado agora, mas deixei o seu caso como prioridade para {nome}.',
    'Agora o escritório está fechado, e vou pedir para {nome} te procurar assim que abrir.',
  ],
  grave: [
    'O escritório está fechado agora, mas pedi para {nome} te procurar o quanto antes.',
    'Agora o escritório está fechado, e deixei o seu caso em primeiro lugar para {nome}.',
  ],
};
/** As duas mensagens do acolhimento, no mesmo formato do `acolher` (`nome` vazio = alguém da equipe). */
export function acolherAflicao(nivel: Acolhimento, nome: string, agora: number, voz: Voz): { responder: string; depois: string } {
  const responder = dizer(voz, FRASES_DO_ACOLHIMENTO[nivel]);
  return { responder, depois: dizer(voz, (foraDoHorario(agora) ? FRASES_DA_PESSOA_NO_ACOLHIMENTO_DEPOIS : FRASES_DA_PESSOA_NO_ACOLHIMENTO)[nivel], { nome: nome ? '*' + nome + '*' : 'uma pessoa da equipe' }) };
}
/** a primeira linha de quem vai atender (o cliente nunca lê) */
export const avisoDoAcolhimento = (nivel: Acolhimento, texto = ''): string =>
  'Urgência ALTA: ' + (nivel === 'grave' ? 'o cliente parece estar muito abalado, ligue para ele' : 'o cliente está aflito e precisa de atenção' + citouUrgencia(texto));
