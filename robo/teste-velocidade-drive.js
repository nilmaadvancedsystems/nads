// TESTE DE VELOCIDADE: mudar arquivo de pasta pelo programa do Drive (G:) ou direto pelo Google (a API)? (30/12/2026, o arquivador
// anda a uns 80 por minuto, com XML ou com PDF). Roda no NILMA-SERVER, à mão:   node teste-velocidade-drive.js
//
// Só mexe no que ele mesmo cria: a pasta "_teste-velocidade <hora>" dentro da Claudio Secretario ("_" = o arquivador não lê), com
// XMLs de mentira. No fim, essa pasta (e só ela, pelo id) vai para a lixeira do Drive. Nenhum arquivo de cliente é lido nem movido.
// Mede em rodadas alternadas, sempre com nome novo no destino (o dono, 30/12/2026: "manter renomeando"):
//   G      o de hoje: cada arquivo troca de pasta e de nome pelo programa do Drive;
//   PASTA  a pasta inteira troca de lugar de uma vez e depois cada arquivo troca só de nome (não pede permissão nova);
//   API    cada arquivo troca de pasta e de nome num pedido só, direto ao Google.
// O que vale é "até o Google confirmar": o programa do Drive responde antes de a mudança chegar lá. São 400 por vez porque o freio
// só aparece depois de uns 260 seguidos. O arquivador divide o mesmo limite, então espera enquanto o teste
// roda (o _execucao.lock, o aviso que ele já respeita entre um lote e outro) e volta sozinho no fim.
'use strict';
const fs = require('fs');
const path = require('path');

const dormir = ms => new Promise(r => setTimeout(r, ms));
/** Faz f(item) para todos, "juntos" de cada vez. Devolve { ms, erros }. */
async function emParalelo(itens, juntos, f) {
  const t0 = Date.now(), erros = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(juntos, itens.length) }, async () => { while (i < itens.length) { const x = itens[i++]; try { await f(x); } catch (e) { erros.push(e.message); } } }));
  return { ms: Math.max(1, Date.now() - t0), erros };
}
const freou = e => { const c = Number(e.code || (e.response && e.response.status)); return c === 429 || (c === 403 && /rate|quota/i.test(e.message + JSON.stringify(e.errors || ''))) || c >= 500; };

/** o: { drive, raizId (a Claudio Secretario na API), raizG (a mesma no G:), porRodada, rodadas, juntos, log, esperaMs } */
async function rodar(o) {
  const { drive, raizId, raizG, log } = o;
  const N = o.porRodada || 100, R = o.rodadas || 2, J = o.juntos || 16, PASSO = o.esperaMs || 3000;
  const nomePasta = '_teste-velocidade ' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  let freios = 0;
  /** Uma chamada ao Google; se ele mandar ir mais devagar, espera e tenta de novo (e conta). */
  const chamar = async f => {
    for (let n = 0; ; n++) { try { return await f(); } catch (e) { if (n >= 6 || !freou(e)) throw e; freios++; await dormir(Math.min(32000, 1000 * 2 ** n) * (o.esperaMs ? 0.01 : 1) + Math.random() * 300); } }
  };
  const criarPasta = async (nome, pai) => (await chamar(() => drive.files.create({ requestBody: { name: nome, mimeType: 'application/vnd.google-apps.folder', parents: [pai] }, fields: 'id', supportsAllDrives: true }))).data.id;
  const nomesEm = async id => {
    const nomes = new Set(); let pageToken;
    do { const r = (await chamar(() => drive.files.list({ q: "'" + id + "' in parents and trashed = false", fields: 'nextPageToken, files(name)', pageSize: 1000, pageToken, supportsAllDrives: true, includeItemsFromAllDrives: true }))).data; for (const f of r.files || []) nomes.add(f.name); pageToken = r.nextPageToken; } while (pageToken);
    return nomes;
  };
  const esperar = async (oQue, prazoMs, f) => { const t0 = Date.now(); while (Date.now() - t0 < prazoMs) { if (await f()) return Date.now() - t0; await dormir(PASSO); } throw new Error('não deu tempo: ' + oQue); };
  const conteudo = n => Buffer.from('<?xml version="1.0"?><teste n="' + n + '-' + Math.random() + '">' + 'arquivo de mentira '.repeat(250) + '</teste>');

  const soma = {};
  const anotar = (k, n, r) => { const s = soma[k] || (soma[k] = { n: 0, ms: 0, erros: 0 }); s.n += n; s.ms += r.ms; s.erros += r.erros.length; log('  ' + k + ': ' + n + ' em ' + (r.ms / 1000).toFixed(1) + ' s = ' + Math.round(n / r.ms * 60000) + ' por minuto' + (r.erros.length ? ' · ' + r.erros.length + ' erro(s): ' + r.erros[0] : '')); };
  const raiz = await criarPasta(nomePasta, raizId);
  try {
    for (let rodada = 1; rodada <= R; rodada++) {
      // na rodada par, a ordem inverte: nenhum leva sempre a vantagem
      for (const jeito of rodada % 2 ? ['G', 'PASTA', 'API'] : ['API', 'PASTA', 'G']) {
        const nomeDe = 'de-' + jeito + rodada, nomePara = 'para-' + jeito + rodada;
        const de = await criarPasta(nomeDe, raiz), para = await criarPasta(nomePara, raiz);
        const novo = a => '07-2021 - NFC-e ' + a.nome.slice(6);
        const arquivos = Array.from({ length: N }, (_, i) => ({ nome: 'teste-' + rodada + '-' + String(i).padStart(4, '0') + '.xml' }));
        log('rodada ' + rodada + ', ' + { G: 'pelo programa do Drive (G:)', PASTA: 'a pasta inteira e depois os nomes (G:)', API: 'direto pelo Google (API)' }[jeito] + ': criando ' + N + ' arquivos de mentira');
        const c = await emParalelo(arquivos, 8, async a => { a.id = (await chamar(() => drive.files.create({ requestBody: { name: a.nome, parents: [de] }, media: { mimeType: 'text/xml', body: conteudo(a.nome).toString() }, fields: 'id', supportsAllDrives: true }))).data.id; });
        if (c.erros.length) throw new Error('não criei os arquivos de mentira: ' + c.erros[0]);
        if (jeito !== 'API') {
          const pDe = path.join(raizG, nomePasta, nomeDe), pPara = path.join(raizG, nomePasta, nomePara);
          await esperar('os arquivos de mentira não apareceram no G:', o.prazoMs || 6 * 60000, async () => { try { return fs.existsSync(pPara) && (await fs.promises.readdir(pDe)).length >= N; } catch (e) { return false; } });
          if (jeito === 'G') anotar('ler pelo G', N, await emParalelo(arquivos, J, a => fs.promises.readFile(path.join(pDe, a.nome))));
          const t0 = Date.now(), nome = jeito === 'G' ? 'hoje: um a um pelo G' : 'pasta inteira + nomes pelo G';
          let onde = pDe, para2 = pPara, idFinal = para;
          if (jeito === 'PASTA') { onde = para2 = path.join(pPara, nomeDe); idFinal = de; await fs.promises.rename(pDe, onde); }
          // os mesmos passos do arquivador: confere o original, confere o destino livre, troca
          const r = await emParalelo(arquivos, J, async a => { const x = path.join(onde, a.nome), y = path.join(para2, novo(a)); await fs.promises.stat(x); if (fs.existsSync(y)) throw new Error('o destino já existe'); await fs.promises.rename(x, y); });
          log('  o programa do Drive respondeu em ' + (r.ms / 1000).toFixed(1) + ' s; espero chegar ao Google');
          const certos = arquivos.length - r.erros.length;
          await esperar('a mudança do G: não chegou ao Google', o.prazoMs || 15 * 60000, async () => { const n = await nomesEm(idFinal); return arquivos.filter(a => n.has(novo(a))).length >= certos; });
          anotar(nome, N, { ms: Date.now() - t0, erros: r.erros });
        } else {
          anotar('ler pela API', N, await emParalelo(arquivos, J, a => chamar(() => drive.files.get({ fileId: a.id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer' }))));
          const antes = freios;
          anotar('um a um pela API', N, await emParalelo(arquivos, J, a => chamar(() => drive.files.update({ fileId: a.id, addParents: para, removeParents: de, requestBody: { name: novo(a) }, fields: 'id', supportsAllDrives: true }))));
          if (freios > antes) log('  o Google pediu para ir mais devagar ' + (freios - antes) + ' vez(es)');
          const chegaram = (await nomesEm(para)).size;
          if (chegaram < N) log('  atenção: só ' + chegaram + ' de ' + N + ' aparecem no destino');
        }
      }
    }
  } finally {
    // só a pasta criada nesta execução, pelo id; vai para a lixeira (dá para recuperar)
    try { await chamar(() => drive.files.update({ fileId: raiz, requestBody: { trashed: true }, fields: 'id', supportsAllDrives: true })); log('a pasta de teste foi para a lixeira do Drive'); }
    catch (e) { log('NÃO consegui tirar a pasta de teste "' + nomePasta + '": ' + e.message + '. Pode apagar à mão'); }
  }
  const porMinuto = Object.fromEntries(Object.entries(soma).map(([k, s]) => [k, Math.round(s.n / s.ms * 60000)]));
  log('');
  log('RESULTADO (por minuto)');
  for (const [k, v] of Object.entries(porMinuto)) log('  ' + k.padEnd(38) + String(v).padStart(7) + (soma[k].erros ? '   (' + soma[k].erros + ' erros)' : ''));
  log('  o Google pediu para ir mais devagar: ' + freios + ' vez(es)');
  return { porMinuto, freios, erros: Object.values(soma).reduce((n, s) => n + s.erros, 0), nomePasta };
}

/**
 * O arquivador espera enquanto f roda: cria o _execucao.lock (se já existir, é de outro trabalho: não mexe e não roda) e tira no
 * fim, mesmo com erro ou Ctrl+C. Se o PC desligar no meio, o aviso vence sozinho em 4 horas.
 */
async function comOArquivadorParado(trava, esperaMs, log, f) {
  try { fs.writeFileSync(trava, JSON.stringify({ quem: 'teste-velocidade-drive', pid: process.pid, em: new Date().toISOString() }), { flag: 'wx' }); }
  catch (e) { throw new Error(e.code === 'EEXIST' ? 'há outro trabalho no arquivador agora (' + trava + '). Tente mais tarde' : e.message); }
  const soltar = () => { try { fs.unlinkSync(trava); } catch (e) { /* já saiu */ } };
  const parar = () => { soltar(); process.exit(1); };
  process.once('SIGINT', parar); process.once('SIGTERM', parar);
  try { log('o arquivador vai esperar o teste; dou ' + Math.round(esperaMs / 60000) + ' min para ele terminar o lote e o Google aliviar'); await dormir(esperaMs); return await f(); }
  finally { soltar(); process.removeListener('SIGINT', parar); process.removeListener('SIGTERM', parar); log('o arquivador já pode continuar'); }
}

module.exports = { rodar, emParalelo, comOArquivadorParado };

if (require.main === module) {
  (async () => {
    const d = require('./drive-arquivos');
    const raizG = process.env.ARQ_NOVO_ORIGEM || 'G:\\Meu Drive\\Claudio Secretario';
    if (!fs.existsSync(raizG)) throw new Error('não achei ' + raizG + ': este teste roda no servidor, com o Google Drive aberto');
    // sem a mesma pasta que o robô usa, ele não veria o aviso e continuaria trabalhando no meio do teste
    const controle = path.join(process.env.ARQUIVO_RAIZ || '', '_CONTROLE');
    if (!process.env.ARQUIVO_RAIZ || !fs.existsSync(controle)) throw new Error('não achei a pasta de controle da rotina (ARQUIVO_RAIZ): rode com o mesmo usuário do Windows que roda o robô');
    const saida = path.join(__dirname, 'teste-velocidade-drive.log');   // o resultado fica guardado
    const log = t => { console.log(t); try { fs.appendFileSync(saida, t + '\n'); } catch (e) { /* só na tela */ } };
    log('=== ' + new Date().toLocaleString('pt-BR'));
    const drive = d.getDrive();
    const raizId = await d.pastaRaiz(drive);
    await comOArquivadorParado(path.join(controle, '_execucao.lock'), 6 * 60000, log, () => rodar({ drive, raizId, raizG, porRodada: +process.argv[2] || 400, log }));
  })().catch(e => { console.log('O teste parou: ' + e.message); process.exitCode = 1; });
}
