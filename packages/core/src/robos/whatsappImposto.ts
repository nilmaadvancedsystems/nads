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
}
/** para quem vai: o responsável do setor, a Dona, ou quem estiver no atendimento */
export type Destino = 'fiscal' | 'dp' | 'dona' | 'atendimento';

const MOTIVOS = [['Esqueci de pagar', 'esqueceu'], ['Quero minha guia do mês', 'guia'], ['Quero tirar uma dúvida', 'duvida']] as const;
const OUTROS = 'Outros impostos';
// o rótulo, como entra no meio da frase, quem cuida e como se acha no que ele escreve (sem acento)
const IMPOSTOS: readonly { rotulo: string; o: string; destino: Destino; dito: RegExp }[] = [
  { rotulo: 'DAS', o: 'o DAS', destino: 'fiscal', dito: /\bsimples( nacional)?\b|^(o |do |meu |guia )?das$|\b(meu|guia do|pagar o) das\b/ },
  { rotulo: 'ICMS', o: 'o ICMS', destino: 'fiscal', dito: /\bicms\b|\bdae\b/ },
  { rotulo: 'FGTS', o: 'o FGTS', destino: 'dp', dito: /\bfgts\b/ },
  { rotulo: 'INSS', o: 'o INSS', destino: 'dp', dito: /\binss\b/ },
  { rotulo: 'Imposto de Renda', o: 'o Imposto de Renda', destino: 'dona', dito: /\bimpostos? de renda\b|\birpf\b/ },
  { rotulo: 'Guias do MEI', o: 'as guias do MEI', destino: 'fiscal', dito: /\bmei\b/ },
  { rotulo: OUTROS, o: 'outro imposto', destino: 'fiscal', dito: /^outros?( impostos?)?$/ },
];
// as dúvidas de cada um, e como quem atende lê
const DUVIDAS: Readonly<Record<string, readonly { rotulo: string; pedido: string; dita: RegExp }[]>> = {
  DAS: [
    { rotulo: 'Meu imposto veio com o valor incorreto', pedido: 'O DAS veio com o valor incorreto', dita: /\bfora do (comum|normal)\b|\b(incorret[oa]|errad[oa]|alto|maior|caro|aumentou|subiu|diferente)\b/ },
    { rotulo: 'Qual percentual que eu pago atualmente?', pedido: 'Quer saber o percentual que paga atualmente no DAS', dita: /\b(percentual|porcentagem|aliquota|por cento)\b/ },
  ],
  ICMS: [
    { rotulo: 'Quero fazer uma simulação', pedido: 'Quer fazer uma simulação do ICMS', dita: /\bsimula/ },
    { rotulo: 'Outra dúvida', pedido: 'Tem uma dúvida sobre o ICMS', dita: /^outra( duvida)?$/ },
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
  li: ['Certo, vamos falar sobre {o}', 'Entendi, é sobre {o}', 'Anotei aqui, é sobre {o} 😊', 'Combinado, vamos falar sobre {o}'],
  qualDuvida: ['Qual seria a sua dúvida?', 'E qual é a sua dúvida?', 'Me conta, qual seria a dúvida?'],
  outros: ['Sem problema 😊', 'Pode deixar', 'Tudo bem, a gente vê isso com você'],
  qualOutro: ['Qual seria o imposto?', 'Me conta, qual imposto seria?'],
  // {nome} = "o Savio" / "a Nilma"; {ela} = "ele" / "ela"
  isso: ['Isso seria com {nome}, irei te encaminhar', 'Isso seria com {nome}, já vou te encaminhar 😊', 'Quem cuida disso é {nome}, irei te encaminhar', 'Isso é com {nome}, vou te encaminhar agora'],
  cuida: ['Irei te encaminhar para {nome}, {ela} que cuida disso', 'Vou te encaminhar para {nome}, que cuida disso 😊', 'Já vou te passar para {nome}, {ela} que cuida disso', 'Irei te encaminhar para {nome}, que vai ver isso com você'],
  atendimento: ['Irei te encaminhar para o atendimento', 'Vou te encaminhar para o atendimento 😊', 'Já vou te passar para o atendimento'],
} as const;
const frase = (qual: keyof typeof FRASES_DO_IMPOSTO, voz: Voz, trocas: Record<string, string> = {}): string => dizer(voz, FRASES_DO_IMPOSTO[qual], trocas);

// ---------- o que ele escreveu ----------
const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** o imposto de que o texto fala ('' = nenhum, ou mais de um) */
export function impostoDito(texto: string): string {
  const t = limpo(texto), achou = IMPOSTOS.filter(i => i.dito.test(t) || (i.rotulo === 'DAS' && /\bDAS\b/.test(texto))).map(i => i.rotulo);
  // "o DAS do MEI" é a guia do MEI
  const certos = achou.includes('Guias do MEI') ? achou.filter(x => x !== 'DAS') : achou;
  return certos.length === 1 ? certos[0]! : '';
}
const ESQUECEU = /\b(esquec\w*|atras(ei|ad[oa]s?)|venceu|vencid[oa]s?|nao paguei|deixei de pagar)\b/;
const DUVIDA = /\b(duvidas?|saber|percentual|porcentagem|aliquota|simula\w*|entender|explica\w*)\b/;
const GUIA = /\bguias? (do|deste|desse) mes\b|\b(segunda|2a?) via\b|\b(quer(o|ia)|precis(o|ava)|mand\w*|envi\w*|cade)\b.*\b(guias?|boletos?)\b/;
const motivoDito = (t: string): Imposto['motivo'] => (ESQUECEU.test(t) ? 'esqueceu' : DUVIDA.test(t) ? 'duvida' : GUIA.test(t) ? 'guia' : undefined);
/** "esqueci de pagar o DAS", sem ter tocado em nada: já entra no fluxo */
export const esqueceuDePagar = (texto: string): boolean => ESQUECEU.test(limpo(texto)) && (!!impostoDito(texto) || /\b(impostos?|guias?)\b/.test(limpo(texto)));

// ---------- a conversa ----------
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta, opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });
const doImposto = (i: Imposto) => IMPOSTOS.find(x => x.rotulo === i.qual);

/** A próxima pergunta que falta, com `responder` antes; sem nenhuma, para quem encaminhar. */
function seguinte(d: Detalhe, i: Imposto, responder: string, voz: Voz, pergunta: 'ajuda' | 'ajudaDeNovo' = 'ajuda'): PassoDoDetalhe {
  const com = (etapa: Detalhe['etapa']): Detalhe => ({ etapa, ...(d.doMenu ? { doMenu: true } : {}), imposto: i });
  // a primeira depois do menu: só ela tem o "Selecionei errado"
  if (!i.motivo) return { detalhe: com('ajuda'), responder, enquete: enquete('ajuda', frase(pergunta, voz), [...MOTIVOS.map(([r]) => r), ...(d.doMenu ? [SELECIONEI_ERRADO] : [])]) };
  if (!i.qual) return { detalhe: com('imposto'), responder, enquete: enquete('imposto', frase('imposto', voz), IMPOSTOS.map(x => x.rotulo)) };
  if (i.qual === OUTROS && !i.outro) return { detalhe: com('outro'), responder, depois: frase('qualOutro', voz) };
  const duvidas = i.motivo === 'duvida' && DUVIDAS[i.qual];
  if (duvidas && i.duvida === undefined) return { detalhe: com('duvida'), responder, enquete: enquete('duvida', frase('qualDuvida', voz), duvidas.map(x => x.rotulo)) };
  return encaminha(d, i);
}
const encaminha = (d: Detalhe, i: Imposto): PassoDoDetalhe => ({
  detalhe: { etapa: 'feito', ...(d.doMenu ? { doMenu: true } : {}), imposto: i }, responder: '',
  encaminhar: i.motivo === 'duvida' && (i.qual === OUTROS || i.qual === 'Guias do MEI') ? 'atendimento' : doImposto(i)?.destino || 'fiscal',
});

/** Tocou em "Guias e impostos" (ou já escreveu que esqueceu de pagar). */
export const comecarOImposto = (responder: string, texto: string, voz: Voz, doMenu = false): PassoDoDetalhe => {
  const motivo = doMenu ? undefined : motivoDito(limpo(texto)), qual = doMenu ? '' : impostoDito(texto);
  return seguinte({ etapa: 'ajuda', ...(doMenu ? { doMenu } : {}) }, { ...(motivo ? { motivo } : {}), ...(qual ? { qual } : {}) }, responder, voz);
};
export const repetirOImposto = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe => seguinte(d, d.imposto!, responder, voz);
/** "Errei": a primeira pergunta de novo; já nela, null (volta ao menu) */
export const voltarNoImposto = (d: Detalhe, responder: string, voz: Voz): PassoDoDetalhe | null => (d.etapa === 'ajuda' ? null : seguinte(d, {}, responder, voz, 'ajudaDeNovo'));

/** os nomes de antes, nas enquetes que já estão com o cliente */
const DE_ANTES: Readonly<Record<string, string>> = { 'Simular valor que irei pagar': 'Quero fazer uma simulação', 'Meu imposto veio fora do comum': 'Meu imposto veio com o valor incorreto' };
/** o que o toque escolheu; null = a opção não é desta pergunta (uma enquete velha) */
function doToque(i: Imposto, voto: TipoDaEnquete, texto: string): Imposto | null {
  const t = DE_ANTES[texto.trim()] || texto.trim();
  if (voto === 'ajuda') { const m = MOTIVOS.find(([r]) => r === t); return m ? { motivo: m[1] } : null; }
  if (voto === 'imposto') return i.motivo && IMPOSTOS.some(x => x.rotulo === t) ? { motivo: i.motivo, qual: t } : null;
  if (voto === 'duvida') return i.motivo === 'duvida' && i.qual && DUVIDAS[i.qual]?.some(x => x.rotulo === t) ? { ...i, duvida: t } : null;
  return null;
}
const CAMPO = { ajuda: 'motivo', imposto: 'qual', duvida: 'duvida' } as const;
const ehDaqui = (v: string): v is keyof typeof CAMPO => v in CAMPO;
/** nesta enquete ele já tinha escolhido outra coisa? */
export function mudaOImposto(d: Detalhe | undefined, voto: string, texto: string): boolean {
  if (!d?.imposto || !ehDaqui(voto)) return false;
  const novo = doToque(d.imposto, voto, texto), antes = d.imposto[CAMPO[voto]];
  return !!novo && antes !== undefined && novo[CAMPO[voto]] !== antes;
}

export function passoDoImposto(d: Detalhe, texto: string, voz: Voz, voto?: TipoDaEnquete): PassoDoDetalhe | null {
  const i = d.imposto!;
  const fala = (n: Imposto, mudou: 'motivo' | 'qual'): string => (mudou === 'motivo' ? frase(n.motivo!, voz) : n.qual === OUTROS ? frase('outros', voz) : frase('li', voz, { o: doImposto(n)!.o }));
  if (voto) {
    const novo = doToque(i, voto, texto);
    if (!novo || !ehDaqui(voto) || novo[CAMPO[voto]] === i[CAMPO[voto]]) return null;
    // quem já disse o imposto não escolhe de novo
    if (voto === 'ajuda' && !i.motivo && i.qual) novo.qual = i.qual;
    return seguinte(d, novo, voto === 'duvida' ? '' : fala(novo, voto === 'ajuda' ? 'motivo' : 'qual'), voz);
  }
  if (ehSoCumprimento(texto) || ehOkOuObrigado(texto) || !/[\p{L}\p{N}]/u.test(texto)) return null;
  const t = limpo(texto);
  if (d.etapa === 'outro') return seguinte(d, { ...i, outro: texto.replace(/\s+/g, ' ').trim().slice(0, 80) }, '', voz);
  const motivo = i.motivo || motivoDito(t), dito = impostoDito(texto), qual = dito || i.qual;
  const duvida = motivo === 'duvida' && qual ? DUVIDAS[qual]?.find(x => x.dita.test(t))?.rotulo : undefined;
  if (d.etapa === 'duvida' && !dito && !duvida) return encaminha(d, { ...i, duvida: '' });   // a dúvida nas palavras dele
  if (motivo === i.motivo && qual === i.qual && !duvida) {
    // não é nenhuma das opções: o que ele escreveu vai para quem atende
    return encaminha(d, d.etapa === 'imposto' ? { ...i, qual: OUTROS, outro: texto.replace(/\s+/g, ' ').trim().slice(0, 80) } : i);
  }
  const novo: Imposto = { ...(motivo ? { motivo } : {}), ...(qual ? { qual } : {}), ...(duvida ? { duvida } : {}) };
  return seguinte(d, novo, fala(novo, qual && qual !== i.qual ? 'qual' : 'motivo'), voz);
}

/** O pedido numa frase, para quem atende: "Esqueceu de pagar o DAS". '' = ele não chegou a dizer. */
export function resumoDoImposto(i: Imposto): string {
  if (!i.motivo) return '';
  const o = i.outro ? 'outro imposto, ' + i.outro : doImposto(i)?.o || 'um imposto';
  if (i.motivo === 'esqueceu') return 'Esqueceu de pagar ' + o;
  if (i.motivo === 'guia') return 'Quer a guia do mês' + (i.outro ? ' de outro imposto, ' + i.outro : i.qual === 'Guias do MEI' ? ' do MEI' : i.qual ? ' do ' + i.qual : '');
  return (i.qual && DUVIDAS[i.qual]?.find(x => x.rotulo === i.duvida)?.pedido) || 'Tem uma dúvida sobre ' + o;
}
/** "vamos voltar a falar de DAS" */
export const impostoEscolhido = (i: Imposto): string => (i.qual === 'Guias do MEI' || i.qual === OUTROS ? noMeioDaFrase(i.qual) : i.qual || '');

// ---------- para quem vai ----------
/**
 * Quem recebe. Quem não tem cadastro não tem empresa, e portanto não tem responsável fiscal: é quem responde pelo setor (o Diretor ou a
 * Dona nele, os únicos que abrem a Sona). Ninguém = o setor todo, sem nome.
 */
export function quemCuidaDoImposto(equipe: readonly PessoaDaEquipe[], destino: Destino): { uids: string[]; setor: SetorQueResponde; nome: string; sexo: string } {
  const ativos = equipe.filter(p => p.ativo !== false && !!p.nome);
  const p = destino === 'atendimento' ? undefined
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
