// As dúvidas que a Sona tira sozinha (23/12/2026, o Vitor: "agilizar o atendimento, tirando dúvidas" e "coloca algo sobre a reforma
// tributária também, para tirar dúvidas disso, e marcar uma consultoria"). Ela só responde com os itens APROVADOS da base do
// escritório (config/whatsappSaber, a tela Base da IA do nads): o rascunho nunca chega ao cliente. Sem IA: a pergunta tem de bater
// com um dos jeitos de perguntar do item. Depois da resposta ela pergunta, por escrito, se ajudou; não ajudou, uma pessoa vê.
// A reforma tributária é um caminho de temas (os itens aprovados cujo id começa com "reforma-"), que termina no convite da consultoria.
// O convite da consultoria, depois de uma dúvida, é daqui: quem responde com outra pergunta ouve a resposta da base, e não um "não entendi".
// Anda no mesmo `detalhe` do balancete (whatsappDocumento.ts). Só a lógica.
import { dizer, semPontoFinal, type Voz } from './whatsappJeitoDaSona';
import { ehOkOuObrigado, ehSoCumprimento } from './whatsappAtendimento';
import { SELECIONEI_ERRADO, type EnqueteDoRobo, type TipoDaEnquete } from './whatsappEnquete';
import { palavrasDoSaber, type ItemDoSaber } from './whatsappSaber';
import { simOuNao } from './whatsappEmpresa';
import { comecarAConsultoria, convidarParaAConsultoria, FRASES_DA_CONSULTORIA, naoQuerAConsultoria, pediuConsultoria, perguntouDaConsultoria, temaDaConsultoria, type DaConsultoria } from './whatsappConsultoria';
import type { Detalhe, PassoDoDetalhe } from './whatsappDocumento';
import type { SetorQueResponde } from './whatsappParaAPessoa';

export interface Duvida {
  /** o item da base que ela respondeu por último, e como ele se chama */
  id?: string;
  titulo?: string;
  setor?: SetorQueResponde | '';
  /** está no caminho da reforma tributária */
  reforma?: boolean;
  /** os temas da reforma que ele já leu */
  vistas?: string[];
  /** a resposta ajudou? */
  ajudou?: boolean;
  /** o que ele perguntou e ela não soube */
  semResposta?: string;
  /** não entendi a resposta uma vez */
  tentou?: boolean;
  /** já ouviu o convite da consultoria nesta conversa: não se convida duas vezes */
  convidou?: boolean;
}
/** os itens da reforma tributária na base */
const DA_REFORMA = /^reforma-/;
const QUERO_CONSULTORIA = 'Quero uma consultoria';
const OUTRA_DUVIDA = 'Outra dúvida';
// a opção é a fala do cliente, que pode ser ele ou ela: sem "obrigado"
const ERA_SO_ISSO = 'Era só isso';
const TEMA_DA_REFORMA = 'Reforma tributária';
const MAX_TEMAS = 8;
/** as enquetes daqui */
export const ENQUETES_DA_DUVIDA = ['reforma'] as const satisfies readonly TipoDaEnquete[];
/** depois destas dúvidas cabe o convite da consultoria (o id do item); as outras só terminam */
const VENDE = /^reforma-|\b(abrir|abertura|mei|simples|regime|lucro|presumido|pro-labore|prolabore|imposto|tributa\w*|planejamento|desenquadr\w*|limite|socio)\b/;

export const FRASES_DA_DUVIDA = {
  reforma: ['Qual é a sua dúvida sobre a reforma?'],
  // a enquete tem os temas, e não sim e não: a pergunta pede o tema
  reformaDeNovo: ['Qual outro ponto da reforma você quer ver?', 'E qual outro ponto da reforma te interessa?'],
  qual: ['Me conta, qual é a sua dúvida?', 'Pode me escrever a sua dúvida?'],
  ajudou: ['Consegui te ajudar?', 'Deu para tirar a sua dúvida?', 'Ficou claro para você?'],
  ajudouDeNovo: ['Me diz, consegui tirar a sua dúvida?'],
  queBom: ['Que bom 😊', 'Fico feliz em ajudar 😊', 'Que ótimo 😊'],
  tchau: ['Quando precisar é só me chamar 😊', 'Qualquer coisa é só mandar uma mensagem 😊', 'Estou por aqui quando precisar 😊'],
  pessoa: ['Sem problema, vou pedir para alguém ver isso com você', 'Tudo bem, vou chamar alguém para te explicar melhor', 'Entendi, vou pedir para uma pessoa ver isso com você'],
  naoSei: ['Essa eu prefiro que uma pessoa te responda, para não te passar nada errado', 'Essa é melhor uma pessoa te responder, para eu não te dizer nada errado'],
  naoEntendi: ['Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho'],
} as const;
type Frase = keyof typeof FRASES_DA_DUVIDA;
const frase = (qual: Frase, voz: Voz): string => dizer(voz, FRASES_DA_DUVIDA[qual]);

// ---------- achar a resposta ----------
const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9?]+/g, ' ').trim();
/** tem jeito de pergunta: "qual o limite do MEI?", "queria saber se posso ter funcionário" */
export const pareceDuvida = (texto: string): boolean => {
  const t = limpo(texto);
  return /\?/.test(texto) || /^(como|qual|quais|quanto|quanta|quantos|quando|onde|quem|por ?que|pq|o que|oq|posso|pode|podemos|preciso|precisa|tem como|da pra|da para|e verdade|sera que|vale a pena|compensa|existe)\b/.test(t)
    || /\b(duvida|queria saber|gostaria de saber|quero saber|me explica|me tira|saberia me dizer|sabe me dizer|como funciona|o que muda|o que e)\b/.test(t);
};
/** é um pedido, e não uma dúvida: "preciso da guia", "me manda o extrato", "quero abrir uma empresa" (cada um tem o seu caminho) */
const ehPedido = (texto: string): boolean => {
  const t = limpo(texto);
  if (/^(como|onde|quando|qual|quais|o que|por ?que)\b/.test(t) || /\b(saber|entender|duvida|explica\w*|significa)\b/.test(t)) return false;
  return /\b(me (manda|mande|envia|envie|passa|encaminha)|pode(ria)? me (mandar|enviar|passar|encaminhar)|(manda|mande|envia|envie|pode(ria)? (mandar|enviar)) (o|a|os|as|meu|minha|um|uma)|segunda via|2a via|2 via)\b/.test(t)
    || (!/\?/.test(texto) && /^(eu )?(preciso|precisava|quero|queria|gostaria) (de |do |da |dos |das |receber |pegar |solicitar |pedir |um |uma |o |a |os |as |meu |minha |meus |minhas |abrir |fechar |alterar |emitir |marcar |cancelar |parcelar )/.test(t));
};
/** a resposta que pode ir ao cliente: aprovada, e sem comando de robô nem "confirmar com a equipe" (a nota de quem escreveu o rascunho) */
const podeIr = (i: ItemDoSaber): boolean => i.aprovado && !!i.resposta.trim() && !/\*menu\*|digite|responda menu|confirmar com (a equipe|o dp|o fiscal|o cont[aá]bil)/i.test(i.resposta);
const jeitos = (i: ItemDoSaber): string[] => i.pergunta.split(',').map(x => x.trim()).filter(Boolean);

interface Palavra { inteira: string; raiz: string }
/** as palavras que contam, com a raiz (a da base) e a palavra inteira (para o erro de digitação) */
function palavras(t: string): Palavra[] {
  const saida: Palavra[] = [];
  for (const inteira of t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)) {
    const raiz = palavrasDoSaber(inteira)[0];
    if (raiz && !saida.some(p => p.raiz === raiz)) saida.push({ inteira, raiz });
  }
  return saida;
}
/** quase a mesma palavra: uma letra trocada, a mais, a menos ou duas invertidas ("refroma", "paiment"); só nas de 6 letras ou mais */
function quase(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return i >= 2 && (x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && y.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)));
}
const mesma = (a: Palavra, b: Palavra): boolean => a.raiz === b.raiz;
// as palavras da pergunta que não trazem assunto ("como funciona o MEI?" é só sobre o MEI)
const VAZIAS = new Set(palavrasDoSaber('funciona funcionam duvida duvidas explica explicar saber significa serve exatamente gente pessoal dizer diga informar informacao pergunta perguntar falar entender tirar tira tire certo certa mesmo realmente'));
// a negação muda a pergunta ("não quero abrir MEI"); "não sei como", "não consigo" e o "né?" do fim não negam nada
const nega = (t: string): boolean => /\b(nao|nunca|nem|jamais|sem|nenhum|nenhuma)\b/.test(limpo(t).replace(/\?/g, ' ').replace(/\bnao (sei|entendi|entendo|consigo|consegui|lembro|achei|encontrei|conheco)\b/g, ' ').replace(/\b(ne|nao e|nao)\s*$/, ' '));
// duas perguntas na mesma mensagem ("qual o limite do MEI e quanto vocês cobram?"): uma pessoa responde as duas
// ("e como abrir um MEI?", no começo, é uma pergunta só; e o "é" do verbo não é o "e" que junta: "o limite é quanto?")
const DUAS_PERGUNTAS = /\?.*[a-z0-9].*\?|[a-z0-9] (e|tambem|alem disso|outra coisa|aproveitando) (tambem |ainda )?(como|qual|quais|quanto|quanta|quantos|quando|onde|quem|posso|pode|tem|preciso|o que|queria|quero|gostaria)\b/;
const MAX_SOBRAS = 3;

/**
 * O item aprovado que responde ao que ele escreveu, ou null (uma pessoa responde). Bate quando um dos jeitos de perguntar do item está
 * inteiro no texto (todas as palavras que contam; uma delas pode vir com erro de digitação); vence o jeito mais comprido.
 * Não responde: o pedido ("preciso da guia"), a negação, duas perguntas juntas, a pergunta que traz o assunto de outro item, a que
 * só tem uma palavra solta do item no meio de outro assunto, e o empate entre dois itens.
 */
export const respostaPronta = (texto: string, itens: readonly ItemDoSaber[]): ItemDoSaber | null => achar(texto, itens, '');
/** `assunto` = do que a conversa já fala ("reforma tributária"): conta como se ele tivesse escrito. */
function achar(texto: string, itens: readonly ItemDoSaber[], assunto: string): ItemDoSaber | null {
  const dele = palavras(texto), doAssunto = palavras(assunto), ws = [...dele, ...doAssunto.filter(a => !dele.some(w => mesma(w, a)))];
  if (!dele.length || dele.length > 40 || ehPedido(texto) || DUAS_PERGUNTAS.test(limpo(texto.replace(/(^|\s)[éÉ](?=\s|$)/g, '$1eh')))) return null;
  const negou = nega(texto);
  // quem só diz "reforma tributária" não escolheu um tema: os itens dela precisam de mais uma palavra
  const soReforma = palavrasDoSaber('reforma tributária');
  const achados: { item: ItemDoSaber; nota: number; usadas: Palavra[] }[] = [];
  for (const item of itens) {
    if (!podeIr(item)) continue;
    let nota = 0;
    const usadas: Palavra[] = [];
    for (const j of jeitos(item)) {
      const p = palavras(j);
      if (!p.length || (DA_REFORMA.test(item.id) && p.every(w => soReforma.includes(w.raiz))) || (negou && !nega(j))) continue;
      const certas = p.filter(w => ws.some(x => mesma(x, w)));
      const erradas = p.filter(w => !certas.includes(w));
      // o erro de digitação: uma palavra só, e nunca no jeito de uma palavra
      if (erradas.length > (p.length > 1 ? 1 : 0) || !erradas.every(w => ws.some(x => quase(x.inteira, w.inteira)))) continue;
      const daqui = ws.filter(x => p.some(w => mesma(x, w) || quase(x.inteira, w.inteira)));
      const sobras = dele.filter(x => !daqui.includes(x) && !VAZIAS.has(x.raiz));
      // o jeito de uma palavra só ("férias") só responde à pergunta que é sobre ela; o resto aguenta poucas palavras a mais
      if (sobras.length > (p.length === 1 ? 0 : MAX_SOBRAS)) continue;
      nota = Math.max(nota, p.length + (sobras.length ? 0 : 0.5) - erradas.length * 0.25);
      usadas.push(...daqui);
    }
    if (nota) achados.push({ item, nota, usadas });
  }
  const melhor = achados.reduce<typeof achados[number] | null>((m, a) => (!m || a.nota > m.nota ? a : m), null);
  if (!melhor || achados.some(a => a !== melhor && a.nota === melhor.nota)) return null;
  // outro item também bate, com palavras que o vencedor não usa: são dois assuntos
  const outroAssunto = achados.some(a => a !== melhor && a.nota >= 2 && a.usadas.some(x => !melhor.usadas.includes(x) && !doAssunto.some(w => mesma(w, x))));
  return outroAssunto ? null : melhor.item;
}
/** "o que muda em 2027" → "O que muda em 2027": o primeiro jeito de perguntar é o nome do item */
export const tituloDoItem = (i: ItemDoSaber): string => { const t = (jeitos(i)[0] || i.id).slice(0, 60); return t.slice(0, 1).toUpperCase() + t.slice(1); };
/** o texto da base no jeito dela: sem dois-pontos, aspas nem exclamação, e a hora como "10h30" */
const noJeitoDela = (t: string): string => t.replace(/(\d{1,2}):(\d{2})/g, '$1h$2').replace(/\s*:\s+/g, ', ').replace(/:$/, '').replace(/["“”]/g, '').replace(/!+/g, '.');
/** A resposta em mensagens curtas (até 3), sem o ponto no fim de cada uma. Nada se perde no caminho ("R$ 81.000,00", "site.com.br"). */
export function emMensagens(resposta: string): string[] {
  const pars = resposta.split(/\n+/).map(p => p.trim()).filter(Boolean);
  // a frase acaba no ponto seguido de espaço e de letra maiúscula: o ponto do número e do endereço não corta
  const frases = pars.length > 1 ? pars : resposta.split(/(?<=[.!?])\s+(?=\p{Lu})/u).map(f => f.trim()).filter(Boolean);
  // junta as frases até cada mensagem ficar com um tamanho bom de ler
  const alvo = Math.max(140, Math.ceil(resposta.length / 3));
  const saida: string[] = [];
  for (const f of frases) {
    const ultima = saida[saida.length - 1];
    if (ultima !== undefined && (ultima.length + f.length < alvo || saida.length >= 3)) saida[saida.length - 1] = ultima + ' ' + f;
    else saida.push(f);
  }
  return saida.map(m => semPontoFinal(noJeitoDela(m)));
}
/** os temas da reforma que ele pode escolher: os itens aprovados "reforma-..." */
export const temasDaReforma = (itens: readonly ItemDoSaber[]): ItemDoSaber[] => itens.filter(i => DA_REFORMA.test(i.id) && podeIr(i)).slice(0, MAX_TEMAS);
// o erro de digitação nos nomes da reforma ("refroma tributaria", "split paiment"): só no par, para "reforça" e "reformar" não virarem reforma
const PARES_DA_REFORMA: readonly [string, string][] = [['reforma', 'tributaria'], ['split', 'payment'], ['imposto', 'seletivo']];
const semErro = (t: string): string => {
  const p = t.split(' ');
  for (let i = 0; i + 1 < p.length; i++) for (const [a, b] of PARES_DA_REFORMA) if ((p[i] === a || quase(p[i]!, a)) && (p[i + 1] === b || quase(p[i + 1]!, b) || (b === 'tributaria' && /^tribut/.test(p[i + 1]!)))) { p[i] = a; p[i + 1] = b; }
  return p.join(' ');
};
/** fala da reforma tributária? */
export const falaDaReforma = (texto: string): boolean => /\breforma tributaria\b|\breforma\b.*\b(imposto|tributo)s?\b|\bcbs\b|\bibs\b|\bsplit payment\b|\bimposto seletivo\b|\biva\b/.test(semErro(limpo(texto)));

// ---------- a conversa ----------
const enquete = (tipo: TipoDaEnquete, pergunta: string, opcoes: readonly string[]): EnqueteDoRobo => ({ tipo, pergunta, opcoes: opcoes.map(rotulo => ({ rotulo, digita: rotulo })) });
/** o que muda de conversa para conversa: a base aprovada e a oferta de consultoria */
export interface DaDuvida extends DaConsultoria { itens: readonly ItemDoSaber[] }

const com = (d: Detalhe, etapa: Detalhe['etapa'], duvida: Duvida): Detalhe => ({ etapa, ...(d.doMenu ? { doMenu: true } : {}), duvida });
const dito = (texto: string): string => texto.replace(/\s+/g, ' ').trim().slice(0, 200);
/** a enquete dos temas da reforma, sem os que ele já leu */
function perguntarDaReforma(d: Detalhe, u: Duvida, responder: string, voz: Voz, k: DaDuvida, qual: 'reforma' | 'reformaDeNovo' = 'reforma', mais: string[] = []): PassoDoDetalhe {
  const temas = temasDaReforma(k.itens).filter(i => !u.vistas?.includes(i.id)).map(tituloDoItem);
  const opcoes = [...temas, ...(k.oferta.ativa ? [QUERO_CONSULTORIA] : []), OUTRA_DUVIDA, ...(u.vistas?.length ? [ERA_SO_ISSO] : d.doMenu ? [SELECIONEI_ERRADO] : [])];
  return { detalhe: com(d, 'reforma', { ...u, reforma: true }), responder, ...(mais.length ? { mais } : {}), enquete: enquete('reforma', frase(temas.length ? qual : 'reforma', voz), opcoes) };
}
/** ela responde com o item e pergunta se ajudou */
function responderCom(d: Detalhe, u: Duvida, i: ItemDoSaber, antes: string, voz: Voz): PassoDoDetalhe {
  const partes = emMensagens(i.resposta);
  const todas = [...(antes ? [antes] : []), ...partes];
  return { detalhe: com(d, 'ajudou', { ...u, id: i.id, titulo: tituloDoItem(i), setor: i.setor, tentou: undefined, ajudou: undefined, semResposta: undefined, ...(DA_REFORMA.test(i.id) ? { reforma: true, vistas: [...new Set([...(u.vistas || []), i.id])] } : {}) }), responder: todas[0]!, mais: todas.slice(1), depois: frase('ajudou', voz) };
}
/** acabou sem a resposta servir: falta escolher a pessoa (o setor do item; a reforma é do fiscal) */
const aPessoa = (d: Detalhe, u: Duvida, responder: string): PassoDoDetalhe => ({ detalhe: com(d, 'feito', u), responder });
/** a despedida, sem convite */
const despedir = (d: Detalhe, u: Duvida, antes: string, voz: Voz): PassoDoDetalhe => ({ detalhe: com(d, 'feito', u), responder: antes || frase('tchau', voz), ...(antes ? { depois: frase('tchau', voz) } : {}), encerrar: true });
/** a consultoria que combina com a dúvida: a da reforma, ou a do item que ela respondeu ("abrir-empresa" → "Abrir minha empresa") */
const temaDaDuvida = (u: Duvida): string => (u.reforma ? TEMA_DA_REFORMA : temaDaConsultoria((u.id || '').replace(/-/g, ' ')) || '');
/** ele quis a consultoria: a oferta (ou a pergunta do tema), já respondendo o que ele perguntou junto */
const aConsultoria = (u: Duvida, texto: string, voz: Voz, k: DaDuvida): PassoDoDetalhe => comecarAConsultoria('', (temaDaDuvida(u) + ' ' + texto).trim(), voz, k, false, 'duvida');

/** Tocou em "Reforma tributária" ou escreveu sobre ela, sem uma pergunta que a base responda. null = não há tema aprovado nem consultoria: segue como antes. */
export function comecarAReforma(responder: string, voz: Voz, k: DaDuvida, doMenu = false): PassoDoDetalhe | null {
  const d: Detalhe = { etapa: 'reforma', ...(doMenu ? { doMenu } : {}) };
  if (temasDaReforma(k.itens).length) return perguntarDaReforma(d, { reforma: true }, responder, voz, k);
  return k.oferta.ativa ? convidarParaAConsultoria(d, TEMA_DA_REFORMA, 'duvida', responder, voz) : null;
}
/** Escreveu uma dúvida que a base aprovada responde (em qualquer ponto antes de ir para uma pessoa). null = não é com ela. */
export function comecarADuvida(antes: string, texto: string, voz: Voz, k: DaDuvida): PassoDoDetalhe | null {
  if (!pareceDuvida(texto)) return null;
  const i = respostaPronta(texto, k.itens);
  return i ? responderCom({ etapa: 'ajudou' }, {}, i, antes, voz) : null;
}
export const repetirADuvida = (d: Detalhe, responder: string, voz: Voz, k: DaDuvida): PassoDoDetalhe =>
  (d.etapa === 'reforma' ? perguntarDaReforma(d, d.duvida!, responder, voz, k) : d.etapa === 'outraDuvida' ? { detalhe: d, responder, depois: frase('qual', voz) }
    : d.etapa === 'convite' ? { detalhe: d, responder, depois: dizer(voz, FRASES_DA_CONSULTORIA.conto) } : { detalhe: d, responder, depois: frase('ajudouDeNovo', voz) });
/** "Errei": só a reforma tem pergunta para voltar; já nela, null (volta ao menu) */
export const voltarNaDuvida = (d: Detalhe, responder: string, voz: Voz, k: DaDuvida): PassoDoDetalhe | null =>
  (d.duvida?.reforma && d.etapa !== 'reforma' && temasDaReforma(k.itens).length ? perguntarDaReforma(d, { reforma: true }, responder, voz, k) : null);

const SO_ISSO = /^((era|e|eh) )?(so|somente|apenas) isso\b|^(nada|nenhuma|nenhum)\b|\b(nada mais|mais nada|sem (mais )?duvidas?|nao tenho (mais )?(nenhuma )?(duvidas?|perguntas?))\b/;
const TEM_OUTRA = /\b(outra|mais uma|uma) (duvida|pergunta|coisa)\b/;
// "ajudou sim", "conseguiu", "agora entendi": o sim ao "consegui te ajudar?" (o "não ajudou" e o "não entendi" são lidos antes)
const AJUDOU = /\b(ajudou|conseguiu|esclareceu|resolveu|tirou|deu sim|deu pra entender|deu para entender|ficou claro|entendi|era isso)\b/;

export function passoDaDuvida(d: Detalhe, texto: string, voz: Voz, k: DaDuvida, voto?: TipoDaEnquete): PassoDoDetalhe | null {
  const u = d.duvida!;
  if (voto) {
    if (voto !== 'reforma') return null;
    const t = texto.trim();
    if (t === QUERO_CONSULTORIA) return comecarAConsultoria('', TEMA_DA_REFORMA, voz, k, false, 'duvida');
    // a enquete já tinha "Quero uma consultoria" e ele preferiu terminar: despede sem convidar de novo
    if (t === ERA_SO_ISSO) return d.etapa === 'feito' ? null : despedir(d, { ...u, ajudou: true }, '', voz);
    if (t === OUTRA_DUVIDA) return d.etapa === 'outraDuvida' ? null : { detalhe: com(d, 'outraDuvida', u), responder: frase('qual', voz) };
    const i = temasDaReforma(k.itens).find(x => tituloDoItem(x) === t);
    // o tema que ele já leu não se repete (quem clica em tudo não recebe a mesma resposta duas vezes)
    return !i || u.vistas?.includes(i.id) ? null : responderCom(d, u, i, '', voz);
  }
  if (ehSoCumprimento(texto) || !/[\p{L}\p{N}👍👌✅🙏👎]/u.test(texto)) return null;
  const t = limpo(texto).replace(/\?/g, ' ').replace(/\s+/g, ' ').trim(), r = simOuNao(texto);
  // quer a consultoria, em qualquer ponto
  if (pediuConsultoria(texto) && r !== false) return aConsultoria(u, texto, voz, k);
  // outra pergunta que a base responde; na reforma, o assunto já é ela ("e o MEI?" é o MEI na reforma)
  const pergunta = pareceDuvida(texto) || d.etapa === 'outraDuvida' || d.etapa === 'reforma';
  const outra = !pergunta ? null : (u.reforma && achar(texto, temasDaReforma(k.itens), TEMA_DA_REFORMA)) || respostaPronta(texto, k.itens);
  if (outra && outra.id !== u.id) return responderCom(d, u, outra, '', voz);
  // "sim, mas tenho outra dúvida": ela pede a dúvida
  if (TEM_OUTRA.test(t) && !outra && d.etapa !== 'outraDuvida' && d.etapa !== 'feito') return { detalhe: com(d, 'outraDuvida', { ...u, tentou: undefined }), responder: frase('qual', voz) };
  const semResposta = (): PassoDoDetalhe => aPessoa(d, { ...u, ajudou: false, semResposta: dito(texto) }, frase('naoSei', voz));

  if (d.etapa === 'convite') {
    // o "não" encerra, com a porta aberta; o "sim" e a pergunta da consultoria ("quanto custa?") abrem a oferta
    if (naoQuerAConsultoria(texto)) return despedir(d, u, '', voz);
    if (r === true || perguntouDaConsultoria(texto)) return aConsultoria(u, texto, voz, k);
    if (ehOkOuObrigado(texto)) return null;
    if (pareceDuvida(texto)) return semResposta();
    return u.tentou ? aPessoa(d, { ...u, semResposta: dito(texto) }, frase('pessoa', voz)) : { detalhe: com(d, 'convite', { ...u, tentou: true }), responder: frase('naoEntendi', voz), depois: dizer(voz, FRASES_DA_CONSULTORIA.conto) };
  }
  if (d.etapa === 'outraDuvida' || d.etapa === 'reforma') {
    // "não", "era só isso", "nada": não quis perguntar mais, e ninguém é chamado
    if (r === false || SO_ISSO.test(t)) return despedir(d, u, '', voz);
    if (ehOkOuObrigado(texto)) return null;
    // "sim", "tenho": ela pede a dúvida uma vez
    if (r === true && !pareceDuvida(texto) && !u.tentou) return { detalhe: com(d, 'outraDuvida', { ...u, tentou: true }), responder: frase('qual', voz) };
    return aPessoa(d, { ...u, semResposta: dito(texto) }, frase('naoSei', voz));
  }
  if (d.etapa !== 'ajudou') return null;
  const ajudou = /\b(nao entendi|nao ficou claro|ainda (tenho|fiquei com) duvida|mais ou menos|nao e isso|nao era isso|quero falar com|falar com (alguem|uma pessoa|atendente))\b/.test(t) ? false : r ?? (AJUDOU.test(t) || ehOkOuObrigado(texto) || SO_ISSO.test(t) ? true : null);
  if (ajudou === null) {
    // escreveu outra coisa: uma pergunta que ela não sabe vai para a pessoa; o resto, pergunta de novo uma vez
    if (pareceDuvida(texto)) return semResposta();
    if (u.tentou) return aPessoa(d, { ...u, ajudou: false, semResposta: dito(texto) }, frase('pessoa', voz));
    return { detalhe: com(d, 'ajudou', { ...u, tentou: true }), responder: frase('ajudouDeNovo', voz) };
  }
  if (!ajudou) return aPessoa(d, { ...u, ajudou: false }, frase('pessoa', voz));
  const fim: Duvida = { ...u, ajudou: true, tentou: undefined };
  // ajudou: na reforma, os outros temas (se ainda há); senão, o fim
  if (u.reforma && temasDaReforma(k.itens).some(i => !fim.vistas?.includes(i.id))) return perguntarDaReforma(d, fim, frase('queBom', voz), voz, k, 'reformaDeNovo');
  return terminar(d, fim, frase('queBom', voz), voz, k);
}
/** o fim de uma dúvida que ela resolveu: nas que pedem um olhar no caso dele, o convite da consultoria (uma vez só); nas outras, a despedida */
function terminar(d: Detalhe, u: Duvida, antes: string, voz: Voz, k: DaDuvida): PassoDoDetalhe {
  if (!k.oferta.ativa || u.convidou || !(u.reforma || VENDE.test(u.id || ''))) return despedir(d, u, antes, voz);
  // o convite fica aqui, na dúvida: a resposta dele pode ser outra pergunta, que a base responde
  return { ...convidarParaAConsultoria(d, temaDaDuvida(u), 'duvida', antes, voz), detalhe: com(d, 'convite', { ...u, convidou: true }) };
}
/** o texto é para ela (uma resposta ao "consegui te ajudar?" ou ao convite, ou outra dúvida)? */
export const respondeDaDuvida = (d: Detalhe, texto: string): boolean => d.etapa === 'outraDuvida' || d.etapa === 'ajudou' || pareceDuvida(texto) || pediuConsultoria(texto)
  || (d.etapa === 'convite' && (simOuNao(texto) !== null || naoQuerAConsultoria(texto) || perguntouDaConsultoria(texto)));
/** nesta enquete ele já tinha escolhido outra coisa? Na reforma, ler mais de um tema é o esperado: nunca conta como troca. */
export const mudaADuvida = (): boolean => false;

/** O pedido numa frase, para quem atende. */
export function resumoDaDuvida(u: Duvida): string {
  const sobre = u.titulo ? ' sobre ' + u.titulo.slice(0, 1).toLowerCase() + u.titulo.slice(1) : u.reforma ? ' sobre a reforma tributária' : '';
  if (u.semResposta) return 'Perguntou e a Sona não tinha a resposta pronta: ' + u.semResposta + (u.titulo ? ' (antes, leu a resposta' + sobre + ')' : u.reforma ? ' (estava vendo a reforma tributária)' : '');
  if (u.ajudou === false) return 'Leu a resposta pronta' + sobre + ' e ainda ficou com dúvida';
  return 'Tem uma dúvida' + sobre;
}
/** "vamos voltar a falar da reforma tributária" */
export const duvidaEscolhida = (u: Duvida): string => (u.reforma ? 'reforma tributária' : 'a sua dúvida');
