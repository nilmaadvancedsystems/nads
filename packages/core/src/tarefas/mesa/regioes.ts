// A leitura do print colado no "Chamar na mesa" (Vitor, 10/12/2026: "deixa parecido com o do Claude, ele ja le o que ta na tela
// ... ele identifica quadrado, fonte, valor, ele faz uma leitura da imagem"): acha as partes da tela que dá para apontar — os
// blocos de texto (uma palavra, um valor, uma linha) e os quadros (campo, célula, botão, painel) — sem mandar a imagem para fora.
// Passando o mouse, a parte acende; clicando, vira a marca com o comentário. TypeScript puro: recebe os pixels (RGBA).

export interface Regiao {
  x: number;
  y: number;
  w: number;
  h: number;
  /** texto: letras e números juntos (uma palavra, um valor); quadro: a borda de um campo, célula ou painel */
  tipo: 'texto' | 'quadro';
}

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, 4 bytes por pixel */
  data: Uint8ClampedArray | Uint8Array | number[];
}

/** O maior lado lido: um print grande é lido reduzido (fica rápido) e as regiões voltam na medida original. */
export const LADO_DA_LEITURA = 900;

const luz = (d: Pixels['data'], i: number) => (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;

/** As bordas da imagem: onde a luz muda de um pixel para o vizinho (letra no fundo, linha de um quadro). */
function bordas(p: Pixels, limite: number): Uint8Array {
  const { width: w, height: h, data: d } = p;
  const b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = luz(d, i);
      const dx = x + 1 < w ? Math.abs(l - luz(d, i + 4)) : 0;
      const dy = y + 1 < h ? Math.abs(l - luz(d, i + w * 4)) : 0;
      if (dx > limite || dy > limite) b[y * w + x] = 1;
    }
  }
  return b;
}

/** Engrossa a máscara (junta as letras de uma palavra; rx para o lado, ry para cima e para baixo). */
function engrossar(m: Uint8Array, w: number, h: number, rx: number, ry: number): Uint8Array {
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let ultimo = -1e9;
    for (let x = 0; x < w; x++) { if (m[y * w + x]) ultimo = x; if (x - ultimo <= rx) tmp[y * w + x] = 1; }
    ultimo = 1e9;
    for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) ultimo = x; if (ultimo - x <= rx) tmp[y * w + x] = 1; }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let ultimo = -1e9;
    for (let y = 0; y < h; y++) { if (tmp[y * w + x]) ultimo = y; if (y - ultimo <= ry) out[y * w + x] = 1; }
    ultimo = 1e9;
    for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) ultimo = y; if (ultimo - y <= ry) out[y * w + x] = 1; }
  }
  return out;
}

/** Os pedaços ligados da máscara (4 vizinhos), com a caixa e quantos pixels têm. */
function pedacos(m: Uint8Array, w: number, h: number): { x0: number; y0: number; x1: number; y1: number; n: number }[] {
  const visto = new Uint8Array(w * h);
  const fila = new Int32Array(w * h);
  const lista: { x0: number; y0: number; x1: number; y1: number; n: number }[] = [];
  for (let k = 0; k < w * h; k++) {
    if (!m[k] || visto[k]) continue;
    let ini = 0, fim = 0;
    fila[fim++] = k; visto[k] = 1;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0;
    while (ini < fim) {
      const c = fila[ini++];
      const x = c % w, y = (c - x) / w;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && m[c - 1] && !visto[c - 1]) { visto[c - 1] = 1; fila[fim++] = c - 1; }
      if (x + 1 < w && m[c + 1] && !visto[c + 1]) { visto[c + 1] = 1; fila[fim++] = c + 1; }
      if (y > 0 && m[c - w] && !visto[c - w]) { visto[c - w] = 1; fila[fim++] = c - w; }
      if (y + 1 < h && m[c + w] && !visto[c + w]) { visto[c + w] = 1; fila[fim++] = c + w; }
    }
    lista.push({ x0, y0, x1, y1, n });
  }
  return lista;
}

/**
 * As partes do print que dá para apontar, na medida da imagem lida (quem reduziu a imagem multiplica de volta). Os textos vêm de
 * juntar as letras próximas (a mesma palavra ou o mesmo valor); os quadros, das bordas compridas e ocas (a moldura de um campo).
 */
export function acharRegioes(p: Pixels): Regiao[] {
  const { width: w, height: h } = p;
  if (w < 8 || h < 8) return [];
  const b = bordas(p, 38);
  const area = w * h;
  const regioes: Regiao[] = [];

  // os textos: as letras de uma palavra ficam a poucos pixels uma da outra (o espaço entre palavras é maior que o entre letras)
  const rx = Math.max(3, Math.round(w / 260));
  for (const c of pedacos(engrossar(b, w, h, rx, 1), w, h)) {
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    if (cw < 6 || ch < 6) continue; // poeira
    if (ch > h * 0.2 || cw * ch > area * 0.12) continue; // grande demais para ser um texto (é foto, gráfico ou painel)
    regioes.push({ x: c.x0, y: c.y0, w: cw, h: ch, tipo: 'texto' });
  }

  // os quadros: a borda sozinha (sem engrossar e com um limite mais baixo, para pegar a linha cinza clara de uma tabela), com os
  // quatro lados retos — a moldura de um campo, de uma linha da tabela, de um botão (uma palavra não tem lados retos)
  const bq = bordas(p, 14);
  const linha = (x0: number, x1: number, y: number) => { let n = 0; for (let x = x0; x <= x1; x++) if (bq[y * w + x]) n++; return n; };
  const coluna = (y0: number, y1: number, x: number) => { let n = 0; for (let y = y0; y <= y1; y++) if (bq[y * w + x]) n++; return n; };
  const ladoCheio = (f: (k: number) => number, de: number, ate: number, total: number) => {
    for (let k = de; k <= ate; k++) if (f(k) >= total * 0.85) return true;
    return false;
  };
  for (const c of pedacos(bq, w, h)) {
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    if (cw < 24 || ch < 12) continue;
    if (cw * ch > area * 0.9) continue; // a própria borda da tela
    const cima = ladoCheio(y => linha(c.x0, c.x1, y), c.y0, Math.min(c.y1, c.y0 + 2), cw);
    const baixo = ladoCheio(y => linha(c.x0, c.x1, y), Math.max(c.y0, c.y1 - 2), c.y1, cw);
    const esq = ladoCheio(x => coluna(c.y0, c.y1, x), c.x0, Math.min(c.x1, c.x0 + 2), ch);
    const dir = ladoCheio(x => coluna(c.y0, c.y1, x), Math.max(c.x0, c.x1 - 2), c.x1, ch);
    if (!(cima && baixo && esq && dir)) continue;
    // um número "0" ou um texto de letras retas engana: se um texto ocupa o mesmo lugar, é texto
    const mesmoTexto = regioes.some(t => t.tipo === 'texto' && Math.abs(t.x - c.x0) <= 4 && Math.abs(t.y - c.y0) <= 4 && Math.abs(t.w - cw) <= 8 && Math.abs(t.h - ch) <= 8);
    if (!mesmoTexto) regioes.push({ x: c.x0, y: c.y0, w: cw, h: ch, tipo: 'quadro' });
  }
  return regioes;
}

/** A parte sob o ponteiro: a menor que contém o ponto (o valor dentro da célula vem antes da célula). */
export function regiaoNoPonto(regioes: readonly Regiao[], x: number, y: number, folga = 3): Regiao | null {
  let melhor: Regiao | null = null;
  for (const r of regioes) {
    if (x < r.x - folga || x > r.x + r.w + folga || y < r.y - folga || y > r.y + r.h + folga) continue;
    if (!melhor || r.w * r.h < melhor.w * melhor.h) melhor = r;
  }
  return melhor;
}

/** A região lida numa imagem reduzida, de volta à medida original (com uma folga para a marca não colar no texto). */
export function naMedidaOriginal(r: Regiao, fator: number, larguraOriginal: number, alturaOriginal: number): Regiao {
  const folga = r.tipo === 'texto' ? 4 : 2;
  const x = Math.max(0, r.x / fator - folga), y = Math.max(0, r.y / fator - folga);
  return {
    tipo: r.tipo, x, y,
    w: Math.min(larguraOriginal - x, r.w / fator + folga * 2),
    h: Math.min(alturaOriginal - y, r.h / fator + folga * 2),
  };
}
