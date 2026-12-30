// Testa as listas guardadas em disco (listas-do-banco.js) com a biblioteca de verdade do Firestore e um banco de mentira:
// só a ligação com o servidor é trocada. Não lê nem grava nada no banco. Uso: node teste-listas-do-banco.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PassThrough } = require('stream');
const { Firestore, Timestamp } = require('@google-cloud/firestore');
const L = require('./listas-do-banco');

let falhas = 0, total = 0;
const igual = (nome, veio, quero) => { total++; const a = JSON.stringify(veio), b = JSON.stringify(quero); if (a !== b) { falhas++; console.log('FALHOU  ' + nome + '\n  veio  ' + a + '\n  quero ' + b); } };
const verdade = (nome, x) => igual(nome, !!x, true);
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function ate(f, ms = 4000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) return false; await pausa(5); } return true; }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'listas-'));

/** O servidor de mentira: guarda os documentos, o histórico e responde como o Firestore (o ponto é o número da mudança). */
function servidor() {
  const s = { docs: new Map(), hist: [], n: 0, ligacoes: [], enviados: 0, contas: 0, completas: 0, vence: 0, modo: '', abertas: new Set() };
  const nomeCheio = id => 'projects/p/databases/(default)/documents/clientes/' + id;
  const hora = n => ({ seconds: String(1000 + n), nanos: 0 });
  s.por = (id, campos) => { s.n++; const velho = s.docs.get(id); s.docs.set(id, { name: nomeCheio(id), fields: campos, createTime: velho ? velho.createTime : hora(s.n), updateTime: hora(s.n) }); s.hist.push([s.n, id]); for (const l of s.abertas) l.mudou(id); };
  s.tirar = id => { s.n++; s.docs.delete(id); s.hist.push([s.n, id]); for (const l of s.abertas) l.mudou(id); };
  const ponto = () => Buffer.from(String(s.n));
  s.ligar = pedido => {
    const st = new PassThrough({ objectMode: true });
    const veio = pedido.addTarget.resumeToken ? Number(Buffer.from(pedido.addTarget.resumeToken).toString()) : null;
    s.ligacoes.push(veio);
    const manda = x => st.write(x);
    const fecha = () => manda({ targetChange: { targetChangeType: 'NO_CHANGE', targetIds: [], readTime: hora(s.n), resumeToken: ponto() } });
    const doc = id => { const d = s.docs.get(id); s.enviados++; manda(d ? { documentChange: { document: d, targetIds: [1], removedTargetIds: [] } } : { documentDelete: { document: nomeCheio(id), removedTargetIds: [1] } }); };
    const l = { mudou: id => { doc(id); fecha(); }, st };
    setImmediate(() => {
      if (s.modo === 'recusa' && veio !== null) { manda({ targetChange: { targetChangeType: 'REMOVE', targetIds: [1], cause: { code: 3, message: 'ponto inválido' } } }); return; }
      if (s.modo === 'reset-e-cai') { s.modo = ''; manda({ targetChange: { targetChangeType: 'RESET', targetIds: [1] } }); setImmediate(() => st.destroy(Object.assign(new Error('caiu'), { code: 14 }))); return; }
      if (s.modo === 'cai') { st.destroy(Object.assign(new Error('sem permissão'), { code: 7 })); return; }
      manda({ targetChange: { targetChangeType: 'ADD', targetIds: [1] } });
      if (veio !== null && veio >= s.vence) { if (s.modo !== 'esquece') for (const id of new Set(s.hist.filter(h => h[0] > veio).map(h => h[1]))) doc(id); }
      else { if (veio !== null) manda({ targetChange: { targetChangeType: 'RESET', targetIds: [1] } }); s.completas++; for (const id of s.docs.keys()) doc(id); }
      if (veio !== null && s.modo === 'filtro') { s.modo = ''; manda({ filter: { targetId: 1, count: s.docs.size } }); }
      manda({ targetChange: { targetChangeType: 'CURRENT', targetIds: [1], resumeToken: ponto() } });
      fecha();
      s.abertas.add(l);
    });
    st.on('finish', () => s.abertas.delete(l));
    return st;
  };
  s.db = () => {
    const db = new Firestore({ projectId: 'p' });
    db.initializeIfNeeded = async () => {};
    // sem rede: a abertura esgota as tentativas e a biblioteca fecha o ouvinte com o código 14
    db.requestStream = async (metodo, bidi, pedido) => { if (s.modo === 'rede') throw Object.assign(new Error('UNAVAILABLE'), { code: 14 }); return s.ligar(pedido); };
    const col = db.collection.bind(db);
    const Snap = d => ({ exists: true, ref: db.doc('clientes/' + d.name.split('/').pop()), updateTime: new Timestamp(Number(d.updateTime.seconds), 0) });
    db.collection = nome => {
      const c = col(nome);
      c.count = () => ({ get: async () => { s.contas++; return { data: () => ({ count: s.docs.size }) }; } });
      c.get = async () => { s.inteiras = (s.inteiras || 0) + 1; return { docs: [...s.docs.values()].map(Snap) }; };
      return c;
    };
    return db;
  };
  return s;
}

const campo = v => ({ nome: { stringValue: v, valueType: 'stringValue' } });

let seq = 0;
function abrir(s, extra) {
  const linhas = [], chegadas = [];
  const db = extra && extra.db || s.db();
  const o = Object.assign({ pecas: L.pecasDaBiblioteca(db), pasta: extra && extra.pasta || path.join(tmp, 'p' + (++seq)), reconferirMs: 20 }, extra);
  const lista = L.criarLista(db, 'clientes', m => linhas.push(m), o);
  const perdas = { n: 0 };
  const parar = lista.ouvir(snap => chegadas.push({ ids: snap.docs.map(d => d.id), nomes: snap.docs.map(d => d.data().nome), mudou: snap.docChanges().map(c => c.type + ' ' + c.doc.id) }), () => { perdas.n++; });
  return { lista, linhas, chegadas, o, db, parar, perdas, ult: () => chegadas[chegadas.length - 1] };
}
const comDocs = n => { const s = servidor(); for (let i = 1; i <= n; i++) s.por('c' + i, campo('Empresa ' + i)); return s; };
/** Liga, espera a lista e o ponto, grava e fecha: o robô que rodou e desligou. */
async function rodarEFechar(s, extra) { const a = abrir(s, extra); await ate(() => a.chegadas.length); await ate(() => a.lista.gravar()); a.lista.encerrar(); verdade('fechou a ligação antiga', await ate(() => !s.abertas.size)); s.enviados = 0; s.ligacoes = []; s.completas = 0; s.contas = 0; s.inteiras = 0; return a.o.pasta; }

(async () => {
  verdade('a biblioteca desta máquina é a testada', L.pecasDaBiblioteca(new Firestore({ projectId: 'p' })));
  igual('um db que não é o da biblioteca: sem as peças', L.pecasDaBiblioteca({ collection() {} }), null);

  { // a volta inteira: guarda, muda tudo o que pode mudar com o robô desligado, continua
    const s = comDocs(50);
    const pasta = await rodarEFechar(s);
    s.por('c3', campo('Empresa 3 nova')); s.tirar('c7'); s.por('novo', campo('Chegou'));
    const a = abrir(s, { pasta });
    verdade('continua: chegou', await ate(() => a.chegadas.length));
    igual('continua: o banco só mandou as 3 mudanças', [s.enviados, s.completas], [3, 0]);
    igual('continua: a lista é a do banco', a.ult().ids.sort(), [...s.docs.keys()].sort());
    igual('continua: o alterado, o apagado e o novo', a.ult().mudou.sort(), ['added novo', 'modified c3', 'removed c7']);
    verdade('continua: o dado novo', a.ult().nomes.includes('Empresa 3 nova') && !a.ult().nomes.includes('Empresa 3'));
    await ate(() => s.contas); igual('continua: conferiu a quantidade, sem ler tudo', [s.contas, s.inteiras], [1, 0]);
    s.por('c4', campo('Ao vivo'));
    verdade('continua: segue ao vivo', await ate(() => a.ult().nomes.includes('Ao vivo')));
    // quem chega depois recebe da memória
    const antes = s.enviados; let tarde = null;
    a.lista.ouvir(x => { tarde = x.size; });
    await ate(() => tarde !== null); igual('o segundo ouvinte recebe da memória, sem ler o banco', [tarde, s.enviados - antes], [50, 0]);
    a.lista.encerrar();
  }
  { // nada mudou: chega mesmo assim
    const s = comDocs(5); const pasta = await rodarEFechar(s); const a = abrir(s, { pasta });
    verdade('sem mudança: entrega a lista', await ate(() => a.chegadas.length));
    igual('sem mudança: 5 da lista, 0 do banco', [a.ult().ids.length, a.ult().mudou.length, s.enviados], [5, 0, 0]);
    a.lista.encerrar();
  }
  { // os tipos de campo passam inteiros pelo arquivo
    const s = servidor();
    s.por('t', { n: { integerValue: '9007199254740993', valueType: 'integerValue' }, d: { doubleValue: NaN, valueType: 'doubleValue' }, q: { timestampValue: { seconds: '1700000000', nanos: 123456000 }, valueType: 'timestampValue' }, b: { bytesValue: Buffer.from([1, 2, 255]), valueType: 'bytesValue' }, z: { nullValue: 'NULL_VALUE', valueType: 'nullValue' }, m: { mapValue: { fields: { x: { arrayValue: { values: [{ booleanValue: true, valueType: 'booleanValue' }] }, valueType: 'arrayValue' } } }, valueType: 'mapValue' } });
    const ver = d => { const x = d.data(); return [String(x.d), x.q.toMillis(), [...x.b], x.z, x.m]; };
    const pega = async pasta => { const db = s.db(); const l = L.criarLista(db, 'clientes', () => {}, { pecas: L.pecasDaBiblioteca(db), pasta }); let v; l.ouvir(x => { v = ver(x.docs[0]); }); await ate(() => v); await ate(() => l.gravar()); l.encerrar(); return v; };
    const pasta = path.join(tmp, 'tipos'); const a = await pega(pasta), b = await pega(pasta);
    igual('tipos: iguais depois do arquivo', b, a); igual('tipos: e veio do arquivo', s.completas, 1);
  }
  for (const [nome, estragar, frase] of [
    ['sem arquivo', f => fs.unlinkSync(f), /sem arquivo/],
    ['cortado no meio', f => fs.writeFileSync(f, fs.readFileSync(f).subarray(0, 200)), /ilegível/],
    ['vazio', f => fs.writeFileSync(f, ''), /ilegível/],
    ['de outra biblioteca', f => { const v8 = require('v8'); const j = v8.deserialize(fs.readFileSync(f)); j.biblioteca = '8.0.0'; fs.writeFileSync(f, v8.serialize(j)); }, /mudou de versão/],
    ['de 31 min', f => { const v8 = require('v8'); const j = v8.deserialize(fs.readFileSync(f)); j.em -= 31 * 60000; fs.writeFileSync(f, v8.serialize(j)); }, /31 min atrás/],
    ['do futuro', f => { const v8 = require('v8'); const j = v8.deserialize(fs.readFileSync(f)); j.em += 5 * 60000; fs.writeFileSync(f, v8.serialize(j)); }, /min atrás/],
    ['com registro ruim', f => { const v8 = require('v8'); const j = v8.deserialize(fs.readFileSync(f)); j.docs[1].nome = 'x'; fs.writeFileSync(f, v8.serialize(j)); }, /registro ruim/],
  ]) {
    const s = comDocs(4); const pasta = await rodarEFechar(s);
    estragar(path.join(pasta, fs.readdirSync(pasta).find(n => n.endsWith('.bin'))));
    s.tirar('c1');
    const a = abrir(s, { pasta }); await ate(() => a.chegadas.length);
    igual('arquivo ' + nome + ': lê tudo e entrega certo', [a.ult().ids, s.completas, a.linhas.some(l => frase.test(l))], [['c2', 'c3', 'c4'], 1, true]);
    a.lista.encerrar();
  }
  { // o banco recusa o ponto
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.tirar('c1'); s.modo = 'recusa';
    const a = abrir(s, { pasta }); await ate(() => a.chegadas.length);
    igual('ponto recusado: tenta uma vez e lê tudo na hora', [a.chegadas.length, a.ult().ids, s.ligacoes.map(x => x === null)], [1, ['c2', 'c3', 'c4'], [false, true]]);
    a.lista.encerrar();
  }
  { // o ponto venceu no banco: RESET
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.tirar('c1'); s.por('c2', campo('Dois')); s.vence = 999;
    const a = abrir(s, { pasta }); await ate(() => a.chegadas.length);
    igual('ponto vencido: a lista é a do banco, numa entrega só', [a.chegadas.length, a.ult().ids, a.ult().nomes[0]], [1, ['c2', 'c3', 'c4'], 'Dois']);
    verdade('ponto vencido: conta como leitura completa', a.linhas.some(l => /3 registros lidos do banco/.test(l)));
    a.lista.encerrar();
  }
  { // o banco avisa que a quantidade não bate (existence filter)
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.docs.delete('c1'); s.modo = 'filtro';
    const a = abrir(s, { pasta }); await ate(() => a.chegadas.length && a.ult().ids.length === 3, 6000);
    igual('quantidade avisada pelo banco: lê tudo antes de entregar', [a.chegadas[0].ids, s.completas], [['c2', 'c3', 'c4'], 1]);
    a.lista.encerrar();
  }
  { // o banco esquece uma exclusão e não avisa: a contagem pega
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.docs.delete('c1');
    const a = abrir(s, { pasta }); await ate(() => a.chegadas.length > 1);
    igual('exclusão perdida: a contagem não bate e lê tudo', [a.ult().ids, a.linhas.some(l => /quantidade não bate/.test(l)), a.perdas.n], [['c2', 'c3', 'c4'], true, 1]);
    a.lista.encerrar();
  }
  { // a conferência do dia
    const s = comDocs(4); let t = Date.now(); const agora = () => t; const pasta = await rodarEFechar(s, { agora });
    // 23 h rodando sem parar, o arquivo renovado: conta a última leitura completa
    const v8 = require('v8'); const f = path.join(pasta, fs.readdirSync(pasta).find(n => n.endsWith('.bin')));
    const envelhecer = () => { const j = v8.deserialize(fs.readFileSync(f)); j.completaEm = t - 25 * 36e5; j.em = t; fs.writeFileSync(f, v8.serialize(j)); };
    envelhecer();
    let a = abrir(s, { pasta, agora }); await ate(() => a.linhas.some(l => /conferência do dia/.test(l)));
    igual('conferência: iguais, leu a lista uma vez e anotou', [s.inteiras, s.completas, a.linhas.filter(l => /4 iguais ao banco/.test(l)).length], [1, 0, 1]);
    a.lista.encerrar();
    a = abrir(s, { pasta, agora }); await ate(() => s.contas > 1); await pausa(60);
    igual('conferência: na partida seguinte não repete', s.inteiras, 1); a.lista.encerrar();
    // um registro mudou e o banco não mandou
    envelhecer(); s.por('c2', campo('Mudou')); s.modo = 'esquece';
    a = abrir(s, { pasta, agora, db: comLeituraUnica(s) }); await ate(() => a.chegadas.length > 1);
    igual('conferência: diferente: avisa, lê tudo e desliga o arquivo', [a.ult().nomes[1], a.linhas.some(l => /ATENÇÃO.* 1 registro/.test(l)), fs.existsSync(f + '.desligado'), a.lista.gravar(), fs.existsSync(f)], ['Mudou', true, true, false, false]);
    a.lista.encerrar(); s.completas = 0; s.modo = '';
    a = abrir(s, { pasta, agora }); await ate(() => a.chegadas.length);
    igual('desligado: a partida seguinte lê tudo', [s.completas, a.linhas.some(l => /está desligado/.test(l))], [1, true]); a.lista.encerrar();
  }
  { // mudou bem na hora da conferência: não é diferença
    const s = comDocs(4); const pasta = await rodarEFechar(s);
    const v8 = require('v8'); const f = path.join(pasta, fs.readdirSync(pasta).find(n => n.endsWith('.bin')));
    const j = v8.deserialize(fs.readFileSync(f)); j.completaEm = 0; fs.writeFileSync(f, v8.serialize(j));
    const db = comLeituraUnica(s); const col = db.collection;
    db.collection = n => { const c = col(n); const g = c.get; c.get = async () => { const r = await g(); s.tirar('c1'); s.por('c2', campo('Na hora')); return r; }; return c; };
    const a = abrir(s, { pasta, db }); await ate(() => a.linhas.some(l => /conferência do dia/.test(l)));
    igual('conferência com mudança no meio: não acusa', [fs.existsSync(f + '.desligado'), a.linhas.some(l => /ATENÇÃO/.test(l)), a.ult().ids], [false, false, ['c2', 'c3', 'c4']]);
    a.lista.encerrar();
  }
  { // RESET e a conexão cai no meio da releitura: o apagado não pode sobrar
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.tirar('c1'); s.vence = 999; s.modo = 'reset-e-cai';
    const a = abrir(s, { pasta }); await ate(() => a.chegadas.length, 6000);
    igual('ponto vencido e queda no meio: o apagado não sobra', a.chegadas[0].ids, ['c2', 'c3', 'c4']);
    a.lista.encerrar();
  }
  { // o mesmo com o robô já ligado
    const s = comDocs(4); const a = abrir(s, { esperaMs: 400 }); await ate(() => a.chegadas.length); await ate(() => a.lista.gravar());
    const l = [...s.abertas][0]; s.docs.delete('c1');
    l.st.write({ targetChange: { targetChangeType: 'RESET', targetIds: [1] } }); setImmediate(() => l.st.destroy(Object.assign(new Error('caiu'), { code: 14 })));
    await ate(() => a.chegadas.length > 1, 6000); s.por('c9', campo('Nove')); await ate(() => a.ult().ids.includes('c9')); await ate(() => a.lista.gravar());
    igual('recomeço e queda com o robô ligado: o apagado não sobra', a.ult().ids, ['c2', 'c3', 'c4', 'c9']);
    // o banco insiste em recomeçar logo depois: não vira laço de leituras
    const n = s.ligacoes.length; for (let i = 0; i < 5; i++) { const x = [...s.abertas].pop(); if (x) x.st.write({ filter: { targetId: 1, count: 99 } }); await pausa(30); }
    verdade('o banco insiste em recomeçar: sem laço', s.ligacoes.length - n <= 2);
    await ate(() => s.ligacoes.length > n && s.abertas.size); s.por('c10', campo('Dez'));
    verdade('e volta a funcionar depois da espera', await ate(() => a.ult().ids.includes('c10')));
    a.lista.encerrar();
  }
  { // sem rede na partida: o arquivo continua valendo
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.tirar('c1'); s.modo = 'rede';
    const a = abrir(s, { pasta, esperaMs: 20 }); await ate(() => a.linhas.some(l => /continuo do arquivo/.test(l))); s.modo = '';
    await ate(() => a.chegadas.length);
    igual('sem rede na partida: volta e continua do arquivo', [a.ult().ids, s.completas], [['c2', 'c3', 'c4'], 0]);
    // e com o robô ligado
    s.modo = 'rede'; const linhasAntes = a.linhas.length; for (const l of [...s.abertas]) { s.abertas.delete(l); l.st.destroy(Object.assign(new Error('caiu'), { code: 14 })); }
    await ate(() => a.linhas.length > linhasAntes, 6000); s.tirar('c2'); s.modo = ''; await ate(() => a.ult().ids.length === 2);
    igual('queda com o robô ligado: continua de onde estava', [a.ult().ids, s.completas, a.perdas.n > 0], [['c3', 'c4'], 0, true]);
    a.lista.encerrar();
  }
  { // três quedas seguidas com o arquivo: desiste dele
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.modo = 'rede';
    const a = abrir(s, { pasta, esperaMs: 10 }); await ate(() => a.linhas.some(l => /leio tudo/.test(l))); s.modo = ''; await ate(() => a.chegadas.length);
    igual('três quedas com o arquivo: lê tudo', [a.ult().ids.length, s.completas], [4, 1]); a.lista.encerrar();
  }
  { // a contagem falha uma vez: tenta de novo e acha o apagado
    const s = comDocs(4); const pasta = await rodarEFechar(s); s.docs.delete('c1');
    const db = s.db(); const col = db.collection; let n = 0;
    db.collection = x => { const c = col(x); const conta = c.count; c.count = () => (++n === 1 ? { get: async () => { throw new Error('sem rede'); } } : conta()); return c; };
    const a = abrir(s, { pasta, db, repetirMs: 10 }); await ate(() => a.chegadas.length > 1);
    igual('contagem que falha: repete e corrige', [a.ult().ids, n > 1], [['c2', 'c3', 'c4'], true]); a.lista.encerrar();
  }
  { // importação de 25 no meio da conferência: não é defeito
    const s = comDocs(4); const pasta = await rodarEFechar(s);
    const v8 = require('v8'); const f = path.join(pasta, fs.readdirSync(pasta).find(n => n.endsWith('.bin')));
    const j = v8.deserialize(fs.readFileSync(f)); j.completaEm = 0; fs.writeFileSync(f, v8.serialize(j));
    const db = comLeituraUnica(s); const col = db.collection; let foi = false;
    db.collection = x => { const c = col(x); const g = c.get; c.get = async () => { const r = await g(); if (!foi) { foi = true; for (let i = 0; i < 25; i++) s.por('i' + i, campo('Importada')); } return r; }; return c; };
    const a = abrir(s, { pasta, db }); await ate(() => a.linhas.some(l => /conferência/.test(l)));
    igual('importação no meio da conferência: não acusa', [fs.existsSync(f + '.desligado'), a.linhas.some(l => /29 iguais ao banco/.test(l))], [false, true]); a.lista.encerrar();
  }
  { // o Windows não deixou trocar o arquivo: o anterior fica
    const s = comDocs(4); const pasta = await rodarEFechar(s); const a = abrir(s, { pasta }); await ate(() => a.chegadas.length); await ate(() => a.lista.gravar());
    const de = fs.renameSync; fs.renameSync = () => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); };
    const gravou = a.lista.gravar(); fs.renameSync = de;
    igual('gravação que falha: o arquivo anterior fica, sem sobra', [gravou, fs.readdirSync(pasta).map(n => path.extname(n))], [false, ['.bin']]); a.lista.encerrar();
  }
  { // sem rede ou sem permissão: espera, avisa quem guarda cópia e não usa mais o arquivo
    const s = comDocs(3); s.modo = 'cai'; const a = abrir(s); await ate(() => a.perdas.n);
    igual('queda: avisa e marca nova tentativa', [a.chegadas.length, a.linhas.some(l => /tento de novo em 30s/.test(l))], [0, true]); a.lista.encerrar();
  }
  { // sem as peças (outra versão da biblioteca): o ouvinte comum
    const s = comDocs(3); const a = abrir(s, { pecas: null }); await ate(() => a.chegadas.length);
    igual('outra versão da biblioteca: funciona como antes, sem arquivo', [a.ult().ids.length, a.lista.gravar(), fs.existsSync(a.o.pasta)], [3, false, false]); a.lista.encerrar();
  }
  { // um erro num ouvinte não atrapalha o outro
    const s = comDocs(2); const db = s.db(); let ok = 0; const linhas = [];
    const o = { pecas: L.pecasDaBiblioteca(db), pasta: path.join(tmp, 'erro') };
    L.ouvirLista(db, 'clientes', () => { throw new Error('ops'); }, m => linhas.push(m), null, o);
    L.ouvirLista(db, 'clientes', () => { ok++; }, m => linhas.push(m), null, o);
    await ate(() => ok); igual('dois ouvintes: uma ligação só; o erro de um não para o outro', [s.ligacoes.length, ok, linhas.some(l => /ops/.test(l))], [1, 1, true]);
    // os clientes ativos do clientes-cache saem da mesma lista
    s.por('a1', { ativo: { booleanValue: true, valueType: 'booleanValue' }, nome: { stringValue: 'Ativa', valueType: 'stringValue' } });
    const CC = require('./clientes-cache'); CC.manterNaMemoria(db, () => {});
    const at = await CC.clientesAtivos(db);
    let ids = []; at.forEach(d => ids.push(d.id)); igual('clientes ativos: da mesma lista, só os ativos', [ids, at.docs.length, s.ligacoes.length], [['a1'], 1, 1]);
    // e o cadastro do arquivador
    const cache = path.join(tmp, 'cadastro.json'); const CAD = require('./arquivador-cadastro');
    const dados = await CAD.ouvir(db, cache, () => {});
    igual('arquivador: o cache com os clientes e o cadastro', [dados.entregas.length, fs.existsSync(cache), s.ligacoes.length], [3, true, 2]);
    L.encerrar(db);
  }
  { // uma consulta com filtro (ouvirConsulta): continua do arquivo, troca de filtro e parar
    const pasta = path.join(tmp, 'consulta');
    const s = comDocs(6);
    const ligar = (db, prefixo, filtro, recebe, linhas) => L.ouvirConsulta(db, prefixo, filtro, () => db.collection('clientes'), recebe, m => linhas.push(m), null, { pasta, gravarDepoisMs: 10, reconferirMs: 20 });
    const arquivos = () => { try { return fs.readdirSync(pasta).filter(n => n.endsWith('.bin')).map(n => n.replace(/^teste-listas-do-banco-/, '')).sort(); } catch (e) { return []; } };
    let db = s.db(), n = 0; const linhas = [];
    const p1 = ligar(db, 'rotinas', '2026-11', () => { n++; }, linhas);
    const p2 = ligar(db, 'rotinas', '2026-11', () => { n++; }, linhas);
    await ate(() => n >= 2); igual('consulta: dois ouvintes, uma ligação', s.ligacoes.length, 1);
    verdade('consulta: gravou', await ate(() => arquivos().length === 1));
    p1(); await pausa(20); igual('consulta: um parou, o outro segue', s.abertas.size, 1);
    p2(); verdade('consulta: o último parou, fecha a ligação', await ate(() => !s.abertas.size));
    L.encerrar(db); s.enviados = 0; s.completas = 0; s.por('c2', campo('Dois')); s.tirar('c5');
    db = s.db(); let veio = null, mudou = null;
    ligar(db, 'rotinas', '2026-11', x => { veio = x.docs.map(d => d.id); mudou = x.docChanges().length; }, linhas);
    await ate(() => veio);
    igual('consulta: continua do arquivo; docs inteiros, docChanges só o que mudou', [veio, mudou, s.enviados, s.completas], [['c1', 'c2', 'c3', 'c4', 'c6'], 2, 2, 0]);
    let outra = false; ligar(db, 'fila-fgts', 'esperando', () => { outra = true; }, linhas); await ate(() => outra && arquivos().length === 2);
    let terceira = false; ligar(db, 'fila-sieg', 'esperando', () => { terceira = true; }, linhas); await ate(() => terceira && arquivos().length === 3);
    igual('consulta: uma fila não apaga o arquivo da outra', arquivos(), ['fila-fgts-esperando.bin', 'fila-sieg-esperando.bin', 'rotinas-2026-11.bin']);
    L.encerrar(db); db = s.db(); let nova = false; ligar(db, 'rotinas', '2026-12', () => { nova = true; }, linhas); await ate(() => nova && arquivos().some(f => /2026-12/.test(f)));
    igual('consulta: outro mês, o arquivo do mês velho sai', arquivos(), ['fila-fgts-esperando.bin', 'fila-sieg-esperando.bin', 'rotinas-2026-12.bin']);
    L.encerrar(db);
  }
  { // ordem e limite (as 30 gravações, as filas): continua na mesma ordem
    const pasta = path.join(tmp, 'ordem'); const s = comDocs(4); const Q = db => db.collection('clientes').orderBy('nome', 'desc').limit(30);
    const rodar = async db => { let v = null; L.ouvirConsulta(db, 'ens', 'u', () => { const q = Q(db); q.count = () => ({ get: async () => ({ data: () => ({ count: s.docs.size }) }) }); return q; }, x => { v = x.docs.map(d => d.id); }, () => {}, null, { pasta, gravarDepoisMs: 10 }); await ate(() => v); await ate(() => fs.existsSync(pasta) && fs.readdirSync(pasta).some(n => n.endsWith('.bin'))); L.encerrar(db); return v; };
    const a = await rodar(s.db()); s.completas = 0; const b = await rodar(s.db());
    igual('consulta com ordem e limite: a mesma ordem, do arquivo', [a, b, s.completas], [['c4', 'c3', 'c2', 'c1'], ['c4', 'c3', 'c2', 'c1'], 0]);
  }
  try { L.ouvirLista({}, 'financeiro', () => {}); verdade('lista não prevista é recusada', false); } catch (e) { verdade('lista não prevista é recusada', /desconhecida/.test(e.message)); }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM (listas do banco)' : 'todos os ' + total + ' passaram (listas do banco)');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

/** O db em que db.doc(nome).get() também responde (a segunda olhada da conferência). */
function comLeituraUnica(s) {
  const db = s.db(); const doc = db.doc.bind(db);
  db.doc = nome => { const r = doc(nome); r.get = async () => { const d = s.docs.get(nome.split('/').pop()); return { exists: !!d, updateTime: d ? new Timestamp(Number(d.updateTime.seconds), 0) : undefined }; }; return r; };
  return db;
}
