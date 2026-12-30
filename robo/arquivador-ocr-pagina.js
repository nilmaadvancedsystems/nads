// Desenhar a página do PDF escaneado para o OCR, numa thread à parte (30/12/2026). O desenho ocupava o programa inteiro (17% a 30% do tempo)
// e o arquivador parava de mover arquivo enquanto isso. O mesmo código roda nos dois lugares: se a thread falhar, desenha no processo, como antes.
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const ESCALA = 2.2;   // ~200 dpi numa página A4: o Tesseract lê bem a partir de ~150 dpi
let pdfjs = null;

/** Abre o PDF aqui mesmo: { paginas, desenhar(i, rotacao) -> PNG, fechar() }. */
async function abrirAqui(buffer) {
  if (!pdfjs) pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(buffer), verbosity: 0, isEvalSupported: false });
  const fechar = () => { tarefa.destroy().catch(() => {}); };
  let doc; try { doc = await tarefa.promise; } catch (e) { fechar(); throw e; }
  return {
    paginas: doc.numPages, fechar,
    /** A página i como PNG (rotacao em graus: 0, 90, 270 para página escaneada de lado). */
    async desenhar(i, rotacao) {
      const pagina = await doc.getPage(i);
      try {
        const vp = pagina.getViewport({ scale: ESCALA, rotation: ((pagina.rotate || 0) + (rotacao || 0)) % 360 });
        const { canvas, context } = doc.canvasFactory.create(Math.ceil(vp.width), Math.ceil(vp.height));
        await pagina.render({ canvasContext: context, viewport: vp, canvas }).promise;
        return canvas.toBuffer('image/png');
      } finally { pagina.cleanup(); }
    },
  };
}

/** Uma thread de desenho, um PDF por vez: { abrir(buffer), matar() }. O erro do PDF volta como sempre; o da thread vira desenho no processo. */
function criarThread(arquivo = __filename) {
  let w = null, n = 0, morta = false;
  const esperando = new Map();
  const cair = m => { w = null; for (const p of esperando.values()) p.falha(Object.assign(new Error('a thread do desenho caiu (' + m + ')'), { daThread: true })); esperando.clear(); };
  function pedir(o) {
    if (morta) return Promise.reject(new Error('a thread do desenho foi encerrada'));
    if (!w) {
      const este = w = new Worker(arquivo, { workerData: { desenhoDoOcr: true } });
      este.on('message', m => { const p = esperando.get(m.id); if (!p) return; esperando.delete(m.id); if (m.erro) p.falha(Object.assign(new Error(m.erro), { daThread: !!m.daThread })); else p.ok(m.r); });
      este.on('error', e => { if (w === este) cair(e && e.message || String(e)); });
      este.on('exit', c => { if (w === este) cair('saiu com ' + c); });
    }
    const id = ++n;
    return new Promise((ok, falha) => { esperando.set(id, { ok, falha }); w.postMessage(Object.assign({ id }, o)); });
  }
  async function abrir(buffer) {
    let aqui = null;
    // só quando a thread cai: abre no processo e segue dali
    const naoDeu = async e => { if (!e.daThread || morta) throw e; if (!aqui) aqui = await abrirAqui(buffer); return aqui; };
    let paginas;
    try { paginas = await pedir({ abrir: new Uint8Array(buffer) }); } catch (e) { paginas = (await naoDeu(e)).paginas; }
    return {
      paginas,
      async desenhar(i, rotacao) {
        if (aqui) return aqui.desenhar(i, rotacao);
        try { return Buffer.from(await pedir({ pagina: i, rotacao })); } catch (e) { return (await naoDeu(e)).desenhar(i, rotacao); }
      },
      fechar() { if (aqui) aqui.fechar(); else if (w) pedir({ fechar: true }).catch(() => {}); },
    };
  }
  return { abrir, _thread: () => w, matar() { morta = true; const v = w; if (v) { cair('encerrada'); v.terminate().catch(() => {}); } } };
}

if (!isMainThread && workerData && workerData.desenhoDoOcr) {
  let doc = null, fila = Promise.resolve();
  parentPort.on('message', m => { fila = fila.then(async () => {
    try {
      let r = null;
      if (m.abrir) { if (doc) doc.fechar(); doc = null; doc = await abrirAqui(m.abrir); r = doc.paginas; }
      else if (m.fechar) { if (doc) doc.fechar(); doc = null; }
      else if (!doc) { parentPort.postMessage({ id: m.id, erro: 'thread nova, sem o PDF', daThread: true }); return; }   // a anterior caiu entre duas páginas
      else r = new Uint8Array(await doc.desenhar(m.pagina, m.rotacao));
      parentPort.postMessage({ id: m.id, r });
    } catch (e) { parentPort.postMessage({ id: m.id, erro: String(e && e.message || e) || 'erro' }); }
  }); });
}

module.exports = { criarThread, abrirAqui };
