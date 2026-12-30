// TESTE DE VELOCIDADE: mudar arquivo de pasta pelo programa do Drive (G:) ou direto pelo Google (a API)? (30/12/2026, o arquivador
// anda a uns 80 por minuto, com XML ou com PDF). Roda no NILMA-SERVER, à mão:   node teste-velocidade-drive.js
//
// Só mexe no que ele mesmo cria: a pasta "_teste-velocidade <hora>" dentro da Claudio Secretario ("_" = o arquivador não lê), com
// XMLs de mentira. No fim, essa pasta (e só ela, pelo id) vai para a lixeira do Drive. Nenhum arquivo de cliente é lido nem movido.
// Mede, em rodadas alternadas: ler e mover pelo G:, ler e mover pela API; e quando a mudança pelo G: chegou mesmo ao Google.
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
      // na rodada par, a API vem antes: nenhum dos dois leva sempre a vantagem
      for (const jeito of rodada % 2 ? ['G', 'API'] : ['API', 'G']) {
        const nomeDe = 'de-' + jeito + rodada, nomePara = 'para-' + jeito + rodada;
        const de = await criarPasta(nomeDe, raiz), para = await criarPasta(nomePara, raiz);
        const arquivos = Array.from({ length: N }, (_, i) => ({ nome: 'teste-' + rodada + '-' + String(i).padStart(4, '0') + '.xml' }));
        log('rodada ' + rodada + ', ' + (jeito === 'G' ? 'pelo programa do Drive (G:)' : 'direto pelo Google (API)') + ': criando ' + N + ' arquivos de mentira');
        const c = await emParalelo(arquivos, 8, async a => { a.id = (await chamar(() => drive.files.create({ requestBody: { name: a.nome, parents: [de] }, media: { mimeType: 'text/xml', body: conteudo(a.nome).toString() }, fields: 'id', supportsAllDrives: true }))).data.id; });
        if (c.erros.length) throw new Error('não criei os arquivos de mentira: ' + c.erros[0]);
        if (jeito === 'G') {
          const pDe = path.join(raizG, nomePasta, nomeDe), pPara = path.join(raizG, nomePasta, nomePara);
          await esperar('os arquivos de mentira não apareceram no G:', o.prazoMs || 6 * 60000, async () => { try { return fs.existsSync(pPara) && (await fs.promises.readdir(pDe)).length >= N; } catch (e) { return false; } });
          anotar('ler pelo G', N, await emParalelo(arquivos, J, a => fs.promises.readFile(path.join(pDe, a.nome))));
          const t0 = Date.now();
          // os mesmos passos do arquivador: confere o original, confere o destino livre, troca de pasta
          anotar('mover pelo G', N, await emParalelo(arquivos, J, async a => { await fs.promises.stat(path.join(pDe, a.nome)); if (fs.existsSync(path.join(pPara, a.nome))) throw new Error('o destino já existe'); await fs.promises.rename(path.join(pDe, a.nome), path.join(pPara, a.nome)); }));
          await esperar('a mudança do G: não chegou ao Google', o.prazoMs || 10 * 60000, async () => (await nomesEm(para)).size >= N);
          anotar('mover pelo G até o Google confirmar', N, { ms: Date.now() - t0, erros: [] });
        } else {
          anotar('ler pela API', N, await emParalelo(arquivos, J, a => chamar(() => drive.files.get({ fileId: a.id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer' }))));
          const antes = freios;
          anotar('mover pela API', N, await emParalelo(arquivos, J, a => chamar(() => drive.files.update({ fileId: a.id, addParents: para, removeParents: de, fields: 'id', supportsAllDrives: true }))));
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

module.exports = { rodar, emParalelo };

if (require.main === module) {
  (async () => {
    const d = require('./drive-arquivos');
    const raizG = process.env.ARQ_NOVO_ORIGEM || 'G:\\Meu Drive\\Claudio Secretario';
    if (!fs.existsSync(raizG)) throw new Error('não achei ' + raizG + ': este teste roda no servidor, com o Google Drive aberto');
    const saida = path.join(__dirname, 'teste-velocidade-drive.log');   // o resultado fica guardado
    const log = t => { console.log(t); try { fs.appendFileSync(saida, t + '\n'); } catch (e) { /* só na tela */ } };
    log('=== ' + new Date().toLocaleString('pt-BR'));
    const drive = d.getDrive();
    await rodar({ drive, raizId: await d.pastaRaiz(drive), raizG, porRodada: +process.argv[2] || 200, log });
  })().catch(e => { console.log('O teste parou: ' + e.message); process.exitCode = 1; });
}
