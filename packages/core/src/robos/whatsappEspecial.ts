// A enquete, o evento e o contato mandados pela conversa do nads (08/12/2026: o menu do clipe como o do WhatsApp). A tela põe
// no pedido da fila (campo especial); o robô confere de novo e manda do jeito do WhatsApp, não como texto.
import { numeroDoWhatsapp } from './whatsappAtendimento';

export interface EnqueteDaConversa { tipo: 'enquete'; pergunta: string; opcoes: string[]; varias: boolean }
/** inicio e fim em ISO (fim vazio = sem hora de término); ligacao = com o link de ligação do WhatsApp */
export interface EventoDaConversa { tipo: 'evento'; nome: string; descricao: string; inicio: string; fim: string; local: string; ligacao: boolean }
export interface ContatoDaConversa { tipo: 'contato'; nome: string; numero: string }
/** a chave Pix de quem atende: no WhatsApp vai como texto (o cartão com o botão de copiar é só do aplicativo de lá) */
export interface PixDaConversa { tipo: 'pix'; forma: FormaDoPix; chave: string; nome: string }
export type EspecialDaConversa = EnqueteDaConversa | EventoDaConversa | ContatoDaConversa | PixDaConversa;

export const FORMAS_DO_PIX = { celular: 'Celular', cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', aleatoria: 'Chave aleatória' } as const;
export type FormaDoPix = keyof typeof FORMAS_DO_PIX;
/** a chave arrumada ('' = não é desse tipo) */
function chaveDoPix(forma: FormaDoPix, chave: string): string {
  const n = chave.replace(/\D/g, '').replace(/^55(?=\d{11}$)/, ''), c = chave.replace(/[^0-9a-z]/gi, '').toUpperCase();
  if (forma === 'celular') return n.replace(/^(\d{2})(9\d{4})(\d{4})$/, '$1 $2-$3').replace(/^\d+$/, '');
  if (forma === 'cpf') return n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4').replace(/^\d+$/, '');
  if (forma === 'cnpj') return /^[0-9A-Z]{12}\d{2}$/.test(c) ? c.replace(/^(..)(...)(...)(....)(..)$/, '$1.$2.$3/$4-$5') : '';
  if (forma === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(chave) ? chave : '';
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(chave) ? chave.toLowerCase() : '';
}
/** O que o botão Copiar leva: o celular com o +55, o CPF e o CNPJ sem os pontos. */
export const pixParaCopiar = (p: PixDaConversa): string => (p.forma === 'celular' ? '+55' + p.chave.replace(/\D/g, '') : p.forma === 'cpf' || p.forma === 'cnpj' ? p.chave.replace(/[^0-9A-Z]/g, '') : p.chave);

export const MAX_OPCOES_DA_ENQUETE = 12;
const t = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** O que veio da tela ou do banco, conferido; o que falta vira erro com o motivo. */
export function lerEspecial(bruto: unknown): EspecialDaConversa {
  const d = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  if (d.tipo === 'enquete') {
    const pergunta = t(d.pergunta, 255), opcoes = (Array.isArray(d.opcoes) ? d.opcoes : []).map(x => t(x, 100)).filter(Boolean);
    if (!pergunta) throw new Error('Escreva a pergunta da enquete.');
    if (new Set(opcoes).size !== opcoes.length) throw new Error('A enquete tem duas opções iguais.');
    if (opcoes.length < 2) throw new Error('A enquete precisa de pelo menos duas opções.');
    return { tipo: 'enquete', pergunta, opcoes: opcoes.slice(0, MAX_OPCOES_DA_ENQUETE), varias: d.varias === true };
  }
  if (d.tipo === 'evento') {
    const nome = t(d.nome, 100), inicio = t(d.inicio, 40), fim = t(d.fim, 40);
    if (!nome) throw new Error('Escreva o nome do evento.');
    if (!Number.isFinite(Date.parse(inicio))) throw new Error('Escolha a data e a hora do evento.');
    if (fim && !(Date.parse(fim) > Date.parse(inicio))) throw new Error('O evento termina antes de começar.');
    return { tipo: 'evento', nome, descricao: t(d.descricao, 1000), inicio, fim, local: t(d.local, 200), ligacao: d.ligacao === true };
  }
  if (d.tipo === 'contato') {
    const numero = numeroDoWhatsapp(typeof d.numero === 'string' ? d.numero : ''), nome = t(d.nome, 80).replace(/[\r\n;:]+/g, ' ');
    if (!numero) throw new Error('O contato está sem um número válido.');
    return { tipo: 'contato', nome: nome || '+' + numero, numero };
  }
  if (d.tipo === 'pix') {
    const forma = t(d.forma, 20) as FormaDoPix, nome = t(d.nome, 56);
    if (!Object.hasOwn(FORMAS_DO_PIX, forma)) throw new Error('Escolha o tipo da chave Pix.');
    const chave = chaveDoPix(forma, t(d.chave, 120));
    if (!chave) throw new Error('A chave Pix não confere com o tipo ' + FORMAS_DO_PIX[forma] + '.');
    if (!nome) throw new Error('Escreva o nome completo na conta.');
    return { tipo: 'pix', forma, chave, nome };
  }
  throw new Error('Esse tipo de mensagem não existe.');
}

const quando = (iso: string, soHora = false): string => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...(soHora ? {} : { day: '2-digit', month: '2-digit', year: 'numeric' }), hour: '2-digit', minute: '2-digit' });
/** 09/12/2026, 18:00 (a 19:00; em outro dia, com a data) */
export const quandoDoEvento = (e: EventoDaConversa): string => quando(e.inicio) + (e.fim ? ' a ' + quando(e.fim, quando(e.fim).slice(0, 10) === quando(e.inicio).slice(0, 10)) : '');

/** Em palavras: na lista, na busca e na conversa exportada. */
export function textoDoEspecial(e: EspecialDaConversa): string {
  if (e.tipo === 'enquete') return ['📊 ' + e.pergunta, ...e.opcoes.map(o => '○ ' + o)].join('\n');
  if (e.tipo === 'evento') return ['📅 ' + e.nome, quandoDoEvento(e), e.local, e.descricao].filter(Boolean).join('\n');
  if (e.tipo === 'pix') return ['Chave Pix', e.nome, FORMAS_DO_PIX[e.forma] + ': ' + e.chave].join('\n');
  return '👤 ' + e.nome + ' ' + e.numero;
}

/** O conteúdo que a Baileys manda. */
export function conteudoDoEspecial(e: EspecialDaConversa): Record<string, unknown> {
  if (e.tipo === 'enquete') return { poll: { name: e.pergunta, values: e.opcoes, selectableCount: e.varias ? 0 : 1 } };
  if (e.tipo === 'evento') {
    return { event: { name: e.nome, ...(e.descricao ? { description: e.descricao } : {}), startDate: new Date(e.inicio), ...(e.fim ? { endDate: new Date(e.fim) } : {}), ...(e.local ? { location: { name: e.local } } : {}), ...(e.ligacao ? { call: 'video' } : {}) } };
  }
  if (e.tipo === 'pix') return { text: textoDoEspecial(e).replace('Chave Pix', '*Chave Pix*') };
  const vcard = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + e.nome, 'TEL;type=CELL;type=VOICE;waid=' + e.numero + ':+' + e.numero, 'END:VCARD'].join('\n');
  return { contacts: { displayName: e.nome, contacts: [{ displayName: e.nome, vcard }] } };
}
