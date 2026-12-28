// O assunto "Guias e impostos" (23/12/2026, o fluxo que o Vitor montou): esqueceu de pagar, quer a guia do mês ou tem uma dúvida; qual imposto; no DAS e
// no ICMS, qual dúvida. No fim ela diz com quem é e já encaminha, sem perguntar a pessoa: FGTS e INSS são do Diretor do DP, o Imposto
// de Renda é da Dona, e o resto é do responsável do Fiscal. Os nomes saem do cadastro da equipe, nunca daqui.
// Anda dentro do mesmo `detalhe` do balancete (whatsappDocumento.ts), que guarda onde a conversa parou. Só a lógica.
import { dizer, noMeioDaFrase, type Voz } from './whatsappJeitoDaSona';
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import type { Detalhe, PassoDoDetalhe } from './whatsappDocumento';

export interface Imposto {
  motivo?: 'esqueceu' | 'guia' | 'duvida';
  /** o rótulo da opção */
  qual?: string;
  /** a opção tocada; '' = escreveu com as palavras dele */
  duvida?: string;
  /** qual é o "outro imposto", como ele escreveu */
  outro?: string;
  /** o que ele escreveu (a dúvida, quase sempre), já arrumado numa frase para quem atende: "se pode pagar em duas vezes" */
  dito?: string;
  /** ela perguntou qual é a dúvida e ele respondeu sem dizer ("prefiro falar com alguém"): não pergunta de novo */
  respondeu?: boolean;
  /** de quando é a guia, se ele disse: "de outubro" (28/12/2026: o mês se perdia, e quem atende lia só "a guia do mês") */
  mes?: string;
  /** não entendi uma vez o que ele escreveu na enquete dos impostos */
  tentou?: boolean;
}
/** para quem vai: o responsável do setor, a Dona, ou quem estiver no atendimento */
export type Destino = 'fiscal' | 'dp' | 'dona' | 'atendimento';

const MOTIVOS = [['Esqueci de pagar', 'esqueceu'], ['Quero minha guia do mês', 'guia'], ['Quero tirar uma dúvida', 'duvida']] as const;
const OUTROS = 'Outros impostos';
const OUTRA_DUVIDA = 'Outra dúvida';
// o rótulo, como entra no meio da frase, quem cuida e como se acha no que ele escreve (sem acento). "simples" só conta com o que o
// cerca ("uma dúvida simples" não é o DAS), e "das" também é "de + as"
const IMPOSTOS: readonly { rotulo: string; o: string; destino: Destino; dito: RegExp }[] = [
  { rotulo: 'DAS', o: 'o DAS', destino: 'fiscal', dito: /\bsimples nacional\b|^simples$|\b(o|do|no|meu|pelo|ao|pro|imposto|guia|boleto|pagar|paguei|aliquota|anexo|sou|somos) (do |de )?simples\b|^(o |do |meu |guia )?das$|\b(o|do|meu|no|ao|pro|esse|este|desse|deste|pagar|paguei|guia|boleto|via) das\b/ },
  { rotulo: 'ICMS', o: 'o ICMS', destino: 'fiscal', dito: /\bicms?\b|\bdae\b|\bdifal\b|\bsubstituicao tributaria\b/ },
  { rotulo: 'FGTS', o: 'o FGTS', destino: 'dp', dito: /\bfgts\b|\bfundo de garantia\b/ },
  { rotulo: 'INSS', o: 'o INSS', destino: 'dp', dito: /\binss\b|\bgps\b/ },
  { rotulo: 'Imposto de Renda', o: 'o Imposto de Renda', destino: 'dona', dito: /\bi[mn]post\w* (de |da |sobre a )?renda\b|\birpf\b|^(o |do |meu |no )?ir$|\b(declaracao|restituicao) do ir\b|\bcarne leao\b/ },
  { rotulo: 'Guias do MEI', o: 'as guias do MEI', destino: 'fiscal', dito: /\bmei\b|\bsimei\b/ },
  { rotulo: OUTROS, o: 'outro imposto', destino: 'fiscal', dito: /^outros?( impostos?)?$/ },
];
// os que não têm opção própria, mas ela conhece pelo nome: vão como "outro imposto", com o nome certo
const CONHECIDOS: readonly [RegExp, string][] = [
  [/\biss(qn)?\b/, 'ISS'], [/\bdarfs?\b/, 'DARF'], [/\bdasn\b/, 'DASN'], [/\biptu\b/, 'IPTU'], [/\bipva\b/, 'IPVA'], [/\bitbi\b/, 'ITBI'], [/\bitcmd\b/, 'ITCMD'], [/\bipi\b/, 'IPI'],
  [/\bpis\b/, 'PIS'], [/\bcofins\b/, 'COFINS'], [/\birpj\b/, 'IRPJ'], [/\bcsll\b/, 'CSLL'], [/\birrf\b/, 'IRRF'], [/\bdctf ?web\b/, 'DCTFWeb'], [/\bitr\b/, 'ITR'],
];
// as dúvidas de cada um, e como quem atende lê
const DUVIDAS: Readonly<Record<string, readonly { rotulo: string; pedido: string; dita: RegExp }[]>> = {
  DAS: [
    { rotulo: 'Meu imposto veio com o valor incorreto', pedido: 'O DAS veio com o valor incorreto', dita: /\bfora do (comum|normal)\b|\b(incorret[oa]|errad[oa]|alto|maior|caro|aumentou|subiu|diferente)\b/ },
    { rotulo: 'Qual percentual que eu pago atualmente?', pedido: 'Quer saber o percentual que paga atualmente no DAS', dita: /\b(percentual|porcentagem|aliquota|por cento)\b/ },
  ],
  ICMS: [
    { rotulo: 'Quero fazer uma simulação', pedido: 'Quer fazer uma simulação do ICMS', dita: /\bsimula/ },
    { rotulo: OUTRA_DUVIDA, pedido: 'Tem uma dúvida sobre o ICMS', dita: /^outra( duvida)?$/ },
  ],
};
/** as enquetes daqui, na ordem */
export const ENQUETES_DO_IMPOSTO = ['ajuda', 'imposto', 'duvida'] as const satisfies readonly TipoDaEnquete[];

export const FRASES_DO_IMPOSTO = {
  ajuda: ['Como podemos te ajudar?'],
  ajudaDeNovo: ['Me conta de novo, como podemos te ajudar?', 'E como podemos te ajudar?'],
  esqueceu: ['Não se preocupe, vou te ajudar com isso 😊', 'Acontece, a gente resolve isso com você 😊', 'Fica em paz, vamos cuidar disso', 'Sem problema, a gente te ajuda a regularizar'],
  guia: ['Claro, vou te ajudar com a sua guia 😊', 'Pode deixar, vamos ver a sua guia', 'Com prazer, a gente vê a sua guia 😊', 'Certo, vamos cuidar da sua guia'],
  duvida: ['Pode perguntar, estou aqui para te ajudar 😊', 'Vamos ver isso com você 😊', 'Pode deixar, a gente te explica', 'Com prazer, me conta mais'],
  imposto: ['Qual dos impostos abaixo?'],
  // a mesma pergunta com outras palavras, para quem escreveu que errou ou escreveu o que ela não entendeu
  impostoDeNovo: ['E de qual imposto seria?', 'Me conta, de qual destes impostos você está falando?', 'Qual destes seria o imposto?'],
  li: ['Certo, vamos falar sobre {o}', 'Entendi, é sobre {o}', 'Anotei aqui, é sobre {o} 😊', 'Combinado, vamos falar sobre {o}'],
  qualDuvida: ['Qual seria a sua dúvida?', 'E qual é a sua dúvida?', 'Me conta, qual seria a dúvida?'],
  // a dúvida que não tem opção: ele escreve, e a frase vai no resumo de quem atende
  conta: ['Me conta em poucas palavras, qual é a sua dúvida?', 'Me escreve aqui, em uma frase, qual é a sua dúvida?', 'E qual seria a dúvida? Pode escrever com as suas palavras'],
  outros: ['Sem problema 😊', 'Pode deixar', 'Tudo bem, a gente vê isso com você'],
  qualOutro: ['Qual seria o imposto?', 'Me conta, qual imposto seria?'],
  // disse o mês ou a dúvida, e falta o imposto
  anotei: ['Certo, já anotei aqui', 'Anotado, obrigada', 'Tá certo, já deixei anotado'],
  engano: ['Imagina, a gente acerta isso', 'Sem problema, vamos de novo 😊', 'Tudo bem, eu corrijo aqui'],
  naoEntendi: ['Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho'],
  // {nome} = "o Savio" / "a Nilma"; {ela} = "ele" / "ela"
  isso: ['Isso seria com {nome}, irei te encaminhar', 'Isso seria com {nome}, já vou te encaminhar 😊', 'Quem cuida disso é {nome}, irei te encaminhar', 'Isso é com {nome}, vou te encaminhar agora'],
  cuida: ['Irei te encaminhar para {nome}, {ela} que cuida disso', 'Vou te encaminhar para {nome}, que cuida disso 😊', 'Já vou te passar para {nome}, {ela} que cuida disso', 'Irei te encaminhar para {nome}, que vai ver isso com você'],
  atendimento: ['Irei te encaminhar para o atendimento', 'Vou te encaminhar para o atendimento 😊', 'Já vou te passar para o atendimento'],
} as const;
const frase = (qual: keyof typeof FRASES_DO_IMPOSTO, voz: Voz, trocas: Record<string, string> = {}): string => dizer(voz, FRASES_DO_IMPOSTO[qual], trocas);

// ---------- o que ele escreveu ----------
// "quantos % eu pago" conta como "por cento"
const limpo = (t: string): string => t.replace(/%/g, ' por cento ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const palavras = (t: string): number => t.split(' ').filter(Boolean).length;
const conhecidos = (t: string): string[] => CONHECIDOS.filter(([r]) => r.test(t)).map(([, nome]) => nome);
// "quero abrir um MEI", "fechar a empresa do simples": o assunto é a empresa, e não a guia
const DA_EMPRESA = /\b(abrir|abertura|constituir|fechar|encerrar|baixar|dar baixa|virar|me tornar|ser)\b/;
const DE_PAGAR = /\b(guias?|das|boletos?|pag\w+|i[mn]postos?|venc\w+|atras\w+|esquec\w+|parcel\w+)\b/;
const E = ' e ';
/** o imposto de que o texto fala, ou os impostos ("DAS e ICMS"); '' = nenhum, ou um que não está na lista junto com outro */
export function impostoDito(texto: string): string {
  const t = limpo(texto), daEmpresa = DA_EMPRESA.test(t) && !DE_PAGAR.test(t);
  if (DITO_TODAS.test(t)) return TODAS;
  const achou = IMPOSTOS.filter(i => i.dito.test(t) || (i.rotulo === 'DAS' && (/\bDAS\b/.test(texto) || /\be das$|^das e\b/.test(t))) || (i.rotulo === OUTROS && conhecidos(t).length > 0)).map(i => i.rotulo)
    .filter(x => !daEmpresa || (x !== 'Guias do MEI' && (x !== 'DAS' || /\bDAS\b/.test(texto))));
  // "o DAS do MEI" é a guia do MEI
  const certos = achou.includes('Guias do MEI') ? achou.filter(x => x !== 'DAS') : achou;
  // "a guia do icms e do das" (28/12/2026): os dois ficam no pedido (antes a pergunta voltava, e um se perdia)
  return certos.length === 1 || (certos.length > 1 && !certos.includes(OUTROS)) ? certos.join(E) : '';
}
/** "todas as guias", "todos os meus impostos" (28/12/2026): o pedido é de todas, e não de um imposto da lista */
const TODAS = 'Todas as guias';
/** só "todas", "todas elas", respondendo a "qual dos impostos" */
const SO_TODAS = /^(quero |preciso de |de )?(tod[ao]s?|tudo)( el[ae]s| mesmo| as guias)?$/;
/** pagou o que não devia: não é a guia que veio errada */
// "paguei ontem e continua em aberto": já pagou, e a dúvida é por que ainda aparece
const JA_PAGOU = /\bja (foi pag[oa]|paguei|pagamos)\b|\bpag(uei|amos)\b.*\b(abert[oa]|pendente|nao (baixou|caiu|consta)|consta|aparec\w+|cobr\w+)\b/;
const PAGOU_ERRADO = /\bpag(uei|amos|ou)\b.*\b(errad[oa]|em dobro|duas vezes|duplicad[oa]|a mais)\b/;
const DITO_TODAS = /\btod[ao]s?( as| os| minhas| meus)* (guias?|i[mn]postos?|boletos?)\b/;
// "esquece, já achei" é desistir, e não esquecer
const ESQUECEU = /\b(esquec(i|eu|emos|eram|ido|o)|atras(ei|ad[oa]s?)|venceu|vencid[oa]s?|nao paguei|deixei de pagar)\b/;
// "a guia não veio" é pedir a guia; "veio errado" é dúvida
const NAO_VEIO = /\bnao (veio|chegou|recebi|recebemos|mandaram|enviaram)\b/;
const DUVIDA = /\b(ja paguei|quando (e que )?(vence|pago)|(qual|quando e) (e )?o vencimento|ate (que dia|quando)|quanto (e|deu|ficou|veio|vou pagar|eu pago|tenho que pagar)|duvidas?|saber|percentual|porcentagem|por cento|aliquotas?|simula\w*|entender|explica\w*|como (funciona|faco|faz|calcul\w+)|por ?que|pq|veio|vieram|subiu|aumentou|incorret[oa]|errad[oa]|alto|car[oa]|diferente|anexo)\b/;
const GUIA = /\bguias? (do|deste|desse) mes\b|\b(segunda|2a?) via\b|\b(quer(o|ia)|precis(o|ava)|mand\w*|envi\w*|cade|emitir|gerar|tirar|baixar)\b.*\b(guias?|boletos?)\b/;
// "marquei errado" é da enquete, e não do imposto
const DA_ENQUETE = /\b(marqu|cliqu|escolh|selecion|toqu|apert)ei( [a-z]+){0,4}? errad[oa]\b/g;
const motivoDito = (t0: string): Imposto['motivo'] => motivoSemAEnquete(t0.replace(DA_ENQUETE, ' '));
const motivoSemAEnquete = (t: string): Imposto['motivo'] => (ESQUECEU.test(t) ? 'esqueceu' : PAGOU_ERRADO.test(t) || JA_PAGOU.test(t) ? 'duvida' : NAO_VEIO.test(t) ? 'guia' : DUVIDA.test(t) ? 'duvida' : GUIA.test(t) || DITO_TODAS.test(t) ? 'guia' : undefined);
/** "esqueci de pagar o DAS", sem ter tocado em nada: já entra no fluxo */
export const esqueceuDePagar = (texto: string): boolean => ESQUECEU.test(limpo(texto)) && (!!impostoDito(texto) || /\b(impostos?|guias?)\b/.test(limpo(texto)));
const DE_NOTA = /\b(notas?|nfe|nfse|nfs|nf|danfe|cupo(m|ns)|xml)\b/;
const DE_FOLHA = /\b(folha|funcionari[oa]s?|empregad[oa]s?|colaborador(es|a|as)?|holerites?|contracheques?|ferias|rescis\w+|admiss\w+|admitir|demiss\w+|demitir|salarios?|decimo|esocial|domestic[oa]s?|pro labore|prolabore|atestados?)\b/;
// têm o caminho delas (a reforma, a consultoria)
const DE_OUTRO_FLUXO = /\b(reforma tributaria|cbs|ibs|split payment|consultoria|planejamento tributario|limite)\b/;
/**
 * O texto, sozinho, já é assunto de guias e impostos ("preciso da guia do ICMS", "quantos % eu pago no simples", "meu das veio
 * errado", "quero simular meu imposto")? Não vale para nota fiscal nem para folha e funcionário. Quem entra passa por
 * `comecarOImposto`, que já preenche o motivo e o imposto ditos.
 */
export function entraNoImposto(texto: string): boolean {
  const t = limpo(texto);
  if (!t || DE_NOTA.test(t) || DE_FOLHA.test(t) || DE_OUTRO_FLUXO.test(t)) return false;
  if (impostoDito(texto) || /\b(i[mn]postos?|tributos?|guias?|darfs?|aliquotas?|boleto do (simples|mei|imposto))\b/.test(t)) return true;
  // "esqueci de pagar", sem dizer o quê (o honorário do escritório não é imposto)
  return ESQUECEU.test(t) && /\bpag\w+\b/.test(t) && !/\b(honorarios?|mensalidade|voces|vcs|escritorio|contador\w*|contabilidade)\b/.test(t);
}
/** "2", "opção 2", "a segunda", "a última": a posição na enquete (0 = a primeira); null = não é isso */
export function posicaoDita(texto: string, total: number): number | null {
  const t = limpo(texto), ORDEM = ['primeir', 'segund', 'terceir', 'quart', 'quint', 'sext', 'setim', 'oitav'];
  const n = /^(?:(?:e|eh|seria) )?(?:(?:a |o )?(?:opcao|numero|item|alternativa) )?(?:numero )?(\d{1,2})$/.exec(t);
  const o = /^(?:(?:e|eh|seria) )?(?:a |o )?(primeir|segund|terceir|quart|quint|sext|setim|oitav|ultim)[ao](?: opcao| alternativa)?$/.exec(t);
  const k = n ? Number(n[1]) - 1 : o ? (o[1] === 'ultim' ? total - 1 : ORDEM.indexOf(o[1]!)) : -1;
  return k >= 0 && k < total ? k : null;
}

// ---------- o que ele escreveu, arrumado para quem atende ----------
const COMECO = /^(?:oi+|ol[aá]|opa|bom dia|boa tarde|boa noite|tudo bem|por favor|ent[aã]o|assim|olha|[eé] que|eh que|na verdade|[eé] o seguinte|seguinte|nenhuma? (?:dess[ae]s|del[ae]s|das op[cç][oõ]es)|outra(?: d[uú]vida)?|errei|ops|s[oó]|bom|ah|(?:a|minha) d[uú]vida [eé](?: sobre)?|(?:tenho |[eé] )?(?:uma )?d[uú]vida (?:sobre|d[oae]|n[oa]|com|em rela[cç][aã]o a)|[eé] sobre|sobre|(?:eu )?(?:quero|queria|gostaria de|gostaria|preciso|precisava) (?:saber|entender|ver|perguntar|tirar (?:uma |a )?d[uú]vida)(?: sobre)?)(?=$|[\s,.:;!?-])[\s,.:;!?-]*/i;
const FIM = /[\s,.;:!-]*(?:por favor|pfv|obrigad[oa]|obg|grat[oa]|k{2,}|rs+)[\s.!]*$/i;
// "posso" → "pode": quem atende lê o pedido de outra pessoa
const PESSOA: readonly [RegExp, string][] = [
  [/\b(eu )?posso\b/gi, 'pode'], [/\b(eu )?consigo\b/gi, 'consegue'], [/\b(eu )?devo\b/gi, 'deve'], [/\b(eu )?preciso\b/gi, 'precisa'], [/\b(eu )?tenho\b/gi, 'tem'],
  // "o boleto foi pago" fica como está: só o "pago" de quem paga
  [/\b(eu|que|quanto|quando|onde|como|se|n[aã]o|sempre|j[aá]|dia|m[eê]s|vezes) pago\b/gi, '$1 paga'],
  [/\b(eu )?paguei\b/gi, 'pagou'], [/\b(eu )?quero\b/gi, 'quer'], [/\b(eu )?estou\b/gi, 'está'], [/\b(eu )?sou\b/gi, 'é'], [/\b(eu )?vou\b/gi, 'vai'], [/\b(eu )?fa[çc]o\b/gi, 'faz'],
  [/\b(eu )?recebo\b/gi, 'recebe'], [/\b(eu )?recebi\b/gi, 'recebeu'], [/\b(eu )?declaro\b/gi, 'declara'], [/\b(eu )?emito\b/gi, 'emite'], [/\b(eu )?esqueci\b/gi, 'esqueceu'],
  [/\b(o|a|os|as|do|da|dos|das|no|na|nos|nas|pelo|pela|ao) (?:meu|minha|meus|minhas)\b/gi, '$1'], [/\bmeus\b/gi, 'os'], [/\bminhas\b/gi, 'as'], [/\bmeu\b/gi, 'o'], [/\bminha\b/gi, 'a'], [/\beu\b/gi, ''],
];
const SIM_OU_NAO = /^(?:pode|consegue|deve|precisa|tem|d[aá]|[eé] poss[ií]vel|voc[eê]s|vcs|existe|vale|est[aá]|vai)\b/i;
/**
 * O que ele escreveu numa frase direta, sem copiar tudo (o Vitor, 23/12/2026: "deixa mais direto... de acordo com as respostas do
 * cliente"): sem o cumprimento e o "quero saber", na terceira pessoa, até 110 letras. '' = não sobrou nada que diga algo.
 */
export function organizarOPedido(texto: string): string {
  let t = texto.replace(/\s+/g, ' ').trim();
  const letras = t.replace(/[^\p{L}]/gu, '');
  // TUDO EM MAIÚSCULAS vira frase comum
  if (letras.length > 8 && letras === letras.toUpperCase()) t = t.toLowerCase();
  for (let k = 0, antes = ''; k < 8 && antes !== t; k++) { antes = t; t = t.replace(COMECO, '').replace(FIM, ''); }
  const pergunta = /\?\s*$/.test(t);
  t = t.replace(/\s*[?!.;:]+\s*(?=\S)/g, ', ').replace(/[\s?!.,;:…]+$/, '');
  for (const [de, para] of PESSOA) t = t.replace(de, para);
  t = t.replace(/\s+/g, ' ').replace(/^[\s,]+/, '').replace(/ ,/g, ',').trim();
  if (pergunta && SIM_OU_NAO.test(t)) t = 'se ' + t;
  if (!/\p{L}{2}/u.test(t)) return '';
  // a sigla fica como veio ("IPTU"); o resto começa em minúscula, porque entra no meio da frase
  if (!/^\p{Lu}{2}/u.test(t)) t = t.slice(0, 1).toLowerCase() + t.slice(1);
  return t.length > 110 ? t.slice(0, 110).replace(/\s+\S*$/, '') + '…' : t;
}
// já é uma pergunta inteira (e não só "tenho uma dúvida sobre o DAS")
const E_PERGUNTA = /\b(como|quando|qual|quais|quanto|quantos|por ?que|pq|posso|pode|consigo|da (pra|para)|tem como|ate (que|quando)|onde|o que|oq|devo|preciso)\b/;
const NAO_QUIS_DIZER = /\b(prefiro|quero|queria|posso|gostaria de) (falar|conversar|explicar|ligar)\b|\bfalar com (alguem|uma pessoa|um atendente|atendente|voces)\b|\bnao sei explicar\b|\b(por|no) (telefone|ligacao|audio)\b|\b(e|eh) complicado\b/;
// "errei", "não é isso", "na verdade", "voltar": ele está corrigindo, e não dizendo o nome de um imposto
const CORRIGE = /\b(errei|me enganei|foi engano|engano meu|nao e isso|nao era isso|nao e ess[ea]|na verdade|quis dizer|voltar?|ops|corrig\w+|(apertei|cliquei|toquei|marquei|escolhi) errado|opcao errada)\b/;
const NENHUM_DESSES = /\bnenhum\w*( (dess|del|d[ao]s)\w*)?$|^nenhum\w*\b/;
const NAO_SABE_QUAL = /\b(nao sei|n sei|sei la|nao lembro|nao tenho certeza)\b/;
// só respondeu ao cumprimento ou disse "sim" a uma enquete: ela continua no ar, sem abrir atendimento
const NAO_ESCOLHEU = /^((tudo|td|tdo|bem|bom|otimo|sim|s|ss|certo|joia|estou|to|vou|gracas|a|deus|e|voce|vc|obrigad[oa]|tambem|amem|isso|claro|pode|aham|uhum) ?)+$/;
// parece o nome de um imposto ("a taxa do alvará"), e não uma conversa
const E_CONVERSA = /\b(quero|queria|preciso|nao|sei|como|qual|quando|quanto|pode|posso|tem|sim|ajuda|oi|ola|porque|pq|voces|vcs|eu|me|meu|minha)\b/;

// ---------- a conversa ----------
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta, opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });
const doImposto = (i: Pick<Imposto, 'qual'>): { rotulo: string; o: string; destino: Destino } | undefined => {
  if (i.qual === TODAS) return { rotulo: TODAS, o: 'todas as guias', destino: 'fiscal' };
  // mais de um: para quem cuida de todos eles; de setores diferentes ("o das e o inss"), o Fiscal
  const cada = (i.qual || '').split(E).map(r => IMPOSTOS.find(x => x.rotulo === r)).filter(x => !!x);
  if (cada.length < 2) return cada[0];
  return { rotulo: i.qual!, o: cada.map(x => x.o).join(E), destino: cada.every(x => x.destino === cada[0]!.destino) ? cada[0]!.destino : 'fiscal' };
};
/** a opção da dúvida que o texto já diz ("veio errado" = o valor incorreto); a "Outra dúvida" só pelo toque */
const duvidaDita = (qual: string | undefined, t: string): string | undefined => (qual && !PAGOU_ERRADO.test(t) ? DUVIDAS[qual]?.find(x => x.rotulo !== OUTRA_DUVIDA && x.dita.test(t))?.rotulo : undefined);

/** A próxima pergunta que falta, com `responder` antes; sem nenhuma, para quem encaminhar. */
function seguinte(d: Detalhe, i: Imposto, responder: string, voz: Voz, pergunta: 'ajuda' | 'ajudaDeNovo' = 'ajuda', deNovo = false): PassoDoDetalhe {
  const com = (etapa: Detalhe['etapa'], imposto: Imposto = i): Detalhe => ({ etapa, ...(d.doMenu ? { doMenu: true } : {}), imposto });
  // a primeira depois do menu: só ela tem o "Selecionei errado"
  if (!i.motivo) return { detalhe: com('ajuda'), responder, enquete: enquete('ajuda', frase(pergunta, voz), [...MOTIVOS.map(([r]) => r), ...(d.doMenu ? [SELECIONEI_ERRADO] : [])]) };
  if (!i.qual) return { detalhe: com('imposto'), responder, enquete: enquete('imposto', frase(deNovo ? 'impostoDeNovo' : 'imposto', voz), IMPOSTOS.map(x => x.rotulo)) };
  if (i.qual === OUTROS && !i.outro) return { detalhe: com('outro'), responder, depois: frase('qualOutro', voz) };
  if (i.motivo === 'duvida') {
    const duvidas = DUVIDAS[i.qual];
    if (duvidas && i.duvida === undefined) {
      // o que ele já escreveu pode ser uma das opções; se não for, é a dúvida dele, e a enquete não precisa ir
      const ja = i.dito ? duvidaDita(i.qual, limpo(i.dito)) : undefined;
      if (ja) return encaminha(d, { ...i, duvida: ja, dito: undefined });
      if (!i.dito) return { detalhe: com('duvida'), responder, enquete: enquete('duvida', frase('qualDuvida', voz), duvidas.map(x => x.rotulo)) };
    }
    // a dúvida sem opção (FGTS, INSS, Imposto de Renda, MEI, outros, "Outra dúvida"): ela pergunta qual é, e a resposta vai no resumo
    if ((!duvidas || i.duvida === OUTRA_DUVIDA) && !i.dito && !i.respondeu) return { detalhe: com('outro'), responder, depois: frase('conta', voz) };
  }
  return encaminha(d, i);
}
const encaminha = (d: Detalhe, i: Imposto): PassoDoDetalhe => ({
  detalhe: { etapa: 'feito', ...(d.doMenu ? { doMenu: true } : {}), imposto: { ...i, tentou: undefined } }, responder: '',
  encaminhar: i.motivo === 'duvida' && (i.qual === OUTROS || i.qual === 'Guias do MEI') ? 'atendimento' : doImposto(i)?.destino || 'fiscal',
});
/** o que o texto diz, de uma vez: o motivo, o imposto (com o nome, se for outro), a opção da dúvida ou a dúvida com as palavras dele */
function ditoNoTexto(texto: string, motivo: Imposto['motivo'], qual: string | undefined): Imposto {
  const t = limpo(texto), nomes = qual === OUTROS ? conhecidos(t) : [], duvida = motivo === 'duvida' ? duvidaDita(qual, t) : undefined;
  // a pergunta inteira, ou o que já aponta uma das opções ("quero simular meu imposto", antes de dizer qual)
  const aponta = !qual && Object.values(DUVIDAS).flat().some(x => x.rotulo !== OUTRA_DUVIDA && x.dita.test(t));
  const dito = motivo === 'duvida' && !duvida && (aponta || PAGOU_ERRADO.test(t) || JA_PAGOU.test(t) || /\?/.test(texto) || E_PERGUNTA.test(t) || palavras(t) >= 6) ? organizarOPedido(texto) : '';
  return { ...(motivo ? { motivo } : {}), ...(qual ? { qual } : {}), ...(nomes.length ? { outro: nomes.join(' e ') } : {}), ...(duvida ? { duvida } : {}), ...(dito ? { dito } : {}) };
}

const MES = '(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
const NOME_DO_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const O_MES = new RegExp('\\b' + MES + '(?: (?:de )?20\\d\\d)?\\b|\\b(?:0?[1-9]|1[0-2]) 20\\d\\d\\b|\\bmes (?:passado|retrasado|anterior)\\b', 'g');
/** "outubro e novembro", "10/2025", "mês passado"; '' = não disse */
export function mesDito(texto: string): string {
  const ditos = (limpo(texto).match(O_MES) || []).map(m => (/^\d/.test(m) ? m.replace(' ', '/') : m.replace(/^marco/, NOME_DO_MES[2]!).replace(/^mes/, 'mês').replace(/ (?:de )?(20\d\d)$/, ' de $1')));
  return [...new Set(ditos)].slice(0, 4).join(', ').replace(/, ([^,]*)$/, ' e $1');
}
/** só o mês, e mais nada: "de outubro", "é do mês passado" */
const soOMes = (texto: string): boolean => !!mesDito(texto) && !limpo(texto).replace(O_MES, ' ').replace(/\b(de|do|da|o|a|e|eh|mes|seria|quero|por favor|guia|guias)\b/g, '').trim();
const comOMes = <T extends PassoDoDetalhe | null>(p: T, mes: string | undefined): T => (p && mes && p.detalhe.imposto ? { ...p, detalhe: { ...p.detalhe, imposto: { ...p.detalhe.imposto, mes } } } : p);

/** Tocou em "Guias e impostos" (ou já escreveu do que precisa: o motivo e o imposto ditos não se perguntam de novo). */
export const comecarOImposto = (responder: string, texto: string, voz: Voz, doMenu = false): PassoDoDetalhe =>
  comOMes(seguinte({ etapa: 'ajuda', ...(doMenu ? { doMenu } : {}) }, doMenu ? {} : ditoNoTexto(texto, motivoDito(limpo(texto)), impostoDito(texto) || undefined), responder, voz), mesDito(texto));
/** o que o estado diz que está no ar: a enquete, "qual seria o imposto?" ou "qual é a sua dúvida?" */
export const repetirOImposto = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe => seguinte(d, d.imposto!, responder, voz);
/** "Errei": a primeira pergunta de novo; já nela, null (volta ao menu) */
export const voltarNoImposto = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe | null => (d.etapa === 'ajuda' ? null : seguinte(d, {}, responder, voz, 'ajudaDeNovo'));

/** os nomes de antes, nas enquetes que já estão com o cliente */
const DE_ANTES: Readonly<Record<string, string>> = { 'Simular valor que irei pagar': 'Quero fazer uma simulação', 'Meu imposto veio fora do comum': 'Meu imposto veio com o valor incorreto' };
/** o que o toque escolheu; null = a opção não é desta pergunta (uma enquete velha) */
function doToque(i: Imposto, voto: TipoDaEnquete, texto: string): Imposto | null {
  const t = DE_ANTES[texto.trim()] || texto.trim();
  if (voto === 'ajuda') { const m = MOTIVOS.find(([r]) => r === t); return m ? { motivo: m[1] } : null; }
  // a dúvida que ele já tinha escrito segue com o imposto escolhido
  if (voto === 'imposto') return i.motivo && IMPOSTOS.some(x => x.rotulo === t) ? { motivo: i.motivo, qual: t, ...(i.motivo === 'duvida' && i.dito ? { dito: i.dito } : {}) } : null;
  if (voto === 'duvida') return i.motivo === 'duvida' && i.qual && DUVIDAS[i.qual]?.some(x => x.rotulo === t) ? { motivo: i.motivo, qual: i.qual, ...(i.outro ? { outro: i.outro } : {}), duvida: t } : null;
  return null;
}
const CAMPO = { ajuda: 'motivo', imposto: 'qual', duvida: 'duvida' } as const;
const ehDaqui = (v: string): v is keyof typeof CAMPO => v in CAMPO;
/** as opções da enquete que está no ar (sem o "Selecionei errado") */
const opcoesDe = (d: Detalhe): readonly string[] => (d.etapa === 'ajuda' ? MOTIVOS.map(([r]) => r) : d.etapa === 'imposto' ? IMPOSTOS.map(x => x.rotulo) : d.etapa === 'duvida' ? (DUVIDAS[d.imposto?.qual || ''] || []).map(x => x.rotulo) : []);
/** nesta enquete ele já tinha escolhido outra coisa? */
export function mudaOImposto(d: Detalhe | undefined, voto: string, texto: string): boolean {
  if (!d?.imposto || !ehDaqui(voto)) return false;
  const novo = doToque(d.imposto, voto, texto), antes = d.imposto[CAMPO[voto]];
  return !!novo && antes !== undefined && novo[CAMPO[voto]] !== antes;
}

export function passoDoImposto(d: Detalhe, texto: string, voz: Voz, voto?: TipoDaEnquete): PassoDoDetalhe | null {
  const mes = (voto ? '' : mesDito(texto)) || d.imposto?.mes;
  // só o mês, com a pergunta no ar: fica anotado, e a pergunta continua
  if (!voto && (d.etapa === 'imposto' || d.etapa === 'ajuda') && soOMes(texto)) return comOMes(seguinte(d, d.imposto!, frase('anotei', voz), voz, 'ajuda', true), mes);
  return comOMes(oPasso(d, texto, voz, voto), mes);
}
function oPasso(d: Detalhe, texto: string, voz: Voz, voto?: TipoDaEnquete): PassoDoDetalhe | null {
  const i = d.imposto!;
  const fala = (n: Imposto, mudou: 'motivo' | 'qual'): string => (mudou === 'motivo' ? frase(n.motivo!, voz) : n.qual === OUTROS ? frase('outros', voz) : frase('li', voz, { o: doImposto(n)!.o }));
  if (voto) {
    const novo = doToque(i, voto, texto);
    if (!novo || !ehDaqui(voto) || novo[CAMPO[voto]] === i[CAMPO[voto]]) return null;
    // quem já disse o imposto não escolhe de novo
    if (voto === 'ajuda' && !i.motivo && i.qual) Object.assign(novo, { qual: i.qual, ...(i.outro ? { outro: i.outro } : {}) });
    return seguinte(d, novo, voto === 'duvida' ? (novo.duvida === OUTRA_DUVIDA ? frase('outros', voz) : '') : fala(novo, voto === 'ajuda' ? 'motivo' : 'qual'), voz);
  }
  if (ehSoCumprimento(texto) || ehOkOuObrigado(texto) || !/[\p{L}\p{N}]/u.test(texto)) return null;
  const t = limpo(texto), curto = palavras(t) <= 3 && !/\?/.test(texto);
  if (d.etapa === 'outro') {
    // "Qual é a sua dúvida?": a resposta, arrumada, vai no resumo
    if (i.qual !== OUTROS || i.outro) {
      const dito = NAO_QUIS_DIZER.test(t) ? '' : organizarOPedido(texto);
      return encaminha(d, { ...i, ...(dito ? { dito } : { respondeu: true }) });
    }
    // "Qual seria o imposto?": um dos da lista, um conhecido pelo nome, ou o que ele escrever
    const dito = impostoDito(texto), nomes = conhecidos(t);
    if (dito && dito !== OUTROS && palavras(t) <= 2) return seguinte(d, { ...i, qual: dito }, frase('li', voz, { o: doImposto({ qual: dito })!.o }), voz);
    const outro = (nomes.length && curto ? nomes.join(' e ') : organizarOPedido(texto)) || texto.replace(/\s+/g, ' ').trim().slice(0, 80);
    // na dúvida, a resposta comprida já é a pergunta dele: não se pergunta de novo
    return seguinte(d, { ...i, outro, ...(i.motivo === 'duvida' && !curto ? { respondeu: true } : {}) }, '', voz);
  }
  // "2", "a segunda": vale como o toque na opção
  const opcoes = opcoesDe(d), k = posicaoDita(texto, opcoes.length);
  if (k !== null && ehDaqui(d.etapa)) return passoDoImposto(d, opcoes[k]!, voz, d.etapa);
  // "todas as guias" diz quais, e não troca o motivo que ele já deu ("esqueci de pagar")
  const novoMotivo = i.motivo && DITO_TODAS.test(t) && !GUIA.test(t) && motivoDito(t) === 'guia' ? undefined : motivoDito(t), dito = impostoDito(texto), corrige = CORRIGE.test(t);
  // "todas": respondeu a "qual dos impostos" (ou a "como podemos ajudar", falando de guia)
  if (!dito && SO_TODAS.test(t) && (d.etapa === 'imposto' || (d.etapa === 'ajuda' && t !== 'tudo'))) return seguinte(d, { ...i, motivo: i.motivo || 'guia', qual: TODAS, tentou: undefined }, '', voz);
  if (!dito && !novoMotivo && NAO_ESCOLHEU.test(t)) return null;
  // "errei, queria a guia": o motivo muda na enquete dos impostos, ou quando ele diz que errou
  const trocou = !!i.motivo && !!novoMotivo && novoMotivo !== i.motivo && (d.etapa === 'imposto' || corrige);
  const motivo = trocou ? novoMotivo : i.motivo || novoMotivo, soma = !!dito && !!i.qual && /\btambem\b/.test(t) && [dito, i.qual].every(x => x !== TODAS && x !== OUTROS) && !i.qual.split(E).includes(dito);
  // "e também o fgts": soma ao que ele já disse, em vez de trocar
  const qual = soma ? i.qual + E + dito : dito || i.qual;
  if (d.etapa === 'imposto' && !dito) {
    // o motivo certo, e a pergunta do imposto outra vez, com outras palavras (antes abria o atendimento com "outro imposto, errei...")
    if (trocou) return seguinte(d, ditoNoTexto(texto, motivo, undefined), frase(motivo!, voz), voz, 'ajuda', true);
    // errou e não disse o que queria: volta um passo
    if (corrige) return seguinte(d, {}, frase('engano', voz), voz, 'ajudaDeNovo');
    if (NENHUM_DESSES.test(t)) return seguinte(d, { ...i, qual: OUTROS, tentou: undefined }, frase('outros', voz), voz);
    if (NAO_SABE_QUAL.test(t)) return encaminha(d, { ...i, dito: 'não sabe qual é o imposto' });
    // o nome de um imposto que não está na lista ("a taxa do alvará")
    if (palavras(t) <= 4 && !/\?/.test(texto) && !E_CONVERSA.test(t) && /[a-z]{2}/.test(t)) return encaminha(d, { ...i, qual: OUTROS, outro: organizarOPedido(texto) || texto.trim().slice(0, 80) });
    // a dúvida inteira, antes do imposto ("por que meu imposto subiu?"): fica anotada, e falta só dizer qual (28/12/2026)
    const pergunta = motivo === 'duvida' && !i.dito && !i.tentou ? ditoNoTexto(texto, motivo, undefined).dito : '';
    if (pergunta) return seguinte(d, { ...i, motivo, dito: pergunta }, frase('anotei', voz), voz, 'ajuda', true);
    // uma vez ela pergunta de novo; na segunda, o que ele escreveu vai para quem atende, sem virar o nome de um imposto
    if (!i.tentou) return seguinte(d, { ...i, tentou: true }, frase('naoEntendi', voz), voz, 'ajuda', true);
    const escrito = organizarOPedido(texto);
    return encaminha(d, { ...i, ...(escrito ? { dito: escrito } : {}) });
  }
  const duvida = motivo === 'duvida' ? duvidaDita(qual, t) : undefined;
  // a dúvida nas palavras dele ("nenhuma dessas, só quero saber até que dia eu pago")
  if (d.etapa === 'duvida' && !dito && !duvida && !trocou) {
    if (/^outra( duvida)?$/.test(t) && DUVIDAS[i.qual || '']?.some(x => x.rotulo === OUTRA_DUVIDA)) return seguinte(d, { ...i, duvida: OUTRA_DUVIDA }, '', voz);
    const escrito = NAO_QUIS_DIZER.test(t) ? '' : organizarOPedido(texto);
    return encaminha(d, { ...i, duvida: '', ...(escrito ? { dito: escrito } : {}) });
  }
  // não é nenhuma das opções: segue para quem atende com o que já se sabe
  if (motivo === i.motivo && qual === i.qual && !duvida) {
    // sem o motivo, o que ele escreveu é o pedido ("quero parcelar em 10 vezes")
    const escrito = motivo || NAO_QUIS_DIZER.test(t) || NENHUM_DESSES.test(t) ? '' : organizarOPedido(texto);
    return encaminha(d, escrito ? { ...i, dito: escrito } : i);
  }
  const novo: Imposto = { ...(motivo === 'duvida' && i.motivo === motivo && i.dito ? { dito: i.dito } : {}), ...ditoNoTexto(texto, motivo, qual), ...(qual === OUTROS && i.outro && qual === i.qual ? { outro: i.outro } : {}), ...(duvida ? { duvida } : {}) };
  return seguinte(d, novo, fala(novo, qual && qual !== i.qual ? 'qual' : 'motivo'), voz);
}

/** O pedido, com o mês que ele disse no lugar de "do mês". */
export function resumoDoImposto(i: Imposto): string {
  const r = semOMes(i);
  if (!r || !i.mes || i.motivo === 'duvida' || limpo(r).includes(limpo(i.mes))) return r;
  return r.replace(/\b(guias?) do mês\b/, '$1') + ', de ' + i.mes;
}
/** O pedido numa frase, para quem atende: "Esqueceu de pagar o DAS". '' = ele não chegou a dizer. */
function semOMes(i: Imposto): string {
  if (!i.motivo) return i.qual || i.dito ? 'Quer falar sobre ' + (i.outro || doImposto(i)?.o || 'guias e impostos') + (i.dito ? ', ' + i.dito : '') : '';
  if (i.qual === TODAS) return (i.motivo === 'esqueceu' ? 'Esqueceu de pagar todas as guias' : i.motivo === 'guia' ? 'Quer todas as guias do mês' : 'Tem uma dúvida sobre todas as guias') + (i.dito ? ', ' + i.dito : '');
  const o = i.outro ? 'outro imposto, ' + i.outro : doImposto(i)?.o || 'um imposto', mais = i.dito ? ', ' + i.dito : '';
  if (i.motivo === 'esqueceu') return 'Esqueceu de pagar ' + o + mais;
  if (i.motivo === 'guia' && i.qual?.includes(E)) return 'Quer as guias do mês de ' + i.qual + mais;
  if (i.motivo === 'guia') return 'Quer a guia do mês' + (i.outro ? ' de outro imposto, ' + i.outro : i.qual === 'Guias do MEI' ? ' do MEI' : i.qual === OUTROS ? ' de outro imposto' : i.qual ? ' do ' + i.qual : '') + mais;
  // a opção tocada já é o pedido; a "Outra dúvida" e a dúvida sem opção levam o que ele escreveu
  const pedido = i.qual ? DUVIDAS[i.qual]?.find(x => x.rotulo === i.duvida)?.pedido : undefined;
  return pedido ? pedido + (i.duvida === OUTRA_DUVIDA ? mais : '') : 'Tem uma dúvida sobre ' + o + mais;
}
/** "vamos voltar a falar de DAS" */
export const impostoEscolhido = (i: Imposto): string => (i.qual === 'Guias do MEI' || i.qual === OUTROS ? noMeioDaFrase(i.qual) : i.qual || '');

// ---------- para quem vai ----------
/**
 * Quem recebe. Quem não tem cadastro não tem empresa, e portanto não tem responsável fiscal: vai para o Fiscal inteiro, sem nome, e o
 * primeiro que aceitar fica (28/12/2026, o dono; antes ia só para a Dona). O DP é do Savio, e o que é da Dona continua com ela.
 */
export function quemCuidaDoImposto(equipe: readonly PessoaDaEquipe[], destino: Destino): { uids: string[]; setor: SetorQueResponde; nome: string; sexo: string } {
  const ativos = equipe.filter(p => p.ativo !== false && !!p.nome);
  const p = destino === 'atendimento' || destino === 'fiscal' ? undefined
    : destino === 'dona' ? ativos.find(x => x.nivel === 'dono')
      : ativos.find(x => x.departamento === destino && x.nivel === 'diretor') || ativos.find(x => x.departamento === destino && x.nivel === 'dono');
  const doSetor: SetorQueResponde = destino === 'dp' ? 'dp' : 'fiscal';
  const dela = p && (p.departamento === 'dp' || p.departamento === 'fiscal' || p.departamento === 'contabil') ? p.departamento : doSetor;
  return p ? { uids: [p.uid], setor: dela, nome: String(p.nome).trim(), sexo: String(p.sexo || '') } : { uids: [], setor: doSetor, nome: '', sexo: '' };
}
/** "Isso seria com o *Savio*, irei te encaminhar": o artigo e o "ele" vêm do cadastro; sem ele, só o nome */
export function fraseDoEncaminho(destino: Destino, quem: { nome: string; sexo: string }, voz: Voz, comoDizer?: readonly string[]): string {
  if (!quem.nome) return frase('atendimento', voz);
  const f = quem.sexo === 'feminino', m = quem.sexo === 'masculino';
  const frases = comoDizer || FRASES_DO_IMPOSTO[destino === 'fiscal' ? 'cuida' : 'isso'].filter(x => f || m || !x.includes('{ela}'));
  return dizer(voz, frases, { nome: (f ? 'a ' : m ? 'o ' : '') + '*' + quem.nome + '*', ela: f ? 'ela' : 'ele' });
}
