// O anexo das notificações do nads no Drive (10/12/2026; Vitor: "notificacoes que possuem anexo, sao armazenadas no drive e a
// cada 30 dias, e excluida"; "fica so o texto"). Só na nuvem (USAR_DRIVE_API).
//
// A tela manda o arquivo pelo mesmo envio do Claudio Secretario (enviosSecretario + partes), com anexoDe { colecao, id }:
//   - nadsAvisos/{id}: o PDF do comunicado (o aviso já tem anexo { nome, tamanho, noDrive: true });
//   - nadsMesa/{id}:   o print da dúvida do Chamar na mesa (a chamada já tem imagemNoDrive: true);
//   - nadsTarefasDelegadas/{id}, anexo: o anexo da tarefa (10/12/2026: "Esses anexos sao armazenados no drive e excluidos
//     depois de 30 dias"; o anexo já está na lista da tarefa com noDrive: true; o fileId e o removidoEm entram nele).
// O envios-do-nads.js junta os pedaços e chama gravarAnexoDeNotificacao: confere que quem mandou é o dono da notificação e que
// ela espera o anexo, grava em "Anexos do nads/AAAA-MM" (fora do Claudio Secretario: o arquivamento não mexe), registra em
// anexosDoNads/{fileId} e responde o fileId no documento (anexo.fileId ou imagemFileId). A tela lê pelo abrir-do-drive ('ler'),
// que aceita o arquivo pelo registro.
//
// A limpeza (a cada 6 h): o registro com mais de 30 dias vai para a LIXEIRA do Drive (o Google ainda guarda por 30 dias) e o
// documento ganha a marca da remoção (anexo.removidoEm / imagemRemovidaEm): a tela mostra "Anexo removido depois de 30 dias".
// Fora a limpeza única das telas da CDT (limpar-telas-cdt.js), é a única coisa que este robô tira do Drive, e só se o arquivo estiver dentro da pasta "Anexos do nads" (conferido pelos pais).
const driveArquivos = require('./drive-arquivos.js');

const PASTA_DOS_ANEXOS = 'Anexos do nads';
const DURA_MS = 30 * 864e5;
const LIMPEZA_MS = 6 * 36e5;

/** Um erro que não adianta tentar de novo (o envio vira 'erro'). */
function definitivo(msg) { const e = new Error(msg); e.definitivo = true; return e; }

/** O anexoDe do envio, conferido (ou null). */
function anexoDeValido(a) {
  if (!a || typeof a !== 'object') return null;
  if (a.colecao !== 'nadsAvisos' && a.colecao !== 'nadsMesa' && a.colecao !== 'nadsTarefasDelegadas') return null;
  const id = String(a.id || '');
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(id)) return null;
  if (a.colecao !== 'nadsTarefasDelegadas') return { colecao: a.colecao, id };
  const anexo = String(a.anexo || '');
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(anexo)) return null;
  return { colecao: a.colecao, id, anexo };
}

/** A notificação espera este anexo, e quem mandou é o dono dela? Devolve o motivo da recusa, ou ''. */
function recusaDoAnexo(colecao, d, uid, anexoId) {
  if (!d) return 'a notificação não existe mais';
  if (colecao === 'nadsTarefasDelegadas') {
    if (!uid || !Array.isArray(d.pessoas) || !d.pessoas.includes(uid)) return 'só quem é da tarefa manda o anexo';
    const a = (Array.isArray(d.anexos) ? d.anexos : []).find(x => x && x.id === anexoId);
    if (!a || a.noDrive !== true) return 'a tarefa não espera este anexo no Drive';
    if (a.fileId) return 'o anexo da tarefa já foi gravado';
    return '';
  }
  if (colecao === 'nadsAvisos') {
    if (!uid || d.porUid !== uid) return 'só quem publicou o comunicado manda o anexo';
    if (!d.anexo || d.anexo.noDrive !== true) return 'o comunicado não espera anexo no Drive';
    if (d.anexo.fileId) return 'o anexo do comunicado já foi gravado';
    return '';
  }
  if (!uid || d.juniorUid !== uid) return 'só quem chamou manda o print';
  if (d.imagemNoDrive !== true) return 'a chamada não espera o print no Drive';
  if (d.imagemFileId) return 'o print da chamada já foi gravado';
  return '';
}

/** Os campos que marcam o arquivo gravado (fileId) e o arquivo removido (removido), por coleção (a tarefa: no anexo da lista). */
function camposDoAnexo(colecao) {
  if (colecao === 'nadsTarefasDelegadas') return { fileId: 'fileId', removido: 'removidoEm' };
  return colecao === 'nadsAvisos' ? { fileId: 'anexo.fileId', removido: 'anexo.removidoEm' } : { fileId: 'imagemFileId', removido: 'imagemRemovidaEm' };
}

/** Grava o campo no documento: na tarefa, dentro do anexo da lista (lê e regrava a lista numa transação; o anexo que já
 *  saiu da lista fica como está). */
async function marcar(db, alvo, campo, valor) {
  const ref = db.collection(alvo.colecao).doc(alvo.id);
  if (alvo.colecao !== 'nadsTarefasDelegadas') {
    if ((await ref.get()).exists) await ref.update({ [camposDoAnexo(alvo.colecao)[campo]]: valor });
    return;
  }
  const nome = camposDoAnexo(alvo.colecao)[campo];
  const mudar = async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) return;
    const anexos = Array.isArray(doc.data().anexos) ? doc.data().anexos : [];
    if (!anexos.some(x => x && x.id === alvo.anexo)) return;
    t.update(ref, { anexos: anexos.map(x => (x && x.id === alvo.anexo ? { ...x, [nome]: valor } : x)) });
  };
  if (typeof db.runTransaction === 'function') await db.runTransaction(mudar);
  else await mudar({ get: r => r.get(), update: (r, v) => r.update(v) });
}

let raizId = null;
async function pastaDosAnexos(drive) {
  if (!raizId) raizId = await driveArquivos.garantirCaminho(drive, [PASTA_DOS_ANEXOS]);
  return raizId;
}

/**
 * Grava o anexo de uma notificação: c = { buffer, nome, competencia } (o montarEnvio). Devolve { pasta, nomeFinal, fileId }.
 * Erro com .definitivo: o envio não serve (a tela não manda de novo); outro erro: o Drive falhou, o envio espera.
 */
async function gravarAnexoDeNotificacao(db, drive, envio, c) {
  const alvo = anexoDeValido(envio.anexoDe);
  if (!alvo) throw definitivo('anexo de notificação inválido');
  const ref = db.collection(alvo.colecao).doc(alvo.id);
  const doc = await ref.get();
  const recusa = recusaDoAnexo(alvo.colecao, doc.exists ? doc.data() : null, String(envio.criadoPorUid || ''), alvo.anexo);
  if (recusa) throw definitivo(recusa);
  const raiz = await pastaDosAnexos(drive);
  const doMes = await driveArquivos.garantirPasta(drive, raiz, c.competencia);
  const salvo = await driveArquivos.salvarArquivoComId(drive, doMes, (alvo.anexo || alvo.id) + ' - ' + c.nome, c.buffer);
  const agora = new Date().toISOString();
  await db.collection('anexosDoNads').doc(salvo.id).set({ fileId: salvo.id, colecao: alvo.colecao, id: alvo.id, ...(alvo.anexo ? { anexo: alvo.anexo } : {}), nome: salvo.nome, pastaId: doMes, em: agora, por: String(envio.criadoPor || '') });
  await marcar(db, alvo, 'fileId', salvo.id);
  return { pasta: PASTA_DOS_ANEXOS + '/' + c.competencia, nomeFinal: salvo.nome, fileId: salvo.id };
}

/** O arquivo é um anexo de notificação registrado? (o abrir-do-drive aceita ler por aqui) */
async function ehAnexoDoNads(db, fileId) {
  try { return (await db.collection('anexosDoNads').doc(String(fileId)).get()).exists; } catch (e) { return false; }
}

/** O arquivo está dentro de "Anexos do nads/<mês>"? (o único lugar de onde a limpeza tira) */
async function dentroDaPasta(drive, fileId, raiz) {
  const meta = (await drive.files.get({ fileId, fields: 'id, parents, trashed', supportsAllDrives: true })).data;
  for (const pai of meta.parents || []) {
    if (pai === raiz) return meta;
    const avo = (await drive.files.get({ fileId: pai, fields: 'parents', supportsAllDrives: true })).data;
    if ((avo.parents || []).includes(raiz)) return meta;
  }
  return null;
}

/** Os anexos com mais de 30 dias: para a lixeira do Drive, e a marca na notificação. */
async function limparAnexosVelhos(db, drive, log, agora = Date.now()) {
  const limite = new Date(agora - DURA_MS).toISOString();
  const velhos = await db.collection('anexosDoNads').where('em', '<', limite).limit(50).get();
  if (velhos.empty) return 0;
  const raiz = await pastaDosAnexos(drive);
  let removidos = 0;
  for (const d of velhos.docs) {
    const r = d.data();
    try {
      let meta = null;
      try { meta = await dentroDaPasta(drive, r.fileId, raiz); }
      catch (err) { if (!(err && (err.code === 404 || /not found/i.test(err.message || '')))) throw err; }   // já não existe: só marca
      if (meta && !meta.trashed) await drive.files.update({ fileId: r.fileId, requestBody: { trashed: true }, supportsAllDrives: true });
      if (!meta) log('anexo de notificação fora da pasta "' + PASTA_DOS_ANEXOS + '" (ou já apagado): não mexi no Drive', r.fileId);
      const alvo = anexoDeValido({ colecao: r.colecao, id: r.id, anexo: r.anexo });
      if (alvo) await marcar(db, alvo, 'removido', new Date(agora).toISOString());
      await d.ref.delete();
      removidos++;
    } catch (err) { log('limpeza do anexo de notificação ficou para depois (' + (r.nome || r.fileId) + '):', err.message); }
  }
  if (removidos) log('anexos de notificação com mais de 30 dias na lixeira do Drive:', removidos);
  return removidos;
}

function iniciarAnexosDeNotificacao(db, log) {
  const limpar = () => limparAnexosVelhos(db, driveArquivos.getDrive(), log).catch(err => log('limpeza dos anexos de notificação:', err.message));
  setInterval(limpar, LIMPEZA_MS);
  setTimeout(limpar, 3 * 60 * 1000);
  log('anexos das notificações no Drive (limpeza de 30 dias): ligado');
}

module.exports = { PASTA_DOS_ANEXOS, DURA_MS, anexoDeValido, recusaDoAnexo, camposDoAnexo, gravarAnexoDeNotificacao, ehAnexoDoNads, limparAnexosVelhos, iniciarAnexosDeNotificacao };
