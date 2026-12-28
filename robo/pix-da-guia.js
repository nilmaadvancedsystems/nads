// O Pix copia e cola de uma guia em PDF (28/12/2026, a Sona manda o código junto com a guia; chave pixNasGuias). Primeiro no
// texto do PDF; sem ele, no QR Code: as duas primeiras páginas desenhadas e lidas num processo à parte, um por vez e com prazo
// (a máquina da nuvem tem 1 GB: a memória do desenho volta quando o filho sai, e a leitura não trava o WhatsApp).
// Na dúvida não há Pix: código com o CRC errado, valor diferente do da guia ou dois códigos diferentes. Nunca joga erro.
const { spawn } = require('child_process');

const PRAZO_MS = 20000;
const PAGINAS = 2;

/** no máximo tantos QR por página (o leitor acha um de cada vez) */
const QR_POR_PAGINA = 5;

/** Pinta de branco o QR já lido, para o leitor achar o próximo. */
function apagarOQr(img, l) {
  const cantos = [l.topLeftCorner, l.topRightCorner, l.bottomLeftCorner, l.bottomRightCorner];
  const xs = cantos.map(c => c.x), ys = cantos.map(c => c.y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(img.width, Math.ceil(Math.max(...xs)) + 1);
  const y1 = Math.min(img.height, Math.ceil(Math.max(...ys)) + 1);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < y1; y++) img.data.fill(255, (y * img.width + x0) * 4, (y * img.width + x1) * 4);
}

/**
 * O próximo QR da página: nela inteira ou, na escala menor, em faixas de meia página. Com dois QR à vista o leitor mistura os
 * cantos e não acha nenhum; a faixa que pega um só acha, e ele apagado, o outro aparece.
 */
function proximoQr(ler, img, faixas) {
  const w = img.width, h = img.height, meia = Math.floor(h / 2);
  for (const [y, alto] of [[0, h], ...(faixas ? [[0, meia], [Math.floor(h / 4), meia], [h - meia, meia]] : [])]) {
    const qr = ler(img.data.subarray(y * w * 4, (y + alto) * w * 4), w, alto, { inversionAttempts: 'dontInvert' });
    if (!qr) continue;
    for (const k of ['topLeftCorner', 'topRightCorner', 'bottomLeftCorner', 'bottomRightCorner']) qr.location[k].y += y;
    return qr;
  }
  return null;
}

/** As páginas desenhadas nas duas escalas (o QR do DAE só sai a partir da 2), sempre as duas: um segundo código pode só aparecer na 3. */
async function lerNoProcesso(buffer, valor) {
  const { pixQueVale } = require('./gerado/whatsapp');
  const jsQR = require('jsqr');
  const ler = jsQR.default || jsQR;
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data: new Uint8Array(buffer), verbosity: 0 }).promise;
  const achados = new Set();
  for (const escala of [2, 3]) {
    for (let n = 1; n <= Math.min(PAGINAS, doc.numPages); n++) {
      const pagina = await doc.getPage(n);
      const vp = pagina.getViewport({ scale: escala });
      const { canvas, context } = doc.canvasFactory.create(Math.ceil(vp.width), Math.ceil(vp.height));
      await pagina.render({ canvasContext: context, viewport: vp, canvas }).promise;
      const img = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let k = 0; k < QR_POR_PAGINA; k++) {
        const qr = proximoQr(ler, img, escala === 2);
        if (!qr) break;
        const lido = qr.data ? pixQueVale(qr.data, valor) : null;
        if (lido && lido.pix) achados.add(lido.pix);
        apagarOQr(img, qr.location);
      }
      pagina.cleanup();
    }
  }
  return achados.size === 1 ? [...achados][0] : '';
}

function lerNoFilho(buffer, valor, prazoMs) {
  return new Promise(ok => {
    let saida = '', erro = '', acabou = false;
    const filho = spawn(process.execPath, [__filename, String(valor)], { cwd: __dirname, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const fim = r => { if (acabou) return; acabou = true; clearTimeout(relogio); ok(r); };
    const relogio = setTimeout(() => { try { filho.kill('SIGKILL'); } catch (e) { /* já saiu */ } fim({ pix: '', motivo: 'passou do prazo' }); }, prazoMs);
    filho.stdout.on('data', d => { saida += d; });
    filho.stderr.on('data', d => { erro = (erro + d).slice(-300); });
    filho.stdin.on('error', () => {});
    filho.on('error', e => fim({ pix: '', motivo: e.message }));
    filho.on('close', codigo => {
      const m = /PIX\[(.*)\]FIM/.exec(saida);
      fim(m ? { pix: m[1], ...(m[1] ? {} : { motivo: 'a guia não tem um Pix que confere', leu: true }) } : { pix: '', motivo: 'a leitura saiu com ' + codigo + (erro ? ': ' + erro.trim().split('\n').pop() : '') });
    });
    filho.stdin.end(buffer);
  });
}

let fila = Promise.resolve();
/** { pix, motivo?, leu? } do PDF (leu: leu até o fim e não tem, não adianta tentar de novo); valor: o da guia (número). `texto`: o do PDF, se quem chama já leu. */
async function pixDaGuia(buffer, valor, { texto, prazoMs = PRAZO_MS } = {}) {
  try {
    const t = texto !== undefined ? texto : ((await require('./arquivador-novo').textoDoPdf(buffer)).paginas || []).join('\n');
    const pix = require('./gerado/whatsapp').pixDoTexto(String(t || ''), valor);
    if (pix) return { pix };
  } catch (e) { /* sem o texto, tenta o QR */ }
  const vai = fila.then(() => lerNoFilho(buffer, valor, prazoMs)).catch(e => ({ pix: '', motivo: e.message }));
  fila = vai;
  return vai;
}

module.exports = { pixDaGuia };

if (require.main === module) {
  const pedacos = [];
  process.stdin.on('data', d => pedacos.push(d));
  process.stdin.on('end', () => {
    lerNoProcesso(Buffer.concat(pedacos), Number(process.argv[2])).then(
      pix => process.stdout.write('PIX[' + pix + ']FIM', () => process.exit(0)),
      e => { console.error(String((e && e.message) || e)); process.exit(1); });
  });
}
