'use strict';
// node robo/teste-conferir-rescisao-fila.js — a rotina única da rescisão (conferirRescisao) com um Alterdata de mentira: o caso de
// 03/12/2026 sai numa passada só, sem passo repetido: o TRCT, a Rescisões a pagar, a Salários a pagar (o salário-família), o
// lançamento novo, o pagamento do caixa, a conferência e a conciliação; no fim, zerado e conciliado.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const XLSX = require('xlsx');
const { criarFilaAlterdata } = require('./alterdata-fila');
const { trct, cab, L, r21303, r21301 } = require('./teste-conferir-rescisao-dados');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-conferir-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const pedidos = new Map();
const banco = {
  async ler(id) { await espera(1); const p = pedidos.get(id); return p ? { ...p } : null; },
  async pegar(id) { const p = pedidos.get(id); if (!p || !['pendente', 'pendentePc'].includes(p.status)) return null; pedidos.set(id, { ...p, status: 'trabalhando' }); return { ...p }; },
  async atualizar(id, campos) { pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async gravarArquivo() { return { partes: 1 }; },
  async prontoIgual() { return null; },
};
const xls = (linhas, arq) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(linhas), 'R'); XLSX.writeFile(wb, arq, { bookType: 'biff8' }); };

// o "Alterdata": as contas como estão; os lançamentos mexem nelas
const contas = { 21303: r21303.slice(1).map(r => [...r]), 21301: r21301.slice(1).map(r => [...r]) };
contas[21303].slice(-2).forEach(r => { r[1] = 'Não conciliado'; });   // o consignado e o pagamento, como estavam
const chamadas = [];
async function rodar(rel, a, passo) {
  await passo('roteiro ' + rel);
  if (rel === 'rescisaoDp') { chamadas.push('TRCT'); xls(trct, a.destino); return { ok: true, arquivo: a.destino }; }
  if (rel !== 'razaoConta') return { ok: false, erro: 'roteiro inesperado ' + rel };
  const l = a.lancamento;
  if (!l) {
    chamadas.push('exporta ' + a.conta + (a.manter ? ' (aberta)' : ''));
    xls([cab, ...(contas[a.conta] || [])], a.destino);
    return { ok: true, arquivo: a.destino };
  }
  chamadas.push(l.acao + ' ' + a.conta);
  if (l.acao === 'inserir') contas[21303].push(Object.assign(L(46203, l.debito, 'INSS á recolher', Number(l.valor.replace(',', '.')), 'Pelo valor do salário família em rescisão'), { 1: 'Não conciliado' }));
  if (l.acao === 'editarValor') {
    assert.strictEqual(a.nomeTem, 'caixa');
    const p = contas[21303].find(r => r[5] === 'Caixa' && Math.abs(r[6]).toFixed(2).replace('.', ',') === l.valor);
    assert.ok(p, 'o pagamento de ' + l.valor);
    p[6] = -Number(l.valorNovo.replace(',', '.'));
  }
  if (l.acao === 'conciliar') contas[21303].forEach(r => { r[1] = 'Conciliação manual'; });
  return { ok: true, consultado: true };
}

(async () => {
  const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 5000, apagarPasta: false, pastaDoPedido: id => path.join(BASE, id) });
  pedidos.set('r', { status: 'pendentePc', tipo: 'conferirRescisao', codigo: 363, competencia: '2026-01', ate: '2026-10', criadoEm: new Date().toISOString() });
  fila.chegou('r');
  await fila.ocioso();
  const p = pedidos.get('r');
  assert.strictEqual(p.status, 'pronto', p.erro);
  // numa passada, sem passo repetido
  assert.deepStrictEqual(chamadas, ['TRCT', 'exporta 21303 (aberta)', 'exporta 21301 (aberta)', 'inserir 21303', 'editarValor 21303', 'exporta 21303 (aberta)', 'conciliar 21303']);
  const f = p.relatorio[0];
  assert.strictEqual(f.saldo, 0);
  assert.strictEqual(f.conciliado, true);
  assert.deepStrictEqual(f.correcoes.map(c => c.tipo + ':' + (c.acao || '')), ['salarioFamilia:inserir', 'pagamentoCaixa:']);
  assert.strictEqual(f.faltando.length, 0);
  assert.ok(/1\/1 zerado/.test(p.resultado), p.resultado);

  // de novo, já certo e conciliado: só confere (o TRCT e uma exportação), não mexe em nada
  chamadas.length = 0;
  pedidos.set('r2', { status: 'pendentePc', tipo: 'conferirRescisao', codigo: 363, competencia: '2026-01', ate: '2026-10', criadoEm: new Date().toISOString() });
  fila.chegou('r2');
  await fila.ocioso();
  assert.strictEqual(pedidos.get('r2').status, 'pronto');
  assert.deepStrictEqual(chamadas, ['TRCT', 'exporta 21303 (aberta)']);
  console.log('conferir-rescisao (a fila): ok');
})().catch(e => { console.error(e); process.exit(1); });
