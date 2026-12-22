'use strict';
// A regra do cliente que fecha dia credor (cliente-credor.js), com nomes e valores inventados.
const assert = require('assert');
const cc = require('./cliente-credor');
const D = t => { const [d, m, a] = t.split('/').map(Number); return { d, m, a }; };
const nota = (data, valor, n) => ({ data: D(data), contrapartida: '40101', valor: -valor, historico: 'Pelas vendas de mercadorias a prazo conforme Nota Fiscal Eletronica n° ' + n + '-11122233344-CLIENTE TESTE', status: 'Não conciliado' });
const rec = (data, valor, contra, h) => ({ data: D(data), contrapartida: contra, valor, historico: h || 'Recebimento de clientes 1-11122233344-CLIENTE TESTE', status: 'Não conciliado' });
const base = { conta: '30001', adiantamento: '12522', juros: '42001', caixa: '10101', bancos: ['10509'], ano: 2026 };
const p = o => cc.decidir({ ...base, ...o });
const total = (r, lado, conta) => r.lancamentos.filter(x => x[lado] === conta).reduce((a, x) => a + x.cent, 0);

// 1. intocável; 2. fora do ano; 3. certo; 4. pago a mais
assert.equal(p({ linhas: [rec('02/02/2026', 10, '10509')], intocaveis: ['30001'] }).caso, 'intocavel');
assert.equal(p({ linhas: [nota('31/12/2025', 10, 1)] }).caso, 'foraDoAno');
assert.equal(p({ linhas: [nota('01/02/2026', 10, 1), rec('02/02/2026', 10, '10509')] }).caso, 'certo');
assert.equal(p({ linhas: [nota('01/02/2026', 10, 1), rec('02/02/2026', 12, '10509')] }).caso, 'pagoAMais');

// 5a. recebeu do banco antes da nota: vai para o adiantamento e paga nota a nota, com parcial
let r = p({ linhas: [rec('02/02/2026', 100, '10509'), nota('05/02/2026', 60, 1), nota('07/02/2026', 70, 2)], historicoDoBanco: () => 'PIX RECEBIDO TESTE' });
assert.equal(r.caso, 'refazer');
assert.equal(r.excluir.length, 1);
assert.deepEqual(r.lancamentos.map(x => [x.debito, x.credito, x.data, x.cent]), [['10509', '12522', '2026-02-02', 10000], ['12522', '30001', '2026-02-05', 6000], ['12522', '30001', '2026-02-07', 4000]]);
assert.equal(r.lancamentos[0].historico, 'PIX RECEBIDO TESTE');
assert.match(r.lancamentos[2].historico, /^Pela baixa parcial do adiantamento conf NF 2-/);
assert.equal(r.saldoFinal, -3000);

// 5b. já estava no adiantamento: só a baixa é refeita, e o saldo anterior é pago primeiro
r = p({ linhas: [rec('02/02/2026', 100, '12522'), nota('05/02/2026', 90, 1)], saldoAnterior: -2000, creditosQueFicam: [{ data: '2026-01-30', cent: 10000 }] });
assert.equal(r.caso, 'refazer');
assert.equal(total(r, 'credito', '12522'), 0);
assert.match(r.lancamentos[0].historico, /saldo anterior de 2025/);

// 5c. múltiplo sem partidas para; 5d. com juros, o juro volta contra o banco; 5e. conta desconhecida; 5f. centavos do Caixa
const mult = [rec('02/02/2026', 100, ''), nota('05/02/2026', 100, 1)];
assert.equal(p({ linhas: mult }).caso, 'semPartidas');
r = p({ linhas: mult, partidas: () => [{ conta: '10509', cent: 10050 }, { conta: '42001', cent: 50 }] });
assert.equal(r.caso, 'refazer');
assert.equal(total(r, 'credito', '42001'), 50);
assert.equal(total(r, 'debito', '10509'), 10050);
assert.equal(p({ linhas: mult, partidas: () => [{ conta: '10509', cent: 9000 }] }).caso, 'semPartidas');
assert.equal(p({ linhas: [rec('02/02/2026', 100, '55555'), nota('05/02/2026', 100, 1)] }).caso, 'contaDesconhecida');
r = p({ linhas: mult, partidas: () => [{ conta: '10509', cent: 9999 }, { conta: '10101', cent: 1 }] });
assert.equal(r.caso, 'refazer');
assert.equal(total(r, 'debito', '10101'), 0);

// 6. o adiantamento ficaria devedor (o crédito que deveria estar lá não está): para
assert.equal(p({ linhas: [rec('02/02/2026', 100, '12522'), nota('05/02/2026', 100, 1)], creditosQueFicam: [] }).lancamentos.length, 0);

// a pesquisa da exclusão pega só os recebimentos, nunca as notas
assert.equal(cc.pesquisaQuePegaSo([{ historico: 'Recebimento de clientes 1-A' }, { historico: 'Recebimento de clientes 2-A' }], [{ historico: 'Pelas vendas de mercadorias' }]), 'recebimento de clientes');
assert.equal(cc.pesquisaQuePegaSo([{ historico: 'Recebimento de clientes 1' }], [{ historico: 'Recebimento de clientes 9' }]), null);

// o F7: a soma da "Conciliação manual" tem de dar 0,00
const c = v => ({ data: D('01/02/2026'), valor: v, status: 'Conciliação manual' });
assert.equal(cc.f7Certo([c(10), c(-10)]).certo, true);
assert.equal(cc.f7Certo([c(10), c(-9.99)]).certo, false);
assert.deepEqual(cc.abertasDoF7([rec('02/02/2026', 10, '1'), nota('03/02/2026', 10, 1), nota('04/02/2026', 5, 2)]).map(l => l.valor), [-5]);
assert.equal(cc.abertasDoF7([rec('02/02/2026', 10, '1')]), null);
// a pesquisa pelo valor acha também o saldo: a linha certa é a segunda
const lp = [{ ...rec('15/06/2026', 70.29, '12522'), saldo: -188.5 }, { ...nota('19/08/2026', 188.5, 1), saldo: -1416.52 }];
assert.equal(cc.linhaNaPesquisa(lp, lp[1]), 2);
assert.equal(cc.linhaNaPesquisa(lp, lp[0]), 1);
console.log('cliente-credor: ok');
