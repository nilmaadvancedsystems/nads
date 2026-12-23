// O assunto "Falar sobre minha empresa" (23/12/2026, o fluxo que o Vitor montou): abrir (qual porte), alterar, fechar ou trocar de
// contador. A pergunta de sim ou não o cliente responde escrevendo ("se a resposta dá pra responder sim ou não, não deixe enquetes").
// Tudo o que segue vai para a Dona; quem não é cliente e não quer conversar recebe a despedida, sem atendimento aberto.
// Anda no mesmo `detalhe` do balancete (whatsappDocumento.ts), como os impostos. Só a lógica.
import { dizer, type Voz } from './whatsappJeitoDaSona';
import { ehSoCumprimento } from './whatsappAtendimento';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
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
}
const ACOES: readonly [string, Acao][] = [['Abrir uma empresa', 'abrir'], ['Alterar minha empresa', 'alterar'], ['Fechar minha empresa', 'fechar'], ['Trocar de contador', 'contador']];
const PORTES: readonly { rotulo: string; pedido: string; dito: RegExp }[] = [
  { rotulo: 'MEI', pedido: 'Quer abrir um MEI', dito: /\bmei\b|\bmicroempreendedor\b/ },
  { rotulo: 'Simples Nacional', pedido: 'Quer abrir uma empresa do Simples Nacional', dito: /\bsimples\b/ },
  { rotulo: 'Lucro Presumido', pedido: 'Quer abrir uma empresa do Lucro Presumido', dito: /\bpresumido\b/ },
  { rotulo: 'Lucro Real', pedido: 'Quer abrir uma empresa do Lucro Real', dito: /\breal\b/ },
  { rotulo: 'Ainda não sei', pedido: 'Quer abrir uma empresa e ainda não sabe o porte', dito: /\bnao (sei|tenho certeza|faco ideia|decidi)\b|\bem duvida\b/ },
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
  qualCaso: ['Qual seria o seu caso?'],
  cliente: ['Você já é cliente do escritório?', 'Me conta, você já é nosso cliente?'],
  semProblema: ['Sem problema 😊', 'Tudo bem, a gente conversa', 'Certo, sem problema'],
  horario: ['Gostaria de marcar um horário para entendermos melhor o seu caso?'],
  soComHorario: ['Infelizmente, por conta da demanda, só estamos atendendo com horário marcado'],
  certeza: ['Tem certeza que não quer conversar com a gente?'],
  soCliente: ['Desculpa, mas só fazemos alteração para quem já é nosso cliente'],
  interesse: ['Você tem interesse nos nossos serviços?'],
  naoEntendi: ['Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho'],
  // depois do "tem certeza que não quer", o "sim" e o "não" confundem: a pergunta volta na direta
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
const E_EMPRESA = /\b(empresas?|cnpjs?|firmas?|mei|negocio|ltda)\b/;
/** o que ele quer fazer com a empresa; `solto` = já estamos falando dela, e "fechar" sozinho basta */
export function acaoDaEmpresa(texto: string, solto = false): Acao | undefined {
  const t = limpo(texto), fala = solto || E_EMPRESA.test(t);
  if (/\b(troc|mud)\w* (de |o |a |meu |minha )*(contador\w*|contabilidade|escritorio)\b|\b(encerrar|cancelar|rescindir) (o |meu |esse )*contrato\b|\b(ser|virar) cliente\b|\btrabalhar com (voces|vcs)\b/.test(t)) return 'contador';
  if (fala && /\b(abrir|abertura|constituir)\b/.test(t)) return 'abrir';
  if (fala && /\b(fechar|fechamento|encerrar|encerramento|baixar|dar baixa|baixa)\b/.test(t)) return 'fechar';
  if ((fala || /\b(contrato social|socios?|cnae|razao social)\b/.test(t)) && /\b(alter\w*|mudar|mudanca|trocar|incluir)\b/.test(t)) return 'alterar';
  return undefined;
}
const porteDito = (t: string): string | undefined => { const p = PORTES.filter(x => x.dito.test(t)); return p.length === 1 ? p[0]!.rotulo : undefined; };
const contadorDito = (t: string): Empresa['contador'] => (/\b(encerrar|cancelar|rescindir|sair|deixar)\b/.test(t) ? 'sair' : /\b(cliente|trabalhar|contratar|vir para|ir para voces|servicos?)\b/.test(t) ? 'entrar' : undefined);

const NEGA = /\b(nao|nem|nunca) (sou|quero|queria|gostaria|preciso|tenho|vou|desejo|precisa)\b|\b(sou|quero|tenho|precisa|preciso) nao\b/;
const VERBO = /\b(sou|quero|queria|gostaria|tenho interesse|aceito|desejo|marcar|marca|bora|vamos|com certeza|claro)\b/;
/** true = sim, false = não, null = não deu para entender */
export function simOuNao(texto: string): boolean | null {
  const cru = texto.trim(), t = limpo(texto);
  if (/^[👍👌✅🙏]/u.test(cru)) return true;
  if (/^👎/u.test(cru)) return false;
  if (!t || /\b(nao sei|talvez|depende|mais ou menos|ja fui|quem sabe)\b/.test(t)) return null;
  if (NEGA.test(t) || /^(n+a+o+|n|nn|nunca|negativo|ainda nao|agora nao|de jeito nenhum|nada)\b/.test(t)) return false;
  return /^(s+i+m+|s|ss|isso|aham|uhum|ahan|positivo|pode( ser)?|ok|okay|beleza|blz|ja|exato|exatamente|perfeito|otimo|por favor|show|joia|ta bom|tudo bem)\b/.test(t) || VERBO.test(t) ? true : null;
}
/**
 * "Tem certeza que não quer conversar com a gente?": o "sim" encerra e o "não" marca (o Vitor desenhou assim), mas "sim, quero" e
 * "não quero" dizem o contrário. true = quer conversar.
 */
export function querConversar(texto: string): boolean | null {
  const t = limpo(texto);
  if (/^n[aã]o\s*[,.;!-]+\s*(eu\s+)?(quero|queria|gostaria|vou querer|pode|vamos)/i.test(texto.trim()) && !/\b(encerrar|nada)\b/.test(t)) return true;
  if (NEGA.test(t.replace(/\btenho certeza\b/g, ' ')) && !/^nao tenho$/.test(t)) return false;
  if (/\b(pode|vamos) (encerrar|deixar|parar)\b|\bdeixa (pra la|quieto|assim)\b/.test(t)) return false;
  if (/\b(quero|queria|gostaria|marcar|marca|mudei de ideia|vamos|bora|aceito)\b/.test(t)) return true;
  if (/^nao\b.*\bobrigad[oa]\b|^nao (sei|precisa)\b/.test(t)) return null;   // "não, obrigado": tanto pode ser um como o outro
  const r = simOuNao(texto);
  return /\btenho certeza\b|\bcerteza absoluta\b/.test(t) && !/\bnao tenho certeza\b/.test(t) ? false : /\bnao tenho certeza\b/.test(t) ? true : r === null ? null : !r;
}
/** depois da despedida: "mudei de ideia", "quero sim" */
export const mudouDeIdeia = (texto: string): boolean => /\bmudei de ideia\b|^(na verdade |pensando bem |entao |sim )?(eu )?(quero|queria|gostaria|vou querer)( sim| marcar.*| conversar.*)?$/.test(limpo(texto));
/** depois da despedida, isto não recomeça a conversa */
export const soSeDespediu = (texto: string): boolean => /^((tchau|tchauzinho|ate|mais|logo|breve|a|proxima|valeu|vlw|falou|flw|nao|sim|de|nada|igualmente|voce|vc|voces|tambem|tbm|tenha|um|uma|bom|boa|otimo|dia|tarde|noite|semana|fim|por|enquanto|e|isso|so|eu|que|agradeco|obrigad[oa]) ?)+$/.test(limpo(texto));

// ---------- a conversa ----------
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta, opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });

/** A próxima pergunta que falta, com `responder` antes; sem nenhuma, a Dona ou a despedida. */
function seguinte(d: Detalhe, e: Empresa, responder: string, voz: Voz, pergunta: 'empresa' | 'empresaDeNovo' = 'empresa'): PassoDoDetalhe {
  const com = (etapa: Detalhe['etapa']): Detalhe => ({ etapa, ...(d.doMenu ? { doMenu: true } : {}), empresa: e });
  const perguntar = (etapa: Detalhe['etapa'], qual: Frase, antes = responder): PassoDoDetalhe => ({ detalhe: com(etapa), responder: antes, depois: frase(qual, voz) });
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
  const acao = doMenu ? undefined : acaoDaEmpresa(texto), porte = acao === 'abrir' ? porteDito(limpo(texto)) : undefined;
  return seguinte({ etapa: 'empresa', ...(doMenu ? { doMenu } : {}) }, { ...(acao ? { acao } : {}), ...(porte ? { porte } : {}) }, responder, voz);
}
export const repetirAEmpresa = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe => seguinte(d, d.empresa!, responder, voz);
/** "Errei": a primeira pergunta de novo; já nela, null (volta ao menu) */
export const voltarNaEmpresa = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe | null => (d.etapa === 'empresa' ? null : seguinte(d, {}, responder, voz, 'empresaDeNovo'));

const CAMPO = { empresa: 'acao', porte: 'porte', contador: 'contador' } as const;
const ehDaqui = (v: string): v is keyof typeof CAMPO => v in CAMPO;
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
  if (acaoDaEmpresa(texto, d.etapa === 'empresa')) return true;
  return d.etapa === 'porte' ? !!porteDito(t) : d.etapa === 'contador' ? !!contadorDito(t) : d.etapa === 'certeza' ? querConversar(texto) !== null : d.etapa !== 'empresa' && simOuNao(texto) !== null;
}

export function passoDaEmpresa(d: Detalhe, texto: string, voz: Voz, voto?: TipoDaEnquete): PassoDoDetalhe | null {
  const e = d.empresa!;
  if (voto) {
    const novo = doToque(e, voto, texto);
    return !novo || !ehDaqui(voto) || novo[CAMPO[voto]] === e[CAMPO[voto]] ? null : seguinte(d, novo, voto === 'empresa' ? frase(novo.acao!, voz) : '', voz);
  }
  if (ehSoCumprimento(texto)) return null;
  const t = limpo(texto), acao = acaoDaEmpresa(texto, d.etapa === 'empresa');
  // mudou de ideia no meio ("na verdade quero fechar a empresa")
  if (acao && acao !== e.acao) { const porte = acao === 'abrir' ? porteDito(t) : undefined; return seguinte(d, { acao, ...(porte ? { porte } : {}) }, frase(acao, voz), voz); }
  const perdida = (): PassoDoDetalhe => {
    // uma vez ela pergunta de novo; na segunda, a pessoa resolve
    if (e.tentou) return { detalhe: { ...d, etapa: 'feito' }, responder: '', encaminhar: 'dona' };
    const p = seguinte(d, { ...e, tentou: true }, frase('naoEntendi', voz), voz);
    return d.etapa === 'certeza' ? { ...p, depois: frase('querMarcar', voz), detalhe: { ...p.detalhe, etapa: 'horario' } } : p;
  };
  const limpa: Empresa = { ...e, tentou: undefined };
  if (d.etapa === 'empresa') return /[a-z0-9]/.test(t) ? perdida() : null;
  if (d.etapa === 'porte') { const porte = porteDito(t); return porte ? seguinte(d, { ...limpa, porte }, '', voz) : /[a-z0-9]/.test(t) ? perdida() : null; }
  if (d.etapa === 'contador') { const contador = contadorDito(t); return contador ? seguinte(d, { ...limpa, contador }, '', voz) : /[a-z0-9]/.test(t) ? perdida() : null; }
  if (d.etapa === 'certeza') { const quer = querConversar(texto); return quer === null ? perdida() : seguinte(d, { ...limpa, quer }, '', voz); }
  const r = simOuNao(texto);
  if (r === null) return perdida();
  if (d.etapa === 'cliente') return seguinte(d, { ...limpa, cliente: r }, '', voz);
  // o primeiro "não" ao horário: conta que só se atende assim e pergunta se tem certeza
  if (d.etapa === 'horario' && !r && !e.avisei) return seguinte(d, { ...limpa, avisei: true }, '', voz);
  return d.etapa === 'horario' || d.etapa === 'interesse' ? seguinte(d, { ...limpa, quer: r }, '', voz) : null;
}

/** O pedido numa frase, para quem atende: "É cliente e quer fechar a empresa". */
export function resumoDaEmpresa(e: Empresa): string {
  if (e.acao === 'abrir') return PORTES.find(p => p.rotulo === e.porte)?.pedido || 'Quer abrir uma empresa';
  if (e.acao === 'contador') return e.contador === 'sair' ? 'Quer encerrar o contrato com o escritório' : e.contador ? 'Quer trocar de contador e ser nosso cliente' : 'Quer trocar de contador';
  if (!e.acao) return '';
  const o = e.acao + ' a empresa';
  if (e.cliente) return 'É cliente e quer ' + o;
  if (e.quer) return e.acao === 'fechar' ? 'Quer marcar um horário para fechar a empresa, ainda não é cliente' : 'Quer alterar a empresa e tem interesse em ser nosso cliente';
  return 'Quer ' + o + (e.cliente === false ? ', ainda não é cliente' : '');
}
/** "vamos voltar a falar de abrir a empresa" */
export const empresaEscolhida = (e: Empresa): string => (e.acao === 'contador' ? 'trocar de contador' : e.acao ? e.acao + ' a empresa' : '');
