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
import { SEM_CONSULTORIA, consultoriaEscolhida, passoDaConsultoria, repetirAConsultoria, resumoDaConsultoria, voltarNaConsultoria, type Consultoria } from './whatsappConsultoria';
import { duvidaEscolhida, passoDaDuvida, repetirADuvida, resumoDaDuvida, voltarNaDuvida, type DaDuvida, type Duvida } from './whatsappDuvida';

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
  { rotulo: 'Fornecedor me pediu', para: 'o fornecedor', pedido: 'Um fornecedor pediu {o}', dita: /\bforne?[cs]{1,2}e?d[oe]r(es|a|as)?\b/ },
  { rotulo: 'Auditoria está me cobrando', para: 'a auditoria', pedido: 'A auditoria está cobrando {o}', dita: /\ba[ul]ditori?as?\b|\ba[ul]ditor(es|a)?\b/ },
  { rotulo: 'Preciso para uma licitação', para: 'a licitação', pedido: 'Precisa {do} para uma licitação', dita: /\blicita[cs]{1,2}(ao|oes|aum|am)\b|\bpregao\b/ },
];
// o banco não está na enquete, mas é o que mais se escreve ("é pro banco, financiamento"): vira "para o banco"
const PARA_O_BANCO = /\b(para|pra|pro|p\/)( o| um| meu| nosso)? ?bancos?\b|\bbanco (me |nos )?(pediu|pede|esta pedindo|exigiu|exige|solicitou|quer|cobrou)\b|\b(para|pra|pro|p\/) (um |o |meu )?(financiamento|emprestimo)\b/;
const DO_BANCO = /\b(bancos?|financiamentos?|emprestimos?)\b/;

export type EtapaDoDetalhe = 'documento' | 'finalidade' | 'periodo' | 'confirma' | 'corrige' | 'feito' | 'ajuda' | 'imposto' | 'duvida' | 'outro' | 'empresa' | 'porte' | 'contador' | 'cliente' | 'horario' | 'certeza' | 'interesse'
  | 'tema' | 'outroTema' | 'convite' | 'oferta' | 'quando' | 'nome' | 'assina' | 'outroDia' | 'reforma' | 'ajudou' | 'outraDuvida';
export interface GrupoDeDocumentos { docs: Documento[]; periodo?: string }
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
  /** cada documento com o seu período ("balancete de 2026 e balanço de 2025"); o grupo sem `periodo` ainda vai ser perguntado */
  porDoc?: GrupoDeDocumentos[];
  /** já perguntei a finalidade de novo (a resposta não dizia para quê) */
  semFinalidade?: boolean;
  /** já pedi a confirmação de novo (o "ok" e o "obrigado" não confirmam) */
  pediuSim?: boolean;
  /** o assunto é guias e impostos (whatsappImposto.ts), e não um documento */
  imposto?: Imposto;
  /** o assunto é a empresa dele (whatsappEmpresa.ts) */
  empresa?: Empresa;
  /** a consultoria que ele está marcando (whatsappConsultoria.ts) */
  consultoria?: Consultoria;
  /** a dúvida que a Sona respondeu com a base do escritório (whatsappDuvida.ts) */
  duvida?: Duvida;
}
/** o que vem de fora para a consultoria e as dúvidas: a oferta do escritório, quem atende e a base aprovada */
export const SEM_NADA_DE_FORA: DaDuvida = { oferta: SEM_CONSULTORIA, quem: '', itens: [] };
export interface PassoDoDetalhe { detalhe: Detalhe; responder: string; /** mensagens entre o `responder` e o `depois` (a resposta de uma dúvida, a oferta da consultoria) */ mais?: string[]; depois?: string; enquete?: EnqueteDoRobo; /** acabou, e é com esta pessoa: não se pergunta com quem ele quer falar */ encaminhar?: Destino; /** as frases com {nome}, no lugar das do destino */ comoDizer?: readonly string[]; /** acabou sem ninguém: ela já se despediu */ encerrar?: boolean }

// ---------- as frases (sorteadas; "o que puder variar, para ficar mais humano e feminino possível, melhor") ----------
export const FRASES_DO_DETALHE = {
  documento: ['Qual deles você precisa?', 'Me conta, qual deles você precisa?', 'E qual deles seria?', 'Me diz, qual desses você quer?'],
  escolheu: ['Perfeito, {doc} então. 😊', 'Certinho, {doc}.', 'Anotei aqui, {doc}. 😊', 'Combinado, {doc} então.', 'Ótimo, {doc}, já anotei.', 'Tá bom, {doc} então. 😊', 'Maravilha, {doc} então.'],
  finalidade: ['E para qual finalidade seria?'],
  ajudo: ['Entendi, vou te ajudar com {isso}. 😊', 'Pode deixar, vou te ajudar com {isso}.', 'Certo, pode contar comigo, vamos cuidar {disso}.', 'Entendi, a gente te ajuda com {isso}. 😊', 'Não se preocupe, vou te ajudar com {isso}.', 'Combinado, vamos te ajudar com {isso}. 😊'],
  // de volta do "selecionei errado"
  finalidadeDeNovo: ['E para que você vai usar?', 'Me conta de novo, para que seria?'],
  // "tudo", "nada", "sei lá": a pergunta outra vez, com outras palavras, uma vez só
  finalidadeOutraVez: ['Me conta um pouquinho mais, quem pediu ou onde você vai usar?', 'Me ajuda a entender, você vai entregar para quem?', 'Me fala só para que você vai usar, por favor?'],
  // "para qual período você precisa" parecia prazo de entrega (o Vitor, 23/12/2026): o período é o do documento
  periodo: ['De qual período você quer {o}?', 'E você quer {o} de qual período?', 'Me conta, você quer {o} de qual período?', 'Me diz, de qual período você quer {o}?'],
  li: ['Anotei aqui, obrigada.', 'Obrigada, já anotei aqui. 😊', 'Prontinho, anotei aqui.', 'Certinho, obrigada.', 'Maravilha, obrigada. 😊', 'Ótimo, entendi.', 'Perfeito, já entendi. 😊', 'Anotei aqui, muito obrigada.'],
  confirma: ['Então você quer {o}, é isso?', 'Só para eu não errar, você precisa {do}, certo?', 'Deixa eu ver se entendi, você quer {o}, é isso mesmo?', 'Então seria {o}, está certinho?', 'Só confirmando com você, seria {o}, né?'],
  feito: ['Ótimo, então você quer {o}. 😊', 'Perfeito, obrigada por confirmar, já anotei {o}.', 'Maravilha, então fica {o}. 😊', 'Que bom, já anotei aqui que você precisa {do}.', 'Combinado, já anotei que você quer {o}.', 'Perfeito, vai ser {o}.', 'Tá bom, fica {o}. 😊'],
  // o "ok" e o "obrigado" não confirmam: ela pede o sim mais uma vez, e na segunda segue
  confirmaDeNovo: ['Só me confirma, por favor, é {o} mesmo?', 'Para eu seguir, me confirma se é {o}?', 'Me diz só se está certo, seria {o}?'],
  segue: ['Tá bom, então sigo com {o}', 'Tudo bem, vou seguir com {o}', 'Combinado, sigo com {o} 😊'],
  // "não sei, talvez os dois anos": volta para a pergunta do período
  semPressa: ['Sem problema, vamos com calma', 'Tudo bem, a gente vê com calma', 'Imagina, sem pressa 😊'],
  // dois períodos que não deu para separar
  umDeCadaVez: ['Para eu não misturar os períodos, vamos um de cada vez', 'Só para eu não trocar os períodos, vou te perguntar um de cada vez', 'Deixa eu anotar um de cada vez, para não misturar'],
  // a correção depois do protocolo aberto
  corrigi: ['Anotei a correção, agora é {o}', 'Prontinho, corrigi aqui para {o}', 'Corrigido, ficou {o} 😊'],
  corrige: ['Sem problema, me conta o que eu preciso corrigir?', 'Imagina, sem problema, o que eu anotei errado?', 'Tudo bem, eu corrijo. 😊 Como seria o certo?', 'Desculpa, me diz como é o certo que eu arrumo.'],
  naoLi: ['Desculpa, não peguei o período direitinho.', 'Ai, me perdi um pouquinho no período.', 'Desculpa, acho que não entendi bem o período.'],
  deNovo: ['Pode me dizer o mês e o ano em que começa e em que termina?', 'Me escreve o mês e o ano, do começo e do fim?'],
  // o período ficou sem ler: quem atende acerta com ele
  semPeriodo: ['Tudo bem, quem for te atender confirma o período com você', 'Sem problema, o período você combina com quem for te atender 😊', 'Tá bom, a pessoa que te atender acerta o período com você'],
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
const finalidadeDita = (texto: string): string => FINALIDADES.filter(f => f.dita.test(limpo(texto))).map(f => f.para).join(' e ') || (PARA_O_BANCO.test(limpo(texto)) ? 'o banco' : '');
/** o toque muda a finalidade que ele já tinha escolhido? */
export const mudaAFinalidade = (d: Detalhe, texto: string): boolean => { const f = finalidadeDita(texto); return !!f && f !== d.finalidade; };
/** o tom de ajuda depois que ele conta para quê; `para` = "a licitação" */
const ajudo = (para: string, voz: Voz): string => {
  const daLista = para && FINALIDADES.some(f => f.para === para);
  return frase('ajudo', voz, daLista ? { isso: 'o que ' + (para === 'o fornecedor' ? 'o fornecedor pediu' : para + ' precisa'), disso: 'do que ' + (para === 'o fornecedor' ? 'o fornecedor pediu' : para + ' precisa') } : { isso: 'isso', disso: 'disso' });
};
// a resposta que não diz para quê: "tudo", "nada", "sei lá", "tudo ótimo graças a Deus", "cancelar"
const VAZIA = /^(tudo|td|tudo isso|todos?|nada|nenhuma?|sei la|sei nao|n sei|isso|isso mesmo|isso ai|sim|s+|ok|okay|e|eh|uso|usar|coisas?|qualquer( coisa| uma?)?|porque sim|pq sim|por nada|motivo nenhum|sem motivo|cancelar?|cancela|sair|menu|voltar|atendente|humano|0|nao|\?+)$|^(tudo|td) (bem|bom|otimo|certo|joia|tranquilo|em paz|na paz|sim)\b/;
/**
 * Para que ele vai usar, escrito por ele: "é pro banco, financiamento" → "o banco"; "pra entregar na prefeitura" → "entregar na
 * prefeitura". Só o que veio com "para" cabe na frase dela ("para o fornesedor pediu" saía cru, as 50 personas, 23/12/2026); o resto
 * fica nas palavras dele, para a equipe. `vazia` = não disse nada ("tudo", "sei lá").
 */
function finalidadeEscrita(texto: string): { para: string; vazia: boolean } {
  const dita = finalidadeDita(texto) || (DO_BANCO.test(limpo(texto)) ? 'o banco' : '');
  if (dita) return { para: dita, vazia: false };
  const t = texto.replace(/\s+/g, ' ').trim().replace(/[.!…]+$/, '');
  const m = /^(?:(?:n[aã]o|ah|ent[aã]o|bom|olha|[ée]|eh|seria|vai ser|preciso|precisava|quero|queria|[ée] que|porque|pq)[, ]+)*(para|pra|pro|pros|pras|p\/) ?(.+)$/i.exec(t);
  const semPara = m ? m[2]! : t, simples = limpo(semPara).replace(/[^a-z0-9?]+/g, ' ').trim();
  if (!simples || VAZIA.test(simples) || SEM_SABER.test(simples)) return { para: '', vazia: true };
  if (!m || /[?]/.test(texto) || semPara.length > 60 || semPara.split(' ').length > 6) return { para: '', vazia: false };
  const artigo = ({ pro: 'o ', pros: 'os ', pras: 'as ' } as Record<string, string>)[m[1]!.toLowerCase()] || '';
  return { para: artigo + semPara, vazia: false };
}
/** "balancete, balanço e DRE" */
const lista = (xs: readonly string[]): string => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1] : xs.join(''));
const juntos = (docs: readonly Documento[]): string => lista(docs.map(noMeioDaFrase));
const pedeFinalidade = (d: Detalhe): boolean => !!d.docs?.some(x => x !== 'Extratos');

/** o detalhe sem estes campos (o que não vale mais não fica como `undefined` no que se guarda) */
const sem = (d: Detalhe, ...campos: (keyof Detalhe)[]): Detalhe => { const r = { ...d }; for (const c of campos) delete r[c]; return r; };
const mesmos = (a: readonly Documento[], b: readonly Documento[]): boolean => a.length === b.length && a.every(x => b.includes(x));
const iguais = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ---------- cada documento com o seu período ----------
const DITOS: readonly [Documento, RegExp][] = [['Balancete', /\bbalancetes?\b/g], ['Balanço', /\bbalancos?\b/g], ['DRE', /\bdres?\b|\bdemonstra(?:cao|tivo) d[oe]s? resultados?\b/g], ['Extratos', /\bextratos?\b/g]];
const ateOFimDaFrase = (t: string): string => t.split(/[.;!?](?: |$)/)[0]!;
/**
 * "Balancete de 01/2026 a 11/2026 e balanço e DRE de 2024 e 2025" (as 50 personas, 23/12/2026: virava 01/2024 a 11/2026 para tudo):
 * cada grupo de documentos com o período que vem logo depois dele (ou logo antes, se todos vierem antes). null = um período só, ou
 * nenhum: é o de todos, como sempre. Grupos sem `periodo` = há mais de um período e não dá para saber de quem é cada um.
 */
function cadaUmComOSeu(texto: string, agora: number): GrupoDeDocumentos[] | null {
  const t = limpo(texto).replace(/\bcartas? (de )?balancos?\b/g, m => ' '.repeat(m.length));
  const ditos = DITOS.flatMap(([doc, r]) => [...t.matchAll(r)].map(m => ({ doc, i: m.index, f: m.index + m[0].length }))).sort((a, b) => a.i - b.i);
  const grupos: { docs: Documento[]; cauda: string }[] = [];
  ditos.forEach((x, k) => {
    const entre = k ? t.slice(ditos[k - 1]!.f, x.i) : '', u = grupos[grupos.length - 1];
    // seguidos, sem período no meio ("balanço patrimonial com DRE"): o mesmo grupo
    if (u && !/[.;!?]/.test(entre) && entre.trim().split(' ').length <= 4 && !lerPeriodo(entre, agora)) { if (!u.docs.includes(x.doc)) u.docs.push(x.doc); return; }
    if (u) u.cauda = ateOFimDaFrase(entre);
    grupos.push({ docs: [x.doc], cauda: '' });
  });
  if (!grupos.length) return null;
  grupos[grupos.length - 1]!.cauda = ateOFimDaFrase(t.slice(ditos[ditos.length - 1]!.f));
  // "balancete e balanço, um de 2026 e o outro de 2025": não dá para saber qual é de qual
  const umEOutro = grupos.length === 1 && grupos[0]!.docs.length > 1 && /\b(uma?|primeir[oa])\b.+\b(outr[oa]s?|segund[oa])\b/.test(grupos[0]!.cauda) && !!lerPeriodo(grupos[0]!.cauda, agora);
  if (umEOutro) return grupos[0]!.docs.map(doc => ({ docs: [doc] }));
  if (grupos.length < 2) return null;
  const antes = lerPeriodo(t.slice(0, ditos[0]!.i), agora), lidos = grupos.map(g => lerPeriodo(g.cauda, agora));
  if (lidos.filter(Boolean).length + (antes ? 1 : 0) < 2) return null;
  const cada = !antes && lidos.every(Boolean) ? lidos : antes && !lidos[lidos.length - 1] && lidos.slice(0, -1).every(Boolean) ? [antes, ...lidos.slice(0, -1)] : null;
  if (cada && new Set(cada).size === 1) return null;
  return grupos.map((g, k) => ({ docs: g.docs, ...(cada ? { periodo: cada[k]! } : {}) }));
}
/** os grupos arrumados: o mesmo período junta, e um grupo só volta a ser o período de todos */
function comGrupos(d: Detalhe, grupos: readonly GrupoDeDocumentos[]): Detalhe {
  const g: GrupoDeDocumentos[] = [];
  for (const x of grupos) {
    const u = x.periodo ? g.find(y => y.periodo === x.periodo) : undefined;
    if (u) u.docs = DOCUMENTOS.filter(doc => u.docs.includes(doc) || x.docs.includes(doc));
    else if (x.docs.length) g.push({ docs: [...x.docs], ...(x.periodo ? { periodo: x.periodo } : {}) });
  }
  const docs = DOCUMENTOS.filter(doc => g.some(x => x.docs.includes(doc)));
  if (g.length < 2) return { ...sem(d, 'porDoc', 'periodo'), docs, ...(g[0]?.periodo ? { periodo: g[0].periodo } : {}) };
  return { ...sem(d, 'periodo'), docs, porDoc: g, ...(g.every(x => x.periodo) ? { periodo: g.map(x => x.periodo).join(' e ') } : {}) };
}

const SO_ESTE = /\b(so|somente|apenas|unicamente) (?:(?:o|a|os|as|do|da|dos|das|um|uma) )?(?:balancet|balanco|dre\b|extrato|demonstra)/, E_MAIS = /\b(falta|faltou|faltando|tambem|tb|tbm|alem|inclui|incluir|acrescenta|adiciona)\b/;
function juntar(d: Detalhe, texto: string, agora: number): Detalhe | null {
  const docs = documentosDitos(texto), finalidade = finalidadeDita(texto), cada = cadaUmComOSeu(texto, agora);
  const com: Detalhe = finalidade ? { ...d, finalidade } : d;
  if (cada) return comGrupos(com, cada);
  const periodo = lerPeriodo(texto, agora, d.porDoc ? undefined : d.periodo), t = limpo(texto);
  if (!docs.length && !finalidade && !periodo) return null;
  if (d.porDoc) {
    const todos = !docs.length || mesmos(docs, d.docs || []), falta = d.porDoc.findIndex(g => !g.periodo);
    // perguntando um de cada vez: a resposta é do grupo que falta; "o balancete é até dezembro": muda só o dele
    if (periodo && todos && falta >= 0) return comGrupos(com, d.porDoc.map((g, k) => (k === falta ? { ...g, periodo } : g)));
    if (periodo && !todos && !SO_ESTE.test(t)) {
      const k = d.porDoc.findIndex(g => g.docs.some(x => docs.includes(x))), outros = d.porDoc.map(g => ({ ...g, docs: g.docs.filter(x => !docs.includes(x)) }));
      return comGrupos(com, k < 0 ? [...outros, { docs, periodo }] : [...outros.slice(0, k), { docs, periodo }, ...outros.slice(k)]);
    }
    // "não, é tudo de 2025": um período só de novo
    if (periodo) return { ...sem(com, 'porDoc'), ...(docs.length ? { docs } : {}), periodo };
    // "só o balanço": fica o dele
    if (docs.length && SO_ESTE.test(t)) return comGrupos(com, d.porDoc.map(g => ({ ...g, docs: g.docs.filter(x => docs.includes(x)) })));
    return com;
  }
  // "falta o balanço de 2025", com o balancete de 2026 já anotado: os dois, cada um com o seu
  if (docs.length && d.docs?.length && E_MAIS.test(t) && !SO_ESTE.test(t)) {
    const novos = docs.filter(x => !d.docs!.includes(x));
    if (novos.length && periodo && d.periodo && periodo !== d.periodo) return comGrupos(com, [{ docs: d.docs.filter(x => !docs.includes(x)), periodo: d.periodo }, { docs, periodo }]);
    return { ...com, docs: DOCUMENTOS.filter(x => d.docs!.includes(x) || docs.includes(x)), ...(periodo ? { periodo } : {}) };
  }
  return { ...com, ...(docs.length ? { docs } : {}), ...(periodo ? { periodo } : {}) };
}

// ---------- como a Sona diz ----------
const comArtigo = (docs: readonly Documento[], de: boolean): string =>
  lista(docs.map(x => (de ? 'd' : '') + (x === 'Extratos' ? 'os ' : x === 'DRE' ? 'a ' : 'o ') + noMeioDaFrase(x)));
/** "o balancete de 01/2026 a 11/2026 e o balanço e a DRE de 01/2024 a 12/2025": cada grupo com o seu período, ou todos com o mesmo */
const comOPeriodo = (d: Detalhe, de: boolean): string => (d.porDoc?.some(g => g.periodo) ? lista(d.porDoc.map(g => comArtigo(g.docs, de) + (g.periodo ? ' ' + g.periodo : ''))) : comArtigo(d.docs!, de) + (d.periodo ? ' ' + d.periodo : ''));
const para = (d: Detalhe): string => (pedeFinalidade(d) && d.finalidade ? ' para ' + d.finalidade : '');
const trocasDe = (d: Detalhe): Record<string, string> => ({ o: comOPeriodo(d, false) + para(d), do: comOPeriodo(d, true) + para(d) });
/**
 * O pedido numa frase, para quem atende, pelas respostas do cliente (o Vitor, 23/12/2026: "deixa mais direto, procure reformular
 * frases de acordo com as respostas do cliente"): "A auditoria está cobrando o balancete de 01/2026 a 11/2026".
 */
export const resumoDoDetalhe = (d: Detalhe | null | undefined): string => {
  if (d?.consultoria) return [resumoDaConsultoria(d.consultoria), d.empresa ? resumoDaEmpresa(d.empresa) : ''].filter(Boolean).join('. ');
  if (d?.duvida) return resumoDaDuvida(d.duvida);
  if (d?.imposto) return resumoDoImposto(d.imposto);
  if (d?.empresa) return resumoDaEmpresa(d.empresa);
  if (!d?.docs?.length) return '';
  const frase = FINALIDADES.find(f => f.para === (pedeFinalidade(d) ? d.finalidade : ''))?.pedido || 'Precisa {do}' + para(d);
  return frase.replace('{do}', comOPeriodo(d, true)).replace('{o}', comOPeriodo(d, false)) + (pedeFinalidade(d) && !d.periodo ? ', falta combinar o período' : '');
};

// o "Selecionei errado" fica só na enquete logo depois do menu (o Vitor, 23/12/2026)
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[], logoDepoisDoMenu = true): EnqueteDoRobo => ({ tipo, pergunta: pergunta.slice(0, 255), opcoes: [...opcoes, ...(logoDepoisDoMenu ? [SELECIONEI_ERRADO] : [])].map(rotulo => ({ rotulo, digita: rotulo })) });
/** A próxima pergunta que falta, com `responder` antes dela. */
function seguinte(d: Detalhe, responder: string, agora: number, voz: Voz): PassoDoDetalhe {
  if (!d.docs?.length) return { detalhe: { ...d, etapa: 'documento' }, responder, enquete: enquete('documento', frase('documento', voz), OPCOES_DO_DOCUMENTO) };
  if (!pedeFinalidade(d)) return { detalhe: { ...d, etapa: 'feito' }, responder };
  if (d.finalidade === undefined) return { detalhe: { ...d, etapa: 'finalidade' }, responder, enquete: enquete('finalidade', frase('finalidade', voz), FINALIDADES.map(f => f.rotulo), !!d.doMenu) };
  // um de cada vez: o próximo grupo que ainda não tem período; antes do primeiro, ela avisa
  const falta = d.porDoc?.find(g => !g.periodo);
  if (falta) return { detalhe: { ...d, etapa: 'periodo' }, responder, ...(d.porDoc!.every(g => !g.periodo) ? { mais: [frase('umDeCadaVez', voz)] } : {}), depois: frase('periodo', voz, { o: comArtigo(falta.docs, false) }) };
  if (!d.periodo) return { detalhe: { ...d, etapa: 'periodo' }, responder, depois: frase('periodo', voz, { o: comArtigo(d.docs!, false) }) };
  return { detalhe: { ...d, etapa: 'confirma' }, responder, depois: frase('confirma', voz, trocasDe(d)) };
}
/** A pergunta que está no ar, outra vez, sem mudar o que ele já respondeu (o cliente que clica em tudo, 23/12/2026). */
export const repetirAPergunta = (d: Detalhe, responder: string, agora: number, voz: Voz, k: DaDuvida = SEM_NADA_DE_FORA): PassoDoDetalhe =>
  (d.consultoria ? repetirAConsultoria(d, responder, voz, k) : d.duvida ? repetirADuvida(d, responder, voz, k) : d.imposto ? repetirOImposto(d, responder, voz) : d.empresa ? repetirAEmpresa(d, responder, voz) : d.etapa === 'corrige' ? { detalhe: d, responder, depois: frase('corrige', voz) } : seguinte(d, responder, agora, voz));
/** o que ele escolheu por último, para a Sona voltar a falar disso: "balanço e balancete para a auditoria" */
export const oQueEscolheu = (d: Detalhe | null | undefined): string => (d?.consultoria ? consultoriaEscolhida(d.consultoria) : d?.duvida ? duvidaEscolhida(d.duvida) : d?.imposto ? impostoEscolhido(d.imposto) : d?.empresa ? empresaEscolhida(d.empresa) : d?.docs?.length ? juntos(d.docs) + (pedeFinalidade(d) && d.finalidade ? ' para ' + d.finalidade : '') : '');
/** "Errei", já depois da finalidade: a pergunta dela outra vez, com outras palavras; null = não há finalidade, volta ao menu. */
export const voltarAFinalidade = (d: Detalhe, responder: string, voz: Voz, k: DaDuvida = SEM_NADA_DE_FORA): PassoDoDetalhe | null => (d.consultoria ? voltarNaConsultoria(d, responder, voz, k) : d.duvida ? voltarNaDuvida(d, responder, voz, k) : d.imposto ? voltarNoImposto(d, responder, voz) : d.empresa ? voltarNaEmpresa(d, responder, voz) : !pedeFinalidade(d) ? null
  : { detalhe: { etapa: 'finalidade', docs: d.docs, ...(d.doMenu ? { doMenu: true } : {}) }, responder, enquete: enquete('finalidade', frase('finalidadeDeNovo', voz), FINALIDADES.map(f => f.rotulo), !!d.doMenu) });
/** O começo: o que ele já disse (se disse) não se pergunta de novo. `doMenu` = tocou no menu, e `texto` é a opção. */
export const comecarODetalhe = (responder: string, texto: string, agora: number, voz: Voz = vozDaSona(), doMenu = false): PassoDoDetalhe => {
  const d: Detalhe = { etapa: 'documento', ...(doMenu ? { doMenu } : {}) };
  return seguinte(juntar(d, texto, agora) || d, responder, agora, voz);
};

// o que ele escreve para confirmar ("sim", "isso aí", "tá certinho, obrigada") ou negar, já sem acento e pontuação
// O "ok", o "obrigado" e o "valeu" sozinhos não confirmam (as 50 personas, 23/12/2026: "obrigado" fechava o período): a confirmação é
// ele afirmando. "ok, isso mesmo" vale, pelo que vem depois do "ok".
const SIM_DITO = /^(s+i*m+|s+|is+[ou]u?|eh?( (is+[ou]|sim|mesmo|ess[ea])|$)|ess[ea]( mesmo| msm| ai|$)|certo|certinho|certissimo|(es)?ta (certo|certinho|correto|otimo|perfeito)|corret[oa]|exat[oa]|exatamente|perfeito|confirm(o|ado|a)|pode( ser| confirmar)?|positivo|afirmativo|ahn?ham?|aham|uhum|claro|com certeza|beleza|blz|joia|show|otimo|fechado|combinado)\b/;
const OK_NA_FRENTE = /^(?:(?:ok(?:ay)?|obrigad[oa]|obg|valeu|vlw|ta bom|ta|tudo bem|bom|ah|entao)\b ?)+/;
const DUVIDA = /\b(nao sei|n sei|sei la|talvez|acho que|nao tenho certeza|nao lembro|sera que)\b/;
// já escolhendo a pessoa, "espera, o período está errado": volta para a correção em vez de chamar a equipe
const QUER_CORRIGIR = /\b(espera|pera+i?|ops|opa|na verdade|errei|mudei|corrig\w*|arruma\w*)\b.*\b(periodo|mes|meses|ano|anos|data|semestre|trimestre)\b|\b(periodo|mes|ano)\b.*\b(errado|outro)\b/;
const NAO_DITO = /^(n+a*o+|n|errado|(es)?ta errado|incorreto|negativo|nada disso)\b/;
const MAS = /\b(mas|porem|so que|menos|nao)\b/;
const SEM_SABER = /\b(nao (sei|lembro|tenho certeza)|tanto faz|qualquer|voce que sabe)\b/;

/**
 * O que fazer com a resposta. `voto` = o toque numa das enquetes daqui. null = nada a fazer (o "ok" solto, o emoji); 'outro' = o
 * texto não fala disto (pode ser outro assunto); `detalhe.etapa` 'feito' = pode perguntar com quem ele quer falar.
 */
export function passoDoDetalhe(d: Detalhe, texto: string, agora: number, { voto, voz = vozDaSona(), k = SEM_NADA_DE_FORA }: { voto?: TipoDaEnquete; voz?: Voz; k?: DaDuvida } = {}): PassoDoDetalhe | null | 'outro' {
  if (d.consultoria) return passoDaConsultoria(d, texto, voz, k, voto, agora);
  if (d.duvida) return passoDaDuvida(d, texto, voz, k, voto);
  if (d.imposto) return passoDoImposto(d, texto, voz, voto);
  if (d.empresa) return passoDaEmpresa(d, texto, voz, voto);
  if (voto && voto !== 'documento' && voto !== 'finalidade') return null;   // uma enquete velha, de outro assunto
  if (voto === 'documento') {
    const docs = documentosDitos(texto);
    if (!docs.length || docs.join() === (d.docs || []).join()) return null;
    return seguinte({ ...sem(d, 'porDoc'), docs }, frase('escolheu', voz, { doc: juntos(docs) }), agora, voz);
  }
  if (voto === 'finalidade') {
    const finalidade = finalidadeDita(texto);
    if (!finalidade || !pedeFinalidade(d) || d.finalidade === finalidade) return null;
    return seguinte({ ...d, finalidade }, ajudo(finalidade, voz), agora, voz);
  }
  if (!/[\p{L}\p{N}]/u.test(texto) && !/^[👍👌✅]/u.test(texto.trim())) return null;
  const simples = limpo(texto).replace(/[^a-z0-9]+/g, ' ').trim();
  // "não, é pro banco": o que vem com "para" é a finalidade
  const comPara = /^(nao )?(e |seria )?(para|pra|pro) /.test(simples);
  if (d.etapa === 'confirma') {
    // "sim, é o de 2025": o que ele repete não muda nada, e continua sendo um sim
    const novo = juntar(d, texto, agora), mudou = !!novo && ((['docs', 'finalidade', 'periodo'] as const).some(k => String(novo[k]) !== String(d[k])) || !iguais(novo.porDoc, d.porDoc));
    // "não sei, talvez os dois anos": a dúvida devolve a pergunta do período, e o que estava anotado não segue como certo
    if (!novo && !comPara && DUVIDA.test(simples)) return { detalhe: { ...sem(d, 'porDoc', 'periodo', 'pediuSim'), etapa: 'periodo', tentou: true }, responder: frase('semPressa', voz), depois: frase('periodo', voz, { o: comArtigo(d.docs!, false) }) };
    // "não é só isso, falta o balanço de 2025", e o balanço de 2025 já está anotado: ela repete tudo, para ele ver que está
    if (!mudou && novo && NAO_DITO.test(simples) && E_MAIS.test(simples)) return seguinte(sem(d, 'pediuSim'), frase('li', voz), agora, voz);
    if (!mudou && NAO_DITO.test(simples) && !comPara) return { detalhe: { ...d, etapa: 'corrige', tentou: false }, responder: frase('corrige', voz) };
    const semOOk = simples.replace(OK_NA_FRENTE, ''), sim = (SIM_DITO.test(simples) || (semOOk !== simples && SIM_DITO.test(semOOk))) && !MAS.test(simples);
    if (!mudou && (/^[👍👌✅]/u.test(texto.trim()) || !!novo || sim)) return { detalhe: { ...d, etapa: 'feito' }, responder: frase('feito', voz, trocasDe(d)) };
    // o "ok", o "obrigado" e o que ela não entendeu não confirmam: pede o sim mais uma vez e, na segunda, segue
    if (!novo && !comPara && /[\p{L}\p{N}]/u.test(texto) && !ehSoCumprimento(texto))
      return d.pediuSim ? { detalhe: { ...d, etapa: 'feito' }, responder: frase('segue', voz, trocasDe(d)) } : { detalhe: { ...d, pediuSim: true }, responder: frase('confirmaDeNovo', voz, trocasDe(d)) };
  }
  if (ehSoCumprimento(texto) || ehOkOuObrigado(texto) || !/[\p{L}\p{N}]/u.test(texto)) return null;

  const junto = juntar(d, texto, agora);
  if (junto && d.etapa === 'feito' && !pedeFinalidade(junto)) return 'outro';   // o detalhe dos extratos vai para quem atende
  if (junto) {
    const mudouODoc = !!junto.docs?.length && junto.docs.join() !== (d.docs || []).join();
    const mudouPara = !!junto.finalidade && junto.finalidade !== d.finalidade;
    const mudouOPeriodo = junto.periodo !== d.periodo || !iguais(junto.porDoc, d.porDoc);
    // nenhum período lido ainda (vai perguntar um de cada vez): não há o que agradecer
    const responder = junto.porDoc?.every(g => !g.periodo) && !d.porDoc ? '' : mudouOPeriodo ? frase('li', voz) : mudouODoc ? frase('escolheu', voz, { doc: juntos(junto.docs!) }) : mudouPara ? ajudo(junto.finalidade!, voz) : frase('li', voz);
    // o que mudou pede outra confirmação, e as tentativas contam de novo
    return seguinte(mudouOPeriodo ? sem(junto, 'pediuSim', 'tentou') : sem(junto, 'pediuSim'), responder, agora, voz);
  }
  // para que ele vai usar, com as palavras dele ("para o banco")
  if (d.etapa === 'finalidade' || (pedeFinalidade(d) && (d.etapa === 'confirma' || d.etapa === 'corrige') && comPara)) {
    const f = finalidadeEscrita(texto);
    // "tudo", "nada", "sei lá": pergunta de novo com outras palavras, uma vez; na segunda, segue sem a finalidade na frase
    if (d.etapa === 'finalidade' && f.vazia && !d.semFinalidade) return { detalhe: { ...d, semFinalidade: true }, responder: frase('finalidadeOutraVez', voz) };
    return seguinte({ ...d, finalidade: f.para }, ajudo('', voz), agora, voz);
  }
  if (d.etapa === 'feito') return pedeFinalidade(d) && QUER_CORRIGIR.test(simples) ? { detalhe: { ...d, etapa: 'corrige', tentou: false }, responder: frase('corrige', voz) } : 'outro';
  // não deu para ler o período: pergunta mais uma vez; na segunda, a equipe acerta com ele
  if (d.etapa === 'periodo' && !d.tentou && !SEM_SABER.test(simples)) return { detalhe: { ...d, tentou: true }, responder: frase('naoLi', voz), depois: frase('deNovo', voz) };
  // disse que estava errado e não deu para ler o certo: o período de antes não vai para a equipe
  const semOPeriodo = pedeFinalidade(d) && (d.etapa === 'corrige' || d.etapa === 'periodo');
  const fica = d.etapa === 'corrige' ? { ...sem(d, 'porDoc'), periodo: undefined } : d;
  return { detalhe: { ...fica, etapa: 'feito' }, responder: frase(semOPeriodo ? 'semPeriodo' : 'desisti', voz) };
}

/**
 * A correção que chega com o protocolo já aberto e antes de alguém aceitar ("Na verdade preciso até 11/2026, pode corrigir?", as 50
 * personas, 23/12/2026: ficava sem resposta e o resumo seguia com o período antigo). Devolve o detalhe corrigido e o que ela responde;
 * null = a mensagem não muda o pedido. Quem chama troca o resumo do protocolo por `resumoDoDetalhe(detalhe)`.
 */
export function correcaoDoPedido(d: Detalhe | null | undefined, texto: string, agora: number, voz: Voz = vozDaSona()): { detalhe: Detalhe; responder: string } | null {
  if (!d?.docs?.length || !pedeFinalidade(d) || d.consultoria || d.duvida || d.imposto || d.empresa) return null;
  const novo = juntar(d, texto, agora);
  if (!novo || !novo.docs?.length || (mesmos(novo.docs, d.docs) && novo.finalidade === d.finalidade && novo.periodo === d.periodo && iguais(novo.porDoc, d.porDoc))) return null;
  // sem todos os períodos lidos não dá para dizer que corrigiu: fica para a pessoa
  if (novo.porDoc?.some(g => !g.periodo)) return null;
  return { detalhe: { ...novo, etapa: 'feito' }, responder: frase('corrigi', voz, trocasDe(novo)) };
}
