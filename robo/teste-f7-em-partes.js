// O F7 de conta grande em partes (22/12/2026): a "referencia" diz quanto o pedaço soma; sem ela, a soma tem de ser zero
const assert = require('assert');
const fs = require('fs'), path = require('path'), os = require('os');
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-f7-'));
const { criarFilaAlterdata } = require('./alterdata-fila');
async function pede(lancamento, mais = {}) {
  const doc = { status: 'pendentePc', tipo: 'razaoConta', codigo: 429, empresa: 'X', conta: '90508', competencia: '2026-02', ate: '2026-04', criadoEm: '2026-12-22T10:00:00.000Z', lancamento, ...mais };
  const rodou = [], logs = [];
  const banco = {
    async ler() { return { ...doc }; },
    async pegar() { if (doc.status !== 'pendentePc') return null; const p = { ...doc }; doc.status = 'trabalhando'; return p; },
    async atualizar(id, x) { Object.assign(doc, x); },
    async gravarArquivo() { return { partes: 1 }; },
    async prontoIgual() { return null; },
  };
  const f = criarFilaAlterdata({ banco, rodar: async (r, a) => { rodou.push(a.lancamento); return { ok: true, consultado: true, conciliado: true, abertas: 0, falhas: [] }; }, pastaDoPedido: id => path.join(BASE, id), apagarPasta: false, log: m => logs.push(m), limiteMs: 5000 });
  f.chegou('p1', { criadoEm: doc.criadoEm, naFrente: false, nome: 'x', meu: true });
  for (let i = 0; i < 60 && !['pronto', 'erro'].includes(doc.status); i++) await new Promise(r => setTimeout(r, 50));
  return { status: doc.status, erro: doc.erro, rodou, logs };
}
const x = (valor, lado, status) => ({ data: '10/02/2026', valor, lado, ...(status ? { status } : {}) });
(async () => {
  const todas = [x('100,00', 'D', 'Não conciliado'), x('30,00', 'D', 'Não conciliado'), x('90,00', 'C', 'Não conciliado')];
  const aberta = { data: '10/02/2026', valor: '30,00', lado: 'D', linha: 1 };
  const ref = (itens, referencia) => ({ acao: 'conciliar', historico: 'refazerF7', conciliadas: todas, itens, ...(referencia ? { referencia } : {}) });
  let r = await pede(ref([aberta]));
  assert.equal(r.rodou.length, 0, 'soma -10,00 sem referencia não roda');
  r = await pede(ref([aberta], 'parte -1000'));
  assert.equal(r.rodou.length, 1, JSON.stringify(r)); assert.equal(r.rodou[0].acao, 'refazerF7'); assert.equal(r.rodou[0].abertas.length, 1);
  r = await pede(ref([aberta], 'parte 1000'));
  assert.equal(r.rodou.length, 0, 'a parte com o sinal errado não roda');
  const cr = [x('60,00', 'C', 'Não conciliado'), x('40,00', 'C', 'Não conciliado')];
  r = await pede({ acao: 'conciliar', itens: cr }, { pesquisa: '18.414.581' });
  assert.equal(r.rodou.length, 0);
  r = await pede({ acao: 'conciliar', itens: cr, referencia: 'parte 10000' }, { pesquisa: '18.414.581' });
  assert.equal(r.rodou.length, 1, JSON.stringify(r)); assert.equal(r.rodou[0].acao, 'conciliar');
  console.log('f7-em-partes: ok');
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
