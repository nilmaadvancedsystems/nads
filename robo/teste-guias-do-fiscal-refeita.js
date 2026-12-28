// A guia refeita no mesmo mês ganha " (1)" do arquivador e tem de aparecer na lista no lugar da antiga (28/12/2026).
// Rode:  node teste-guias-do-fiscal-refeita.js   (sem rede e sem banco)
'use strict';
// as dependências de fora (firebase-admin) que faltarem nesta máquina viram um módulo vazio só aqui
const Module = require('module');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const G = require('./guias-do-fiscal');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}

igual('o segundo DAS do mês', G.competenciaDoNome('10-2026 (1).pdf'), '2026-10');
igual('a DARF repetida', G.competenciaDoNome('10-2026 - DARF INSS - VALOR 10,00 (2).pdf'), '2026-10');
igual('o (1) com o resto do nome', G.competenciaDoNome('10-2026 (1) - DARF INSS.pdf'), '2026-10');
igual('outro texto entre parênteses continua de fora', G.competenciaDoNome('10-2026 (rascunho).pdf'), null);

const D = [{ t: 'd', i: 'f', n: 'FISCAL' }, { t: 'd', i: 's', n: 'SIMPLES NACIONAL' }, { t: 'd', i: 'das', n: '01. DAS' }];
const onde = ['FISCAL', 'SIMPLES NACIONAL', '01. DAS'];
const naLista = arquivos => {
  const itens = D.concat(arquivos.map(a => ({ t: 'f', s: 1, ...a })));
  const m = G.guiasDoFiscalNaPasta(itens, 'raiz', () => new Map(itens.filter(x => x.t === 'f').map(x => [x.i, onde.concat(x.n)])), x => x);
  return (m.get('2026-10') || []).map(x => x.i);
};
const velha = { i: 'v', n: '10-2026.pdf', m: '2026-11-05' }, nova = { i: 'n', n: '10-2026 (1).pdf', m: '2026-11-18' };
igual('só a refeita', naLista([velha, nova]), ['n']);
igual('em qualquer ordem', naLista([nova, velha]), ['n']);
igual('sem a data, a do número maior', naLista([{ ...nova, m: '' }, { ...velha, m: '' }]), ['n']);
igual('guias diferentes ficam as duas', naLista([velha, { i: 'd', n: '10-2026 - DARF INSS - VALOR 10,00.pdf', m: '2026-11-18' }]).length, 2);

console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' verificações' : 'OK - ' + total + ' verificações');
process.exit(falhas ? 1 : 0);
