// Mover e renomear direto no Google (30/12/2026, o dono: "eu falei que quero o mais rápido possível"): pelo programa do Drive (G:) trocar de pasta e de
// nome fez ~300 arquivos por minuto; pela API, uma chamada só troca os dois. Precisa do acesso "drive" (node gmail-auth.js --caixa drive, num token
// separado, só no servidor); sem ele, tudo segue pelo G:.
//
// As ÚNICAS mudanças que este arquivo faz são files.update com a pasta e o nome (mover) e files.update { trashed: true } (tirar), que é o mesmo que o
// unlink no G: já fazia com o repetido, depois da cópia conferida no servidor: 30 dias na lixeira. Nunca files.delete, nunca grava conteúdo.
//
// Só move o que o lote leu e conferiu pelo Google (leitura-pelo-google.js). Devolve true (moveu) ou false (vá pelo G:); lança quando o destino já tem o
// nome ou quando não dá para saber se moveu, e aí o arquivador tenta de novo depois, como em qualquer erro.
const path = require('path');
const { criar: criarLeitura, limitador, codigoDe, chave } = require('./leitura-pelo-google');

const { PRECO } = require('./cota-do-google');

const pedeCalma = e => {
  const cod = codigoDe(e), t = JSON.stringify((e && (e.errors || (e.response && e.response.data))) || '') + String(e && e.message || '');
  return cod === 429 || (cod === 403 && /rate|quota|limit/i.test(t));
};

/** o: { drive (com o acesso inteiro), leitor (o da Claudio Secretario), origem (a pasta dela no G:), raiz ('G:\\Meu Drive'), log, tempoMs, pausaMs, maxJuntas, cota } */
function criar(o) {
  // na pausa curta, espera: 48 de uma vez no G: seria pior do que 5 segundos parado
  const tempoMs = o.tempoMs || 30000, esperarMs = o.esperarMs == null ? 10000 : o.esperarMs;
  const vez = limitador({ maxJuntas: o.maxJuntas || 48, inicio: 24, pausaMs: o.pausaMs, log: o.log, nome: 'mover pelo Google', enquanto: 'movendo pelo G:' });
  // as pastas de destino, pela lista do Google (com o que já foi movido por aqui, que o G: leva uns segundos para mostrar)
  const cota = o.cota || null;
  const destinos = criarLeitura({ cota, raiz: o.raiz, drive: o.drive, raizId: 'root', log: o.log, pausaMs: o.pausaMs, tempoMs });
  const conta = { google: 0, g: 0 };
  const pelog = () => { conta.g++; return false; };

  /** Onde o arquivo está agora: 'destino', 'origem' ou 'outro'. */
  async function ondeEsta(id, para, nome, dePasta) {
    if (cota) cota.gastar(PRECO.ver);
    const f = (await o.drive.files.get({ fileId: id, fields: 'id, name, parents' }, { timeout: tempoMs, retry: false })).data;
    const pais = f.parents || [];
    return pais.includes(para) && f.name === nome ? 'destino' : pais.includes(dePasta) ? 'origem' : 'outro';
  }

  async function mover(de, alvo) {
    const f = o.leitor.lido(de);
    if (!f || !(await vez.esperar(esperarMs))) return pelog();
    const relAlvo = path.relative(o.raiz, alvo), relDe = path.relative(o.origem, de);
    if (!relAlvo || relAlvo.startsWith('..') || path.isAbsolute(relAlvo) || relDe.startsWith('..') || path.isAbsolute(relDe)) return pelog();
    const pastaAlvo = path.dirname(relAlvo), nome = path.basename(relAlvo);
    let para, dePasta, lista;
    try {
      para = await destinos.idDaPasta(pastaAlvo);
      dePasta = await o.leitor.idDaPasta(path.dirname(relDe));
      if (!para || !dePasta) return pelog();      // a pasta nasceu agora no G: e ainda não subiu
      lista = await destinos.pasta(pastaAlvo === '.' ? '' : pastaAlvo);
    } catch (e) { return pelog(); }
    const k = chave(nome);
    if (lista.has(k)) throw new Error('o destino apareceu no meio da execução: ' + alvo + ' (o original ficou)');
    lista.set(k, { id: f.id, name: nome });        // reservado: dois com o mesmo nome não vão juntos
    try {
      if (cota) await cota.pegar(PRECO.mover, true);
      await vez.chamar(() => o.drive.files.update({ fileId: f.id, addParents: para, removeParents: dePasta, requestBody: { name: nome }, fields: 'id' }, { timeout: tempoMs, retry: false }));
    } catch (e) {
      if (e.pausado) { lista.delete(k); return pelog(); }
      if (pedeCalma(e)) { vez.frear(e); lista.delete(k); return pelog(); }
      const cod = codigoDe(e);
      if (cod >= 400 && cod < 500) { lista.delete(k); return pelog(); }   // recusou este arquivo (de outra pessoa, saiu do lugar): nada mudou
      // sem resposta: pode ter movido. Pergunta antes de fazer qualquer outra coisa
      let onde = '';
      for (let i = 0; i < 3 && !onde; i++) { try { onde = await ondeEsta(f.id, para, nome, dePasta); } catch (x) { await new Promise(r => setTimeout(r, o.esperaMs == null ? 2000 : o.esperaMs)); } }
      if (onde !== 'destino') {
        lista.delete(k); vez.frear(e);
        if (onde === 'origem') return pelog();
        throw new Error('o Google não confirmou a mudança de ' + path.basename(de) + ': ' + String(e.message).slice(0, 120));
      }
    }
    o.leitor.marcarSaida(de);
    conta.google++;
    return true;
  }
  /** O original repetido, com a cópia já conferida na quarentena: para a lixeira do Drive. true ou false (vá pelo G:). */
  async function tirar(de) {
    const f = o.leitor.lido(de);
    if (!f || !(await vez.esperar(esperarMs))) return pelog();
    try { if (cota) await cota.pegar(PRECO.mover, true); await vez.chamar(() => o.drive.files.update({ fileId: f.id, requestBody: { trashed: true }, fields: 'id' }, { timeout: tempoMs, retry: false })); }
    catch (e) { const cod = codigoDe(e); if (pedeCalma(e) || !(cod >= 400 && cod < 500)) vez.frear(e); return pelog(); }   // pôr duas vezes na lixeira dá no mesmo
    o.leitor.marcarSaida(de);
    conta.google++;
    return true;
  }
  function contar() { const r = { google: conta.google, g: conta.g }; conta.google = conta.g = 0; return r; }
  return { mover, tirar, contar, _limite: vez.limite };
}

/** O mesmo, ligado sem religar o robô: olha de minuto em minuto se o acesso já foi liberado; até lá, tudo pelo G:. o: { tem(), criar(), log, aCadaMs } */
function quandoLiberar(o) {
  let m = null, olheiEm = -Infinity;
  const pronto = () => {
    if (m || Date.now() - olheiEm < (o.aCadaMs || 60000)) return m;
    olheiEm = Date.now();
    try { if (o.tem()) { m = o.criar(); o.log('acesso ao Drive liberado: movo direto pelo Google'); } } catch (e) { o.log('mover pelo Google: não liguei (' + e.message + ')'); }
    return m;
  };
  return { mover: async (de, para) => (pronto() ? m.mover(de, para) : false), tirar: async de => (pronto() ? m.tirar(de) : false), contar: () => (m ? m.contar() : null) };
}

module.exports = { criar, quandoLiberar };
