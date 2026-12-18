// O nome da conversa na tela (18/12/2026, o dono: "nao quero o nome da empresa, quero o contato e depois o nome da empresa,
// se possivel em formato normal"): primeiro a pessoa, depois a empresa, e o nome todo em maiúsculas do cadastro vira o
// normal ("POUSADA, RESTAURANTE E PANIFICADORA JM-" → "Pousada, Restaurante e Panificadora JM").
import { nomeDoContato } from './respostasRapidas';

/** as que ficam minúsculas no meio do nome */
const LIGACOES = new Set(['e', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'nas', 'nos', 'para', 'com', 'a', 'o', 'as', 'os', 'por']);
/** as siglas que ficam em maiúsculas */
const SIGLAS = new Set(['ME', 'EPP', 'EIRELI', 'MEI', 'SA', 'S/A', 'S.A.', 'S.A', 'LTDA-ME', 'CNPJ', 'CPF', 'ONG', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII']);

function palavra(p: string, primeira: boolean): string {
  const limpa = p.replace(/[^\p{L}/.-]/gu, '');
  if (SIGLAS.has(limpa)) return p;
  // sem vogal ("JM", "CDL", "BH"): é sigla
  if (/^\p{Lu}{2,4}$/u.test(limpa) && !/[AEIOUÁÉÍÓÚÂÊÔÃÕÀY]/.test(limpa)) return p;
  const min = p.toLocaleLowerCase('pt-BR');
  if (!primeira && LIGACOES.has(min)) return min;
  return min.replace(/\p{L}/u, l => l.toLocaleUpperCase('pt-BR'));
}

/** O nome em maiúsculas (sem nenhuma minúscula) vira o normal; o que já tem minúscula fica como está. Tira o traço solto do fim. */
export function nomeNormal(nome: string): string {
  const s = nome.trim().replace(/\s*[-–]+\s*$/, '').replace(/\s+/g, ' ');
  if (/\p{Ll}/u.test(s) || (s.match(/\p{Lu}/gu) || []).length < 4) return s;
  return s.split(' ').map((p, i) => palavra(p, i === 0)).join(' ');
}

export interface NomesDaConversa { nome: string; empresa: string; razao?: string; numeroFormatado: string; grupo?: boolean }

/** O contato da conversa ('' = sem nome de pessoa: grupo, sem nome, ou o nome é o da empresa ou o número). */
export function contatoDaConversa(c: NomesDaConversa): string {
  return c.grupo ? '' : nomeNormal(nomeDoContato(c.nome, c.razao || c.empresa, c.numeroFormatado));
}

/** A empresa da conversa, no formato normal. */
export function empresaDaConversa(c: NomesDaConversa): string {
  return nomeNormal(c.razao || c.empresa);
}

/** O título: o contato, ou a empresa quando não há contato. */
export function tituloDaConversa(c: NomesDaConversa): string {
  return contatoDaConversa(c) || nomeNormal(c.empresa);
}

/** Na lista: "Andriele Ferreira · Pousada, Restaurante e Panificadora JM"; sem contato, só a empresa. */
export function nomeNaLista(c: NomesDaConversa): string {
  const pessoa = contatoDaConversa(c), empresa = empresaDaConversa(c);
  return pessoa && empresa && pessoa !== empresa ? pessoa + ' · ' + empresa : pessoa || empresa;
}
