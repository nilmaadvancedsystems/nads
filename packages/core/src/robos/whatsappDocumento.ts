// O assunto "Balancete, balanço e DRE" afunilado (23/12/2026, o Vitor: "você vai afunilar ainda mais"): se é para fornecedor,
// auditoria ou licitação; o período, que o cliente escreve e a Sona lê e diz de
// volta para ele confirmar. Confirmado, a pergunta de com quem ele quer falar (whatsappSemCadastro.ts) segue como antes.
// Os extratos são outra opção do menu desde o fim do mesmo dia e, por enquanto, vão direto para a escolha da pessoa: vão ganhar
// outro caminho. A pergunta "qual deles" só sobra para quem já estava nela.
// No teste, ele acertou o jeito: duas opções ("balanço e balancete" ou "extratos"), a finalidade nas palavras do cliente, o
// período sem exemplo, e a confirmação por escrito ("não seria em enquete, o cliente iria afirmar"). As frases daqui: vírgula e
// ponto, sem dois-pontos, aspas nem exclamação.
// Quem já escreve tudo ("balancete de janeiro a novembro para licitação") pula o que já disse. Só a lógica.
import { dizer, noMeioDaFrase, vozDaSona, type Voz } from './whatsappJeitoDaSona';
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import { lerPeriodo } from './whatsappPeriodo';
import { impostoEscolhido, passoDoImposto, repetirOImposto, resumoDoImposto, voltarNoImposto, type Destino, type Imposto } from './whatsappImposto';
import { empresaEscolhida, passoDaEmpresa, repetirAEmpresa, resumoDaEmpresa, voltarNaEmpresa, type Empresa } from './whatsappEmpresa';

/**
 * Liberado para todos em 23/12/2026 ("pode liberar"). Desligado, só o celular de teste do Vitor passa por aqui (robo/whatsapp.js) e
 * os outros números seguem direto para a escolha da pessoa.
 */
export const AFUNILA_PARA_TODOS: boolean = true;

const DOCUMENTOS = ['Balancete', 'Balanço', 'DRE', 'Extratos'] as const;
export type Documento = typeof DOCUMENTOS[number];
const OPCOES_DO_DOCUMENTO = ['Balancete, balanço e DRE', 'Extratos'] as const;
// a opção da enquete, como a Sona diz depois ("para a licitação"), como quem atende lê o pedido ({o} = "o balancete de 01/2026",
// {do} = "do balancete de 01/2026") e como se acha no que ele escreve
const FINALIDADES: readonly { rotulo: string; para: string; pedido: string; dita: RegExp }[] = [
  { rotulo: 'Fornecedor me pediu', para: 'o fornecedor', pedido: 'Um fornecedor pediu {o}', dita: /\bfornecedor(es|a|as)?\b/ },
  { rotulo: 'Auditoria está me cobrando', para: 'a auditoria', pedido: 'A auditoria está cobrando {o}', dita: /\bauditori?as?\b|\bauditor(es)?\b/ },
  { rotulo: 'Preciso para uma licitação', para: 'a licitação', pedido: 'Precisa {do} para uma licitação', dita: /\blicitac(ao|oes)\b|\bpregao\b/ },
];

export type EtapaDoDetalhe = 'documento' | 'finalidade' | 'periodo' | 'confirma' | 'corrige' | 'feito' | 'ajuda' | 'imposto' | 'duvida' | 'outro' | 'empresa' | 'porte' | 'contador' | 'cliente' | 'horario' | 'certeza' | 'interesse';
export interface Detalhe {
  etapa: EtapaDoDetalhe;
  docs?: Documento[];
  /** '' = perguntei e não deu para saber */
  finalidade?: string;
  /** "de janeiro a novembro de 2026" */
  periodo?: string;
  /** veio do toque no menu: a enquete da finalidade é a primeira depois dele e leva o "Selecionei errado" */
  doMenu?: boolean;
  /** já perguntei o período de novo */
  tentou?: boolean;
  /** o assunto é guias e impostos (whatsappImposto.ts), e não um documento */
  imposto?: Imposto;
  /** o assunto é a empresa dele (whatsappEmpresa.ts) */
  empresa?: Empresa;
}
export interface PassoDoDetalhe { detalhe: Detalhe; responder: string; depois?: string; enquete?: EnqueteDoRobo; /** acabou, e é com esta pessoa: não se pergunta com quem ele quer falar */ encaminhar?: Destino; /** as frases com {nome}, no lugar das do destino */ comoDizer?: readonly string[]; /** acabou sem ninguém: ela já se despediu */ encerrar?: boolean }

// ---------- as frases (sorteadas; "o que puder variar, para ficar mais humano e feminino possível, melhor") ----------
export const FRASES_DO_DETALHE = {
  documento: ['Qual deles você precisa?', 'Me conta, qual deles você precisa?', 'E qual deles seria?', 'Me diz, qual desses você quer?'],
  escolheu: ['Perfeito, {doc} então. 😊', 'Certinho, {doc}.', 'Anotei aqui, {doc}. 😊', 'Combinado, {doc} então.', 'Ótimo, {doc}, já anotei.', 'Tá bom, {doc} então. 😊', 'Maravilha, {doc} então.'],
  finalidade: ['E para qual finalidade seria?'],
  ajudo: ['Entendi, vou te ajudar com {isso}. 😊', 'Pode deixar, vou te ajudar com {isso}.', 'Certo, pode contar comigo, vamos cuidar {disso}.', 'Entendi, a gente te ajuda com {isso}. 😊', 'Não se preocupe, vou te ajudar com {isso}.', 'Combinado, vamos te ajudar com {isso}. 😊'],
  // de volta do "selecionei errado"
  finalidadeDeNovo: ['E para que você vai usar?', 'Me conta de novo, para que seria?'],
  // "para qual período você precisa" parecia prazo de entrega (o Vitor, 23/12/2026): o período é o do documento
  periodo: ['De qual período você quer {o}?', 'E você quer {o} de qual período?', 'Me conta, você quer {o} de qual período?', 'Me diz, de qual período você quer {o}?'],
  li: ['Anotei aqui, obrigada.', 'Obrigada, já anotei aqui. 😊', 'Prontinho, anotei aqui.', 'Certinho, obrigada.', 'Maravilha, obrigada. 😊', 'Ótimo, entendi.', 'Perfeito, já entendi. 😊', 'Anotei aqui, muito obrigada.'],
  confirma: ['Então você quer {o}, é isso?', 'Só para eu não errar, você precisa {do}, certo?', 'Deixa eu ver se entendi, você quer {o}, é isso mesmo?', 'Então seria {o}, está certinho?', 'Só confirmando com você, seria {o}, né?'],
  feito: ['Ótimo, então você quer {o}. 😊', 'Perfeito, obrigada por confirmar, já anotei {o}.', 'Maravilha, então fica {o}. 😊', 'Que bom, já anotei aqui que você precisa {do}.', 'Combinado, já anotei que você quer {o}.', 'Perfeito, vai ser {o}.', 'Tá bom, fica {o}. 😊'],
  corrige: ['Sem problema, me conta o que eu preciso corrigir?', 'Imagina, sem problema, o que eu anotei errado?', 'Tudo bem, eu corrijo. 😊 Como seria o certo?', 'Desculpa, me diz como é o certo que eu arrumo.'],
  naoLi: ['Desculpa, não peguei o período direitinho.', 'Ai, me perdi um pouquinho no período.', 'Desculpa, acho que não entendi bem o período.'],
  deNovo: ['Pode me dizer o mês e o ano em que começa e em que termina?', 'Me escreve o mês e o ano, do começo e do fim?'],
  desisti: ['Tudo bem, deixei anotado do jeitinho que você escreveu. 😊', 'Sem problema, já anotei o que você me contou. 😊', 'Tá bom, não tem problema, anotei assim mesmo. 😊'],
} as const;
type Frase = keyof typeof FRASES_DO_DETALHE;
const frase = (qual: Frase, voz: Voz, trocas: Record<string, string> = {}): string => dizer(voz, FRASES_DO_DETALHE[qual], trocas);

// ---------- o que o cliente escreveu ----------
const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function documentosDitos(texto: string): Documento[] {
  const t = limpo(texto).replace(/\bcartas? (de )?balancos?\b/g, ' ');   // a carta de balanço é outra coisa
  return [/\bbalancetes?\b/, /\bbalancos?\b/, /\bdres?\b|\bdemonstra(cao|tivo) d[oe]s? resultados?\b/, /\bextratos?\b/].flatMap((r, i) => (r.test(t) ? [DOCUMENTOS[i]!] : []));
}
const finalidadeDita = (texto: string): string => FINALIDADES.filter(f => f.dita.test(limpo(texto))).map(f => f.para).join(' e ');
/** o toque muda a finalidade que ele já tinha escolhido? */
export const mudaAFinalidade = (d: Detalhe, texto: string): boolean => { const f = finalidadeDita(texto); return !!f && f !== d.finalidade; };
/** o tom de ajuda depois que ele conta para quê; `para` = "a licitação" */
const ajudo = (para: string, voz: Voz): string => {
  const daLista = para && FINALIDADES.some(f => f.para === para);
  return frase('ajudo', voz, daLista ? { isso: 'o que ' + (para === 'o fornecedor' ? 'o fornecedor pediu' : para + ' precisa'), disso: 'do que ' + (para === 'o fornecedor' ? 'o fornecedor pediu' : para + ' precisa') } : { isso: 'isso', disso: 'disso' });
};
/** "é para o banco" → "o banco"; comprido demais não se repete ao cliente (fica no que ele escreveu, para a equipe) */
const comAsPalavrasDele = (texto: string): string => {
  const t = texto.replace(/\s+/g, ' ').trim().replace(/[.!?…]+$/, '').replace(/^(não,? )?((é|e|eh|seria|vai ser|preciso) )?(para|pra|p\/) /i, '');
  return t.length > 60 || /[?]/.test(texto) ? '' : t;
};
/** "balancete, balanço e DRE" */
const lista = (xs: readonly string[]): string => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1] : xs.join(''));
const juntos = (docs: readonly Documento[]): string => lista(docs.map(noMeioDaFrase));
const pedeFinalidade = (d: Detalhe): boolean => !!d.docs?.some(x => x !== 'Extratos');

function juntar(d: Detalhe, texto: string, agora: number): Detalhe | null {
  const docs = documentosDitos(texto), finalidade = finalidadeDita(texto), periodo = lerPeriodo(texto, agora);
  if (!docs.length && !finalidade && !periodo) return null;
  return { ...d, ...(docs.length ? { docs } : {}), ...(finalidade ? { finalidade } : {}), ...(periodo ? { periodo } : {}) };
}

// ---------- como a Sona diz ----------
const comArtigo = (docs: readonly Documento[], de: boolean): string =>
  lista(docs.map(x => (de ? 'd' : '') + (x === 'Extratos' ? 'os ' : x === 'DRE' ? 'a ' : 'o ') + noMeioDaFrase(x)));
const resto = (d: Detalhe): string => (d.periodo ? ' ' + d.periodo : '') + (pedeFinalidade(d) && d.finalidade ? ' para ' + d.finalidade : '');
const trocasDe = (d: Detalhe): Record<string, string> => ({ o: comArtigo(d.docs!, false) + resto(d), do: comArtigo(d.docs!, true) + resto(d) });
/**
 * O pedido numa frase, para quem atende, pelas respostas do cliente (o Vitor, 23/12/2026: "deixa mais direto, procure reformular
 * frases de acordo com as respostas do cliente"): "A auditoria está cobrando o balancete de 01/2026 a 11/2026".
 */
export const resumoDoDetalhe = (d: Detalhe | null | undefined): string => {
  if (d?.imposto) return resumoDoImposto(d.imposto);
  if (d?.empresa) return resumoDaEmpresa(d.empresa);
  if (!d?.docs?.length) return '';
  const periodo = d.periodo ? ' ' + d.periodo : '', para = pedeFinalidade(d) && d.finalidade ? d.finalidade : '';
  const frase = FINALIDADES.find(f => f.para === para)?.pedido || 'Precisa {do}' + (para ? ' para ' + para : '');
  return frase.replace('{do}', comArtigo(d.docs, true) + periodo).replace('{o}', comArtigo(d.docs, false) + periodo) + (pedeFinalidade(d) && !d.periodo ? ', falta combinar o período' : '');
};

// o "Selecionei errado" fica só na enquete logo depois do menu (o Vitor, 23/12/2026)
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[], logoDepoisDoMenu = true): EnqueteDoRobo => ({ tipo, pergunta: pergunta.slice(0, 255), opcoes: [...opcoes, ...(logoDepoisDoMenu ? [SELECIONEI_ERRADO] : [])].map(rotulo => ({ rotulo, digita: rotulo })) });
/** A próxima pergunta que falta, com `responder` antes dela. */
function seguinte(d: Detalhe, responder: string, agora: number, voz: Voz): PassoDoDetalhe {
  if (!d.docs?.length) return { detalhe: { ...d, etapa: 'documento' }, responder, enquete: enquete('documento', frase('documento', voz), OPCOES_DO_DOCUMENTO) };
  if (!pedeFinalidade(d)) return { detalhe: { ...d, etapa: 'feito' }, responder };
  if (d.finalidade === undefined) return { detalhe: { ...d, etapa: 'finalidade' }, responder, enquete: enquete('finalidade', frase('finalidade', voz), FINALIDADES.map(f => f.rotulo), !!d.doMenu) };
  if (!d.periodo) return { detalhe: { ...d, etapa: 'periodo' }, responder, depois: frase('periodo', voz, { o: comArtigo(d.docs!, false) }) };
  return { detalhe: { ...d, etapa: 'confirma' }, responder, depois: frase('confirma', voz, trocasDe(d)) };
}
/** A pergunta que está no ar, outra vez, sem mudar o que ele já respondeu (o cliente que clica em tudo, 23/12/2026). */
export const repetirAPergunta = (d: Detalhe, responder: string, agora: number, voz: Voz): PassoDoDetalhe =>
  (d.imposto ? repetirOImposto(d, responder, voz) : d.empresa ? repetirAEmpresa(d, responder, voz) : d.etapa === 'corrige' ? { detalhe: d, responder, depois: frase('corrige', voz) } : seguinte(d, responder, agora, voz));
/** o que ele escolheu por último, para a Sona voltar a falar disso: "balanço e balancete para a auditoria" */
export const oQueEscolheu = (d: Detalhe | null | undefined): string => (d?.imposto ? impostoEscolhido(d.imposto) : d?.empresa ? empresaEscolhida(d.empresa) : d?.docs?.length ? juntos(d.docs) + (pedeFinalidade(d) && d.finalidade ? ' para ' + d.finalidade : '') : '');
/** "Errei", já depois da finalidade: a pergunta dela outra vez, com outras palavras; null = não há finalidade, volta ao menu. */
export const voltarAFinalidade = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe | null => (d.imposto ? voltarNoImposto(d, responder, voz) : d.empresa ? voltarNaEmpresa(d, responder, voz) : !pedeFinalidade(d) ? null
  : { detalhe: { etapa: 'finalidade', docs: d.docs, ...(d.doMenu ? { doMenu: true } : {}) }, responder, enquete: enquete('finalidade', frase('finalidadeDeNovo', voz), FINALIDADES.map(f => f.rotulo), !!d.doMenu) });
/** O começo: o que ele já disse (se disse) não se pergunta de novo. `doMenu` = tocou no menu, e `texto` é a opção. */
export const comecarODetalhe = (responder: string, texto: string, agora: number, voz: Voz = vozDaSona(), doMenu = false): PassoDoDetalhe => {
  const d: Detalhe = { etapa: 'documento', ...(doMenu ? { doMenu } : {}) };
  return seguinte(juntar(d, texto, agora) || d, responder, agora, voz);
};

// o que ele escreve para confirmar ("sim", "isso aí", "tá certinho, obrigada") ou negar, já sem acento e pontuação
const SIM_DITO = /^(s+i*m+|s+|isso|eh?( (isso|sim|mesmo)|$)|certo|certinho|(es)?ta (certo|certinho|correto|otimo|perfeito)|corret[oa]|exat[oa]|exatamente|perfeito|confirm(o|ado|a)|pode( ser)?|positivo|ok(ay)?|ahn?ham?|aham|uhum|claro|com certeza|beleza|blz|joia|show|otimo|obrigad[oa]|fechado|combinado)\b/;
const NAO_DITO = /^(n+a*o+|n|errado|(es)?ta errado|incorreto|negativo|nada disso)\b/;
const MAS = /\b(mas|porem|so que|menos|nao)\b/;
const SEM_SABER = /\b(nao (sei|lembro|tenho certeza)|tanto faz|qualquer|voce que sabe)\b/;

/**
 * O que fazer com a resposta. `voto` = o toque numa das enquetes daqui. null = nada a fazer (o "ok" solto, o emoji); 'outro' = o
 * texto não fala disto (pode ser outro assunto); `detalhe.etapa` 'feito' = pode perguntar com quem ele quer falar.
 */
export function passoDoDetalhe(d: Detalhe, texto: string, agora: number, { voto, voz = vozDaSona() }: { voto?: TipoDaEnquete; voz?: Voz } = {}): PassoDoDetalhe | null | 'outro' {
  if (d.imposto) return passoDoImposto(d, texto, voz, voto);
  if (d.empresa) return passoDaEmpresa(d, texto, voz, voto);
  if (voto && voto !== 'documento' && voto !== 'finalidade') return null;   // uma enquete velha, de outro assunto
  if (voto === 'documento') {
    const docs = documentosDitos(texto);
    if (!docs.length || docs.join() === (d.docs || []).join()) return null;
    return seguinte({ ...d, docs }, frase('escolheu', voz, { doc: juntos(docs) }), agora, voz);
  }
  if (voto === 'finalidade') {
    const finalidade = finalidadeDita(texto);
    if (!finalidade || !pedeFinalidade(d) || d.finalidade === finalidade) return null;
    return seguinte({ ...d, finalidade }, ajudo(finalidade, voz), agora, voz);
  }
  if (!/[\p{L}\p{N}]/u.test(texto) && !/^[👍👌✅]/u.test(texto.trim())) return null;
  const simples = limpo(texto).replace(/[^a-z0-9]+/g, ' ').trim();
  if (d.etapa === 'confirma') {
    // "sim, é o de 2025": o que ele repete não muda nada, e continua sendo um sim
    const novo = juntar(d, texto, agora), mudou = !!novo && ((['docs', 'finalidade', 'periodo'] as const).some(k => String(novo[k]) !== String(d[k])));
    if (!mudou && NAO_DITO.test(simples) && !/^(nao )?(e |seria )?(para|pra) /.test(simples)) return { detalhe: { ...d, etapa: 'corrige', tentou: false }, responder: frase('corrige', voz) };
    if (!mudou && (/^[👍👌✅]/u.test(texto.trim()) || !!novo || (SIM_DITO.test(simples) && !MAS.test(simples)))) return { detalhe: { ...d, etapa: 'feito' }, responder: frase('feito', voz, trocasDe(d)) };
  }
  if (ehSoCumprimento(texto) || ehOkOuObrigado(texto) || !/[\p{L}\p{N}]/u.test(texto)) return null;

  const junto = juntar(d, texto, agora);
  if (junto && d.etapa === 'feito' && !pedeFinalidade(junto)) return 'outro';   // o detalhe dos extratos vai para quem atende
  if (junto) {
    const mudouODoc = !!junto.docs?.length && junto.docs.join() !== (d.docs || []).join();
    const mudouPara = !!junto.finalidade && junto.finalidade !== d.finalidade;
    const responder = junto.periodo !== d.periodo ? frase('li', voz) : mudouODoc ? frase('escolheu', voz, { doc: juntos(junto.docs!) }) : mudouPara ? ajudo(junto.finalidade!, voz) : frase('li', voz);
    return seguinte(junto, responder, agora, voz);
  }
  // para que ele vai usar, com as palavras dele ("para o banco")
  if (d.etapa === 'finalidade' || (pedeFinalidade(d) && (d.etapa === 'confirma' || d.etapa === 'corrige') && /^(nao )?(e |seria )?(para|pra) /.test(simples))) {
    const finalidade = SEM_SABER.test(simples) ? '' : comAsPalavrasDele(texto);
    return seguinte({ ...d, finalidade }, ajudo('', voz), agora, voz);
  }
  if (d.etapa === 'feito') return 'outro';
  // não deu para ler o período: pergunta mais uma vez; na segunda, a equipe acerta com ele
  if (d.etapa === 'periodo' && !d.tentou && !SEM_SABER.test(simples)) return { detalhe: { ...d, tentou: true }, responder: frase('naoLi', voz), depois: frase('deNovo', voz) };
  // disse que estava errado e não deu para ler o certo: o período de antes não vai para a equipe
  return { detalhe: { ...d, etapa: 'feito', ...(d.etapa === 'corrige' ? { periodo: undefined } : {}) }, responder: frase('desisti', voz) };
}
