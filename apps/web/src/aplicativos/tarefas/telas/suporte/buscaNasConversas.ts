// A busca de mensagens em todas as conversas (18/12/2026): a regra pura. A tela entrega o que já tem em memória; aqui se
// normaliza (sem acento, sem maiúscula), acha, monta o trecho, ordena (as mais novas primeiro) e limita.

export const MINIMO_DA_BUSCA = 3;
export const MAXIMO_ACHADOS = 50;
const ANTES = 30, DEPOIS = 90;

/** uma mensagem como a busca a vê: apagada fica de fora */
export interface MensagemParaBuscar { em: string; wid?: string; texto: string; apagada?: boolean }
export interface ConversaParaBuscar { id: string; empresa: string; foto: string; mensagens: readonly MensagemParaBuscar[] }
export interface AchadoNaMensagem {
  conversa: string; empresa: string; foto: string; em: string;
  /** o id da mensagem na conversa (a âncora que o "ir até" usa) */
  ancora: string;
  /** o trecho em três partes, para destacar o termo: "…antes" + achado + "depois…" */
  antes: string; achado: string; depois: string;
}

/** sem acento nem maiúscula; mapa[i] é onde, no texto de verdade, começa a letra i do normalizado (e o último é o fim) */
export function normalizarComMapa(texto: string): { n: string; mapa: number[] } {
  let n = '';
  const mapa: number[] = [];
  let i = 0;
  for (const letra of texto) {
    const parte = letra.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (let k = 0; k < parte.length; k++) mapa.push(i);
    n += parte;
    i += letra.length;
  }
  mapa.push(i);
  return { n, mapa };
}

/** sem acento nem maiúscula, sem mapa: só para saber se o termo está no texto */
const semAcento = (t: string) => t.replace(/\s+/g, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** O termo normalizado, ou '' se ainda é curto demais para buscar. */
export function termoDaBusca(busca: string): string {
  const q = normalizarComMapa(busca.trim().replace(/\s+/g, ' ')).n;
  return [...q].length >= MINIMO_DA_BUSCA ? q : '';
}

/** O trecho ao redor da primeira ocorrência do termo (já normalizado), ou null se não tem. */
export function trechoDoTermo(texto: string, q: string): { antes: string; achado: string; depois: string } | null {
  if (!q) return null;
  const linha = texto.replace(/\s+/g, ' ');
  const { n, mapa } = normalizarComMapa(linha);
  const i = n.indexOf(q);
  if (i < 0) return null;
  const de = mapa[i], ate = mapa[i + q.length];
  const comeco = Math.max(0, de - ANTES), fim = Math.min(linha.length, ate + DEPOIS);
  return { antes: (comeco > 0 ? '…' : '') + linha.slice(comeco, de).trimStart(), achado: linha.slice(de, ate), depois: linha.slice(ate, fim).trimEnd() + (fim < linha.length ? '…' : '') };
}

/** As mensagens que têm o termo, de todas as conversas dadas, das mais novas para as mais velhas, no máximo MAXIMO_ACHADOS. */
export function buscarEmTodas(conversas: readonly ConversaParaBuscar[], busca: string, maximo = MAXIMO_ACHADOS): AchadoNaMensagem[] {
  const q = termoDaBusca(busca);
  if (!q) return [];
  const achados: AchadoNaMensagem[] = [];
  for (const c of conversas) {
    for (const m of c.mensagens) {
      if (m.apagada || !m.texto) continue;
      if (!semAcento(m.texto).includes(q)) continue; // teste barato antes de montar o mapa de posições
      const t = trechoDoTermo(m.texto, q);
      if (t) achados.push({ conversa: c.id, empresa: c.empresa, foto: c.foto, em: m.em, ancora: m.em + '|' + (m.wid || ''), ...t });
    }
  }
  // ordem estável: a de mesma hora fica na ordem em que veio
  const hora = (em: string) => Date.parse(em) || 0;
  return achados.map((a, i) => ({ a, i })).sort((x, y) => hora(y.a.em) - hora(x.a.em) || x.i - y.i).slice(0, Math.max(0, maximo)).map(x => x.a);
}
