// As notas de entrada com a destinação na Área do Cliente (robo/area-cliente-entradas.js), com um banco de mentira e dados inventados:
//   node robo/teste-area-cliente-entradas.js
const assert = require('node:assert/strict');
const core = require('./gerado/danfse');
const R = require('./area-cliente-regras');
const { criarEntradas, queCabe } = require('./area-cliente-entradas');

function banco() {
  const docs = new Map();
  const doc = p => ({
    id: p.split('/').pop(),
    get: async () => ({ exists: docs.has(p), data: () => docs.get(p) }),
    set: async v => { docs.set(p, structuredClone(v)); }, delete: async () => { docs.delete(p); },
    collection: c => ({ doc: id => doc(p + '/' + c + '/' + id) }),
  });
  return { docs, collection: c => ({ doc: id => doc(c + '/' + id) }) };
}
const chave = n => '3126110000000000019155001' + String(n).padStart(9, '0') + '1000000010';
const nota = (n, valor) => ({ tipo: 'NF-e', chave: chave(n), numero: String(n), data: '1' + n + '/11/2026', valor, emitente: { doc: '00000000000191', nome: 'FORNECEDOR ' + n } });
const xml = (n, itens) => '<nfeProc><NFe><infNFe Id="NFe' + chave(n) + '"><ide><nNF>' + n + '</nNF></ide>' + itens.map((i, k) => '<det nItem="' + (k + 1) + '"><prod><xProd>' + i[0] + '</xProd><vProd>' + i[1] + '</vProd></prod></det>').join('') + '</infNFe></NFe></nfeProc>';
const TOKEN = 'abcdefghijklmnopqrstuvwx1234567890ab', COMP = '2026-11';
const esperado = 'resumo/entradas-900-' + COMP;

(async () => {
  const db = banco(), log = [];
  const espelhoDe = t => db.collection('areasCliente').doc(t);
  let gravacoes = 0;
  const gravar = async (t, caminho, dados, tipo) => { R.conferirListaBranca(tipo, dados); const p = 'areasCliente/' + t + '/' + caminho, igual = JSON.stringify(db.docs.get(p)) === JSON.stringify(dados); if (!igual) { db.docs.set(p, structuredClone(dados)); gravacoes++; } return !igual; };
  await espelhoDe(TOKEN).set({ codigos: [900], nome: 'EMPRESA INVENTADA' });
  const e = criarEntradas({ db, core: () => core, gravar, espelhoDe, tokenValido: t => t === TOKEN, log: (...x) => log.push(x.join(' ')), agora: () => new Date('2026-12-15T12:00:00Z'), pausa: 0,
    lerXmls: async () => [xml(1, [['PARAFUSO', '60.00'], ['CANETA', '40.00']])] });
  e.guardar(900, COMP, { competencia: COMP, recebidas: [nota(1, 100), nota(2, 50)] });
  await e.espelhar(TOKEN, 900); await e.emDia();
  const esp = () => db.docs.get('areasCliente/' + TOKEN + '/' + esperado);
  assert.equal(esp().notas.length, 2);
  assert.deepEqual(esp().notas.find(n => n.chave === chave(1)).itens.map(i => i.nome), ['PARAFUSO', 'CANETA']);

  // o PDF da nota de entrada: só a que está na lista de uma empresa do link
  assert.deepEqual(e.empresaDaNota(['900'], chave(1)), { codigo: 900, competencia: COMP });
  assert.equal(e.empresaDaNota([901], chave(1)), null); assert.equal(e.empresaDaNota([900], chave(9)), null);

  const pede = async (mudou, token = TOKEN, codigo = 900) => {
    const letra = { revenda: 'R', consumo: 'C', servico: 'S', industrializacao: 'I', naoRecebida: 'N' };
    const linhas = Object.entries(mudou).map(([c, ps]) => c + ' ' + ps.map(x => letra[x.destino] + ':' + Math.round(x.valor * 100) + (x.itens.length ? ':' + x.itens.join('-') : '')).join(';'));
    const p = core.destinosDoPedido({ tipo: 'documento', titulo: 'DESTINO DAS NOTAS', texto: 'destinos:' + codigo + ':' + COMP + '\n' + linhas.join('\n') });
    assert.ok(p, 'o pedido foi lido');
    const ref = db.collection('areaClienteChamados').doc('p1'); await ref.set({ x: 1 });
    await e.tratar({ ref }, { token }, p);
    assert.equal(db.docs.has('areaClienteChamados/p1'), false);
  };
  const rec = () => db.docs.get('areaClienteRecebidos/destinos-900-' + COMP);
  await db.collection('areasCliente').doc(TOKEN).collection('envios').doc('destinos-900-' + COMP).set({ recusa: 1 });
  await pede({ [chave(1)]: [{ destino: 'revenda', valor: 60, itens: [0] }, { destino: 'consumo', valor: 40, itens: [1] }] });
  assert.equal(rec().notasDestinadas, 1); assert.equal(rec().notasDoMes, 2);
  assert.deepEqual(rec().destinos.map(l => l.destino + ' ' + l.itens), ['Revenda PARAFUSO', 'Consumo CANETA']);
  assert.equal(rec().nome, core.nomeDoDestinoDasNotas(COMP));
  assert.equal(db.docs.has('areasCliente/' + TOKEN + '/envios/destinos-900-' + COMP), false);
  assert.equal(esp().destinos[chave(1)].length, 2);

  // a outra nota junta com o que já havia; dois destinos sem os itens não entra
  await pede({ [chave(2)]: [{ destino: 'servico', valor: 50, itens: [] }] });
  assert.equal(rec().notasDestinadas, 2);
  await pede({ [chave(1)]: [{ destino: 'revenda', valor: 60, itens: [] }, { destino: 'consumo', valor: 40, itens: [] }] });
  assert.deepEqual(rec().destinosPorNota[chave(1)].map(d => d.itens), [[0], [1]]);

  // o que não chegou conta para fechar a nota e a equipe lê "Não recebida"
  await pede({ [chave(1)]: [{ destino: 'revenda', valor: 60, itens: [0] }, { destino: 'naoRecebida', valor: 40, itens: [1] }] });
  assert.equal(rec().notasDestinadas, 2);
  assert.deepEqual(rec().destinos.filter(l => l.numero === '1').map(l => l.destino + ' ' + l.valor + ' ' + l.itens), ['Revenda 60 PARAFUSO', 'Não recebida 40 CANETA']);

  // empresa que não é do link, e link que não vale: nada entra
  const antes = JSON.stringify([...db.docs]);
  await pede({ [chave(1)]: [] }, TOKEN, 901); await pede({ [chave(1)]: [] }, 'outro');
  assert.equal(JSON.stringify([...db.docs]), antes);

  // tirou todos: o registro da equipe sai
  await pede({ [chave(1)]: [], [chave(2)]: [] });
  assert.equal(rec(), undefined); assert.deepEqual(esp().destinos, {});
  const g = gravacoes; await e.espelhar(TOKEN, 900); assert.equal(gravacoes, g);

  // o produto lido antes de a quantidade existir continua à vista e é lido de novo no próximo robô
  const velho = banco(), pv = 'areasCliente/' + TOKEN + '/' + esperado;
  velho.docs.set(pv, { codigo: 900, competencia: COMP, destinos: {}, notas: [{ chave: chave(1), itens: [{ nome: 'PARAFUSO', valor: 60 }] }] });
  const e2 = criarEntradas({ db: velho, core: () => core, gravar: async (t, caminho, dados, tipo) => { R.conferirListaBranca(tipo, dados); velho.docs.set('areasCliente/' + t + '/' + caminho, structuredClone(dados)); return true; },
    espelhoDe: t => velho.collection('areasCliente').doc(t), tokenValido: () => true, log() {}, agora: () => new Date('2026-12-15T12:00:00Z'), pausa: 0,
    lerXmls: async () => [xml(1, [['PARAFUSO', '60.00']]).replace('<vProd>', '<uCom>UN</uCom><qCom>12.0000</qCom><vProd>')] });
  e2.guardar(900, COMP, { competencia: COMP, recebidas: [nota(1, 60)] });
  await e2.espelhar(TOKEN, 900); await e2.emDia();
  assert.deepEqual(velho.docs.get(pv).notas[0].itens, [{ nome: 'PARAFUSO', valor: 60, quantidade: 12, unidade: 'UN' }]);

  const grande = queCabe([{ chave: 'a', itens: [{ nome: 'x'.repeat(500), valor: 1 }] }, { chave: 'b', itens: [{ nome: 'x'.repeat(500), valor: 1 }] }], 700);
  assert.deepEqual(grande.map(n => n.itens.length), [1, 0]);
  console.log('ok: as notas de entrada e a destinação na Área do Cliente');
})().catch(x => { console.error(x); process.exit(1); });
