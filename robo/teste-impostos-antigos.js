// node robo/teste-impostos-antigos.js
const assert = require('assert');
const { criarImpostosAntigos, impostoDaGuia } = require('./impostos-antigos');
const b64 = s => Buffer.from(s).toString('base64');
function banco(docs) {
  const lidos = [];
  const ref = id => ({ get: async () => { lidos.push(id); return { exists: !!docs[id], get: k => docs[id][k] }; }, update: async o => { Object.assign(docs[id], o); } });
  const col = { where: (k, _o, v) => ({ get: async () => ({ docs: Object.keys(docs).filter(i => docs[i][k] === v).map(id => ({ id, data: () => docs[id], ref: ref(id) })) }) }), doc: ref };
  return { lidos, collection: () => ({ doc: () => ({ collection: () => col }) }) };
}
(async () => {
  const base = { tipo: 'enviado', antigo: true, partes: 1 };
  const docs = {
    'env-309-a': { ...base, nome: 'DAS 11-2026.pdf', partes: 2 }, 'env-309-a~0': { base64: b64('DA') }, 'env-309-a~1': { base64: b64('S') },
    'env-309-b': { ...base, nome: 'Checklist.pdf' }, 'env-309-b~0': { base64: b64('x') },
    'env-309-c': { ...base, nome: 'guia.pdf', doCliente: true }, 'env-309-c~0': { base64: b64('DAS') },
    'env-309-d': { ...base, nome: 'Fiscal.rar' },
    'env-309-e': { ...base, nome: 'some.pdf' },
  };
  const db = banco(docs), logs = [];
  const ler = criarImpostosAntigos(db, (...a) => logs.push(a.join(' ')), { lerGuia: async (_d, _n, b, codigo) => (String(b) === 'DAS' ? { tipo: 'DAS', competencia: '2026-11', valor: 10, codigo, vencimento: '21/12/2026' } : null) });
  assert.strictEqual(await ler('t'), 1);
  assert.deepStrictEqual(docs['env-309-a'].imposto, { tipo: 'DAS', competencia: '2026-11', valor: 10 });
  assert.ok(docs['env-309-b'].impostoEm && !docs['env-309-b'].imposto, 'o que não é guia fica só marcado');
  assert.ok(!docs['env-309-c'].impostoEm && !docs['env-309-d'].impostoEm, 'o do cliente e o que não é PDF ficam como estão');
  assert.ok(!docs['env-309-e'].impostoEm, 'sem os bytes, tenta de novo depois');
  assert.ok(logs.every(l => !/DAS 11|Checklist/.test(l)), 'o log não leva nome de arquivo');
  const n = db.lidos.length; await ler('t'); assert.strictEqual(db.lidos.length, n, 'não relê logo em seguida');
  assert.strictEqual(impostoDaGuia({ tipo: 'DAS', competencia: '2026-11', valor: 5, parcelamento: true }), null);
  assert.deepStrictEqual(impostoDaGuia({ tipo: 'DARF', tributo: 'INSS', competencia: '2026-01', valor: 5 }), { tipo: 'DARF', tributo: 'INSS', competencia: '2026-01', valor: 5 });
  console.log('impostos-antigos: ok');
})().catch(e => { console.error(e); process.exit(1); });
