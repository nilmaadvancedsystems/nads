// Testes do registro que fica aberto durante o lote (anexar.js). Rode:  node teste-anexar.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const X = require('./anexar'); const conferePadrao = X.confereMs; X.confereMs = 0;
let falhas = 0, total = 0;
const igual = (n, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + n, JSON.stringify(a), JSON.stringify(b)); } };
const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-anexar-'));
try {
  const a = path.join(sb, 'x', 'a.jsonl'), ler = () => fs.readFileSync(a, 'utf8');
  X.anexar(a, '1\n'); igual('fora do lote: escreve e fecha', [ler(), X._abertos.size], ['1\n', 0]);
  X.segurar(); X.segurar(); X.anexar(a, '2\n'); X.anexar(a, 'ção\n');
  igual('no lote: a linha já está no arquivo, que fica aberto', [ler(), X._abertos.size], ['1\n2\nção\n', 1]);
  fs.appendFileSync(a, 'outro\n'); X.anexar(a, '3\n'); igual('outro programa escreve no meio: nada se perde', ler(), '1\n2\nção\noutro\n3\n');
  fs.renameSync(a, a + '.velho'); fs.writeFileSync(a, 'novo\n'); X.anexar(a, '4\n');
  igual('o arquivo foi trocado: escreve no novo', [ler(), fs.readFileSync(a + '.velho', 'utf8').endsWith('3\n')], ['novo\n4\n', true]);
  fs.unlinkSync(a); X.anexar(a, '5\n'); igual('foi apagado: nasce de novo', ler(), '5\n');
  X.confereMs = conferePadrao; let olhou = 0; const st = fs.statSync; fs.statSync = (...z) => { olhou++; return st(...z); };
  for (let i = 0; i < 50; i++) X.anexar(a, ''); fs.statSync = st; igual('não olha o caminho a cada linha', olhou <= 1, true);
  X.soltar(); igual('ainda há outro lote: continua aberto', X._abertos.size, 1); X.soltar(); X.soltar(); igual('fim: tudo fechado', X._abertos.size, 0);
  X.anexar(a, '6\n'); igual('depois do lote, como sempre', [ler(), X._abertos.size], ['5\n6\n', 0]);
  // com demora: fica aberto entre os lotes, e o arquivo trocado entre eles é percebido no lote seguinte
  X.demoraMs = 40; X.anexarJunto(a, '7\n'); igual('com demora: segue aberto depois do lote', [ler(), X._abertos.size], ['5\n6\n7\n', 1]);
  X.confereMs = 0; fs.renameSync(a, a + '.velho2'); X.anexarJunto(a, '8\n');   // esta ainda cai no antigo, e a conferência percebe
  igual('a linha não se perde', fs.readFileSync(a + '.velho2', 'utf8').endsWith('8\n'), true);
  setTimeout(() => { X.anexarJunto(a, '9\n'); igual('trocado: as seguintes vão para o novo', ler(), '9\n'); }, 30);
  setTimeout(() => { igual('parado um tempo: fecha', X._abertos.size, 0); fim(); }, 150);
} catch (e) { falhas++; console.log('FALHOU', e); fim(); }
function fim() { setTimeout(() => { fs.rmSync(sb, { recursive: true, force: true });
console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes'); process.exit(falhas ? 1 : 0); }, 50); }
