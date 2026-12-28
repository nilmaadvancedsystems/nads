// Teste do leitor do Pix da guia (pix-da-guia.js, 28/12/2026): PDFs feitos na hora, lidos no processo à parte de verdade.
//   node teste-pix-da-guia.js
const { pixDaGuia } = require('./pix-da-guia');
let falhas = 0, total = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + nome + '\n   obtido:   ' + JSON.stringify(a) + '\n   esperado: ' + JSON.stringify(b)); } };

function crc(t) { let c = 0xffff; for (const x of t) { c ^= x.charCodeAt(0) << 8; for (let b = 0; b < 8; b++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); }
const campo = (n, v) => n + String(v.length).padStart(2, '0') + v;
const pix = (valor, chave) => { const t = campo('00', '01') + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave)) + campo('52', '0000') + campo('53', '986') + campo('54', valor) + campo('58', 'BR') + campo('59', 'RECEITA FEDERAL') + campo('60', 'BRASILIA') + campo('62', campo('05', '***')) + '6304'; return t + crc(t); };

/** Um PDF de uma página com os QR desenhados em quadradinhos (como o das guias: desenho, não texto). */
function pdfComQr(codigos, passo = 200, lado = 0) {
  const QR = require('qrcode');
  const partes = [];
  codigos.forEach((c, i) => {
    const m = QR.create(c, { errorCorrectionLevel: 'M' }).modules, t = 1.6;
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) partes.push((60 + i * lado + x * t).toFixed(1) + ' ' + (700 - i * passo - y * t).toFixed(1) + ' ' + t + ' ' + t + ' re');
  });
  const corpo = partes.join('\n') + '\nf';
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<<>>>>', '<</Length ' + corpo.length + '>>stream\n' + corpo + '\nendstream'];
  let s = '%PDF-1.4\n'; const pos = [];
  objs.forEach((o, i) => { pos.push(s.length); s += (i + 1) + ' 0 obj' + o + 'endobj\n'; });
  const x = s.length;
  s += 'xref\n0 5\n0000000000 65535 f \n' + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer<</Size 5/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF';
  return Buffer.from(s, 'latin1');
}

(async () => {
  const A = pix('1102.94', 'a@b.com'), B = pix('1102.94', 'outra@b.com');
  const t0 = Date.now();
  igual('lê o QR desenhado', await pixDaGuia(pdfComQr([A]), 1102.94, { texto: '' }), { pix: A });
  console.log('  (' + (Date.now() - t0) + ' ms no processo à parte)');
  igual('o texto do PDF vem primeiro', await pixDaGuia(Buffer.from('x'), 1102.94, { texto: 'Pix:\n' + A.slice(0, 50) + '\n' + A.slice(50) }), { pix: A });
  // várias disposições: nunca sai um dos dois
  for (const [passo, lado] of [[200, 0], [100, 0], [350, 0], [500, 0], [0, 200], [0, 350], [300, 300], [500, 300]]) {
    igual('dois QR na mesma página (' + passo + ', ' + lado + '): sem Pix', (await pixDaGuia(pdfComQr([A, B], passo, lado), 1102.94, { texto: '' })).pix, '');
  }
  igual('o segundo QR com outro valor (outra parcela) não atrapalha', (await pixDaGuia(pdfComQr([pix('50.00', 'c@b.com'), A]), 1102.94, { texto: '' })).pix, A);
  igual('no texto, um inteiro e outro quebrado: sem Pix', (await pixDaGuia(pdfComQr([]), 1102.94, { texto: A + '\n\n' + B.slice(0, 40) + '\n' + B.slice(40) })).pix, '');
  const t1 = Date.now();
  igual('sem Pix lido até o fim: não tenta de novo', (await pixDaGuia(pdfComQr([]), 1102.94, { texto: '' })).leu, true);
  console.log('  (' + (Date.now() - t1) + ' ms sem QR nenhum)');
  igual('valor diferente: sem Pix', (await pixDaGuia(pdfComQr([A]), 10, { texto: '' })).pix, '');
  igual('dois no texto: sem Pix', (await pixDaGuia(pdfComQr([]), 1102.94, { texto: A + '\n' + B })).pix, '');
  igual('arquivo estragado: sem Pix e sem erro', (await pixDaGuia(Buffer.from('nada'), 10, { texto: '' })).pix, '');
  igual('passou do prazo', await pixDaGuia(pdfComQr([A]), 1102.94, { texto: '', prazoMs: 5 }), { pix: '', motivo: 'passou do prazo' });
  console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
  process.exit(falhas ? 1 : 0);
})();
