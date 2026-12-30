// O envio direto ao Drive (30/12/2026, o dono: "tem como fazer um caminho melhor? pra evitar gasto de leitura e melhora na questao do
// tamanho de envio?"). O arquivo vai do navegador para o Google, sem passar pelo banco nem pela memória do robô:
//   1. a tela cria enviosSecretario/{id} { status: 'pedindo', nome, tamanho, competencia, cliente, codigo, origem, … };
//   2. o robô abre um envio retomável no Drive (já com a pasta, o nome livre e o id do arquivo) e responde { status: 'subindo', subida }: o
//      endereço serve só para aquele arquivo, vale uma semana e só quem pediu lê (a regra do banco);
//   3. a tela manda o arquivo em pedaços para esse endereço e passa a 'conferir'; o Drive só cria o arquivo com o último pedaço;
//   4. o robô confere o tamanho no Drive e responde 'pronto' (e tira o endereço).
// 'pelobanco' = mande pelo caminho antigo (enviosSecretario + partes): o extrato e o comprovante do mês, que o robô lê e põe direto na
// pasta do banco, o arquivo para a Área do Cliente e quando o Drive recusou abrir o envio.
'use strict';
const { sanitizar, pastaDoCliente, cabecalho } = require('./drive-arquivos');

const MAX_DIRETO = 10 * 1024 ** 3;       // = MAX_ENVIO_DIRETO do core e a regra do banco
const MAX_PELO_BANCO = 50 * 1024 * 1024;
const ORIGENS = /^(https:\/\/nilma-nads\.(web\.app|firebaseapp\.com)|https?:\/\/localhost(:\d{1,5})?)$/;
const SUBINDO_MS = 48 * 36e5;            // 10 GB numa internet lenta passa de um dia
const PARADO_MS = 15 * 60 * 1000;         // o pedido sem resposta e o que foi pelo caminho antigo
const RESERVA_MS = 6 * 36e5;

// o arquivo só aparece no Drive no fim: o nome dado a um envio que ainda sobe não vai para outro
const dados = new Map();
const reservado = k => { const t = dados.get(k); if (t && Date.now() - t < RESERVA_MS) return true; dados.delete(k); return false; };

/** O nome limpo sem perder a extensão, e com " (2)", " (3)"… quando já existe na pasta. */
async function nomeLivre(drive, pastaId, nome) {
  const limpo = String(nome || 'arquivo').replace(/[\\/:*?"<>|]/g, '_').trim() || 'arquivo';
  const ponto = limpo.lastIndexOf('.');
  const ext = ponto > 0 && limpo.length - ponto <= 10 ? limpo.slice(ponto) : '';
  const base = sanitizar(ext ? limpo.slice(0, ponto) : limpo);
  for (let n = 1; ; n++) {
    const candidato = base + (n > 1 ? ' (' + n + ')' : '') + ext;
    if (reservado(pastaId + '/' + candidato.toLowerCase())) continue;
    const r = await drive.files.list({
      q: "'" + pastaId + "' in parents and name = '" + candidato.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "' and trashed = false",
      fields: 'files(id)', pageSize: 1, supportsAllDrives: true, includeItemsFromAllDrives: true,
    });
    if (!(r.data.files || []).length) { dados.set(pastaId + '/' + candidato.toLowerCase(), Date.now()); return candidato; }
  }
}

/** Abre o envio retomável. o: { drive, cliente (com .request), pastaId, nome, tamanho, origem, url? }. Devolve { subida, fileId, nome }. */
async function abrirEnvio(o) {
  const nome = await nomeLivre(o.drive, o.pastaId, o.nome);
  // o id escolhido antes: o robô confere o arquivo certo sem acreditar no que a tela disser
  const ids = await o.drive.files.generateIds({ count: 1, space: 'drive', type: 'files' });
  const fileId = ids.data.ids[0];
  const r = await o.cliente.request({
    url: o.url || 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id',
    method: 'POST',
    // Origin: é o que faz o Google aceitar os pedaços vindos daquele site
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(o.tamanho), Origin: o.origem },
    data: { id: fileId, name: nome, parents: [o.pastaId] },
  });
  const subida = cabecalho(r.headers, 'location');
  if (!subida) throw new Error('o Drive não devolveu o endereço do envio');
  return { subida, fileId, nome };
}

/** O que impede este pedido de ir direto: '' (vai), 'banco' (o caminho antigo) ou o erro. */
function caminhoDoPedido(e, ehDoBanco) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(e.competencia || '')) return 'competência inválida';
  const t = Number(e.tamanho);
  if (!Number.isInteger(t) || t < 1 || t > MAX_DIRETO) return 'tamanho fora do limite';
  const antigo = ehDoBanco(e) || !ORIGENS.test(String(e.origem || ''));
  return antigo ? (t <= MAX_PELO_BANCO ? 'banco' : 'este arquivo só vai pelo caminho antigo, que aceita até 50 MB') : '';
}

/**
 * o: { log, painel, drive(), cliente(), apagarCampo, ehDoBanco(envio), pastaDe(envio) → nome da pasta do cliente, pastaDoCliente? }.
 * Devolve { tratar(doc), abandonado(doc, agora) }.
 */
function criar(o) {
  const tratando = new Set();
  const agora = () => new Date().toISOString();
  const acharPasta = o.pastaDoCliente || pastaDoCliente;

  async function pedir(doc, e) {
    const c = caminhoDoPedido(e, o.ehDoBanco);
    if (c === 'banco') { await doc.ref.update({ status: 'pelobanco' }); return; }
    if (c) { await doc.ref.update({ status: 'erro', erro: c, prontoEm: agora() }); return; }
    let r, cliente;
    try {
      cliente = await o.pastaDe(e);
      const pastaId = await acharPasta(o.drive(), e.competencia, cliente);
      r = await abrirEnvio({ drive: o.drive(), cliente: o.cliente(), pastaId, nome: e.nome, tamanho: Number(e.tamanho), origem: e.origem });
    } catch (err) {
      o.log('envio direto não abriu (' + e.nome + '):', err.message);
      await doc.ref.update(Number(e.tamanho) <= MAX_PELO_BANCO ? { status: 'pelobanco' } : { status: 'erro', erro: 'o Drive não abriu o envio; tente de novo daqui a pouco', prontoEm: agora() });
      return;
    }
    await doc.ref.update({ status: 'subindo', subida: r.subida, fileId: r.fileId, nomeFinal: r.nome, pasta: e.competencia + '/' + sanitizar(cliente) });
  }
  /** O arquivo no Drive com o tamanho certo? 'sim' | 'nao' | 'tamanho'. (erro do Drive: lança, tenta depois) */
  async function chegou(e) {
    if (!e.fileId) return 'nao';
    let f;
    try { f = (await o.drive().files.get({ fileId: e.fileId, fields: 'id, size', supportsAllDrives: true })).data; }
    catch (err) { if (Number(err.code || err.status || (err.response && err.response.status)) === 404) return 'nao'; throw err; }
    return Number(f.size) === Number(e.tamanho) ? 'sim' : 'tamanho';
  }
  async function conferir(doc, e) {
    const c = await chegou(e);
    if (c !== 'sim') {
      const erro = c === 'nao' ? 'o arquivo não chegou ao Drive; mande de novo' : 'o arquivo chegou incompleto ao Drive; mande de novo';
      await doc.ref.update({ status: 'erro', erro, prontoEm: agora(), subida: o.apagarCampo });
      o.painel.erro('envios', 'Arquivo mandado pelo nads não chegou: ' + (e.nome || ''), erro);
      return;
    }
    await doc.ref.update({ status: 'pronto', prontoEm: agora(), semBanco: true, subida: o.apagarCampo });
    o.log('enviado pelo nads direto ao Drive (' + (e.criadoPor || '?') + '):', e.nome, '->', 'Claudio Secretario/' + e.pasta);
    o.painel.atividade('envios', 'Gravou no Claudio Secretario: ' + e.nomeFinal, e.pasta + (e.criadoPor ? ' · de ' + e.criadoPor : ''));
  }
  async function tratar(doc) {
    if (tratando.has(doc.id)) return;
    tratando.add(doc.id);
    try {
      const e = doc.data();
      if (e.status === 'pedindo') await pedir(doc, e);
      else if (e.status === 'conferir') await conferir(doc, e);
    } catch (err) { o.log('envio direto ficou esperando:', err.message); } finally { tratando.delete(doc.id); }
  }
  /** Na limpeza: o pedido parado sai do banco; o que não terminou em dois dias vira erro; o que chegou inteiro (a tela fechou antes de avisar) fica como pronto. */
  async function abandonado(doc, agoraMs) {
    const e = doc.data();
    if (e.status === 'conferir') { await tratar(doc); return; }
    const idade = agoraMs - Date.parse(e.criadoEm);
    if (e.status !== 'subindo') { if (!(idade < PARADO_MS)) await doc.ref.delete(); return; }
    if (idade < SUBINDO_MS) return;
    if (await chegou(e) === 'sim') { await conferir(doc, e); return; }
    await doc.ref.update({ status: 'erro', erro: 'a página foi fechada antes de terminar de enviar', prontoEm: agora(), subida: o.apagarCampo });
  }
  return { tratar, abandonado };
}

module.exports = { criar, abrirEnvio, nomeLivre, caminhoDoPedido, MAX_DIRETO, ORIGENS };
