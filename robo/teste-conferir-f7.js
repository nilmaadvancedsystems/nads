// Teste do F7 conferido no razão (21/12/2026, a RENATA da 429: o robô disse "F7 em 3 de 3" e uma linha ficou aberta). Sem o
// Contábil: um roteiro de mentira que guarda quais linhas estão conciliadas, "perde" o F7 de uma linha na primeira vez e exporta o
// razão com a Status conciliação. Prova que a fila confere, dá F7 de novo só na que ficou aberta e diz a verdade.
// Rodar: node robo/teste-conferir-f7.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const XLSX = require('xlsx');
const cr = require('./conferir-rescisao');
const { criarFilaAlterdata, linhasAbertasDoF7 } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-f7-'));

// ── a parte pura: data, lado e valor; o valor repetido conta por linha
{
  const linhas = [
    { data: { d: 14, m: 7, a: 2026 }, valor: -274.65, status: 'Conciliação manual' },
    { data: { d: 18, m: 9, a: 2026 }, valor: -363.69, status: 'Não conciliado' },
    { data: { d: 9, m: 10, a: 2026 }, valor: 638.34, status: 'Não conciliado' },
    { data: { d: 9, m: 10, a: 2026 }, valor: 638.34, status: 'Conciliação manual' },
  ];
  const itens = [
    { data: '14/07/2026', valor: '274,65', lado: 'D' },
    { data: '18/09/2026', valor: '363,69', lado: 'D' },
    { data: '09/10/2026', valor: '638,34', lado: 'C' },
    { data: '09/10/2026', valor: '638,34', lado: 'C' },
  ];
  const fora = linhasAbertasDoF7(itens, linhas, cr);
  assert.deepStrictEqual(fora.map(x => x.data + ' ' + x.lado), ['18/09/2026 D', '09/10/2026 C'], 'só as que o razão mostra abertas, uma por linha');
  assert.strictEqual(linhasAbertasDoF7([{ data: '18/09/2026', valor: '363,69', lado: 'C' }], linhas, cr).length, 0, 'o lado conta');
}

// ── a fila: o roteiro perde o F7 da linha de 638,34 na 1ª vez (perder = 1) ou sempre (perder = 99)
const pedidos = new Map();
const banco = {
  async ler(id) { const p = pedidos.get(id); return p ? { ...p } : null; },
  async pegar(id) { const p = pedidos.get(id); if (!p || !['pendente', 'pendentePc'].includes(p.status)) return null; pedidos.set(id, { ...p, status: 'trabalhando' }); return { ...p }; },
  async atualizar(id, campos) { pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async gravarArquivo() { return { partes: 1 }; },
  async prontoIgual() { return null; },
};
const RAZAO = [
  ['14/07/2026', -274.65], ['18/09/2026', -363.69], ['09/10/2026', 638.34],
];
let conciliadas, perder, f7s;
async function rodar(rel, a) {
  if (a.lancamento && a.lancamento.acao === 'conciliar') {
    f7s.push(a.lancamento.itens.length);
    for (const it of a.lancamento.itens) {
      if (it.valor === '638,34' && perder > 0) { perder--; continue; }
      conciliadas.add(it.data + '|' + it.valor);
    }
    return { ok: true, conciliados: a.lancamento.itens.length, falhas: [] };   // o roteiro sempre diz que fez todas
  }
  const cab = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo'];
  const rows = [cab, ...RAZAO.map(([d, v]) => ['', conciliadas.has(d + '|' + Math.abs(v).toFixed(2).replace('.', ',')) ? 'Conciliação manual' : 'Não conciliado', d, '', '', '', v, '', '', ''])];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'r');
  XLSX.writeFile(wb, a.destino, { bookType: 'biff8' });
  return { ok: true, arquivo: a.destino };
}
const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 5000, apagarPasta: false, pastaDoPedido: id => path.join(BASE, id) });
const pedido = () => ({
  status: 'pendente', tipo: 'razaoConta', codigo: 429, conta: '12798', competencia: '2026-01', ate: '2026-11', criadoEm: new Date().toISOString(),
  lancamento: { acao: 'conciliar', itens: [
    { data: '14/07/2026', valor: '274,65', lado: 'D', linha: 1, status: 'Não conciliado' },
    { data: '18/09/2026', valor: '363,69', lado: 'D', linha: 1, status: 'Não conciliado' },
    { data: '09/10/2026', valor: '638,34', lado: 'C', linha: 1, status: 'Não conciliado' },
  ] },
});

(async () => {
  conciliadas = new Set(); perder = 1; f7s = [];
  pedidos.set('a', pedido()); fila.chegou('a'); await fila.ocioso();
  let p = pedidos.get('a');
  assert.strictEqual(p.status, 'pronto', p.erro);
  assert.deepStrictEqual(f7s, [3, 1], 'o F7 de novo só na linha que ficou aberta');
  assert.match(p.resultado, /F7 em 3 de 3 linhas/);
  assert.strictEqual(conciliadas.size, 3);

  conciliadas = new Set(); perder = 99; f7s = [];
  pedidos.set('b', pedido()); fila.chegou('b'); await fila.ocioso();
  p = pedidos.get('b');
  assert.strictEqual(p.status, 'erro', 'a linha que não concilia nem de novo vira erro, não "3 de 3"');
  assert.match(p.erro, /2 de 3; continuam sem conciliar: 09\/10\/2026 C 638,34/);
  assert.deepStrictEqual(f7s, [3, 1], 'tenta de novo uma vez só');

  conciliadas = new Set(); perder = 0; f7s = [];
  pedidos.set('c', pedido()); fila.chegou('c'); await fila.ocioso();
  assert.strictEqual(pedidos.get('c').status, 'pronto');
  assert.deepStrictEqual(f7s, [3], 'tudo conciliado: nenhum F7 a mais');
  console.log('ok: o F7 linha a linha é conferido no razão');
})().catch(e => { console.error(e); process.exit(1); });
