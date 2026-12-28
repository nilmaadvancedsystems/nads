// A consultoria vendida pelo chat (23/12/2026, o Vitor: "monetizar diretamente pelo chat, principalmente na questão das dúvidas e
// abertura de empresa, que dá pra marcar uma consultoria usando diretamente o chat e fazendo um fluxo de venda para esse potencial
// cliente, um fluxo que ele siga e assina a consultoria no final de tudo"). O caminho: o tema, o que é e quanto custa, se ele quer
// reservar, o dia, o nome e, no fim, a confirmação por escrito (a "assinatura"). Confirmado, vai para a Dona com tudo anotado.
// O preço, a duração, o formato e o pagamento são do escritório: ficam em config/whatsapp › consultoria, e a Sona nunca inventa.
// Sem `ativa`, ela não oferece nada: quem pede consultoria vai direto para a Dona.
// Anda no mesmo `detalhe` do balancete (whatsappDocumento.ts), como os impostos e a empresa. Só a lógica.
import { dizer, noMeioDaFrase, type Voz } from './whatsappJeitoDaSona';
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import { simOuNao } from './whatsappEmpresa';
import type { Detalhe, PassoDoDetalhe } from './whatsappDocumento';

/** O que o escritório vende: tudo escrito por ele, como a Sona vai dizer. */
export interface OfertaDeConsultoria {
  ativa: boolean;
  /** "R$ 350,00" */
  valor: string;
  /** "1 hora" */
  duracao: string;
  /** "por vídeo ou aqui no escritório" */
  formato: string;
  /** "por Pix, na hora de confirmar o horário" */
  pagamento: string;
}
export const SEM_CONSULTORIA: OfertaDeConsultoria = { ativa: false, valor: '', duracao: '', formato: '', pagamento: '' };
const curto = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** config/whatsapp › consultoria → a oferta; sem o campo, desligada */
export function lerConsultoria(v: unknown): OfertaDeConsultoria {
  if (!v || typeof v !== 'object') return { ...SEM_CONSULTORIA };
  const x = v as Record<string, unknown>;
  return { ativa: x.ativa === true, valor: curto(x.valor, 40), duracao: curto(x.duracao, 40), formato: curto(x.formato, 80), pagamento: curto(x.pagamento, 120) };
}

export interface Consultoria {
  /** o rótulo do tema, ou o que ele escreveu em "Outro tema" */
  tema?: string;
  /** já ouviu o que é e quanto custa */
  viu?: boolean;
  /** quer reservar? */
  quer?: boolean;
  /** o dia e o período, como ele escreveu */
  quando?: string;
  nome?: string;
  /** disse só o primeiro nome: ela pede o completo uma vez e segue */
  primeiroNome?: string;
  /** confirmou por escrito, e a que horas */
  assinou?: boolean;
  assinouEm?: number;
  /** o valor que ele ouviu e aceitou */
  valor?: string;
  /** não entendi a resposta uma vez */
  tentou?: boolean;
  /** de onde veio: do menu, de uma dúvida ou da abertura de empresa (aí o "não" segue para a Dona, como antes) */
  de?: 'menu' | 'duvida' | 'empresa';
  /** disse "não" à confirmação e ela perguntou se quer outro dia (o caminho de antes; hoje o "não" encerra) */
  outroDia?: boolean;
  /** achou caro: ela perguntou se quer que a Dona veja valor e condições com ele */
  perguntei?: 'condicoes';
  /** o que ele perguntou e só o escritório combina (desconto, remarcação, nota): vai no resumo, para a Dona saber */
  combinar?: string[];
}
const OUTRO_TEMA = 'Outro tema';
// o rótulo, como entra na frase ("sobre a abertura da sua empresa"), o que ele leva e como se acha no que ele escreve (sem acento)
const TEMAS: readonly { rotulo: string; sobre: string; curto: string; leva: string; dito: RegExp }[] = [
  { rotulo: 'Abrir minha empresa', sobre: 'a abertura da sua empresa', curto: 'abertura de empresa', leva: 'Você sai sabendo o melhor tipo de empresa para o seu caso, quanto vai pagar de imposto e o passo a passo para abrir', dito: /\b(abrir|abertura|constituir)\b/ },
  { rotulo: 'Reforma tributária', sobre: 'a reforma tributária', curto: 'reforma tributária', leva: 'Você sai sabendo o que muda na sua empresa, no preço e no caixa, e o que precisa arrumar antes', dito: /\breforma\b|\bcbs\b|\bibs\b|\bsplit\b/ },
  { rotulo: 'Pagar menos imposto', sobre: 'como pagar menos imposto', curto: 'pagar menos imposto', leva: 'Você sai com a comparação dos regimes para a sua empresa e o caminho para pagar só o que é devido, dentro da lei', dito: /\b(pagar menos|reduzir|economizar|planejamento tributario|regime tributario|menos impostos?)\b/ },
  { rotulo: 'Organizar minha empresa', sobre: 'a organização da sua empresa', curto: 'organização da empresa', leva: 'Você sai com um retrato das finanças da empresa, do pró-labore e dos lucros, e o que ajustar primeiro', dito: /\b(organizar|financas|financeiro|pro labore|lucros?|fluxo de caixa|gestao)\b/ },
];
const ROTULOS: readonly string[] = [...TEMAS.map(t => t.rotulo), OUTRO_TEMA];
/** as enquetes daqui; o resto ele responde escrevendo */
export const ENQUETES_DA_CONSULTORIA = ['tema'] as const satisfies readonly TipoDaEnquete[];

export const FRASES_DA_CONSULTORIA = {
  tema: ['Sobre o que você quer conversar na consultoria?'],
  temaDeNovo: ['Me conta de novo, sobre o que seria a consultoria?'],
  qualTema: ['Me conta em poucas palavras, qual seria o tema?'],
  li: ['Ótima escolha 😊', 'Que bom, esse tema ajuda muito 😊', 'Boa, vamos falar disso'],
  // {duracao}, {formato}, {quem} = "a Nilma"
  oQueE: ['A consultoria é uma conversa de {duracao} com {quem}, {formato}', 'É uma conversa de {duracao} com {quem}, {formato}'],
  oQueESoTempo: ['A consultoria é uma conversa de {duracao} com {quem}, só sobre o seu caso', 'É uma conversa de {duracao} com {quem}, só sobre o seu caso'],
  oQueESoFormato: ['A consultoria é uma conversa com {quem}, {formato}', 'É uma conversa com {quem}, {formato}'],
  oQueESemTempo: ['A consultoria é uma conversa com {quem}, só sobre o seu caso', 'É uma conversa com {quem}, só sobre o seu caso'],
  valor: ['O investimento é de {valor}', 'O valor da consultoria é {valor}'],
  semValor: ['O valor quem te passa é {quem}, antes de marcar, sem compromisso'],
  reservo: ['Quer que eu reserve um horário para você?', 'Posso reservar um horário para você?'],
  quando: ['Qual dia e período ficam melhores para você?', 'Me conta, qual dia e período ficam bons para você?'],
  // o dia que ele disse já passou ("ontem", "20/12" no dia 23)
  quandoPassou: ['Esse dia já passou, qual outro dia fica bom para você?', 'Acho que esse dia já passou, me diz outro que fique bom para você?'],
  // "tem horário sábado?": a agenda é do escritório
  agenda: ['Os horários quem acerta com você é {quem}', 'Quem vê os horários com você é {quem}'],
  nome: ['E qual é o seu nome completo, para eu deixar reservado?', 'Me diz o seu nome completo, para eu anotar na reserva?'],
  nomeCompleto: ['Pode me dizer o seu nome completo?', 'E o seu sobrenome, qual é?'],
  // {tema}, {quando}, {quem}, {nome}
  resumo: ['Vou deixar anotado assim, consultoria sobre {tema}, {quando}, com {quem}, em nome de {nome}', 'Ficou assim, consultoria sobre {tema}, {quando}, com {quem}, em nome de {nome}'],
  paga: ['O investimento é de {valor}, {pagamento}'],
  pagaSoValor: ['O investimento é de {valor}'],
  pagaSemValor: ['O valor quem te passa é {quem}, antes de fechar o horário'],
  assina: ['Posso confirmar a sua consultoria?', 'Posso deixar a sua consultoria confirmada?'],
  // sem o valor do escritório, o que ele confirma é o pedido
  assinaSemValor: ['Posso confirmar o seu pedido de consultoria?', 'Posso deixar o seu pedido de consultoria confirmado?'],
  // "acho que sim", "pode ser": a confirmação é a assinatura, e ela só aceita o sim firme
  firme: ['Sem pressa, eu só confirmo com a sua certeza', 'Fica à vontade, eu só confirmo quando você tiver certeza'],
  porEscrito: ['Preciso da sua resposta por escrito, para ficar registrado'],
  naoConfirmei: ['Tudo bem, não confirmei nada', 'Sem problema, deixei sem confirmar'],
  porta: ['Se quiser mudar o dia ou marcar depois, é só me chamar 😊', 'Quando quiser marcar, é só me chamar 😊'],
  querOutroDia: ['Você prefere escolher outro dia?'],
  naoEntendi: ['Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho', 'Acho que não peguei direito o que você escreveu'],
  // as respostas às perguntas dele no meio da venda
  doValor: ['O investimento é de {valor}'],
  doValorSem: ['O valor quem te passa é {quem}, antes de marcar'],
  doPagamento: ['O pagamento é {pagamento}'],
  doPagamentoSem: ['A forma de pagamento {quem} combina com você'],
  doParcela: ['Parcelamento quem combina é {quem}, vou deixar a sua pergunta anotada', 'Sobre parcelar quem vê com você é {quem}, vou anotar que você perguntou'],
  doFormato: ['A conversa é {formato}'],
  doFormatoSem: ['Se é online ou presencial, {quem} combina com você'],
  doTempo: ['A conversa dura {duracao}'],
  doTempoSem: ['O tempo da conversa {quem} combina com você'],
  // o que só o escritório combina: ela diz quem combina, anota para a Dona e segue, sem prometer
  doDesconto: ['Desconto quem combina é {quem}, vou deixar a sua pergunta anotada', 'Sobre desconto quem vê com você é {quem}, vou anotar que você perguntou'],
  doQuem: ['A consultoria é com {quem}'],
  daNota: ['Sobre a nota fiscal quem confirma é {quem}, vou deixar a sua pergunta anotada', 'A nota fiscal quem vê com você é {quem}, vou anotar que você perguntou'],
  doRemarcar: ['Remarcar ou cancelar quem combina é {quem}, vou deixar a sua pergunta anotada', 'Sobre remarcar quem vê com você é {quem}, vou anotar que você perguntou'],
  daGarantia: ['Isso quem combina com você é {quem}, vou deixar a sua pergunta anotada', 'Quem vê isso com você é {quem}, vou anotar a sua pergunta'],
  doLevar: ['O que você precisa levar quem te passa é {quem}, vou deixar a sua pergunta anotada', 'Quem te passa o que levar é {quem}, vou anotar a sua pergunta'],
  // "tá caro": ela acolhe e oferece a pessoa, sem repetir o preço nem a pergunta de antes
  entendo: ['Eu entendo você', 'Eu te entendo, obrigada por me dizer'],
  condicoes: ['Quer que eu chame {quem} para ver valor e condições com você?'],
  // {nome} = "a Nilma": confirmado, ela acerta o horário
  fechou: ['Prontinho, sua consultoria está confirmada, {nome} já vem acertar o horário com você 😊', 'Consultoria confirmada, {nome} vai te chamar para acertar o horário 😊', 'Tudo certo, deixei confirmado, {nome} já vem combinar o horário com você 😊'],
  fechouSemValor: ['Prontinho, seu pedido está anotado, {nome} já vem te passar o valor e acertar o horário 😊', 'Pedido anotado, {nome} vai te chamar para passar o valor e combinar o horário 😊'],
  // sem a oferta ligada: só encaminha
  pediu: ['Quem cuida das consultorias é {nome}, já vou te encaminhar 😊', 'Isso é com {nome}, irei te encaminhar', 'Quem faz as consultorias é {nome}, vou te encaminhar agora'],
  tchau: ['Tudo bem, quando quiser marcar é só me chamar 😊', 'Sem problema, fico à disposição, quando quiser é só mandar uma mensagem 😊', 'Certo, se mudar de ideia é só me chamar 😊'],
  // o convite, depois de uma dúvida ou na abertura de empresa: {sobre} = "a reforma tributária"
  convite: ['Se quiser olhar {sobre} com calma, dá para marcar uma consultoria', 'Para ver {sobre} com os números do seu negócio, dá para marcar uma consultoria'],
  conto: ['Quer que eu te conte como funciona?', 'Quer saber como funciona?'],
} as const;
type Frase = keyof typeof FRASES_DA_CONSULTORIA;
const frase = (qual: Frase, voz: Voz, trocas: Record<string, string> = {}): string => dizer(voz, FRASES_DA_CONSULTORIA[qual], trocas);
const A_EQUIPE = 'a nossa equipe';
const A_COMBINAR = 'em um dia a combinar';

// ---------- o que ele escreveu ----------
const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const PEDIU = /\bconsultorias?\b|\bplanejamento tributario\b|\b(consulta|reuniao|conversa|horario) com (o |a |um |uma )?(contador|contadora|especialista)\b|\bmarcar uma (consulta|reuniao)\b/;
/** "quero uma consultoria", "vocês fazem planejamento tributário?", "dá para marcar uma consulta com a contadora?" ("não quero consultoria" não pede) */
export const pediuConsultoria = (texto: string): boolean => {
  const t = limpo(texto);
  return PEDIU.test(t) && !/\b(nao|nem|sem) (quero|queria|preciso|gostaria|tenho interesse)\b/.test(t);
};
const temaDito = (t: string): string | undefined => { const x = TEMAS.filter(k => k.dito.test(t)); return x.length === 1 ? x[0]!.rotulo : undefined; };
/** o tema da lista de que o texto fala ("abrir empresa" → "Abrir minha empresa"); sem um só, undefined */
export const temaDaConsultoria = (texto: string): string | undefined => temaDito(limpo(texto));
const doTema = (c: Consultoria) => TEMAS.find(t => t.rotulo === c.tema);
const texto80 = (t: string): string => t.replace(/\s+/g, ' ').trim().replace(/[.!?…,;]+$/, '').trim().slice(0, 80);
/** o que ele escreveu, para entrar numa frase dela: sem aspas, dois-pontos nem exclamação, e a hora como "14h30" */
const dele = (t: string, max = 80): string => texto80(t.replace(/(\d{1,2}):(\d{2})/g, '$1h$2').replace(/["“”'‘’:!{}]/g, ' ')).slice(0, max).trim();
/** "quero falar sobre a folha de pagamento" → "a folha de pagamento" */
const temaLivre = (texto: string): string => texto80(texto)
  .replace(/^(eu )?(queria|quero|gostaria de|preciso( de)?)( (falar|conversar|saber|entender|ver|tirar (uma |umas )?d[uú]vidas?))?( mais)? (?=\S)/i, '')
  .replace(/^((é|e|eh|seria|ser[aá]) )?(uma )?(consultoria )?((sobre|acerca d[eoa]|a respeito d[eoa]|para|pra) )?(?=\S)/i, '').trim();
/** o tema como ela diz: o da lista, o dele se for curto, ou "o que você me contou" (a pergunta comprida fica só para quem atende) */
const sobre = (c: Consultoria): string => {
  const daLista = doTema(c)?.sobre;
  if (daLista || !c.tema) return daLista || 'o seu caso';
  const t = dele(c.tema, 200);
  return !t || t.length > 50 || /\?/.test(c.tema) ? 'o que você me contou' : noMeioDaFrase(t);
};

// o que ele pergunta no meio da venda: o que a oferta responde (valor, pagamento, formato, tempo) e o que só o escritório combina
type Pergunta = 'desconto' | 'valor' | 'parcela' | 'pagamento' | 'formato' | 'tempo' | 'quem' | 'nota' | 'remarcar' | 'garantia' | 'levar';
const PERGUNTAS: readonly [Pergunta, RegExp][] = [
  ['desconto', /\b(descontos?|abatimento|por menos|mais barato|(melhorar|baixar|diminuir) (o |esse |um pouco o )?(valor|preco)|negoci\w+|promoc\w+|cupom)\b/],
  ['valor', /\b(quanto (custa|e|fica|sai|seria|vai custar|vou pagar|cobra\w*)|qto (custa|e|fica|sai)|qual (o |e o |seria o )?(valor|preco|investimento)|valor|preco|investimento|e car[oa])\b/],
  ['parcela', /\b(parcel\w+|dividi\w+|em \d+ ?x|\d+ vezes)\b/],
  ['pagamento', /\b(como (eu |que eu |que |se )?(pago|paga|pagar)|pag[oa] como|(formas?|meios?) de (pagamento|pagar)|como (e|seria|fica|funciona) o pagamento|pagamento (e |seria |pode ser )?(antes|depois|adiantado|na hora|a vista|como)|(aceit\w+|pode ser|pagar|pago|paga|tem|e|so) (no |na |por |com |em |via )?(pix|cartao|boleto|transferencia|dinheiro|credito|debito))\b|^(pix|cartao|boleto)$/],
  ['formato', /\b(online|on line|presencial|video|videochamada|chamada|pessoalmente|onde (e|seria|fica|vai ser)|por onde|meet|zoom|no escritorio|(tem|tenho|preciso|precisa) (que |de )?ir)\b/],
  ['tempo', /\b(quanto tempo|quantas horas|quantos minutos|dura(cao)?|demora\w*)\b/],
  ['quem', /\bcom quem\b|\bquem (e que |que )?(atende|faz|vai|da|seria|conduz|me atende)\b|^e com (o|a|voce|voces|um|uma)\b/],
  ['nota', /\b((voces|vcs|tem|sai|vem|com|dao|emitem|emite|fornecem|passam|mandam) (a |uma |com |de )?(nota|notas|nf|nfse|recibo)|(nota|recibo)( fiscal)? da consultoria)\b/],
  ['remarcar', /\b(remarc\w+|reagend\w+|desmarc\w+|adiar|se (eu )?nao puder|imprevisto|cancel\w+)\b/],
  ['garantia', /\b(nao gostar|garantia|devolv\w+|reembols\w+|estorn\w+|dinheiro de volta|se nao (resolver|adiantar|ajudar|der certo|servir))\b/],
  ['levar', /\b(levar|preparar|separar|o que (eu )?(preciso|tenho que|devo) (ter|mandar|enviar|fazer antes)|quais? documentos?|que documentos?|documentos? (precis\w+|necessari\w+))\b/],
];
/** as perguntas do texto, até 3; quem pede desconto não quer ouvir o preço de novo, e o parcelamento já fala do pagamento */
function perguntas(t: string): Pergunta[] {
  const q = PERGUNTAS.filter(([, r]) => r.test(t)).map(([p]) => p);
  // "qual o valor da guia?", "boleto do honorário": o valor e o pagamento de outra coisa não são os da consultoria
  const deOutraCoisa = !/\bconsultoria\b/.test(t) && /\b(guias?|das|darf|honorarios?|mensalidade|folha|impostos?|fgts|inss|salarios?|multa)\b/.test(t);
  return q.filter(p => !(p === 'valor' && q.includes('desconto')) && !(p === 'pagamento' && q.includes('parcela')) && !(deOutraCoisa && (p === 'valor' || p === 'pagamento'))).slice(0, 3);
}
/** "tá caro", "achei salgado": não é pergunta (a pergunta "é caro?" quer o preço) */
const achouCaro = (t: string, cru: string): boolean => !/\?/.test(cru)
  && /\bcaro\b|\b(ta|esta|muito|mto|bem|meio|achei|ficou|fica|tao|que) cara\b|\bcar[oa] demais\b|\bcarissim[oa]\b|\b(salgado|puxado|pesado)\b|\bfora do (meu )?orcamento\b|\bvalor (muito |bem |meio )?alto\b|\balto demais\b/.test(t);
/** desistiu ou quer pensar: encerra a oferta, com a porta aberta */
const desistiu = (t: string, cru: string): boolean => !/\?/.test(cru)
  && /\b(desisti|desisto|deixa (pra|para) la|deixa quieto|esquece|nao quero mais|nao precisa( mais)?|cancela|quero cancelar|pode cancelar|(vou|preciso|quero|deixa eu|tenho que) pensar|vou ver e te (falo|aviso)|(depois|mais tarde) (eu )?(te )?(vejo|falo|marco|aviso|chamo|retorno|volto)|outra hora|outro momento|fica (pra|para) (a )?proxima|agora nao (da|posso|quero)|sem interesse|nao tenho interesse|mudei de ideia)\b/.test(t);
/** disse que não quer (o "não" ou a desistência) */
export const naoQuerAConsultoria = (texto: string): boolean => simOuNao(texto) === false || desistiu(limpo(texto), texto);
/** perguntou algo da consultoria (quanto custa, é online, tem desconto) ou achou caro */
export const perguntouDaConsultoria = (texto: string): boolean => perguntas(limpo(texto)).length > 0 || achouCaro(limpo(texto), texto);
const PARECE_PERGUNTA = /^(quanto|qto|qual|quais|como|onde|quem|tem|e|eh|voces|vcs|posso|pode|da pra|da para|precisa|preciso)\b/;
const VAGO = /\b(nao sei|sei la|tanto faz|qualquer( um| uma| coisa)?|voce(s)? (que )?(sabe|escolhe|decide)m?)\b/;
const QUER_SABER = /\b(nao entendi|nao ficou claro|como assim|explica\w*|saber mais|mais detalhes|como funciona|como e (isso|essa consultoria|a consultoria))\b/;
const MUDOU = /\b(na verdade|pensando bem|melhor|prefiro|mudar|trocar|muda|troca|quero falar|quero ver|sobre)\b/;

// ---------- o dia ----------
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const TEM_DIA = new RegExp('\\b(hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana|fim de semana|fds|mes que vem|proximo mes|manha|tarde|noite|cedo|almoco|dia \\d{1,2}|\\d{1,2} \\d{1,2}|\\d{1,2} ?(h|hs|hrs?|horas?)|\\d{1,2}h\\d{2}|as \\d{1,2}|' + MESES.join('|') + ')\\b');
const temDia = (t: string): boolean => TEM_DIA.test(t);
const QUALQUER_DIA = /\b(tanto faz|qualquer|voce(s)? (que )?(sabe|escolhe|decide)m?|quando (der|puder|tiver)|quanto antes|sem preferencia|nao tenho preferencia)\b/;
const SEM_SABER_O_DIA = /\b(nao sei|nao tenho certeza|(preciso|tenho que|vou) ver)\b/;
const periodo = (t: string): string => (/\b(manha|cedo)\b/.test(t) ? ', de manhã' : /\btarde\b/.test(t) ? ', à tarde' : /\bnoite\b/.test(t) ? ', à noite' : '');
/** o dia como ele escreveu, sem o "pode ser" da frente: "Pode ser sexta à tarde?" → "sexta à tarde" */
const diaDele = (texto: string): string => noMeioDaFrase(dele(texto.replace(/^\s*((n[aã]o(?=\s*[,.])|sim|ok|ent[aã]o|mas|na verdade|pode ser|prefiro|melhor|acho que|seria|fica bom|para mim|pra mim|eu posso|posso|quero|talvez|s[oó]|(pode |quero )?(mudar?|trocar?|corrig\w+)( o dia| a data| o hor[aá]rio)?( para| pra)?)[\s,.]+)+/i, '')) || dele(texto));
/** o dia já passou? "ontem", "semana passada" e a data anterior a hoje (sem o ano, a de até seis meses atrás; mais longe, é a do ano que vem) */
function jaPassou(cru: string, t: string, agora: number): boolean {
  if (/\b(ontem|anteontem|(semana|mes|ano) passad[oa])\b/.test(t)) return true;
  if (!agora) return false;
  const h = new Date(agora - 3 * 3600000), hoje = Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate());
  const n = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?!\d)/.exec(cru), e = new RegExp('\\b(\\d{1,2}) (?:de )?(' + MESES.join('|') + ')(?: de (\\d{4}))?\\b').exec(t);
  const dia = Number(n?.[1] ?? e?.[1]), mes = n ? Number(n[2]) : e ? MESES.indexOf(e[2]!) + 1 : 0, ano = Number(n?.[3] ?? e?.[3] ?? 0);
  if (!dia || dia > 31 || !mes || mes > 12) return false;
  if (ano) return Date.UTC(ano < 100 ? 2000 + ano : ano, mes - 1, dia) < hoje;
  const esteAno = Date.UTC(h.getUTCFullYear(), mes - 1, dia);
  return esteAno < hoje && hoje - esteAno <= 183 * 86400000;
}

// ---------- o nome ----------
/** "meu nome é Maria da Silva" → "Maria da Silva"; '' = não é um nome (pergunta, dia, "sim", "obrigado") */
function nomeDito(texto: string): string {
  const n = texto80(texto).replace(/^((o )?meu nome( completo)? (é|e|eh)|me chamo|eu sou( o| a)?|sou( o| a)?|aqui (é|e|eh)( o| a)?|(é|e|eh)( o| a)?) (?=\S)/i, '').trim(), t = limpo(n);
  if (!/^[\p{L}][\p{L} .'-]{1,79}$/u.test(n) || /\?/.test(texto) || t.split(' ').length > 8 || ehOkOuObrigado(n) || temDia(t)) return '';
  if (/^(como|qual|quanto|quando|onde|porque|por que|pode|posso|tem|depois|agora|ja|nao|so)\b/.test(t)) return '';
  // "prefiro não dizer", "é só isso mesmo": frase não é nome
  if (/\b(nao|prefiro|quero|dizer|falar|informar|passar|sobrenome|mesmo|isso|apenas|tenho|precisa|necessario|porque)\b/.test(t)) return '';
  // "é online" é pergunta e "quero sim" é resposta; "Maria Valor" e "Maria Claro", com as iniciais maiúsculas, são nomes
  const nomeProprio = n.split(' ').length >= 2 && n.split(' ').every(p => /^(\p{Lu}|d[aeo]s?$|e$)/u.test(p));
  return !nomeProprio && (perguntas(t).length || simOuNao(n) !== null) ? '' : n;
}

// ---------- a conversa ----------
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta, opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });
/** o que muda de pessoa para pessoa: a oferta do escritório e quem atende ({quem} = "a Nilma") */
export interface DaConsultoria { oferta: OfertaDeConsultoria; quem: string }
const com = (d: Detalhe, etapa: Detalhe['etapa'], x: Consultoria): Detalhe => ({ etapa, ...(d.doMenu ? { doMenu: true } : {}), ...(d.empresa ? { empresa: d.empresa } : {}), consultoria: x });
/** as falas antes do passo (a resposta a uma pergunta dele), sem perder as do passo */
function comAntes(p: PassoDoDetalhe, falas: readonly string[]): PassoDoDetalhe {
  if (!falas.length) return p;
  const mais = [...falas.slice(1), ...(p.responder ? [p.responder] : []), ...(p.mais || [])];
  return { ...p, responder: falas[0]!, ...(mais.length ? { mais } : {}) };
}
const anota = (c: Consultoria, notas: readonly string[]): Consultoria => (notas.length ? { ...c, combinar: [...new Set([...(c.combinar || []), ...notas])] } : c);

/** As respostas às perguntas dele, e o que fica anotado para a Dona combinar. O preço, a duração e o pagamento são só os da oferta. */
function responde(quais: readonly Pergunta[], voz: Voz, k: DaConsultoria): { qual: Pergunta; fala: string; nota?: string }[] {
  const o = k.oferta, quem = k.quem || A_EQUIPE;
  const dela = (qual: Pergunta, f: Frase, nota: string) => ({ qual, fala: frase(f, voz, { quem }), nota });
  return quais.map(qual => {
    if (qual === 'valor') return o.valor ? { qual, fala: frase('doValor', voz, { valor: o.valor }) } : { qual, fala: frase('doValorSem', voz, { quem }) };
    if (qual === 'pagamento') return o.pagamento ? { qual, fala: frase('doPagamento', voz, { pagamento: o.pagamento }) } : dela(qual, 'doPagamentoSem', 'forma de pagamento');
    // só diz que parcela se o escritório escreveu isso no pagamento
    if (qual === 'parcela') return o.pagamento && /parcel|vezes|\dx\b/.test(limpo(o.pagamento)) ? { qual, fala: frase('doPagamento', voz, { pagamento: o.pagamento }) } : dela(qual, 'doParcela', 'parcelamento');
    if (qual === 'formato') return o.formato ? { qual, fala: frase('doFormato', voz, { formato: o.formato }) } : dela(qual, 'doFormatoSem', 'online ou presencial');
    if (qual === 'tempo') return o.duracao ? { qual, fala: frase('doTempo', voz, { duracao: o.duracao }) } : dela(qual, 'doTempoSem', 'duração');
    if (qual === 'quem') return { qual, fala: frase('doQuem', voz, { quem }) };
    if (qual === 'desconto') return dela(qual, 'doDesconto', 'desconto');
    if (qual === 'nota') return dela(qual, 'daNota', 'nota fiscal');
    if (qual === 'remarcar') return dela(qual, 'doRemarcar', 'remarcação');
    if (qual === 'garantia') return dela(qual, 'daGarantia', 'garantia');
    return dela(qual, 'doLevar', 'o que levar');
  });
}

/** A próxima pergunta que falta, com `responder` antes; sem nenhuma, a Dona ou a despedida. */
function seguinte(d: Detalhe, c: Consultoria, responder: string, voz: Voz, k: DaConsultoria, pergunta: 'tema' | 'temaDeNovo' = 'tema'): PassoDoDetalhe {
  const o = k.oferta, quem = k.quem || A_EQUIPE;
  // sem a oferta ligada, ela só passa o pedido
  if (!o.ativa) return { detalhe: com(d, 'feito', c), responder: '', encaminhar: 'dona', comoDizer: FRASES_DA_CONSULTORIA.pediu };
  // o "não" encerra a oferta, com a porta aberta; quem ia abrir empresa segue para a Dona, como antes
  if (c.quer === false) return c.de === 'empresa' && d.empresa ? { detalhe: com(d, 'feito', c), responder, encaminhar: 'dona' }
    : { detalhe: com(d, 'feito', c), responder: responder || frase('tchau', voz), ...(responder ? { depois: frase('porta', voz) } : {}), encerrar: true };
  if (!c.tema) return { detalhe: com(d, 'tema', c), responder, enquete: enquete('tema', frase(pergunta, voz), [...ROTULOS, ...(d.doMenu ? [SELECIONEI_ERRADO] : [])]) };
  if (c.tema === OUTRO_TEMA) return { detalhe: com(d, 'outroTema', c), responder, depois: frase('qualTema', voz) };
  if (c.quer === undefined) {
    const leva = doTema(c)?.leva;
    const oQue = frase(o.duracao && o.formato ? 'oQueE' : o.duracao ? 'oQueESoTempo' : o.formato ? 'oQueESoFormato' : 'oQueESemTempo', voz, { duracao: o.duracao, formato: o.formato, quem });
    const mais = [oQue, ...(leva ? [leva] : []), o.valor ? frase('valor', voz, { valor: o.valor }) : frase('semValor', voz, { quem })];
    return { detalhe: com(d, 'oferta', { ...c, viu: true, ...(o.valor ? { valor: o.valor } : {}) }), responder: responder || mais.shift()!, mais, depois: frase('reservo', voz) };
  }
  if (!c.quando) return { detalhe: com(d, 'quando', c), responder, depois: frase('quando', voz) };
  if (!c.nome) return { detalhe: com(d, 'nome', c), responder, depois: frase('nome', voz) };
  if (!c.assinou) {
    const resumo = frase('resumo', voz, { tema: sobre(c), quando: dele(c.quando), quem, nome: dele(c.nome) });
    const paga = o.valor ? (o.pagamento ? frase('paga', voz, { valor: o.valor, pagamento: o.pagamento }) : frase('pagaSoValor', voz, { valor: o.valor })) : frase('pagaSemValor', voz, { quem });
    // o valor que ele lê aqui é o que ele aceita ao confirmar
    return { detalhe: com(d, 'assina', { ...c, valor: o.valor || undefined }), responder: responder || resumo, mais: [...(responder ? [resumo] : []), paga], depois: frase(o.valor ? 'assina' : 'assinaSemValor', voz) };
  }
  return { detalhe: com(d, 'feito', c), responder: '', encaminhar: 'dona', comoDizer: c.valor ? FRASES_DA_CONSULTORIA.fechou : FRASES_DA_CONSULTORIA.fechouSemValor };
}
/** Só a pergunta que está no ar, sem repetir a explicação nem o resumo. */
function pendente(d: Detalhe, c: Consultoria, responder: string, voz: Voz, k: DaConsultoria): PassoDoDetalhe {
  const qual: Frase | null = d.etapa === 'convite' ? 'conto' : d.etapa === 'outroTema' ? 'qualTema' : d.etapa === 'oferta' ? 'reservo' : d.etapa === 'quando' ? 'quando' : d.etapa === 'nome' ? (c.primeiroNome ? 'nomeCompleto' : 'nome')
    : d.etapa === 'assina' ? (k.oferta.valor ? 'assina' : 'assinaSemValor') : d.etapa === 'outroDia' ? 'querOutroDia' : null;
  return qual && k.oferta.ativa ? { detalhe: { ...d, consultoria: c }, responder, depois: frase(qual, voz) } : seguinte(d, c, responder, voz, k);
}

/** Tocou em "Marcar uma consultoria" ou escreveu que quer uma. Quem já pergunta ("quanto custa uma consultoria?") ouve a resposta antes do tema. */
export function comecarAConsultoria(responder: string, texto: string, voz: Voz, k: DaConsultoria, doMenu = false, de: Consultoria['de'] = 'menu'): PassoDoDetalhe {
  const t = limpo(texto), tema = doMenu ? undefined : temaDito(t);
  const perguntou = doMenu || tema || !k.oferta.ativa ? [] : responde(perguntas(t), voz, k);
  const p = seguinte({ etapa: 'tema', ...(doMenu ? { doMenu } : {}) }, anota({ de, ...(tema ? { tema } : {}) }, perguntou.flatMap(x => (x.nota ? [x.nota] : []))), responder, voz, k);
  if (!perguntou.length) return p;
  const falas = perguntou.map(x => x.fala);
  return responder ? { ...p, mais: [...falas, ...(p.mais || [])] } : comAntes(p, falas);
}
/** O convite no meio de outra conversa (depois de uma dúvida; quem vai abrir empresa e não sabe o porte): "quer que eu te conte como funciona?" */
export function convidarParaAConsultoria(d: Detalhe, tema: string, de: NonNullable<Consultoria['de']>, responder: string, voz: Voz): PassoDoDetalhe {
  const c: Consultoria = { tema, de };
  const convite = frase('convite', voz, { sobre: sobre(c) });
  return { detalhe: { etapa: 'convite', ...(d.empresa ? { empresa: d.empresa } : {}), consultoria: c }, responder: responder || convite, ...(responder ? { mais: [convite] } : {}), depois: frase('conto', voz) };
}
/** A pergunta que está no ar, outra vez (a enquete do tema, ou só a pergunta escrita). */
export const repetirAConsultoria = (d: Detalhe, responder: string, voz: Voz, k: DaConsultoria): PassoDoDetalhe => pendente(d, d.consultoria!, responder, voz, k);
/** "Errei": o tema de novo; já nele, null (volta ao menu) */
export const voltarNaConsultoria = (d: Detalhe, responder: string, voz: Voz, k: DaConsultoria): PassoDoDetalhe | null =>
  (d.etapa === 'tema' || d.etapa === 'convite' ? null : seguinte(d, { de: d.consultoria?.de }, responder, voz, k, 'temaDeNovo'));
/** nesta enquete ele já tinha escolhido outro tema? */
export const mudaAConsultoria = (d: Detalhe | undefined, voto: string, texto: string): boolean =>
  voto === 'tema' && !!d?.consultoria?.tema && ROTULOS.includes(texto.trim()) && d.consultoria.tema !== texto.trim() && !(d.etapa === 'outroTema' && texto.trim() === OUTRO_TEMA);
/** o texto responde ao que ela perguntou? (senão, pode ser outro assunto) */
export const respondeDaConsultoria = (d: Detalhe, texto: string): boolean => {
  const t = limpo(texto);
  return d.etapa === 'quando' || d.etapa === 'nome' || d.etapa === 'outroTema' || pediuConsultoria(texto) || perguntouDaConsultoria(texto) || naoQuerAConsultoria(texto) || simOuNao(texto) !== null
    || (d.etapa === 'tema' && (!!temaDito(t) || /^((e|seria|quero falar|queria falar) )?sobre\b/.test(t)));
};

// a confirmação é a assinatura: só o sim firme e escrito ("sim", "pode confirmar", "confirmo"); "acho que sim", "pode ser" e "obrigado" não assinam
const SIM_FIRME = /^(s+i+m+|s|ss|isso( mesmo| ai)?|pode|confirm\w+|quero|claro|com certeza|fechado|fechou|ok|okay|positivo|por favor|beleza|blz|combinado|perfeito|bora|vamos|ta (bom|otimo|certo)|tudo certo|de acordo|aceito|uhum|aham|certo|certinho|exato)\b/;
const INCERTO = /\b(acho|talvez|pode ser|quem sabe|nao sei|depende|mais ou menos|pensar|vou ver|depois|ainda|mas|porem|so que|se|quase|creio|imagino|provavel\w*)\b/;
const MUDA_O_DIA = /\b(outro dia|outra data|outro horario|(mudar|trocar|muda|troca|errei|corrigir|corrige|alterar|altera) (o |a |de )?(dia|data|horario|periodo)|(dia|data|horario|periodo) (esta |ta )?errad[oa])\b/;
const MUDA_O_NOME = /\b(nome (esta |ta |ficou )?errado|(mudar|trocar|muda|troca|errei|corrigir|corrige|alterar|altera) (o |meu )?nome)\b/;

export function passoDaConsultoria(d: Detalhe, texto: string, voz: Voz, k: DaConsultoria, voto?: TipoDaEnquete, agora = 0): PassoDoDetalhe | null {
  const c = d.consultoria!, quem = k.quem || A_EQUIPE;
  if (voto) {
    const t = texto.trim();
    if (voto !== 'tema' || !ROTULOS.includes(t) || t === c.tema) return null;
    // trocou o tema no meio: o que ele já respondeu (quer reservar, o dia, o nome) continua valendo; depois de um "não", a oferta recomeça
    const fica: Consultoria = c.quer ? { quer: true, viu: c.viu, quando: c.quando, nome: c.nome, valor: c.valor, combinar: c.combinar } : {};
    return seguinte(d, { de: c.de, tema: t, ...fica }, t === OUTRO_TEMA ? '' : frase('li', voz), voz, k);
  }
  // "tudo bem" sozinho, depois de uma pergunta dela, é resposta, e não cumprimento
  const tudoBem = /^(tudo|ta|esta) (bem|bom)$/.test(limpo(texto)) && !/\?/.test(texto);
  if ((ehSoCumprimento(texto) && !tudoBem) || !/[\p{L}\p{N}👍👌✅🙏👎]/u.test(texto)) return null;
  if (d.etapa === 'feito') return null;
  // (o "tudo bem" é um sim ao convite e à reserva; na confirmação ele não assina, que ali só vale o sim firme)
  const t = limpo(texto), r = tudoBem ? true : simOuNao(texto), soOk = !tudoBem && ehOkOuObrigado(texto);
  const limpa: Consultoria = { ...c, tentou: undefined, perguntei: undefined };
  const aqui = (x: Consultoria): Detalhe => ({ ...d, consultoria: x });
  // uma vez ela pergunta de novo; na segunda, a pessoa resolve
  const perdida = (): PassoDoDetalhe => (c.tentou ? { detalhe: com(d, 'feito', c), responder: '', encaminhar: 'dona' } : pendente(d, { ...c, tentou: true }, frase('naoEntendi', voz), voz, k));
  const recusa = (antes = ''): PassoDoDetalhe => seguinte(d, { ...limpa, quer: false }, antes, voz, k);
  if (!k.oferta.ativa) return seguinte(d, c, '', voz, k);
  // "quer que eu chame {quem} para ver valor e condições?": o sim vai para a pessoa sem confirmar nada, o não encerra
  if (c.perguntei === 'condicoes' && r !== null && !perguntas(t).length) return r ? { detalhe: com(d, 'feito', limpa), responder: '', encaminhar: 'dona' } : recusa();
  if (desistiu(t, texto)) return recusa(d.etapa === 'assina' ? frase('naoConfirmei', voz) : '');

  const tema = temaDito(t);
  if (d.etapa === 'tema' || d.etapa === 'outroTema') {
    if (tema) return seguinte(d, { ...limpa, tema }, frase('li', voz), voz, k);
    if (r === false) return recusa();
    // a pergunta dele antes do tema: ela responde e a pergunta do tema continua
    const quais = /\?/.test(texto) || PARECE_PERGUNTA.test(t) ? responde(perguntas(t), voz, k) : [];
    if (quais.length) return comAntes(pendente(d, anota(limpa, quais.flatMap(x => (x.nota ? [x.nota] : []))), '', voz, k), quais.map(x => x.fala));
    if (soOk) return null;
    const livre = temaLivre(texto);
    if (tudoBem || simOuNao(livre) === true || VAGO.test(t) || !livre || (PEDIU.test(t) && limpo(livre).split(' ').length < 2)) return perdida();
    return seguinte(d, { ...limpa, tema: livre }, '', voz, k);
  }
  const disseODia = d.etapa === 'quando' && temDia(t) && !jaPassou(texto, t, agora);
  // mudou de tema escrevendo ("na verdade quero falar da reforma"): o resto que ele já respondeu fica
  if (tema && tema !== c.tema && MUDOU.test(t) && !disseODia) return seguinte(d, { ...limpa, tema }, frase('li', voz), voz, k);
  // "tá caro": ela acolhe e oferece a pessoa; "não, tá caro" é um não
  if (achouCaro(t, texto) && r !== false) return { detalhe: aqui(anota({ ...limpa, perguntei: 'condicoes' }, ['condições (achou o valor alto)'])), responder: frase('entendo', voz), depois: frase('condicoes', voz, { quem }) };
  // a pergunta dele no meio (quanto custa, é online, tem desconto): ela responde e devolve a pergunta que estava no ar
  const quais = (r === false && !/^nao (entendi|sei|vi|ficou)\b/.test(t)) || (disseODia && !/\?/.test(texto)) || (d.etapa === 'nome' && !!nomeDito(texto)) ? [] : responde(perguntas(t), voz, k);
  if (quais.length) {
    const x = anota(limpa, quais.flatMap(q => (q.nota ? [q.nota] : []))), falas = quais.map(q => q.fala);
    // no convite, a explicação já diz o valor, o formato e o tempo
    if (d.etapa === 'convite') return comAntes(seguinte(d, x, '', voz, k), quais.filter(q => q.qual !== 'valor' && q.qual !== 'formato' && q.qual !== 'tempo').map(q => q.fala));
    if (d.etapa === 'oferta' && r === true) return comAntes(seguinte(d, { ...x, quer: true }, '', voz, k), falas);
    if (disseODia) return comAntes(seguinte(d, { ...x, quando: diaDele(texto) }, '', voz, k), falas);
    return comAntes(pendente(d, x, '', voz, k), falas);
  }
  // "não entendi", "como funciona?": a explicação (ou o resumo) outra vez
  if (QUER_SABER.test(t)) return d.etapa === 'quando' || d.etapa === 'nome' ? pendente(d, limpa, '', voz, k) : seguinte(d, limpa, '', voz, k);

  if (d.etapa === 'quando') {
    if (jaPassou(texto, t, agora)) return c.tentou ? seguinte(d, { ...limpa, quando: A_COMBINAR }, '', voz, k) : { detalhe: aqui({ ...c, tentou: true }), responder: frase('quandoPassou', voz) };
    if (QUALQUER_DIA.test(t)) return seguinte(d, { ...limpa, quando: 'em qualquer dia' + periodo(t) }, '', voz, k);
    if (temDia(t)) return seguinte(d, { ...limpa, quando: diaDele(texto) }, '', voz, k);
    if (SEM_SABER_O_DIA.test(t)) return seguinte(d, { ...limpa, quando: A_COMBINAR }, '', voz, k);
    if (r === false) return recusa();
    // "quais horários vocês têm?": a agenda é do escritório
    if (/\?/.test(texto)) return { detalhe: aqui(limpa), responder: frase('agenda', voz, { quem }), depois: frase('quando', voz) };
    if (soOk) return null;
    // não deu para ler o dia: pergunta mais uma vez; na segunda, fica como ele escreveu e a Dona acerta
    return r === true || !c.tentou ? perdida() : seguinte(d, { ...limpa, quando: diaDele(texto) }, '', voz, k);
  }
  if (d.etapa === 'nome') {
    const dito = nomeDito(texto), umaSo = dito.split(' ').length < 2;
    if (dito && !umaSo) return seguinte(d, { ...limpa, nome: dito, primeiroNome: undefined }, '', voz, k);
    // só o primeiro nome: pede o completo uma vez e segue com o que ele der
    if (dito && !c.primeiroNome) return { detalhe: aqui({ ...limpa, primeiroNome: dito }), responder: frase('nomeCompleto', voz) };
    if (c.primeiroNome) return seguinte(d, { ...limpa, nome: dito && limpo(dito) !== limpo(c.primeiroNome) ? c.primeiroNome + ' ' + dito : c.primeiroNome, primeiroNome: undefined }, '', voz, k);
    return r === false ? recusa() : soOk ? null : perdida();
  }
  if (d.etapa === 'assina') {
    // quer corrigir o que ela anotou: o dia ou o nome de novo, e o resumo volta
    if (!/\?/.test(texto) && MUDA_O_NOME.test(t)) return seguinte(d, { ...limpa, nome: undefined, primeiroNome: undefined }, '', voz, k);
    const novoDia = temDia(t.replace(/\b(dia|data|horario|periodo)\b/g, ' ')) && !jaPassou(texto, t, agora);
    if (!/\?/.test(texto) && MUDA_O_DIA.test(t)) return seguinte(d, { ...limpa, quando: novoDia ? diaDele(texto) : undefined }, '', voz, k);
    const semLetra = !/[\p{L}\p{N}]/u.test(texto), firme = !semLetra && SIM_FIRME.test(t) && !INCERTO.test(t);
    // "prefiro quinta à tarde", "não, quero na sexta": troca o dia e resume de novo
    if (novoDia && !firme && (r !== false || /\b(quero|prefiro|pode ser|melhor|seria)\b/.test(t))) return seguinte(d, { ...limpa, quando: diaDele(texto) }, '', voz, k);
    if (firme) return seguinte(d, { ...limpa, assinou: true, ...(agora ? { assinouEm: agora } : {}) }, '', voz, k);
    if (r === false) return recusa(frase('naoConfirmei', voz));
    // "acho que sim", "pode ser", o 👍 e o "obrigado" não assinam: ela pede o sim uma vez; depois, quem escreveu vai para a pessoa, sem confirmar
    if (c.tentou) return soOk || semLetra ? null : perdida();
    return { detalhe: aqui({ ...c, tentou: true }), responder: frase(semLetra ? 'porEscrito' : 'firme', voz), depois: frase(k.oferta.valor ? 'assina' : 'assinaSemValor', voz) };
  }
  if (r === null) return soOk ? null : perdida();
  if (d.etapa === 'convite') return r ? seguinte(d, limpa, '', voz, k) : recusa();
  if (d.etapa === 'oferta') return r ? seguinte(d, { ...limpa, quer: true }, '', voz, k) : recusa();
  if (d.etapa === 'outroDia') return r ? seguinte(d, { ...limpa, quando: undefined, outroDia: undefined }, '', voz, k) : recusa();
  return null;
}

const hora = (ms: number): string => new Date(ms - 3 * 3600000).toISOString().slice(11, 16).replace(':', 'h');
const lista = (xs: readonly string[]): string => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1] : xs.join(''));
/** O pedido numa frase, para quem atende: "Confirmou a consultoria sobre a reforma tributária, prefere sexta à tarde". */
export function resumoDaConsultoria(c: Consultoria): string {
  const tema = c.tema && c.tema !== OUTRO_TEMA ? ' sobre ' + (doTema(c)?.curto || noMeioDaFrase(c.tema)) : '';
  const combinar = c.combinar?.length ? ', perguntou de ' + lista(c.combinar) : '';
  if (c.assinou) return 'Confirmou por escrito' + (c.assinouEm ? ' às ' + hora(c.assinouEm) : '') + ' a consultoria' + tema + (c.nome ? ', em nome de ' + c.nome : '') + (c.quando ? ', prefere ' + c.quando : '') + (c.valor ? ', aceitou ' + c.valor : ', falta passar o valor') + combinar;
  if (c.quer) return 'Quer marcar uma consultoria' + tema + (c.quando ? ', prefere ' + c.quando : '') + (c.nome ? ', nome ' + c.nome : '') + ', ainda não confirmou' + combinar;
  if (c.quer === false) return 'Ouviu da consultoria' + tema + ' e não quis marcar' + combinar;
  return 'Quer saber da consultoria' + tema + combinar;
}
/** "vamos voltar a falar da consultoria" */
export const consultoriaEscolhida = (c: Consultoria): string => (c.tema && c.tema !== OUTRO_TEMA && doTema(c) ? 'consultoria sobre ' + sobre(c) : 'consultoria');
