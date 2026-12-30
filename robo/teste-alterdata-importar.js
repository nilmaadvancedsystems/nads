// Teste da importação de lançamentos na fila do Alterdata (06/11/2026): node robo/teste-alterdata-importar.js
// Sem o Contábil: um banco em memória e um roteiro de mentira. Prova que:
//   1. o pedido 'importar' grava a planilha na pasta do pedido, roda o roteiro com a empresa, o lote e o arquivo, fica
//      pronto com o que o Alterdata respondeu e a pasta é apagada;
//   2. a mesma planilha na mesma empresa não é importada de novo (mesmoQue), mesmo pedida outra vez;
//   3. a recusa do Alterdata (a data de trava) vira erro com o motivo;
//   5. a que falhou depois do Concluir, sem resposta, pode ter entrado: a mesma planilha só vai de novo com a pessoa dizendo que
//      conferiu; a cancelada no meio que terminou fica pronta; ao religar, o que pode ter gravado não volta para a fila;
//   4. sem lote ou com a planilha vazia, nem roda.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarFilaAlterdata, aoReligar, igualJaImportado } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-importar-'));
const pedidos = new Map();
const banco = {
  async ler(id) { const p = pedidos.get(id); return p ? { ...p } : null; },
  async pegar(id) { const p = pedidos.get(id); if (!p || p.status !== 'pendente') return null; pedidos.set(id, { ...p, status: 'trabalhando' }); return { ...p }; },
  async atualizar(id, campos) { pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async importadoIgual(id, codigo, sha256) {
    return igualJaImportado([...pedidos].filter(([, o]) => o.codigo === codigo).map(([oid, o]) => ({ ...o, id: oid })), id, sha256);
  },
};
const chamadas = [];
const vezes = {}, DEPOIS = {};   // o roteiro de cada empresa inventada
async function rodar(rel, a, passo) {
  assert.strictEqual(rel, 'importar');
  await passo('abrindo Lançamentos → Importação financeira');
  const bytes = fs.readFileSync(a.destino);
  if (DEPOIS[a.codigo]) { vezes[a.codigo] = (vezes[a.codigo] || 0) + 1; return DEPOIS[a.codigo](passo); }
  chamadas.push({ codigo: a.codigo, lote: a.lote, tamanho: bytes.length, pasta: path.dirname(a.destino) });
  if (bytes[0] === 2) return { ok: false, erro: 'o Alterdata não importou: data menor ou igual a data de trava contábil: 5. Não teve importação de lançamentos.', mensagens: ['Não teve importação de lançamentos.'] };
  return { ok: true, empresa: 'EMPRESA TESTE', mensagens: ['Importação concluída.'] };
}
const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 2000, pastaDoPedido: id => path.join(BASE, id) });
const planilha = n => Buffer.alloc(4608, n).toString('base64');
const novo = (id, campos) => { pedidos.set(id, { status: 'pendente', tipo: 'importar', codigo: 292, lote: 'Creditor 11/2025', planilha: planilha(1), criadoEm: new Date().toISOString(), ...campos }); fila.chegou(id); };

(async () => {
  novo('a');
  novo('b');                                   // a mesma planilha de novo
  novo('c', { planilha: planilha(2), lote: 'travado' });
  novo('d', { lote: '' });
  novo('e', { planilha: '' });
  await fila.ocioso();

  const a = pedidos.get('a');
  assert.strictEqual(a.status, 'pronto');
  assert.strictEqual(a.resultado, 'Importação concluída.');
  assert.strictEqual(a.andamento.pct, 100);
  assert.ok(a.sha256 && a.sha256.length === 64);
  assert.ok(!fs.existsSync(chamadas[0].pasta), 'a pasta do pedido devia ter sido apagada');
  // desde 04/12/2026 o lote é o MOVIMENTO do ano (sem data na planilha, o de hoje)
  const MOVIMENTO = 'MOVIMENTO ' + new Date().getFullYear();
  assert.deepStrictEqual(chamadas[0], { codigo: 292, lote: MOVIMENTO, tamanho: 4608, pasta: chamadas[0].pasta });

  const b = pedidos.get('b');
  assert.strictEqual(b.status, 'pronto');
  assert.strictEqual(b.mesmoQue, 'a');
  assert.strictEqual(chamadas.length, 2, 'a mesma planilha rodou duas vezes');

  const c = pedidos.get('c');
  assert.strictEqual(c.status, 'erro');
  assert.match(c.erro, /trava contábil/);

  assert.strictEqual(pedidos.get('d').status, 'erro');
  assert.match(pedidos.get('d').erro, /lote/);
  assert.strictEqual(pedidos.get('e').status, 'erro');
  assert.match(pedidos.get('e').erro, /vazia/);
  assert.strictEqual(chamadas.length, 2);

  // 5 min sem resposta depois do Concluir: não vai de novo sem conferir, nem o que já esperava na fila
  const passado = '2026-01-01T00:00:00.000Z', futuro = () => new Date(Date.now() + 1000).toISOString();
  DEPOIS[901] = async passo => { await passo('importando no Alterdata'); return { ok: false, concluiu: true, erro: 'a importação não terminou em 5 min' }; };
  novo('t1', { codigo: 901 }); novo('t2', { codigo: 901, origem: 'teste · conferido', criadoEm: passado });
  await fila.ocioso();
  assert.deepStrictEqual([pedidos.get('t1').status, pedidos.get('t1').podeTerImportado, vezes[901]], ['erro', true, 1]);
  assert.match(pedidos.get('t1').erro, /pode ter importado; confira o lote/);
  assert.deepStrictEqual([pedidos.get('t2').status, pedidos.get('t2').podeTerImportado], ['erro', true]);
  novo('t3', { codigo: 901, origem: 'teste', criadoEm: futuro() });
  await fila.ocioso();
  assert.strictEqual(vezes[901], 1, 'sem a pessoa conferir, a mesma planilha rodou de novo');
  assert.match(pedidos.get('t3').erro, /pode já ter entrado/);
  DEPOIS[901] = async () => ({ ok: true, mensagens: [] });
  novo('t4', { codigo: 901, origem: 'teste · conferido', criadoEm: futuro() });
  await fila.ocioso();
  assert.deepStrictEqual([pedidos.get('t4').status, vezes[901]], ['pronto', 2]);
  novo('t5', { codigo: 901, origem: 'teste · conferido', criadoEm: futuro() });
  await fila.ocioso();
  assert.deepStrictEqual([pedidos.get('t5').mesmoQue, vezes[901]], ['t4', 2]);

  // o prazo da fila e o Python que caiu não trazem o sinal: vale o passo; o erro do ambiente depois do Concluir não volta para a fila
  DEPOIS[902] = async passo => { await passo('importando no Alterdata'); return new Promise(() => {}); };
  DEPOIS[903] = async passo => { await passo('importando no Alterdata'); return { ok: false, erro: 'o roteiro parou: SendInput() inserted only 0 events' }; };
  // a resposta do Alterdata, e o que parou antes do Concluir, continuam livres para repetir
  DEPOIS[904] = async passo => { await passo('importando no Alterdata'); return { ok: false, concluiu: false, erro: 'o Alterdata não importou: Não teve importação de lançamentos.' }; };
  DEPOIS[905] = async passo => { await passo('layout TESTE'); return { ok: false, concluiu: false, erro: 'a tela não ficou como devia' }; };
  for (const c of [902, 903, 904, 905]) novo('c' + c, { codigo: c });
  await fila.ocioso();
  assert.deepStrictEqual([902, 903, 904, 905].map(c => [pedidos.get('c' + c).status, !!pedidos.get('c' + c).podeTerImportado]), [['erro', true], ['erro', true], ['erro', false], ['erro', false]]);
  novo('c904b', { codigo: 904 }); await fila.ocioso();
  assert.strictEqual(vezes[904], 2, 'a recusa do Alterdata tem de poder repetir');

  // cancelado no meio: a importação que terminou fica pronta, e a mesma planilha não entra outra vez
  const cancelar = id => pedidos.set(id, { ...pedidos.get(id), status: 'cancelado' });
  DEPOIS[906] = async () => { cancelar('x1'); return { ok: true, mensagens: ['Importação concluída.'] }; };
  DEPOIS[907] = async passo => { await passo('importando no Alterdata'); cancelar('x3'); return { ok: false, concluiu: true, erro: 'a janela da importação fechou sem mostrar o resultado' }; };
  novo('x1', { codigo: 906 }); novo('x2', { codigo: 906 }); novo('x3', { codigo: 907 });
  await fila.ocioso();
  assert.strictEqual(pedidos.get('x1').status, 'pronto');
  assert.match(pedidos.get('x1').resultado, /^cancelado no meio, mas a importação já tinha terminado/);
  assert.deepStrictEqual([pedidos.get('x2').mesmoQue, vezes[906]], ['x1', 1]);
  assert.deepStrictEqual([pedidos.get('x3').status, pedidos.get('x3').podeTerImportado], ['cancelado', true]);

  // o robô reiniciou no meio
  const passos = (...n) => n.map(nome => ({ nome }));
  const volta = (p, onde = 'pc-teste') => aoReligar({ status: 'trabalhando', ...p }, onde);
  assert.deepStrictEqual(volta({ tipo: 'importar', passos: passos('empresa 292', 'lote "X"') }), { status: 'pendentePc', tentativas: 1, passos: [] });
  assert.strictEqual(volta({ tipo: 'importar', passos: passos('empresa 292', 'layout TESTE', 'importando no Alterdata') }).podeTerImportado, true);
  assert.strictEqual(volta({ tipo: 'importar', passos: passos('layout TESTE') }).status, 'erro', 'o passo do Concluir pode ter se perdido');
  const inserir = { tipo: 'razaoConta', lancamento: { acao: 'inserir' } };
  assert.match(volta({ ...inserir, passos: passos('data 01/01/2026, valor 1,00', 'gravando: D 1 / C 2') }).erro, /confira no Alterdata/);
  assert.strictEqual(volta({ ...inserir, passos: passos('consultando') }).status, 'pendentePc');
  assert.strictEqual(volta({ tipo: 'razaoConta', passos: passos('gravando (CAIXA)') }, 'servidor').status, 'pendente');
  assert.strictEqual(volta({ tipo: 'mensal', tentativas: 1 }).status, 'erro');
  assert.strictEqual(volta({ tipo: 'sciImportar' }).comecou, true);
  assert.strictEqual(volta({ tipo: 'integracaoContabil' }).status, 'erro');
  fs.rmSync(BASE, { recursive: true, force: true });
  console.log('ok: importou 1, não repetiu a mesma planilha, a trava virou erro, sem lote/planilha nem rodou');
})().catch(e => { console.error(e); process.exit(1); });
