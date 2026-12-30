// As listas grandes do banco guardadas em disco (28/12/2026, pedido do dono: "gravar num arquivo as memórias e depois só
// pegar o que mudou"). Cada partida do robô relia os clientes e o cadastro inteiros, mais de uma vez no mesmo processo.
//
//   - UM OUVINTE POR LISTA no processo: a Área do Cliente, o Insights e o arquivador dividem a mesma lista.
//   - O ARQUIVO robo/listas/<processo>-<lista>.bin guarda os documentos e o PONTO ONDE PAROU (o resumeToken do Firestore),
//     sempre juntos. Na partida o ouvinte continua daquele ponto e o banco manda só o que mudou, inclusive o que foi apagado.
//   - NA DÚVIDA, LÊ TUDO: sem arquivo, arquivo com mais de 30 min, estragado, de outra versão da biblioteca, ponto recusado
//     pelo banco ou quantidade diferente (a biblioteca refaz sozinha quando o banco avisa, e aqui há mais uma contagem).
//   - A CONFERÊNCIA: a cada 24 h, uma partida que continuou do arquivo também lê a lista inteira e compara. Diferença de
//     verdade: escreve ATENÇÃO no log, lê tudo e grava <arquivo>.desligado; a lista só volta a usar o arquivo se alguém
//     apagar esse sinal.
//
// Quem ouve só recebe a lista depois que o banco confirmou; nunca a do arquivo sozinha.
//
// Usa por dentro a classe QueryWatch da @google-cloud/firestore (não há jeito público de dizer o ponto). Por isso só vale
// nas versões de VERSOES_TESTADAS; em outra, vira o ouvinte comum. Ao atualizar a biblioteca, rode teste-listas-do-banco.js.
//
// O arquivo tem dado de cliente: fica fora do git (.gitignore).
//
//   const parar = require('./listas-do-banco').ouvirLista(db, 'cadastro', snap => { snap.docs; snap.docChanges(); }, log);
'use strict';
const fs = require('fs');
const path = require('path');
const v8 = require('v8');
const { AsyncResource } = require('async_hooks');
const ocupado = require('./ocupado');
const consumo = require('./consumo');

const LISTAS = new Set(['clientes', 'cadastro']);
const VERSOES_TESTADAS = new Set(['9.1.0']);
const FORMATO = 1;
const TAREFA = 'listas do banco';   // o nome na linha de consumo de hora em hora
const PASTA = path.join(__dirname, 'listas');
const VALE_MS = 30 * 60 * 1000;
const GRAVAR_A_CADA_MS = 5 * 60 * 1000;
const GRAVAR_DEPOIS_MS = 5 * 1000;
const CONFERIR_A_CADA_MS = 24 * 36e5;
const RECONFERIR_MS = 10 * 1000;
const MAX_DIFERENCAS = 20;
const REPETIR_CONFERENCIA_MS = 60 * 1000;
// queda de rede, credencial ou cota (códigos do gRPC): o arquivo continua valendo. O resto é o banco recusando o pedido
const QUEDA = new Set([1, 2, 4, 8, 10, 13, 14, 16]);
const MAX_QUEDAS_COM_ARQUIVO = 3;

/** As peças de dentro da biblioteca, ou null (versão não testada, outra cópia da biblioteca, db de teste). */
function pecasDaBiblioteca(db) {
  try {
    const principal = require.resolve('@google-cloud/firestore');
    const { version } = require('@google-cloud/firestore/package.json');
    if (!VERSOES_TESTADAS.has(version)) return null;
    if (!(db instanceof require(principal).Firestore)) return null;
    const dentro = path.dirname(principal);
    const { QueryWatch } = require(path.join(dentro, 'watch.js'));
    const { DocumentSnapshotBuilder } = require(path.join(dentro, 'document.js'));
    const { QuerySnapshot } = require(path.join(dentro, 'reference', 'query-snapshot.js'));
    const { Timestamp } = require(principal);
    if (![QueryWatch, DocumentSnapshotBuilder, QuerySnapshot, Timestamp].every(x => typeof x === 'function')) return null;
    if (typeof QueryWatch.prototype.addDoc !== 'function') return null;
    return { version, QueryWatch, DocumentSnapshotBuilder, QuerySnapshot, Timestamp };
  } catch (e) { return null; }
}

const nomeDoProcesso = () => path.basename(String(process.argv[1] || 'robo'), '.js').replace(/[^\w-]/g, '_') || 'robo';
const texto = err => String((err && err.message) || err);
/** O erro é queda (true) ou recusa do banco? O alvo removido pelo banco chega sem código, só "Error 3: ...". */
function foiQueda(err) {
  if (err && err.code === 'consumo-pausada') return true;
  const n = err && typeof err.code === 'number' ? err.code : Number((/^Error (\d+):/.exec(texto(err)) || [])[1]);
  return QUEDA.has(n);
}
const dormir = ms => new Promise(r => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });

// ---------- o arquivo ----------
function lerArquivo(arquivo, esperado, agora) {
  let j;
  try { j = v8.deserialize(fs.readFileSync(arquivo)); } catch (e) { return { motivo: e && e.code === 'ENOENT' ? 'sem arquivo' : 'arquivo ilegível' }; }
  if (!j || j.formato !== FORMATO || j.banco !== esperado.banco || j.lista !== esperado.lista) return { motivo: 'arquivo de outro formato' };
  if (j.biblioteca !== esperado.biblioteca) return { motivo: 'a biblioteca do banco mudou de versão' };
  const idade = agora - j.em;
  if (!(idade >= 0 && idade <= VALE_MS)) return { motivo: 'arquivo de ' + Math.round(idade / 60000) + ' min atrás' };
  if (!j.ponto || !j.ponto.length || !Array.isArray(j.docs) || !j.docs.length) return { motivo: 'arquivo sem o ponto onde parou' };
  return { guardado: j };
}

function gravarArquivo(arquivo, dados, noFundo) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  if (noFundo) { noFundo.gravar(v8.serialize(dados)); return; }
  fs.writeFileSync(arquivo + '.tmp', v8.serialize(dados));
  fs.renameSync(arquivo + '.tmp', arquivo);
}
const apagar = arquivo => { try { fs.unlinkSync(arquivo); } catch (e) { /* não havia */ } };

// ---------- uma lista ----------
function criarLista(db, lista, log, o) {
  const agora = o.agora || Date.now;
  const arquivo = path.join(o.pasta || PASTA, nomeDoProcesso() + '-' + lista + '.bin');
  const sinalDesligado = arquivo + '.desligado';
  const consulta = o.consulta || (() => db.collection(lista));
  const ouvintes = new Set();
  const perdas = new Set();
  let ultimo = null;            // o último snapshot confirmado pelo banco
  let parar = () => {};
  let watch = null;
  let completaEm = 0;           // a última vez que a lista inteira veio do banco
  let relogioGravar = null, relogioLigar = null;
  let espera = 30000;
  let volta = 0;                // cada ligação do ouvinte; o que sobrar da anterior é ignorado
  let recomecouEm = -Infinity;
  let quedas = 0;               // seguidas, antes da primeira resposta, continuando do arquivo
  let encerrada = false;
  let ponto = null, pontoEm = 0;  // o último ponto visto e quando ele mudou (sem rede o ponto envelhece, o arquivo também)

  const entregar = (f, snap) => { try { f(snap); } catch (err) { log('lista ' + lista + ': erro tratando os dados - ' + texto(err)); } };

  const noFundo = require('./gravar-no-fundo').criar({ arquivo, log: m => log('lista ' + lista + ': ' + m) });
  const tirarArquivo = () => { noFundo.cancelar(); apagar(arquivo); };   // a gravação no ar não pode trazer de volta o que foi apagado
  /** como: 'fundo' = a gravação de rotina, sem parar o programa (30/12/2026) */
  function gravar(como) {
    if (como !== 'fundo') noFundo.cancelar();
    if (relogioGravar) { clearTimeout(relogioGravar); relogioGravar = null; }
    const w = watch;
    if (!w || !ultimo || !w.resumeToken || !w.resumeToken.length || !w.current || fs.existsSync(sinalDesligado)) return false;
    if (!ponto || Buffer.compare(ponto, Buffer.from(w.resumeToken)) !== 0) { ponto = Buffer.from(w.resumeToken); pontoEm = agora(); }
    try {
      const docs = [];
      // o ponto e os documentos do mesmo instante (nada aqui é assíncrono)
      for (const [nome, d] of w.docMap) docs.push({ nome, campos: d._fieldsProto, criado: [d.createTime.seconds, d.createTime.nanoseconds], mudado: [d.updateTime.seconds, d.updateTime.nanoseconds] });
      gravarArquivo(arquivo, { formato: FORMATO, banco: db.formattedName, lista, biblioteca: o.pecas.version, em: pontoEm, completaEm, ponto, docs }, como === 'fundo' ? noFundo : null);
      return true;
    } catch (err) { apagar(arquivo + '.tmp'); log('lista ' + lista + ': não gravei o arquivo (fica o anterior) - ' + texto(err)); return false; }
  }
  const agendarGravar = () => { if (!relogioGravar) { relogioGravar = setTimeout(() => gravar('fundo'), o.gravarDepoisMs || GRAVAR_DEPOIS_MS); if (relogioGravar.unref) relogioGravar.unref(); } };

  function soltar() {
    volta++;
    for (const f of perdas) { try { f(); } catch (e) { /* segue */ } }   // a lista na memória pode envelhecer: quem guarda cópia fica sabendo
    try { parar(); } catch (e) { /* já parou */ }
    parar = () => {};
    watch = null;
    if (relogioGravar) { clearTimeout(relogioGravar); relogioGravar = null; }
    if (relogioLigar) { clearTimeout(relogioLigar); relogioLigar = null; }
  }

  /** Lê tudo de novo, sem o arquivo. */
  function recomecar(motivo) {
    if (encerrada) return;
    log('lista ' + lista + ': ' + motivo + '; leio tudo de novo');
    tirarArquivo();
    soltar();
    ligar(false);
  }

  /** A quantidade bate com a do banco? (1 leitura) */
  async function conferirQuantidade(minha) {
    for (let i = 0; i < 2; i++) {
      const n = (await consulta().count().get()).data().count;
      if (minha !== volta || n === watch.docMap.size) return true;
      await dormir(o.reconferirMs || RECONFERIR_MS);   // pode ter mudado no meio
      if (minha !== volta) return true;
    }
    return false;
  }

  /** A lista inteira do banco é igual à que continuou do arquivo? Devolve { n, certeza }. */
  async function diferencas(minha) {
    const nenhuma = { n: 0, certeza: true };
    let s = await consulta().get();
    const difere = (doBanco, nome) => {
      const meu = watch.docMap.get(nome);
      return doBanco && doBanco.exists ? !meu || meu.updateTime.valueOf() < doBanco.updateTime.valueOf() : !!meu;
    };
    const olhar = () => {
      const doBanco = new Map(s.docs.map(d => [d.ref.path, d]));
      return [...new Set([...doBanco.keys(), ...watch.docMap.keys()])].filter(n => difere(doBanco.get(n), n));
    };
    if (minha !== volta || !olhar().length) return nenhuma;
    await dormir(o.reconferirMs || RECONFERIR_MS);     // o que mudou durante a leitura chega pelo ouvinte
    if (minha !== volta) return nenhuma;
    let suspeitos = olhar();
    if (suspeitos.length > MAX_DIFERENCAS) {
      // muita coisa mudou de uma vez (uma importação?): só conta o que diferir também numa leitura nova
      const antes = new Set(suspeitos);
      s = await consulta().get();
      if (minha !== volta) return nenhuma;
      suspeitos = olhar().filter(n => antes.has(n));
      if (suspeitos.length > MAX_DIFERENCAS) return { n: suspeitos.length, certeza: false };
    }
    if (o.consulta) {
      // lista com filtro: o documento pode existir e ter saído do filtro; quem diz é a própria consulta, mais uma vez
      if (!suspeitos.length) return nenhuma;
      const antes = new Set(suspeitos);
      s = await consulta().get();
      if (minha !== volta) return nenhuma;
      return { n: olhar().filter(n => antes.has(n)).length, certeza: true };
    }
    const certos = [];
    for (const nome of suspeitos) {
      const d = await db.doc(nome).get();
      if (minha !== volta) return nenhuma;
      if (difere(d, nome)) certos.push(nome);
    }
    return { n: certos.length, certeza: true };
  }

  async function conferir(minha, tentativa = 0) {
    try {
      if (!(await conferirQuantidade(minha))) { recomecar('a quantidade não bate com a do banco'); return; }
      if (minha !== volta || agora() - completaEm < CONFERIR_A_CADA_MS) return;
      const dif = await diferencas(minha);
      if (minha !== volta) return;
      if (dif.n && !dif.certeza) { recomecar('a conferência achou ' + dif.n + ' registros diferentes de uma vez'); return; }
      if (dif.n) {
        try { fs.writeFileSync(sinalDesligado, new Date(agora()).toISOString() + ' ' + dif.n + ' registro(s) diferente(s) do banco\n'); } catch (e) { /* segue: lê tudo agora */ }
        recomecar('ATENÇÃO: a conferência achou ' + dif.n + ' registro(s) diferente(s) do banco e desliguei o arquivo');
        return;
      }
      completaEm = agora();
      gravar();
      log('lista ' + lista + ': conferência do dia, ' + watch.docMap.size + ' iguais ao banco');
    } catch (err) {
      if (minha !== volta) return;
      const ms = Math.min((o.repetirMs || REPETIR_CONFERENCIA_MS) * 2 ** tentativa, 30 * 60 * 1000);
      log('lista ' + lista + ': não consegui conferir (' + texto(err) + '); tento de novo em ' + Math.round(ms / 1000) + 's');
      await dormir(ms);
      if (minha === volta && !encerrada) return conferir(minha, tentativa + 1);
    }
  }

  function chegou(snap, minha, lidos, continuou) {
    if (minha !== volta) return;
    espera = 30000;
    quedas = 0;
    const primeira = !ultimo || ultimo.volta !== minha;
    consumo.contarLeituras(TAREFA, lidos, lista.replace(/-.*$/, ''));
    ultimo = { snap, volta: minha };
    if (primeira) {
      if (!continuou) completaEm = agora();
      log('lista ' + lista + ': ' + snap.size + ' registros' + (continuou ? '; continuei do arquivo, ' + snap.docChanges().length + ' mudaram' : ' lidos do banco'));
      // o ponto só fica pronto depois desta resposta
      if (continuou) void Promise.resolve().then(() => conferir(minha));
    }
    agendarGravar();
    if (ocupado.parando()) return;
    for (const f of ouvintes) entregar(f, snap);
  }

  function caiu(err, minha, continuou) {
    if (minha !== volta || encerrada) return;
    const jaTinha = ultimo && ultimo.volta === minha;
    if (foiQueda(err) && (jaTinha || (continuou && ++quedas < MAX_QUEDAS_COM_ARQUIVO))) {
      // os documentos e o ponto da memória continuam certos: guarda e continua deles quando a rede voltar
      if (jaTinha) gravar();
      soltar();
      log('lista ' + lista + ': perdi o ouvinte (' + texto(err) + '); continuo do arquivo em ' + Math.round(espera / 1000) + 's');
      relogioLigar = setTimeout(() => ligar(true), o.esperaMs || espera);
      espera = Math.min(espera * 2, 30 * 60 * 1000);
      return;
    }
    soltar();
    tirarArquivo();
    quedas = 0;
    if (continuou && !jaTinha) { log('lista ' + lista + ': o banco não aceitou continuar do arquivo (' + texto(err) + '); leio tudo'); ligar(false); return; }
    log('lista ' + lista + ': perdi o ouvinte (' + texto(err) + '); tento de novo em ' + Math.round(espera / 1000) + 's');
    relogioLigar = setTimeout(() => ligar(false), o.esperaMs || espera);
    espera = Math.min(espera * 2, 30 * 60 * 1000);
  }

  function ligar(usarArquivo) {
    if (encerrada) return;
    const minha = ++volta;
    const p = o.pecas;
    if (!p) {   // sem as peças da biblioteca: o ouvinte comum (o consumo.js já conta as leituras dele)
      parar = consulta().onSnapshot(s => chegou(s, minha, 0, false), e => caiu(e, minha, false));
      return;
    }
    let guardado = null;
    if (usarArquivo) {
      const r = fs.existsSync(sinalDesligado) ? { motivo: 'o arquivo está desligado (' + path.basename(sinalDesligado) + ')' }
        : lerArquivo(arquivo, { banco: db.formattedName, lista, biblioteca: p.version }, agora());
      if (r.guardado) guardado = r.guardado; else log('lista ' + lista + ': ' + r.motivo + '; leio tudo');
    }
    const q = consulta();
    let semente = null;
    if (guardado) {
      // monta os documentos antes de ligar: arquivo com dado ruim não chega ao ouvinte
      try {
        semente = guardado.docs.map(g => {
          const b = new p.DocumentSnapshotBuilder(db.doc(g.nome));
          b.fieldsProto = g.campos;
          b.createTime = new p.Timestamp(g.criado[0], g.criado[1]);
          b.updateTime = new p.Timestamp(g.mudado[0], g.mudado[1]);
          b.readTime = b.updateTime;
          return b.build();
        });
      } catch (err) { semente = null; log('lista ' + lista + ': arquivo com registro ruim (' + texto(err) + '); leio tudo'); tirarArquivo(); }
    }
    const w = new p.QueryWatch(db, q, q._queryOptions && q._queryOptions.converter);
    const continuou = !!semente;
    completaEm = continuou ? guardado.completaEm : 0;
    let primeira = true;
    watch = w;
    parar = w.onSnapshot((lidoEm, tamanho, docs, mudancas) => {
      const snap = new p.QuerySnapshot(q, lidoEm, tamanho, docs, mudancas);
      const mudou = snap.docChanges().length;
      const lidos = primeira ? (continuou ? Math.max(1, mudou, w.lidosDoBanco || 0) : Math.max(1, tamanho)) : mudou;
      primeira = false;
      chegou(snap, minha, lidos, continuou);
    }, err => caiu(err, minha, continuou));
    // O banco mandou recomeçar (ponto vencido ou quantidade diferente), na partida ou com o robô ligado: joga fora a lista e
    // lê tudo do zero. Deixar com a biblioteca não serve: se a conexão cair no meio da releitura, ela esquece o que ia tirar
    // e o registro apagado fica na lista. Se acabou de recomeçar, espera antes de ler
    // outra vez (a biblioteca releria na hora, sem parar).
    const resetar = w.resetDocs.bind(w);
    w.resetDocs = () => {
      if (minha !== volta) return;
      if (!w.docMap.size) { resetar(); return; }
      if (agora() - recomecouEm < 60 * 1000) {
        log('lista ' + lista + ': o banco mandou recomeçar de novo; leio tudo em ' + Math.round(espera / 1000) + 's');
        tirarArquivo();
        soltar();
        relogioLigar = setTimeout(() => ligar(false), o.esperaMs || espera);
        return;
      }
      recomecouEm = agora();
      recomecar('o banco mandou recomeçar');
    };
    if (semente) {
      // a ligação com o banco só começa depois deste trecho (initStream espera uma promessa)
      const receber = w.onData.bind(w);
      w.onData = proto => { if (proto && proto.documentChange) w.lidosDoBanco = (w.lidosDoBanco || 0) + 1; receber(proto); };
      for (const d of semente) w.addDoc(d);
      w.resumeToken = guardado.ponto;
    }
  }

  const vivo = setInterval(() => gravar('fundo'), GRAVAR_A_CADA_MS);
  if (vivo.unref) vivo.unref();
  ligar(true);

  return {
    arquivo,
    gravar,
    ouvintes: () => ouvintes.size,
    ouvir(aoChegar, aoPerder) {
      // cada um roda no contexto (a tarefa do consumo.js) de quem pediu
      const f = AsyncResource.bind(aoChegar);
      ouvintes.add(f);
      if (aoPerder) perdas.add(aoPerder);
      // quem chega depois recebe a lista que já está na memória, sem ler o banco
      if (ultimo && ultimo.volta === volta) { const s = ultimo; setImmediate(() => { if (ouvintes.has(f) && ultimo === s && !ocupado.parando()) entregar(f, s.snap); }); }
      return () => { ouvintes.delete(f); if (aoPerder) perdas.delete(aoPerder); };
    },
    encerrar() { encerrada = true; clearInterval(vivo); soltar(); ouvintes.clear(); perdas.clear(); },
  };
}

// ---------- as listas do processo ----------
const abertas = new WeakMap();   // db → Map(lista → a lista)

/** Ouve a lista inteira (clientes ou cadastro). aoChegar recebe { size, docs, forEach, docChanges() }; aoPerder (opcional) avisa que o
 *  ouvinte caiu e a cópia pode envelhecer. Devolve o parar. */
function ouvirLista(db, lista, aoChegar, log, aoPerder, opcoes) {
  if (!LISTAS.has(lista)) throw new Error('lista desconhecida: ' + lista);
  if (!abertas.has(db)) abertas.set(db, new Map());
  const doBanco = abertas.get(db);
  if (!doBanco.has(lista)) {
    const o = Object.assign({ pecas: pecasDaBiblioteca(db) }, opcoes);
    doBanco.set(lista, consumo.tarefa(TAREFA, () => criarLista(db, lista, log || (() => {}), o)));
  }
  return doBanco.get(lista).ouvir(aoChegar, aoPerder);
}

/**
 * Uma consulta com filtro (30/12/2026: as saídas do SIEG, as rotinas, as notas e as guias do FGTS vinham inteiras do banco a cada religada).
 * nome: a lista e o filtro ('rotinas-2026-11-2026-12'): outro filtro é outro arquivo, e os do filtro antigo (o mesmo prefixo) são apagados.
 * ATENÇÃO: continuando do arquivo, o primeiro docChanges() traz só o que mudou; a lista inteira está sempre em docs. Devolve o parar.
 */
function ouvirConsulta(db, prefixo, filtro, consulta, aoChegar, log, aoPerder, opcoes) {
  const nome = (prefixo + '-' + filtro).replace(/[^\w-]/g, '_');
  if (!abertas.has(db)) abertas.set(db, new Map());
  const doBanco = abertas.get(db);
  if (!doBanco.has(nome)) {
    const o = Object.assign({ pecas: pecasDaBiblioteca(db), gravarDepoisMs: 60 * 1000 }, opcoes, { consulta });
    const pasta = o.pasta || PASTA, comeco = nomeDoProcesso() + '-' + prefixo + '-', meu = nomeDoProcesso() + '-' + nome + '.bin';
    try { for (const f of fs.readdirSync(pasta)) if (f.startsWith(comeco) && f.endsWith('.bin') && f !== meu) apagar(path.join(pasta, f)); } catch (e) { /* ainda não há pasta */ }
    doBanco.set(nome, consumo.tarefa(TAREFA, () => criarLista(db, nome, log || (() => {}), o)));
  }
  const l = doBanco.get(nome), parar = l.ouvir(aoChegar, aoPerder);
  return () => { parar(); if (doBanco.get(nome) === l && !l.ouvintes()) { l.encerrar(); doBanco.delete(nome); } };
}

/** Fecha tudo (testes). */
function encerrar(db) { const m = abertas.get(db); if (m) { for (const l of m.values()) l.encerrar(); abertas.delete(db); } }
const aberta = (db, lista) => (abertas.get(db) || new Map()).get(lista) || null;

module.exports = { ouvirLista, ouvirConsulta, criarLista, encerrar, aberta, pecasDaBiblioteca, lerArquivo, gravarArquivo, PASTA, VALE_MS, CONFERIR_A_CADA_MS };
