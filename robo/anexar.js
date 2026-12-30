// Acrescentar linhas num registro (.jsonl), 30/12/2026: no servidor, abrir, escrever e fechar levava de 30 a 100 ms (escrever com o arquivo já aberto, 0,0), e o
// arquivador fazia isso três vezes por arquivo com o programa inteiro parado: não passava de ~300 por minuto, e os pedidos ao Google venciam na espera.
// Entre segurar() e soltar() (um lote) cada registro fica aberto; fora disso, é o appendFileSync de sempre. A linha vai para o Windows na hora, do mesmo jeito.
const fs = require('fs');
const path = require('path');

let seguram = 0;
const abertos = new Map();      // caminho -> { fd, ino, em (a última conferência) }

// fechar sem esperar (30/12/2026): a linha já está gravada, e o fechamento, que o Windows demora a devolver, era 27% do tempo do programa
function fechar(arquivo) { const a = abertos.get(arquivo); if (!a) return; abertos.delete(arquivo); fs.close(a.fd, () => {}); }
const inoDe = arquivo => { try { return fs.statSync(arquivo, { bigint: true }).ino; } catch (e) { return null; } };

function anexar(arquivo, texto) {
  if (!seguram) { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); fs.appendFileSync(arquivo, texto); return; }
  let a = abertos.get(arquivo);
  // outro programa trocou o arquivo (renomeou, refez)? Abre o que está no lugar agora. Só de tempo em tempo: olhar o caminho logo depois de escrever custa 38 ms lá, e muito mais com o disco ocupado
  // com os diários abertos entre os lotes, a conferência não para o programa (30/12/2026: olhar o caminho levava segundos, 30% do tempo): se o arquivo foi
  // trocado, as linhas seguintes já vão para o novo
  if (a && module.exports.demoraMs) {
    if (!a.olhando && Date.now() - a.em >= module.exports.confereMs) {
      a.olhando = true;
      fs.promises.stat(arquivo, { bigint: true }).then(s => s.ino, () => null).then(ino => { a.olhando = false; a.em = Date.now(); if (ino !== a.ino && abertos.get(arquivo) === a) fechar(arquivo); });
    }
  } else if (a && Date.now() - a.em >= module.exports.confereMs) { if (inoDe(arquivo) !== a.ino) { fechar(arquivo); a = null; } else a.em = Date.now(); }
  if (!a) {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const fd = fs.openSync(arquivo, 'a');
    abertos.set(arquivo, a = { fd, ino: fs.fstatSync(fd, { bigint: true }).ino, em: Date.now() });
  }
  const b = Buffer.from(texto);
  for (let i = 0; i < b.length;) i += fs.writeSync(a.fd, b, i, b.length - i);
}
// (30/12/2026) no servidor, abrir e fechar os diários de 40 a 100 MB segurava cada lote de 5 a 10 s: com demoraMs eles ficam abertos entre um lote e outro,
// e só fecham depois desse tempo sem ninguém escrever
let relogio = null;
const fecharTodos = () => { relogio = null; if (!seguram) for (const k of [...abertos.keys()]) fechar(k); };
function segurar() { seguram++; if (relogio) { clearTimeout(relogio); relogio = null; } }
function soltar() {
  if (!seguram || --seguram) return;
  if (!module.exports.demoraMs) { fecharTodos(); return; }
  relogio = setTimeout(fecharTodos, module.exports.demoraMs); if (relogio.unref) relogio.unref();
}
/** Um punhado de linhas de um diário que fica aberto, como num lote só dele. */
function anexarJunto(arquivo, texto) { segurar(); try { anexar(arquivo, texto); } finally { soltar(); } }

module.exports = { anexar, anexarJunto, segurar, soltar, confereMs: 30000, demoraMs: 0, _abertos: abertos };
