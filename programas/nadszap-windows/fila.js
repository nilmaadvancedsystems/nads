// As contas do aplicativo, sem o Electron (testar.js): o que pode abrir, a leitura do aviso que veio do site e a fila dos cartões.
const LARGURA = 416, NA_TELA = 3, LEMBRAR_MS = 10 * 60 * 1000, CALADO_MS = 60 * 60 * 1000;

function enderecoNosso(url, site) {
  try { return new URL(url).origin === new URL(site).origin; } catch { return false; }
}
const externoSeguro = url => { try { return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(url).protocol); } catch { return false; } };

/** O cartão respondeu e o nads devolveu um motivo: se a mensagem ainda pode sair (na fila, sem resposta), não dizer que não foi. */
const textoDaFalha = (motivo, prefixo = 'Não enviei: ') => (/na fila|não respondeu/i.test(motivo) ? motivo : prefixo + motivo);

/** "Não avisar por 1 hora": ligado até a hora acabar. */
class Calado {
  constructor(agora = Date.now) { this.agora = agora; this.ate = 0; }
  ligado() { return this.agora() < this.ate; }
  alternar() { this.ate = this.ligado() ? 0 : this.agora() + CALADO_MS; }
  /** true uma vez só, quando a hora acabou sozinha: é a vez de redesenhar os cartões que ficaram guardados */
  acabou() { if (!this.ate || this.ligado()) return false; this.ate = 0; return true; }
}

const t = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const lista = (v, q, n) => (Array.isArray(v) ? v.map(x => t(x, n)).filter(Boolean).slice(0, q) : []);
/** O aviso do site, só com o que o cartão usa; null = não serve. */
function lerAviso(b) {
  if (!b || typeof b !== 'object' || !t(b.conversa, 200) || !t(b.nome, 200)) return null;
  return {
    conversa: t(b.conversa, 200), nome: t(b.nome, 120), linha: t(b.linha, 200), itens: lista(b.itens, 3, 300), rapidas: lista(b.rapidas, 3, 1000),
    foto: typeof b.foto === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(b.foto) && b.foto.length < 400000 ? b.foto : '',
    inicial: t(b.inicial, 2), pedido: b.pedido === true, podeIa: b.podeIa === true, aviso: '', erro: b.erro === true, em: Number.isFinite(b.em) ? b.em : Date.now(),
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
  /** a IA não conseguiu: o cartão volta com o motivo (a menos que já tenha chegado coisa nova) */
  devolver(a, aviso) { if (a && !this.itens.has(a.conversa)) { this.itens.set(a.conversa, { ...a, volta: 0, aviso }); this.aoMudar(); } }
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
/** a cor "rgb(17, 17, 20)" do site é clara ou escura? '' = não é uma cor que serve */
function claroOuEscuro(c) {
  const h = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(c), r = /^rgb\((\d{1,3}), (\d{1,3}), (\d{1,3})\)$/.exec(c);
  const n = h ? h.slice(1).map(x => parseInt(x, 16)) : r ? r.slice(1).map(Number) : null;
  return !n ? '' : n[0] * 0.299 + n[1] * 0.587 + n[2] * 0.114 > 140 ? 'claro' : 'escuro';
}
/** O lugar guardado da janela, se ainda cabe em alguma tela (o monitor pode ter saído); {} = o de sempre. */
function lugarNaTela(l, telas) {
  if (!l || ![l.x, l.y, l.width, l.height].every(Number.isInteger) || l.width < 480 || l.height < 560) return {};
  const cabe = telas.some(t => l.x + l.width > t.x + 100 && l.x < t.x + t.width - 100 && l.y >= t.y - 10 && l.y < t.y + t.height - 60);
  return cabe ? { x: l.x, y: l.y, width: l.width, height: l.height, maximizada: l.maximizada === true } : {};
}
module.exports = { claroOuEscuro, lugarNaTela, Fila, enderecoNosso, externoSeguro, lerAviso, textoDaFalha, Calado, LARGURA, LEMBRAR_MS, CALADO_MS };
