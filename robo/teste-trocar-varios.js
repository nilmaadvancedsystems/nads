'use strict';
// node robo/teste-trocar-varios.js — trocar a conta de vários lançamentos do banco, um por um, na mesma consulta (23/12/2026, a 429, o
// empréstimo do Posto JM): o que a fila manda ao roteiro, o que ela recusa e o que ela diz no fim.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarFilaAlterdata } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-trocar-'));
const pedidos = new Map();
const banco = {
  async ler(id) { const p = pedidos.get(id); return p ? { ...p } : null; },
  async pegar(id) { const p = pedidos.get(id); if (!p || p.status !== 'pendentePc') return null; pedidos.set(id, { ...p, status: 'trabalhando' }); return { ...p }; },
  async atualizar(id, campos) { pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async gravarArquivo() { return { partes: 1 }; },
  async prontoIgual() { return null; },
};
let mandado = null;
async function rodar(rel, a) { mandado = a.lancamento; return { ok: true, consultado: true, trocados: a.lancamento.itens.length - 1, falhas: ['x: não achei'] }; }

(async () => {
  const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 5000, apagarPasta: false, pastaDoPedido: id => path.join(BASE, id), esperaAbrirMs: 50 });
  let n = 0;
  const pedir = async (itens, m = {}) => {
    const id = 'p' + (++n); mandado = null;
    pedidos.set(id, { status: 'pendentePc', tipo: 'razaoConta', codigo: 429, empresa: 'X', conta: '10509', competencia: '2026-01', ate: '2026-01', contrapartidaNome: 'Posto JM', lancamento: { acao: 'editar', itens }, criadoEm: new Date().toISOString(), ...m });
    fila.chegou(id); await fila.ocioso(); return pedidos.get(id);
  };
  const c = { data: '06/01/2026', valor: '894,00', creditoAntes: '33507', credito: '33521', pesquisa: 'POSTO J06/01' };
  const d = { data: '08/01/2026', valor: '2.450,00', debitoAntes: '33507', debito: '33521' };
  const p = await pedir([c, d]);
  assert.strictEqual(p.status, 'pronto', p.erro);
  assert.deepStrictEqual(mandado, { acao: 'trocarVarios', itens: [c, d] });
  assert.match(p.resultado, /conta trocada em 1 de 2 \(não foram: x: não achei\)/);
  const recusa = async (itens, m) => { const r = await pedir(itens, m); assert.strictEqual(r.status, 'erro'); assert.strictEqual(mandado, null); };
  await recusa([{ ...c, debito: '33521', debitoAntes: '33507' }]);   // os dois lados no mesmo item
  await recusa([{ data: c.data, valor: c.valor, credito: '33521' }]);   // sem a conta de hoje
  await recusa([{ ...c, credito: '10509' }]);   // o banco nunca muda
  await recusa([{ ...c, credito: '33507' }]);   // a mesma conta
  await recusa([{ ...c, data: '06/02/2026' }]);   // fora do mês do pedido
  await recusa([c], { contrapartidaNome: undefined });   // sem a trava do nome
  await recusa(Array(21).fill(c));
  await recusa([{ ...c, creditoAntes: '90508' }]);   // a PREFEITURA da 429
  await recusa([{ ...c, data: '06/01/2025' }], { competencia: '2025-01', ate: '2025-01' });   // 2025
  fs.rmSync(BASE, { recursive: true, force: true });
  console.log('ok: trocar a conta de vários lançamentos, um por um');
})().catch(e => { console.error(e); process.exit(1); });
