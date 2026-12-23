// O assunto "Balancete, balanço e extratos" afunilado (23/12/2026, o Vitor: "você vai afunilar ainda mais"): qual dos três; o
// balanço e o balancete, se é para fornecedor, auditoria ou licitação; o período, que o cliente escreve e a Sona lê e diz de
// volta para ele confirmar. Confirmado, a pergunta de com quem ele quer falar (whatsappSemCadastro.ts) segue como antes.
// Os extratos, por enquanto, vão direto para a escolha da pessoa: vão ganhar outro caminho (o Vitor, no mesmo dia).
// Quem já escreve tudo ("balancete de janeiro a novembro para licitação") pula o que já disse. Só a lógica.
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';
import type { EnqueteDoRobo, TipoDaEnquete } from './whatsappEnquete';
import { lerPeriodo } from './whatsappPeriodo';

/**
 * Liberado para todos em 23/12/2026 ("pode liberar"). Desligado, só o celular de teste do Vitor passa por aqui (robo/whatsapp.js) e
 * os outros números seguem direto para a escolha da pessoa.
 */
export const AFUNILA_PARA_TODOS: boolean = true;

const DOCUMENTOS = ['Balancete', 'Balanço', 'Extratos'] as const;
export type Documento = typeof DOCUMENTOS[number];
const FINALIDADES = ['Fornecedor', 'Auditoria', 'Licitação'] as const;
export const SIM = 'Sim, é isso mesmo';
export const NAO = 'Não, quero corrigir';

export type EtapaDoDetalhe = 'documento' | 'finalidade' | 'periodo' | 'confirma' | 'corrige' | 'feito';
export interface Detalhe {
  etapa: EtapaDoDetalhe;
  docs?: Documento[];
  /** '' = perguntei e não deu para saber */
  finalidade?: string;
  /** "de janeiro a novembro de 2026" */
  periodo?: string;
  /** já perguntei o período de novo */
  tentou?: boolean;
}
export interface PassoDoDetalhe { detalhe: Detalhe; responder: string; depois?: string; enquete?: EnqueteDoRobo }

// ---------- as frases (sorteadas; "o que puder variar, para ficar mais humano e feminino possível, melhor") ----------
export const FRASES_DO_DETALHE = {
  documento: ['Qual deles você precisa?', 'Me conta, qual deles você precisa?', 'E qual deles seria?', 'Me diz, qual desses você quer?'],
  escolheu: ['Perfeito, {doc} então! 😊', 'Certinho, {doc}!', 'Anotei aqui, {doc}. 😊', 'Combinado, {doc} então!', 'Ótimo, {doc}! Já anotei.', 'Tá bom, {doc}! 😊', 'Maravilha, {doc} então!'],
  finalidade: ['É para fornecedor, auditoria ou licitação?', 'Me conta, vai ser usado para quê?', 'E para qual finalidade seria?', 'Só mais uma coisinha, é para quê?'],
  paraQue: ['Entendi, {para}. 😊', 'Certinho, {para}!', 'Perfeito, {para}. Obrigada!', 'Ah, {para}! Entendi. 😊', 'Combinado, {para}!', 'Obrigada! Anotei que é {para}.'],
  periodo: ['E de qual período você precisa? Pode escrever do seu jeitinho, como "{exemplo}".', 'Agora me conta o período? Pode ser assim: "{exemplo}".', 'Qual período eu coloco para você? Por exemplo, "{exemplo}".', 'Só falta o período! Me escreve de quando até quando? Tipo "{exemplo}".'],
  li: ['Obrigada! 😊', 'Anotei aqui, obrigada!', 'Prontinho, já anotei. 😊', 'Certinho, obrigada!', 'Maravilha, obrigada! 😊', 'Ai que bom, já ajuda bastante! 😊'],
  confirma: ['Deixa eu ver se entendi: você precisa {do}. É isso?', 'Só para eu não errar: você quer {o}. Está certinho?', 'Confere comigo? Você precisa {do}.', 'Entendi que você quer {o}. É isso mesmo?'],
  feito: ['Ótimo! Então você quer {o}. 😊', 'Perfeito, obrigada por confirmar! Você quer {o}.', 'Maravilha! Então você precisa {do}. 😊', 'Que bom que entendi certinho! Você precisa {do}.', 'Combinado! Já anotei que você quer {o}.'],
  corrige: ['Sem problema! Me conta o que eu preciso corrigir?', 'Imagina, sem problema! O que eu anotei errado?', 'Tudo bem, eu corrijo! 😊 Como seria o certo?', 'Desculpa! Me diz como é o certo, que eu arrumo.'],
  naoLi: ['Desculpa, não peguei o período direitinho. 🙈', 'Ai, me perdi um pouquinho no período. 🙈', 'Desculpa, acho que não entendi bem o período. 😅'],
  deNovo: ['Pode me dizer o mês e o ano em que começa e em que termina?', 'Me escreve o mês e o ano, do começo e do fim?'],
  desisti: ['Tudo bem! Deixei anotado do jeitinho que você escreveu. 😊', 'Sem problema! Já anotei o que você me contou. 😊', 'Tá bom, não tem problema! Anotei assim mesmo. 😊'],
} as const;
type Frase = keyof typeof FRASES_DO_DETALHE;
const frase = (qual: Frase, sorteio: number, trocas: Record<string, string> = {}): string => {
  const f = FRASES_DO_DETALHE[qual];
  return f[Math.min(f.length - 1, Math.floor(Math.max(0, sorteio) * f.length))]!.replace(/\{(\w+)\}/g, (_, k: string) => trocas[k] ?? '');
};

// ---------- o que o cliente escreveu ----------
const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function documentosDitos(texto: string): Documento[] {
  const t = limpo(texto).replace(/\bcartas? (de )?balancos?\b/g, ' ');   // a carta de balanço é outra coisa
  return [/\bbalancetes?\b/, /\bbalancos?\b/, /\bextratos?\b/].flatMap((r, i) => (r.test(t) ? [DOCUMENTOS[i]!] : []));
}
const finalidadeDita = (texto: string): string => {
  const t = limpo(texto);
  return [/\bfornecedor(es|a|as)?\b/, /\bauditori?as?\b|\bauditor(es)?\b/, /\blicitac(ao|oes)\b|\bpregao\b/].flatMap((r, i) => (r.test(t) ? [FINALIDADES[i]!.toLowerCase()] : [])).join(' e ');
};
/** "é para o banco" → "o banco"; comprido demais não se repete ao cliente (fica no que ele escreveu, para a equipe) */
const comAsPalavrasDele = (texto: string): string => {
  const t = texto.replace(/\s+/g, ' ').trim().replace(/[.!?…]+$/, '').replace(/^(não,? )?((é|e|eh|seria|vai ser|preciso) )?(para|pra|p\/) /i, '');
  return t.length > 60 || /[?]/.test(texto) ? '' : t;
};
const pedeFinalidade = (d: Detalhe): boolean => !!d.docs?.some(x => x !== 'Extratos');

function juntar(d: Detalhe, texto: string, agora: number): Detalhe | null {
  const docs = documentosDitos(texto), finalidade = finalidadeDita(texto), periodo = lerPeriodo(texto, agora);
  if (!docs.length && !finalidade && !periodo) return null;
  return { ...d, ...(docs.length ? { docs } : {}), ...(finalidade ? { finalidade } : {}), ...(periodo ? { periodo } : {}) };
}

// ---------- como a Sona diz ----------
const comArtigo = (docs: readonly Documento[], de: boolean): string =>
  docs.map(x => (x === 'Extratos' ? (de ? 'dos ' : 'os ') : de ? 'do ' : 'o ') + x.toLowerCase()).join(' e ');
const resto = (d: Detalhe): string => (d.periodo ? ' ' + d.periodo : '') + (pedeFinalidade(d) && d.finalidade ? ', para ' + d.finalidade : '');
const trocasDe = (d: Detalhe): Record<string, string> => ({ o: comArtigo(d.docs!, false) + resto(d), do: comArtigo(d.docs!, true) + resto(d) });
/** O pedido numa linha, para quem atende: "Balancete de janeiro a novembro de 2026, para licitação". */
export const resumoDoDetalhe = (d: Detalhe | null | undefined): string => {
  if (!d?.docs?.length) return '';
  const t = d.docs.join(' e ').toLowerCase() + resto(d);
  return t[0]!.toUpperCase() + t.slice(1);
};

const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta: pergunta.slice(0, 255), opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });
const exemplo = (agora: number): string => 'janeiro a ' + ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][new Date(agora - 3 * 3600000).getUTCMonth()] + ' de ' + new Date(agora - 3 * 3600000).getUTCFullYear();

/** A próxima pergunta que falta, com `responder` antes dela. */
function seguinte(d: Detalhe, responder: string, agora: number, sorteio: number): PassoDoDetalhe {
  if (!d.docs?.length) return { detalhe: { ...d, etapa: 'documento' }, responder, enquete: enquete('documento', frase('documento', sorteio), DOCUMENTOS) };
  if (!pedeFinalidade(d)) return { detalhe: { ...d, etapa: 'feito' }, responder };
  if (d.finalidade === undefined) return { detalhe: { ...d, etapa: 'finalidade' }, responder, enquete: enquete('finalidade', frase('finalidade', sorteio), FINALIDADES) };
  if (!d.periodo) return { detalhe: { ...d, etapa: 'periodo' }, responder, depois: frase('periodo', sorteio, { exemplo: exemplo(agora) }) };
  return { detalhe: { ...d, etapa: 'confirma' }, responder, enquete: enquete('confirma', frase('confirma', sorteio, trocasDe(d)), [SIM, NAO]) };
}
/** O começo: o que ele já disse (se disse) não se pergunta de novo. */
export const comecarODetalhe = (responder: string, texto: string, agora: number, sorteio = 0): PassoDoDetalhe =>
  seguinte(juntar({ etapa: 'documento' }, texto, agora) || { etapa: 'documento' }, responder, agora, sorteio);

const CONCORDA = /^(sim|s|isso|e isso|isso mesmo|sim e isso( mesmo)?|certo|certinho|ta certo|esta certo|correto|exato|exatamente|perfeito|confirmo|confirmado|pode ser|positivo|ok|okay)( sim| mesmo| ai)?$/;
const DISCORDA = /^(nao|n|errado|ta errado|esta errado|incorreto|negativo|nao e( isso)?|nao quero corrigir|nao ta certo|nao esta certo)$/;
const SEM_SABER = /\b(nao (sei|lembro|tenho certeza)|tanto faz|qualquer|voce que sabe)\b/;

/**
 * O que fazer com a resposta. `voto` = o toque numa das enquetes daqui. null = nada a fazer (o "ok" solto, o emoji); 'outro' = o
 * texto não fala disto (pode ser outro assunto); `detalhe.etapa` 'feito' = pode perguntar com quem ele quer falar.
 */
export function passoDoDetalhe(d: Detalhe, texto: string, agora: number, { voto, sorteio = 0 }: { voto?: TipoDaEnquete; sorteio?: number } = {}): PassoDoDetalhe | null | 'outro' {
  const doc = DOCUMENTOS.find(x => x === texto.trim());
  if (voto === 'documento' || (d.etapa === 'documento' && doc)) {
    if (!doc || (d.docs?.length === 1 && d.docs[0] === doc)) return null;
    return seguinte({ ...d, docs: [doc] }, frase('escolheu', sorteio, { doc: doc.toLowerCase() }), agora, sorteio);
  }
  if (voto === 'finalidade') {
    const finalidade = texto.trim().toLowerCase();
    if (!pedeFinalidade(d) || d.finalidade === finalidade) return null;
    return seguinte({ ...d, finalidade }, frase('paraQue', sorteio, { para: 'para ' + finalidade }), agora, sorteio);
  }
  const simples = limpo(texto).replace(/[^a-z0-9]+/g, ' ').trim();
  const sim = voto === 'confirma' ? texto.trim() === SIM : CONCORDA.test(simples) || /^[👍👌✅]/u.test(texto.trim());
  const nao = voto === 'confirma' ? texto.trim() === NAO : DISCORDA.test(simples);
  if (voto === 'confirma' || (d.etapa === 'confirma' && (sim || nao))) {
    if (!pedeFinalidade(d) || !d.periodo) return null;
    if (nao) return d.etapa === 'corrige' ? null : { detalhe: { ...d, etapa: 'corrige', tentou: false }, responder: frase('corrige', sorteio) };
    return d.etapa === 'feito' ? null : { detalhe: { ...d, etapa: 'feito' }, responder: frase('feito', sorteio, trocasDe(d)) };
  }
  if (ehSoCumprimento(texto) || ehOkOuObrigado(texto) || !/[\p{L}\p{N}]/u.test(texto)) return null;

  const junto = juntar(d, texto, agora);
  if (junto && d.etapa === 'feito' && !pedeFinalidade(junto)) return 'outro';   // o detalhe dos extratos vai para quem atende
  if (junto) {
    const mudouODoc = !!junto.docs?.length && junto.docs.join() !== (d.docs || []).join();
    const mudouPara = !!junto.finalidade && junto.finalidade !== d.finalidade;
    const responder = junto.periodo !== d.periodo ? frase('li', sorteio) : mudouODoc ? frase('escolheu', sorteio, { doc: junto.docs!.join(' e ').toLowerCase() }) : mudouPara ? frase('paraQue', sorteio, { para: 'para ' + junto.finalidade }) : frase('li', sorteio);
    return seguinte(junto, responder, agora, sorteio);
  }
  // para que ele vai usar, com as palavras dele ("para o banco")
  if (d.etapa === 'finalidade' || (pedeFinalidade(d) && (d.etapa === 'confirma' || d.etapa === 'corrige') && /^(nao )?(e |seria )?(para|pra) /.test(simples))) {
    const finalidade = SEM_SABER.test(simples) ? '' : comAsPalavrasDele(texto);
    return seguinte({ ...d, finalidade }, finalidade ? frase('paraQue', sorteio, { para: 'para ' + finalidade }) : frase('li', sorteio), agora, sorteio);
  }
  if (d.etapa === 'feito') return 'outro';
  // não deu para ler o período: pergunta mais uma vez; na segunda, a equipe acerta com ele
  if (d.etapa === 'periodo' && !d.tentou && !SEM_SABER.test(simples)) return { detalhe: { ...d, tentou: true }, responder: frase('naoLi', sorteio), depois: frase('deNovo', sorteio) };
  // disse que estava errado e não deu para ler o certo: o período de antes não vai para a equipe
  return { detalhe: { ...d, etapa: 'feito', ...(d.etapa === 'corrige' ? { periodo: undefined } : {}) }, responder: frase('desisti', sorteio) };
}
