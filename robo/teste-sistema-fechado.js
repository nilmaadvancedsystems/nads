'use strict';
// node robo/teste-sistema-fechado.js — o sistema fechado (10/12/2026, Vitor: "te ensinei a abrir um sistema se ele estiver fechado;
// tenta de novo a requisição depois de 30 s"): o pedido do Fiscal que acha o Fiscal fechado abre pelo WPHD (abrirPrograma), espera e
// roda de novo; na tela de login sem entrar, termina com o erro, sem tentar de novo. E o 'wphd' e o 'fechar' (23/12/2026).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarFilaAlterdata } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-fechado-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
const pedidos = new Map();
const banco = {
  async ler(id) { await espera(1); const p = pedidos.get(id); return p ? { ...p } : null; },
  async pegar(id) { const p = pedidos.get(id); if (!p || !['pendente', 'pendentePc'].includes(p.status)) return null; pedidos.set(id, { ...p, status: 'trabalhando' }); return { ...p }; },
  async atualizar(id, campos) { pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async gravarArquivo() { return { partes: 1 }; },
  async prontoIgual() { return null; },
};
let fiscalAberto = false, comLogin = false, jaFechou = false;
const chamadas = [];
async function rodar(rel, a, passo) {
  await passo('roteiro ' + rel);
  chamadas.push(rel + (a.programa ? ' ' + a.programa : ''));
  if (rel === 'abrirPrograma') {
    if (a.programa === 'fechar') { const f = jaFechou ? [] : ['wcont.exe', 'wphd.exe']; jaFechou = true; return { ok: true, fechados: f }; }
    if (comLogin) return { ok: false, erro: 'o Fiscal abriu na tela de login: entre nele (o robô não digita senha) e peça de novo' };
    fiscalAberto = true;
    return { ok: true, janela: 'Fiscal' };
  }
  if (!fiscalAberto) return { ok: false, erro: 'o Alterdata Fiscal não está aberto e logado neste PC (e o robô não tem a credencial para entrar): abra o Fiscal, entre e peça de novo' };
  fs.mkdirSync(path.dirname(a.destino), { recursive: true });
  fs.writeFileSync(a.destino, 'x');
  return { ok: true, arquivo: a.destino };
}

(async () => {
  const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 5000, apagarPasta: false, pastaDoPedido: id => path.join(BASE, id), esperaAbrirMs: 50 });
  const novo = id => { pedidos.set(id, { status: 'pendentePc', tipo: 'fiscal', relatorio: 'entradas', codigo: 40, competencia: '2026-10', ate: '2026-10', criadoEm: new Date().toISOString() }); fila.chegou(id); };
  novo('a');
  await fila.ocioso();
  assert.strictEqual(pedidos.get('a').status, 'pronto', pedidos.get('a').erro);
  assert.deepStrictEqual(chamadas, ['fiscal', 'abrirPrograma fiscal', 'fiscal']);

  // fechado de novo e o WPHD abre na tela de login: termina com o erro, uma tentativa só
  fiscalAberto = false; comLogin = true; chamadas.length = 0;
  novo('b');
  await fila.ocioso();
  assert.strictEqual(pedidos.get('b').status, 'erro');
  assert.ok(/tela de login/.test(pedidos.get('b').erro), pedidos.get('b').erro);
  assert.deepStrictEqual(chamadas, ['fiscal', 'abrirPrograma fiscal']);

  // 23/12/2026: 'wphd' só abre o WPHD; 'fechar' encerra tudo e diz o que fechou; o programa fora da lista nem roda
  comLogin = false;
  const abrir = async (id, programa) => { chamadas.length = 0; pedidos.set(id, { status: 'pendentePc', tipo: 'abrirPrograma', programa, criadoEm: new Date().toISOString() }); fila.chegou(id); await fila.ocioso(); return pedidos.get(id); };
  assert.strictEqual((await abrir('c', 'wphd')).status, 'pronto');
  assert.deepStrictEqual(chamadas, ['abrirPrograma wphd']);
  assert.strictEqual((await abrir('d', 'fechar')).resultado, 'fechei: wcont.exe, wphd.exe');
  assert.strictEqual((await abrir('e', 'fechar')).resultado, 'já estava tudo fechado');
  assert.strictEqual((await abrir('f', 'explorer')).status, 'erro');
  assert.deepStrictEqual(chamadas, []);
  // "reinicia o contabil": só com a marca na empresa, e só para o Contábil; sem ela, só abre
  const reiniciar = async (id, programa) => { chamadas.length = 0; pedidos.set(id, { status: 'pendentePc', tipo: 'abrirPrograma', programa, empresa: 'reiniciar', criadoEm: new Date().toISOString() }); fila.chegou(id); await fila.ocioso(); return chamadas.slice(); };
  assert.deepStrictEqual(await reiniciar('r1', 'contabil'), ['abrirPrograma reiniciar-contabil']);
  assert.deepStrictEqual(await reiniciar('r2', 'fiscal'), ['abrirPrograma fiscal']);
  await abrir('r3', 'contabil');
  assert.deepStrictEqual(chamadas, ['abrirPrograma contabil']);
  comLogin = true;
  const g = await abrir('g', 'wphd');
  assert.strictEqual(g.status, 'erro');
  assert.deepStrictEqual(chamadas, ['abrirPrograma wphd'], 'o login recusado não roda de novo');

  // o fechar nunca começa com outro pedido andando, nem o que só espera o sistema (o revezamento)
  const cx = require('./alterdata-fila').cabeJunto;
  for (const tipo of ['razaoConta', 'fiscal', 'olhar']) assert.ok(!cx({ tipo, codigo: 40, programas: ['contabil'] }, { tipo: 'abrirPrograma', programas: null }), tipo);
  console.log('sistema fechado (a fila): ok');
})().catch(e => { console.error(e); process.exit(1); });
