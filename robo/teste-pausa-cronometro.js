'use strict';
// node robo/teste-pausa-cronometro.js — o cronômetro com o robô pausado (10/12/2026, o Vitor: "quando tiver com a requisição, deixa o
// cronômetro zerado pausado; terminei de usar, libero pra ele"): pausado, o pedido não cai por tempo; o que chega na pausa espera com
// "pausado pelo Vitor"; no play, o prazo começa do zero.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarFilaAlterdata } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-pausa-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const pedidos = new Map();
const marcas = [];
const banco = {
  async ler(id) { const p = pedidos.get(id); return p ? { ...p } : null; },
  async pegar(id) { const p = pedidos.get(id); if (!p || !['pendente', 'pendentePc'].includes(p.status)) return null; pedidos.set(id, { ...p, status: 'trabalhando' }); return { ...p }; },
  async atualizar(id, campos) { if (campos.andamento) marcas.push(id + ': ' + campos.andamento.etapa); pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async gravarArquivo() { return { partes: 1 }; },
  async prontoIgual() { return null; },
};
let pausa = false;
async function rodar(rel, a, passo) {
  await passo('começou');
  await espera(400);
  while (pausa) await espera(50);   // o roteiro de verdade para no Pausar (com_pausa.py)
  await espera(1500);               // depois do play, menos que o limite (2 s)
  fs.mkdirSync(path.dirname(a.destino), { recursive: true });
  fs.writeFileSync(a.destino, 'x');
  return { ok: true, arquivo: a.destino };
}

(async () => {
  const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 2000, apagarPasta: false, pastaDoPedido: id => path.join(BASE, id), pausado: () => pausa });
  const novo = id => { pedidos.set(id, { status: 'pendentePc', tipo: 'fiscal', relatorio: 'entradas', codigo: 40, competencia: '2026-10', ate: '2026-10', criadoEm: new Date().toISOString() }); fila.chegou(id); };
  novo('a');
  await espera(150);
  pausa = true;                // o Vitor pausou com o pedido rodando
  await espera(3000);
  const inicioAntes = pedidos.get('a').inicioEm;
  pausa = false;               // play: o prazo começa do zero
  await fila.ocioso();
  assert.strictEqual(pedidos.get('a').status, 'pronto', 'caiu por tempo pausado: ' + pedidos.get('a').erro);
  assert.ok(marcas.includes('a: pausado pelo Vitor'), marcas.join(' | '));
  assert.notStrictEqual(pedidos.get('a').inicioEm, inicioAntes, 'o início não recomeçou no play: ' + marcas.join(' | '));

  // chegou com o robô pausado: espera marcado, e roda no play
  pausa = true;
  novo('b');
  await espera(300);
  assert.strictEqual(pedidos.get('b').status, 'pendentePc');
  assert.strictEqual(pedidos.get('b').esperandoContabil, 'pausado pelo Vitor');
  pausa = false;
  fila.retomar();
  await espera(50);
  pausa = true; await espera(2500); pausa = false;   // pausa de novo no meio, mais que o limite
  await fila.ocioso();
  assert.strictEqual(pedidos.get('b').status, 'pronto', pedidos.get('b').erro);
  assert.strictEqual(pedidos.get('b').esperandoContabil, '');
  console.log('pausa e cronômetro (a fila): ok');
})().catch(e => { console.error(e); process.exit(1); });
