// As respostas rápidas do WhatsApp (18/12/2026, como no WhatsApp Business): textos prontos que a pessoa chama digitando "/" no
// campo da conversa. Regra pura (sem tela): guardar, filtrar, achar o "/termo" no cursor e trocar pelo texto.

/** um texto pronto: o atalho (sem espaços, sem a barra) e o texto que entra no campo */
export interface RespostaRapida { atalho: string; texto: string }
export const MAX_RESPOSTAS = 40;
export const MAX_TEXTO_DA_RESPOSTA = 1000;
export const MAX_ATALHO = 30;
/** o campo de escrever da conversa não passa disto */
export const MAX_DO_CAMPO = 3000;

/** o que a pessoa digitou ao lado da barra: "/Bom dia" vira "bomdia"; acento e maiúscula não contam */
export function normalizar(t: string): string {
  return t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** o atalho como é guardado: sem a barra, sem espaços, até MAX_ATALHO letras */
export const limparAtalho = (a: string): string => a.replace(/\s+/g, '').replace(/^\/+/, '').slice(0, MAX_ATALHO);

/**
 * Põe a resposta na lista (indice = a que está sendo editada; -1 = nova). Devolve a lista nova ou o motivo, em palavras simples.
 * O atalho não repete (sem contar acento e maiúscula).
 */
export function guardarResposta(lista: readonly RespostaRapida[], nova: RespostaRapida, indice: number): { lista: RespostaRapida[] } | { erro: string } {
  const atalho = limparAtalho(nova.atalho), texto = nova.texto.trim().slice(0, MAX_TEXTO_DA_RESPOSTA);
  if (!atalho) return { erro: 'Escreva o atalho, sem espaços.' };
  if (!texto) return { erro: 'Escreva o texto da resposta.' };
  if (lista.some((r, i) => i !== indice && normalizar(r.atalho) === normalizar(atalho))) return { erro: 'Já existe uma resposta com o atalho /' + atalho + '.' };
  if (indice < 0 && lista.length >= MAX_RESPOSTAS) return { erro: 'No máximo ' + MAX_RESPOSTAS + ' respostas.' };
  const feita = { atalho, texto };
  return { lista: indice >= 0 && indice < lista.length ? lista.map((r, i) => (i === indice ? feita : r)) : [...lista, feita] };
}

/** o guardado no navegador pode vir estranho: fica só o que tem atalho e texto */
export function lerRespostas(bruto: unknown): RespostaRapida[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((x): RespostaRapida[] => {
    const r = x as Partial<RespostaRapida> | null;
    const atalho = typeof r?.atalho === 'string' ? limparAtalho(r.atalho) : '', texto = typeof r?.texto === 'string' ? r.texto.slice(0, MAX_TEXTO_DA_RESPOSTA) : '';
    return atalho && texto.trim() ? [{ atalho, texto }] : [];
  }).slice(0, MAX_RESPOSTAS);
}

/** o "/termo" que está sendo digitado: onde começa a barra, até onde vai a palavra e o que veio depois da barra até o cursor */
export interface TermoAtivo { inicio: number; fim: number; termo: string }

/** A barra conta no começo do campo ou depois de espaço ou quebra de linha; o termo vai da barra ao cursor, sem espaço no meio. */
export function termoAtivo(texto: string, cursor: number): TermoAtivo | null {
  const c = Math.max(0, Math.min(cursor, texto.length));
  let i = c;
  while (i > 0 && !/\s/.test(texto[i - 1])) i--;
  if (texto[i] !== '/' || i >= c) return null;
  let fim = c;
  while (fim < texto.length && !/\s/.test(texto[fim])) fim++;
  return { inicio: i, fim, termo: texto.slice(i + 1, c) };
}

/** as respostas cujo atalho ou texto contém o termo (acento e maiúscula não contam); sem termo, todas. Atalho que começa com o termo vem primeiro. */
export function filtrarRespostas(lista: readonly RespostaRapida[], termo: string): RespostaRapida[] {
  const q = normalizar(termo.replace(/^\/+/, '').trim());
  if (!q) return [...lista];
  const quais = lista.filter(r => normalizar(r.atalho).includes(q) || normalizar(r.texto).includes(q));
  const comeca = (r: RespostaRapida) => (normalizar(r.atalho).startsWith(q) ? 0 : 1);
  return quais.map((r, i) => ({ r, i })).sort((a, b) => comeca(a.r) - comeca(b.r) || a.i - b.i).map(x => x.r);
}

/** quem está na conversa, para os marcadores {nome} e {empresa} */
export interface ContextoDaResposta { nome: string; empresa: string }

/** o primeiro nome de "Maria da Silva" é "Maria"; sem nome, '' */
export const primeiroNome = (nome: string): string => nome.trim().split(/\s+/)[0] || '';

/** o nome do contato só vale se for de pessoa: sem letra, igual à empresa ou ao número, fica vazio (18/12/2026) */
export function nomeDoContato(nome: string, empresa: string, numero: string): string {
  const n = nome.trim();
  return !/\p{L}/u.test(n) || normalizar(n) === normalizar(empresa.trim()) || n === numero ? '' : n;
}

/** Troca {nome} e {empresa}; sem o dado, o marcador some junto do espaço de antes (e da vírgula solta logo depois, se ficou no começo da linha); o resto do texto não é mexido. */
export function preencherMarcadores(texto: string, ctx: ContextoDaResposta): string {
  // 21/12/2026 ("o colchete de nome não funciona"): sem nome de pessoa no contato, o {nome} leva o nome da empresa, como o título
  // da conversa, em vez de sumir
  const valores: Record<string, string> = { nome: primeiroNome(ctx.nome) || ctx.empresa.trim(), empresa: ctx.empresa.trim() };
  // sem o dado: no começo da linha o marcador leva a vírgula depois; no meio leva o espaço de antes
  const valor = (q: string) => valores[q.toLowerCase()];
  // no meio, a vírgula de antes vai junto (18/12/2026: "Oi, {nome}!" sem o nome virava "Oi,!")
  return texto.replace(/(^|\n)([ \t]*)\{(nome|empresa)\}([ \t]*[,;:][ \t]*)?|(,?[ \t]?)\{(nome|empresa)\}/gi,
    (_t, q1: string | undefined, ind: string | undefined, m1: string | undefined, sinal: string | undefined, esp: string | undefined, m2: string | undefined) => {
      if (m1) { const v = valor(m1); return (q1 || '') + (v ? (ind || '') + v + (sinal || '') : ''); }
      const v = valor(m2 || ''); return v ? (esp || '') + v : '';
    });
}

/** Troca o "/termo" pelo texto da resposta; devolve o campo novo e onde fica o cursor (no fim do que entrou). */
export function aplicarResposta(texto: string, ativo: TermoAtivo, r: RespostaRapida, ctx: ContextoDaResposta, max = MAX_DO_CAMPO): { texto: string; cursor: number } {
  const depois = texto.slice(ativo.fim), antes = texto.slice(0, ativo.inicio);
  const entra = preencherMarcadores(r.texto, ctx).slice(0, Math.max(0, max - antes.length - depois.length));
  return { texto: antes + entra + depois, cursor: antes.length + entra.length };
}

/** Abre a lista pelo menu do clipe: põe uma barra no cursor (com um espaço antes, se colar numa palavra). */
export function porBarra(texto: string, cursor: number): { texto: string; cursor: number } {
  const c = Math.max(0, Math.min(cursor, texto.length));
  const espaco = c > 0 && !/\s/.test(texto[c - 1]) ? ' ' : '';
  return { texto: texto.slice(0, c) + espaco + '/' + texto.slice(c), cursor: c + espaco.length + 1 };
}
