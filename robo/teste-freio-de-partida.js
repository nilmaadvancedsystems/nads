// node robo/teste-freio-de-partida.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const F = require('./freio-de-partida');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'freio-')), arq = path.join(pasta, 'p.json');
const min = 60000, T = 1e12;
const partidas = (n, entre, antes = () => {}) => Array.from({ length: n }, (_, i) => { if (i) antes(); return F.esperaAntesDeLigar(arq, T + i * entre) / min; });
assert.deepStrictEqual(partidas(8, min), [0, 0, 1, 2, 4, 8, 16, 30], 'caindo sem parar, espera cada vez mais');
fs.rmSync(arq);
assert.deepStrictEqual(partidas(8, min, () => F.saiuPorAtualizacao(arq)), [0, 0, 0, 0, 0, 0, 0, 0], 'atualização pedida não espera');
fs.rmSync(arq);
assert.deepStrictEqual(partidas(4, 11 * min), [0, 0, 0, 0], 'longe uma da outra, não espera');
fs.writeFileSync(arq, 'estragado');
assert.strictEqual(F.esperaAntesDeLigar(arq, T), 0, 'arquivo estragado não segura');
fs.rmSync(pasta, { recursive: true, force: true });
console.log('o freio de partida: todos os testes passaram');
