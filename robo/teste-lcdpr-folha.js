// O teste da folha do DP para o LCDPR (lcdpr-folha.js): node robo/teste-lcdpr-folha.js. Valores fictícios.
'use strict';
const assert = require('assert');
const { itensDaFolha, montarDoc, conferirGuia } = require('./lcdpr-folha');

const eventos = new Map([['1', 'Salário'], ['2', 'INSS'], ['3', 'FGTS em Folha'], ['4', 'FGTS em Férias'], ['5', 'Multa FGTS'], ['6', 'FGTS Mês da Rescisão'], ['7', 'FGTS 13º Salário (Adiantamento)'], ['8', 'FGTS 13º Salário'], ['9', 'FGTS Novo'], ['10', 'Ajuste FGTS 13º (Adiantamento)'], ['11', 'FGTS Aviso Prévio Indenizado']]);
const l = (tpprocesso, dtinicial, dtpagamento, idevento, vlevento, o = {}) => ({ tpprocesso, dtinicial: dtinicial + ' 00:00:00', dtpagamento, tpevento: 'A', stpagamento: 'A', idevento, vlevento: String(vlevento), ...o });
const D = { tpevento: 'D' }, N = { stpagamento: 'N' };
const folha = (c, pago, v) => [l('M', c + '-01', pago, '1', v), l('M', c + '-01', pago, '2', v / 10, D), l('M', c + '-01', pago, '3', v * 0.08, N)];
const quatro = (c, pago) => [[62, 1000], [226, 2000], [228, 3000], [555, 4000]].map(([cod, v]) => [cod, folha(c, pago, v)]);
const rodar = (linhas, o = {}) => itensDaFolha({ linhas: new Map(linhas), eventos, ano: '2026', lidoEm: '2026-12-07', ...o });

// a folha: uma por fazenda, no imóvel dela; a guia do FGTS: uma só, com as quatro
let r = rodar(quatro('2026-08', '2026-09-04'));
assert.deepStrictEqual(r.itens.map(i => [i.id, i.imovel, i.data, i.valor]), [
  ['folha-226-2026-08-2026-09-04', '003', '2026-09-04', 1800], ['folha-228-2026-08-2026-09-04', '002', '2026-09-04', 2700], ['folha-555-2026-08-2026-09-04', '007', '2026-09-04', 3600],
  ['folha-62-2026-08-2026-09-04', '001', '2026-09-04', 900], ['fgts-2026-08', '001', '2026-09-20', 800],
]);
assert.ok(!r.itens.some(i => i.conferir));

// vale o ano em que pagou: a folha de dez/2025 paga em janeiro entra, a de dez/2026 não; nem o pagamento depois do backup
assert.deepStrictEqual(rodar(quatro('2025-12', '2026-01-05')).itens.map(i => i.tipo), ['folha', 'folha', 'folha', 'folha', 'fgts']);
assert.deepStrictEqual(rodar(quatro('2026-12', '2027-01-05')).itens, []);
assert.deepStrictEqual(rodar(quatro('2026-11', '2026-12-08')).itens.map(i => i.id), ['fgts-2026-11']);

// o FGTS da 2ª parcela do 13º soma na guia de dezembro
const dez = quatro('2025-12', '2026-01-05');
dez[0][1].push(l('2', '2025-12-01', '2025-12-19', '1', 500), l('2', '2025-12-01', '2025-12-19', '8', 40, N));
assert.deepStrictEqual(rodar(dez).itens.filter(i => i.tipo !== 'folha').map(i => [i.id, i.data, i.valor]), [['fgts-2025-12', '2026-01-20', 840]]);

// o ajuste do 13º e o FGTS do aviso prévio não somam: só marcam a guia para conferir
for (const [processo, evento] of [['2', '10'], ['R', '11']]) {
  const q = quatro('2025-12', '2026-01-05');
  q[0][1].push(l(processo, '2025-12-01', '2025-12-19', evento, 5, N));
  const g = rodar(q).itens.find(i => i.tipo === 'fgts');
  assert.deepStrictEqual([g.valor, g.conferir], [800, true]);
}

// as férias que atravessam o mês: um pagamento só
const base = quatro('2026-08', '2026-09-04');
base[0][1].push(l('F', '2026-08-20', '2026-08-18', '1', 300), l('F', '2026-09-01', '2026-08-18', '1', 100), l('F', '2026-08-20', '2026-08-18', '4', 32, N));
r = rodar(base);
assert.deepStrictEqual(r.itens[0], { id: 'ferias-62-2026-08-18', tipo: 'ferias', imovel: '001', competencia: '2026-08', data: '2026-08-18', valor: 400 });
assert.strictEqual(r.itens.find(i => i.tipo === 'fgts').valor, 832);

// a rescisão: o líquido, a multa à parte e a guia do mês para conferir (sem somar o FGTS dela)
base[1][1].push(l('R', '2026-08-25', '2026-08-28', '1', 500), l('R', '2026-08-25', '2026-08-28', '5', 200, N), l('R', '2026-08-25', '2026-08-28', '6', 40, N));
r = rodar(base);
assert.strictEqual(r.itens.find(i => i.tipo === 'rescisao').valor, 500);
assert.deepStrictEqual(r.itens.find(i => i.tipo === 'multa'), { id: 'multa-226-2026-08', tipo: 'multa', imovel: '003', competencia: '2026-08', data: '2026-09-20', valor: 200 });
assert.deepStrictEqual([r.itens.find(i => i.tipo === 'fgts').valor, r.itens.find(i => i.tipo === 'fgts').conferir], [832, true]);

// sem a folha de uma fazenda, a guia não sai; evento novo ou tipo estranho param tudo
assert.deepStrictEqual(rodar([...quatro('2026-08', '2026-09-04').slice(0, 3), [555, []]]).incompletas, ['2026-08']);
assert.throws(() => rodar([[62, [l('2', '2026-11-01', '2026-12-01', '9', 1, N)]]]), /não conhece: "fgts novo"/);
assert.throws(() => rodar([[62, [l('M', '2026-08-01', '2026-09-04', '1', 1, { tpevento: 'X' })]]]), /desconhecido/);

// a guia oficial
conferirGuia(r.itens, '2026-08=832.00');
conferirGuia(r.itens, '');
assert.throws(() => conferirGuia(r.itens, '2026-08=833'), /não bate/);
assert.throws(() => conferirGuia(r.itens, '2026-07=832'), /não bate/);
const doc = montarDoc('2026', r.itens, { geradoEm: 'x', origem: 'y' });
assert.deepStrictEqual(JSON.parse(doc.json), r.itens);
console.log('teste-lcdpr-folha: ok');
