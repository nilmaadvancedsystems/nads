// As contas do aplicativo, sem o Electron (testar.js): o que pode abrir, a leitura do aviso que veio do site e a fila dos cartões.
const LARGURA = 416, NA_TELA = 3, LEMBRAR_MS = 10 * 60 * 1000;

function enderecoNosso(url, site) {
  try { return new URL(url).origin === new URL(site).origin; } catch { return false; }
}
const externoSeguro = url => { try { return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(url).protocol); } catch { return false; } };

const t = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const lista = (v, q, n) => (Array.isArray(v) ? v.map(x => t(x, n)).filter(Boolean).slice(0, q) : []);
/** O aviso do site, só com o que o cartão usa; null = não serve. */
function lerAviso(b) {
  if (!b || typeof b !== 'object' || !t(b.conversa, 200) || !t(b.nome, 200)) return null;
  return {
    conversa: t(b.conversa, 200), nome: t(b.nome, 120), linha: t(b.linha, 200), itens: lista(b.itens, 3, 300), rapidas: lista(b.rapidas, 3, 1000),
    foto: typeof b.foto === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(b.foto) && b.foto.length < 400000 ? b.foto : '',
    inicial: t(b.inicial, 2), pedido: b.pedido === true, erro: b.erro === true, em: Number.isFinite(b.em) ? b.em : Date.now(),
  };
}

class Fila {
  constructor(aoMudar, agora = Date.now) { this.aoMudar = aoMudar; this.agora = agora; this.itens = new Map(); }
  mostrar(a) {
    const antes = this.itens.get(a.conversa);
    // quem pediu "lembrar depois" e recebeu mensagem nova: volta já, com o que chegou; o "esperando desde" fica o do primeiro
    this.itens.set(a.conversa, { ...a, desde: antes ? antes.desde : a.em, volta: 0 });
    this.aoMudar();
  }
  tem(id) { return this.itens.has(id); }
  tirar(id) { if (this.itens.delete(id)) this.aoMudar(); }
  lembrar(id) { const x = this.itens.get(id); if (x) { x.volta = this.agora() + LEMBRAR_MS; this.aoMudar(); } }
  /** o site disse quais ainda esperam: a respondida ou lida em outro lugar sai */
  soEstas(ids) { let mudou = false; for (const id of [...this.itens.keys()]) if (!ids.includes(id) && id !== 'teste') { this.itens.delete(id); mudou = true; } if (mudou) this.aoMudar(); }
  /** a pessoa abriu o nads: os cartões saem, menos os que ela pediu para lembrar */
  limpar() { let mudou = false; for (const [id, x] of [...this.itens]) if (!x.volta) { this.itens.delete(id); mudou = true; } if (mudou) this.aoMudar(); }
  acordar() { let mudou = false; for (const x of this.itens.values()) if (x.volta && x.volta <= this.agora()) { x.volta = 0; mudou = true; } if (mudou) this.aoMudar(); }
  acordados() { return [...this.itens.values()].filter(x => !x.volta); }
  quantos() { return this.acordados().length; }
  /** as 3 que esperam há mais tempo, a mais antiga embaixo (junto do relógio) */
  visiveis() { return this.acordados().sort((a, b) => a.desde - b.desde).slice(0, NA_TELA).reverse(); }
}
module.exports = { Fila, enderecoNosso, externoSeguro, lerAviso, LARGURA, LEMBRAR_MS };
