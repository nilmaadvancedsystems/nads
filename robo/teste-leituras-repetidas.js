'use strict';
// As leituras que se repetiam sem nada ter mudado (28/12/2026, consumo do banco): os clientes ativos a cada 15 min (o Insights)
// e as gravações do Gravador a cada 2 min. Um banco de mentira conta o que cada consulta e cada ouvinte custaria.
// Rodar: node robo/teste-leituras-repetidas.js
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');

/** Um banco com listas fixas: o get cobra a lista inteira; o ouvinte cobra a lista uma vez e depois só o que muda. */
function banco(listas) {
  const b = { lidas: 0, falhar: false, ouvintes: [], atualizados: [] };
  const docDe = (col, x) => ({ id: x.id, data: () => x, get: k => x[k], ref: {
    collection: () => ({ get: async () => { b.lidas += (x._fotos || []).length || 1; return { docs: (x._fotos || []).map(f => ({ id: f.nome, data: () => f })) }; } }),
    update: async c => { Object.assign(x, c); b.atualizados.push(x.id); b.mudou(col, 1); },
  } });
  // como o QuerySnapshot de verdade: tem docs, size e forEach; NÃO tem map
  const foto = col => { const docs = listas[col].map(x => docDe(col, x)); return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(d => f(d)) }; };
  const consulta = col => ({
    where: () => consulta(col), orderBy: () => consulta(col), limit: () => consulta(col),
    get: async () => { b.lidas += Math.max(1, listas[col].length); return foto(col); },
    onSnapshot: (ok, erro) => {
      const o = { col, ok, erro, ativo: true };
      b.ouvintes.push(o);
      setImmediate(() => { if (!o.ativo) return; if (b.falhar) { o.ativo = false; erro(new Error('caiu')); return; } b.lidas += Math.max(1, listas[col].length); ok(foto(col)); });
      return () => { o.ativo = false; };
    },
  });
  b.collection = consulta;
  b.mudou = (col, n) => { for (const o of b.ouvintes) if (o.ativo && o.col === col) { b.lidas += n; o.ok(foto(col)); } };
  return b;
}
const respiro = () => new Promise(r => setTimeout(r, 15));

(async () => {
  // ---- os clientes ativos ----
  const cache = require('./clientes-cache');
  if (cache.lerDoArquivo()) console.log('(há a lista do vigia neste PC: a parte dos clientes não roda)');
  else {
    const listas = { clientes: Array.from({ length: 311 }, (_, i) => ({ id: 'c' + i, ativo: true, nome: 'Empresa ' + i })) };
    const db = banco(listas);
    const parar = cache.manterNaMemoria(db, () => {});
    cache.manterNaMemoria(db, () => {});   // ligar de novo não abre outro ouvinte
    // logo ao ligar já pede: espera o ouvinte em vez de ler em dobro
    assert.strictEqual((await cache.clientesAtivos(db)).size, 311);
    for (let i = 0; i < 96; i++) await cache.clientesAtivos(db);   // um dia de Insights
    assert.strictEqual(db.lidas, 311, 'a lista inteira só uma vez');
    listas.clientes.push({ id: 'novo', ativo: true, nome: 'Empresa nova' }); db.mudou('clientes', 1);
    const agora = await cache.clientesAtivos(db);
    assert.strictEqual(agora.size, 312, 'o cliente novo aparece na hora');
    assert.strictEqual(db.lidas, 312, 'e custa uma leitura');
    assert.ok(Array.isArray(agora.docs) && typeof agora.forEach === 'function', 'o formato de sempre');
    // outro banco não usa a lista deste
    const outro = banco({ clientes: [{ id: 'z' }] });
    assert.strictEqual((await cache.clientesAtivos(outro)).size, 1);
    parar();
    // parado: volta a ler do banco
    const antes = db.lidas;
    await cache.clientesAtivos(db);
    assert.ok(db.lidas > antes, 'sem o ouvinte, lê do banco');
    console.log('ok   clientes ativos: 311 leituras ao ligar, 1 por mudança');
  }

  // ---- a conta do Insights com o resultado de verdade (sem map) ----
  {
    const txt = fs.readFileSync(path.join(__dirname, 'area-cliente.js'), 'utf8');
    assert.ok(!/clientesAtivos\(db\)\)\.(map|filter)\(/.test(txt), 'o resultado do banco não tem map nem filter');
    const linha = /clientesAtivos: (async \(\) => \{[^\n]*\}),\r?\n/.exec(txt);
    assert.ok(linha, 'achei a função que o Insights recebe');
    const db = banco({ clientes: [{ id: 'a', documentosNaoAplicaveis: ['extrato'] }, { id: 'b' }] });
    // eslint-disable-next-line no-new-func
    const f = new Function('require', 'db', 'return ' + linha[1])(m => (m === './clientes-cache' ? { clientesAtivos: d => d.collection('clientes').get() } : require(m)), db);
    assert.deepStrictEqual((await f()).map(c => [c.id, c.documentosNaoAplicaveis || []]), [['a', ['extrato']], ['b', []]]);
    console.log('ok   Insights: recebe os clientes');
  }

  // ---- as gravações do Gravador ----
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gravacoes-'));
  try {
    const pasta = path.join(raiz, 'Drive', 'Gravações');
    const listas = { robosEnsino: Array.from({ length: 30 }, (_, i) => ({ id: 'g' + i, nome: 'g' + i + '.txt', texto: 'passo', noDrive: i ? 'já' : '', fotos: i ? 0 : 1, _fotos: i ? [] : [{ nome: '001.png', dados: Buffer.from('foto').toString('base64') }] })) };
    const db = banco(listas);
    const g = require('./ensino-no-drive').iniciar({ db, log: () => {} }, { pasta, aCada: 1e9 });
    try {
      await respiro();
      await g.tique();
      assert.strictEqual(db.atualizados.length, 0, 'sem o G: não copia');
      fs.mkdirSync(path.dirname(pasta), { recursive: true });
      await g.tique();   // o G: montou: copia sem precisar de mudança no banco
      assert.strictEqual(fs.readFileSync(path.join(pasta, 'g0', 'g0.txt'), 'utf8'), 'passo');
      assert.strictEqual(fs.readFileSync(path.join(pasta, 'g0', '001.png'), 'utf8'), 'foto');
      assert.deepStrictEqual(db.atualizados, ['g0'], 'só a que faltava');
      const antes = db.lidas;
      for (let i = 0; i < 30; i++) await g.tique();   // uma hora
      assert.strictEqual(db.lidas, antes, 'uma hora parada não lê nada');
      listas.robosEnsino.unshift({ id: 'nova', nome: 'nova.txt', texto: 'outro' }); db.mudou('robosEnsino', 1);
      await g.tique();
      assert.ok(fs.existsSync(path.join(pasta, 'nova', 'nova.txt')), 'a gravação nova é copiada');
      assert.deepStrictEqual(db.atualizados, ['g0', 'nova']);
      console.log('ok   gravações: ' + antes + ' leituras ao ligar, nenhuma por hora parada');
    } finally { g.parar(); }
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
  console.log('leituras repetidas: tudo certo');
  process.exit(0);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });
