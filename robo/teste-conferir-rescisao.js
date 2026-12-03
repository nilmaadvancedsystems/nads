'use strict';
// node robo/teste-conferir-rescisao.js — a conferência da rescisão com o caso de 03/12/2026 (os números da 363; o nome é inventado)
const assert = require('assert');
const c = require('./conferir-rescisao');

const { N, trct, L, r21303, r21301 } = require('./teste-conferir-rescisao-dados');

// o TRCT
const fs = c.lerTrct(trct);
assert.strictEqual(fs.length, 1);
const f = fs[0];
assert.strictEqual(f.nome, N);
assert.strictEqual(c.dataTexto(f.afastamento), '22/06/2026');
assert.strictEqual(f.liquido, 406.35);
assert.deepStrictEqual(f.verbas.map(v => v.codigo), ['50', '62', '63', '65', '68', '105.1', '112.1', '112.2', '115.1']);

// a Rescisões a pagar como estava: falta o salário-família, o pagamento pelo caixa saiu 840,11; com as duas correções zera
const a = c.analisar(f, c.lerRazao(r21303));
assert.deepStrictEqual(a.faltando.map(v => v.codigo), ['62']);
assert.strictEqual(a.saldo, -483.29);
assert.deepStrictEqual(a.correcoes.map(x => x.tipo), ['salarioFamilia', 'pagamentoCaixa']);
assert.strictEqual(a.correcoes[1].para, 406.35);
assert.strictEqual(a.saldoDepois, 0);
assert.ok(a.bate.find(v => v.codigo === '50').como.includes('faltas'));
assert.strictEqual(a.aMais.length, 0);

// a Salários a pagar de 06/2026 zera (o salário-família foi pago lá): lançamento novo no último dia do mês
const d = c.decidirSalarioFamilia(f, 49.53, c.lerRazao(r21301));
assert.strictEqual(d.acao, 'inserir');
assert.strictEqual(d.data, '30/06/2026');
// sem o pagamento de 49,53 na Salários, ela sobra o valor: troca a credora
const d2 = c.decidirSalarioFamilia(f, 49.53, c.lerRazao(r21301.slice(0, 4)));
assert.strictEqual(d2.acao, 'editar');

// pelo banco: não corrige o pagamento, só avisa
const banco = r21303.map((r, i) => i === r21303.length - 1 ? L(46204, '11002', 'Banco do Brasil', -840.11, 'Pagamento de Rescisão') : r);
const b = c.analisar(f, c.lerRazao(banco));
assert.deepStrictEqual(b.correcoes.map(x => x.tipo), ['salarioFamilia']);
assert.ok(b.obs[0].includes('banco'));

// já certo: nada a corrigir e zera
const certo = c.lerRazao(r21303).map(l => l.descricao === 'Caixa' ? { ...l, valor: -406.35 } : l).concat([{ data: null, contrapartida: '21401', descricao: 'INSS', valor: 49.53, historico: 'salário família', status: '' }]);
const k = c.analisar(f, certo);
assert.strictEqual(k.faltando.length, 0);
assert.strictEqual(k.correcoes.length, 0);
assert.strictEqual(k.saldo, 0);
console.log('conferir-rescisao: ok');
