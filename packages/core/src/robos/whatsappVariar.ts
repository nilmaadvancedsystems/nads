// O robô do WhatsApp sem cara de robô (30/11/2026, o dono: "quero que voce faca o robo nao mandar msg sempre iguais e
// variar pra nao cair nessa malha fina" e "faca o 2 e 3": as pausas e a mensagem variada do artigo do anti-ban).
//
// - Variar: cada mensagem que o escritório manda sozinho tem várias versões (a abertura, a frase do meio e o fecho); a
//   versão sai de um sorteio fixo pela semente (o cliente, o mês, o tipo): num lote, cada cliente cai numa, e o mesmo
//   pedido refeito sai igual. Os dados (o nome, o mês, o valor, o link) estão em todas.
// - Pausar: além dos 20 a 60 s sorteados entre um envio e outro (whatsapp-regras.js), o "digitando…" antes de cada
//   mensagem, pelo tamanho do texto, e a pausa longa no meio do lote (a cada uns 8 a 12 envios seguidos).

/** Um número de 0 a n-1, sempre o mesmo para a mesma semente (FNV-1a). */
export function escolhaPor(semente: string, n: number): number {
  if (n <= 1) return 0;
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) { h ^= semente.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % n;
}

/** Uma das opções, pela semente (cada parte da mensagem usa um pedaço diferente da semente). */
export function umaDas<T>(semente: string, opcoes: readonly T[]): T {
  return opcoes[escolhaPor(semente, opcoes.length)];
}

/** A abertura com o nome (muitas: "Olá, Padaria Boa!", "Oi, Padaria Boa, tudo certo?", "Padaria Boa, boa tarde!"...). */
export function aberturaCom(nome: string, semente: string): string {
  const n = nome.trim() || 'cliente';
  return umaDas(semente + '|abertura', [
    'Olá, ' + n + '!', 'Oi, ' + n + '!', 'Olá, ' + n + ', tudo bem?', 'Oi, ' + n + ', tudo certo?', n + ', tudo bem?',
    'Olá, ' + n + '! Tudo bem por aí?', 'Oi, ' + n + '! Como vai?', 'Olá, ' + n + ', como vai?', n + ', olá!', 'Oi, ' + n + '. Tudo bem?',
    'Olá, ' + n + '. Espero que esteja tudo bem!', 'Oi, ' + n + ', tudo tranquilo?', 'Olá, ' + n + '! 😊', 'Oi, ' + n + '! 👋',
    'Olá, pessoal da ' + n + '!', 'Oi, pessoal da ' + n + ', tudo bem?', n + ', tudo certo por aí?', 'Olá, ' + n + ', tudo em ordem?',
    'Oi, ' + n + '! Espero que esteja tudo bem.', 'Olá, ' + n + '! Passando por aqui.',
  ]);
}

/** Um emoji no fim da frase, às vezes (metade das vezes, nenhum). */
export function talvezEmoji(semente: string, emojis: readonly string[]): string {
  return umaDas(semente + '|emoji', ['', '', '', ...emojis.map(e => ' ' + e)]);
}

// ---------- as pausas ----------

/** quantos envios seguidos (em 10 min) chamam a pausa longa: de 8 a 12, pelo sorteio */
export const PAUSA_LONGA_DEPOIS_DE = [8, 12] as const;
export const PAUSA_LONGA_MS = [3 * 60000, 8 * 60000] as const;
const JANELA_DO_LOTE_MS = 10 * 60000;

/**
 * A pausa longa no meio do lote: com uns 8 a 12 envios nos últimos 10 min, espera de 3 a 8 min antes do próximo (0 = não).
 * sorteios: [o limiar, o tamanho da pausa], de 0 a 1.
 */
export function pausaDoLote(enviados: readonly number[], agora: number, sorteios: readonly [number, number]): number {
  const limiar = PAUSA_LONGA_DEPOIS_DE[0] + Math.round((PAUSA_LONGA_DEPOIS_DE[1] - PAUSA_LONGA_DEPOIS_DE[0]) * clamp01(sorteios[0]));
  const recentes = enviados.filter(t => agora - t < JANELA_DO_LOTE_MS).length;
  if (recentes < limiar) return 0;
  return PAUSA_LONGA_MS[0] + Math.round((PAUSA_LONGA_MS[1] - PAUSA_LONGA_MS[0]) * clamp01(sorteios[1]));
}

/** O tempo do "digitando…" antes de mandar: pelo tamanho do texto (como quem escreve), de 1,5 a 9 s, com ±20%. */
export function tempoDigitando(texto: string, sorteio: number): number {
  const base = Math.min(9000, Math.max(1500, 800 + String(texto || '').length * 35));
  return Math.round(base * (0.8 + 0.4 * clamp01(sorteio)));
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

// ---------- nunca a mesma (30/11/2026, o dono: "num lote de 40 clientes todos recebem mensagens diferentes") ----------
// O robô guarda a "cara" das últimas mensagens (a assinatura: o texto sem o nome, sem os números e sem os links) e, se a
// versão sorteada já saiu, sorteia de novo com outro "sal" até achar uma que não saiu.

/** A cara da mensagem: sem o nome do cliente (do jeito que veio e com as maiúsculas de nomeDaEmpresa), números e links. */
export function assinaturaDaMensagem(texto: string, nomes: readonly string[]): string {
  let t = String(texto || '');
  for (const n of nomes) {
    const nome = String(n || '').trim();
    if (nome.length < 2) continue;
    t = t.split(nome).join('§');
    t = t.replace(new RegExp(nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '§');
  }
  return t.replace(/https?:\/\/\S+/g, '@').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
}

/** quantas assinaturas o robô lembra (as de 3 dias) e quantas vezes tenta antes de mandar mesmo repetida */
export const ASSINATURAS_LEMBRADAS = 600;
export const TENTATIVAS_SEM_REPETIR = 60;
