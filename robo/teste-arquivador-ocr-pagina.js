// A página do escaneado desenhada fora da linha principal (arquivador-ocr-pagina.js). Uso: node teste-arquivador-ocr-pagina.js
const path = require('path'), fs = require('fs'), os = require('os');
const D = require('./arquivador-ocr-pagina');
let falhas = 0, n = 0; const igual = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + m, JSON.stringify(a), JSON.stringify(b)); } };
// um PDF de 2 páginas com um retângulo e um texto em cada
function pdf() {
  const c = t => { const s = 'BT /F1 30 Tf 60 700 Td (' + t + ') Tj ET 60 400 300 80 re f'; return '<< /Length ' + s.length + ' >>\nstream\n' + s + '\nendstream'; };
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>', ...[5, 6].map(k => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ' + k + ' 0 R /Resources << /Font << /F1 7 0 R >> >> >>'), c('PAGINA UM'), c('PAGINA DOIS'), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let s = '%PDF-1.4\n'; const p = []; o.forEach((x, i) => { p.push(s.length); s += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; });
  const x = s.length; s += 'xref\n0 8\n0000000000 65535 f \n' + p.map(k => String(k).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF'; return Buffer.from(s, 'latin1');
}
(async () => {
  const b = pdf(), aqui = await D.abrirAqui(b), t = D.criarThread(), la = await t.abrir(b);
  igual('as páginas', [aqui.paginas, la.paginas], [2, 2]);
  for (const [i, r] of [[1, 0], [2, 0], [1, 90]]) { const [x, y] = [await aqui.desenhar(i, r), await la.desenhar(i, r)]; igual('a mesma imagem, página ' + i + ' a ' + r, [Buffer.isBuffer(y), y.length > 1000, x.equals(y)], [true, true, true]); }
  await t._thread().terminate(); await new Promise(r => setTimeout(r, 50));
  igual('a thread caiu entre duas páginas: segue no processo', (await la.desenhar(2, 0)).equals(await aqui.desenhar(2, 0)), true);
  la.fechar(); igual('o buffer de quem chamou fica inteiro', b.length > 500 && b.toString('latin1', 0, 4), '%PDF');
  igual('o PDF estragado dá erro, e a thread segue', [await t.abrir(Buffer.from('nada')).then(() => 'abriu', e => !e.daThread), (await t.abrir(b)).paginas], [true, 2]);
  t.matar(); igual('encerrada', await t.abrir(b).then(() => 'abriu', () => 'erro'), 'erro');
  const ruim = path.join(os.tmpdir(), 'desenho-ruim-' + process.pid + '.js'); fs.writeFileSync(ruim, "throw new Error('x')");
  const r = D.criarThread(ruim), d = await r.abrir(b); igual('a thread caiu: desenha no processo', [d.paginas, (await d.desenhar(1, 0)).equals(await aqui.desenhar(1, 0))], [2, true]);
  r.matar(); fs.unlinkSync(ruim); aqui.fechar();
  console.log(falhas ? falhas + ' FALHA(S) em ' + n : 'todos os ' + n + ' passaram (desenho da página)'); process.exit(falhas ? 1 : 0);
})();
