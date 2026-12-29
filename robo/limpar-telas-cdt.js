// A limpeza única das telas da CDT (29/12/2026; o dono: "remove essas cdt q nem e uma cdt"). De 27/11 a 05/12/2026 o robô das
// certidões salvou a TELA "CDT emitida" do site da SEF-MG no lugar da certidão, uma por empresa; em 22/12 o arquivador levou
// todas para CERTIDÕES\ESTADUAL\TELAS DA CDT. Aqui elas vão para a LIXEIRA do Drive (o Google guarda por 30 dias).
// Só sai o PDF que está direto numa pasta com esse nome e que, lido, é mesmo a tela; o resto fica e é contado. A pasta que ficou
// vazia sai junto. Roda uma vez, na nuvem; o fim fica em robo/telasDaCdt (com erro no meio, tenta de novo ao religar).
const PASTA = 'TELAS DA CDT';
const TODOS = { supportsAllDrives: true, includeItemsFromAllDrives: true };

async function listar(drive, q) {
  const lista = [];
  let pageToken;
  do {
    const r = (await drive.files.list(Object.assign({ q, fields: 'nextPageToken, files(id, name, mimeType)', pageSize: 200, pageToken }, TODOS))).data;
    lista.push(...(r.files || []));
    pageToken = r.nextPageToken;
  } while (pageToken);
  return lista;
}

/** deps: { ler(buffer) -> texto, eTela(texto) }. Devolve { telas, ficaram, pastas, erros }. */
async function limparTelasDaCdt(drive, log, { ler, eTela }) {
  const conta = { telas: 0, ficaram: 0, pastas: 0, erros: 0 };
  const lixeira = id => drive.files.update({ fileId: id, requestBody: { trashed: true }, supportsAllDrives: true });
  const pastas = await listar(drive, "name = '" + PASTA + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
  for (const pasta of pastas) {
    // o nome da busca do Drive não diferencia maiúsculas
    if (pasta.name !== PASTA) continue;
    try {
      let sobrou = 0;
      for (const f of await listar(drive, "'" + pasta.id + "' in parents and trashed = false")) {
        let tela = false;
        if (f.mimeType === 'application/pdf') {
          const r = await drive.files.get({ fileId: f.id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer' });
          tela = eTela(await ler(Buffer.from(r.data)));
        }
        if (!tela) { sobrou++; conta.ficaram++; log('telas da CDT: não é a tela, ficou:', f.name, f.id); continue; }
        await lixeira(f.id);
        conta.telas++;
      }
      if (!sobrou) { await lixeira(pasta.id); conta.pastas++; }
    } catch (err) { conta.erros++; log('telas da CDT: a pasta', pasta.id, 'ficou para depois -', err.message); }
  }
  return conta;
}

async function rodarUmaVez(db, drive, log, deps) {
  const ref = db.collection('robo').doc('telasDaCdt');
  const s = await ref.get();
  // a primeira rodada (29/12, 17h20) não leu os PDFs e deixou todos: sem nenhuma tela retirada, vale rodar de novo
  if (s.exists && s.data().feitoEm && s.data().telas) return null;
  const conta = await limparTelasDaCdt(drive, log, deps);
  await ref.set(Object.assign({}, conta, { em: new Date().toISOString(), feitoEm: conta.erros ? '' : new Date().toISOString() }));
  log('telas da CDT na lixeira do Drive:', conta.telas, '· ficaram', conta.ficaram, '· pastas', conta.pastas, '· erros', conta.erros);
  return conta;
}

/** O texto do PDF inteiro (o textoDoPdf devolve as páginas, não o texto). */
async function lerTexto(buffer) {
  const r = await require('./arquivador-novo').textoDoPdf(buffer);
  if (r.erro) throw new Error('PDF ilegível: ' + r.erro);
  return r.paginas.join('\n');
}

function iniciarLimpezaDasTelasDaCdt(db, log) {
  setTimeout(() => {
    const deps = { ler: lerTexto, eTela: t => require('./certidoes').eTelaDaCdt(t) };
    rodarUmaVez(db, require('./drive-arquivos').getDrive(), log, deps).catch(err => log('telas da CDT:', err.message));
  }, 2 * 60 * 1000);
}

module.exports = { PASTA, lerTexto, limparTelasDaCdt, rodarUmaVez, iniciarLimpezaDasTelasDaCdt };
