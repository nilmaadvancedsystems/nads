// O ritmo da cota do Google (cota-do-google.js) e a leitura que vai pelo G: quando ela acaba. Uso: node teste-cota-do-google.js
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const Q = require('./cota-do-google'), L = require('./leitura-pelo-google');
let falhas = 0, n = 0;
const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + nome + '\n  obtido ' + JSON.stringify(a) + '\n  esperado ' + JSON.stringify(b)); } };
const md5 = b => crypto.createHash('md5').update(b).digest('hex');
(async () => {
  { let t = 0; const c = Q.criar({ agora: () => t }); let gasto = 0;
    for (t = 0; t < 60000; t += 10) while (c.tentar(200)) gasto += 200;
    igual('num minuto nunca passa dos 325 mil, e aproveita quase tudo', [gasto <= 315000, gasto > 310000], [true, true]); }
  { const c = Q.criar({ porMinuto: 60000, folga: 200 }), ordem = []; c.tentar(200);
    await Promise.all([c.pegar(100).then(() => ordem.push('ler')), c.pegar(50, true).then(() => ordem.push('mover')), c.pegar(50, true).then(() => ordem.push('mover'))]);
    igual('o mover passa na frente da leitura', ordem, ['mover', 'mover', 'ler']); }
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cota-'));
  try {
    const arqs = ['a', 'b', 'c'].map(k => { const p = path.join(raiz, k + '.xml'), b = Buffer.from('<x>' + k + '</x>'); fs.writeFileSync(p, b); const st = fs.statSync(p); return { p, b, f: { id: k, name: k + '.xml', size: b.length, md5Checksum: md5(b), mimeType: 'text/xml', modifiedTime: st.mtime.toISOString() } }; });
    arqs[2].f.md5Checksum = md5(Buffer.from('outro'));
    let baixou = 0;
    const drive = { files: { list: async () => ({ data: { files: arqs.map(x => x.f) } }), get: async r => { baixou++; return { data: arqs.find(x => x.f.id === r.fileId).b }; } } };
    const semSaldo = { tentar: () => false, gastar: () => {}, pegar: async () => {} };
    const l = L.criar({ raiz, drive, raizId: 'r', cota: semSaldo });
    igual('sem cota: lido no G:, adiantado, e serve para mover pelo Google', [await l.adiantar(arqs[0].p), String((await l.ler(arqs[0].p)).b), (l.lido(arqs[0].p) || {}).id, baixou, l.contar()], [true, '<x>a</x>', 'a', 0, { google: 0, g: 1 }]);
    igual('sem cota e o md5 diferente do Google: não serve para mover por lá', [await l.adiantar(arqs[2].p), !!(await l.ler(arqs[2].p)).b, l.lido(arqs[2].p), baixou], [false, true, null, 0]);
    const cheio = L.criar({ raiz, drive, raizId: 'r', cota: semSaldo, maxPeloG: 0 });
    igual('sem cota e o G: ocupado: espera a vez e lê pelo Google', [String((await cheio.ler(arqs[1].p)).b), baixou, cheio.contar()], ['<x>b</x>', 1, { google: 1, g: 0 }]);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
  console.log(falhas ? falhas + ' FALHA(S) em ' + n : 'todos os ' + n + ' passaram (cota do Google)');
  process.exit(falhas ? 1 : 0);
})();
