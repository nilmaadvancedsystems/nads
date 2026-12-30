// O faturamento pelo backup na Área do Cliente: uma leitura por dia, o que falha se tenta de novo e só quem mudou é avisado.
//   node robo/teste-faturamento-alterdata.js
const assert = require('node:assert');
const core = require('./gerado/danfse');
const { criarFaturamentoAlterdata } = require('./faturamento-alterdata');
const doc = (codigo, valor) => ({ data: () => ({ formato: core.FORMATO_DOS_TOTAIS, codigo, ano: 2026, json: JSON.stringify({ entradas: [], saidas: [['2026-10', '5102', valor]], duplicatas: [], servicos: [], estoque: [] }) }) });
(async () => {
  let docs = [doc(1, 100), doc(2, 200)], leituras = 0, falhar = true, agora = new Date(2026, 11, 30, 10).getTime();
  const mudancas = [];
  const db = { collection: () => ({ where: (campo, op, anos) => ({ get: async () => { leituras++; assert.deepStrictEqual([campo, op, anos], ['ano', 'in', [2025, 2026]]); if (falhar) throw new Error('sem rede'); return { docs }; } }) }) };
  const f = criarFaturamentoAlterdata({ db, core: () => core, log: () => {}, aoMudar: c => mudancas.push(c), agora: () => agora });
  await f.ler();
  assert.strictEqual(f.pronto(), false, 'a leitura que falhou não vale');
  falhar = false;
  await f.ler();
  assert.ok(f.pronto()); assert.deepStrictEqual(f.receita('1'), { '2026-10': 100 }); assert.strictEqual(f.receita(9), null);
  await f.ler();
  assert.strictEqual(leituras, 2, 'uma leitura por dia');
  agora = new Date(2026, 11, 31, 6).getTime(); await f.ler();
  assert.strictEqual(leituras, 2, 'antes das 7h ainda é o dia anterior');
  docs = [doc(1, 100), doc(2, 250)]; agora = new Date(2026, 11, 31, 8).getTime(); await f.ler();
  assert.deepStrictEqual(mudancas, [[1, 2], [2]], 'só a empresa que mudou é regravada');
  console.log('teste-faturamento-alterdata: ok');
})().catch(e => { console.error(e); process.exit(1); });
