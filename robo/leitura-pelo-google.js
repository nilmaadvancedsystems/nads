// Ler os arquivos da Claudio Secretario direto do Google (30/12/2026): o programa do Drive (G:) entrega ~200 a 300 arquivos por minuto e o Google,
// ~800 a 1.400, medido no servidor com arquivos reais; e o fôlego do G: é um só para baixar, mover, contar a pasta e extrair. Aqui só se LÊ:
// mover e renomear continuam pelo G:.
//
// Só vale o que confere: o md5 que o Google informa, e o tamanho e a data que o G: mostra na hora de usar (quem mudou o arquivo no PC e ainda não
// subiu, ou o arquivo trocado depois da leitura adiantada, cai fora). Qualquer dúvida ou erro: lê pelo G:, como sempre foi.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { PRECO } = require('./cota-do-google');
const PASTA = 'application/vnd.google-apps.folder';
const chave = s => String(s).normalize('NFC').toLowerCase();

const codigoDe = e => +(e && (e.code || e.status || (e.response && e.response.status))) || 0;

/**
 * Quantas chamadas ao mesmo tempo (30/12/2026): sobe 4 a cada 100 que dão certo; quando o Google pede calma, cai pela metade e espera, 5 s na
 * primeira vez e o dobro a cada nova até pausaMs. Quem está na fila nessa hora desiste na hora (e quem chamou vai pelo G:).
 * o: { maxJuntas, inicio, pausaMs, log, nome, enquanto }
 */
function limitador(o) {
  const LIMITE_MIN = 4, LIMITE_MAX = o.maxJuntas || 64;
  let limite = Math.min(LIMITE_MAX, o.inicio || 32), usando = 0, certas = 0, recuo = 0, pausaAte = 0;
  const vez = [];
  const ativo = () => Date.now() >= pausaAte;
  const pegarVez = () => (usando < limite ? (usando++, Promise.resolve()) : new Promise(r => vez.push(r)));
  function soltarVez() { usando--; while (usando < limite && vez.length) { usando++; vez.shift()(); } }
  async function chamar(f) {
    await pegarVez();
    try {
      if (!ativo()) throw Object.assign(new Error('em pausa'), { pausado: true });
      const r = await f();
      if (++certas >= 100) { certas = 0; recuo = 0; limite = Math.min(LIMITE_MAX, limite + 4); }
      return r;
    } finally { soltarVez(); }
  }
  function frear(e) {
    if (e && e.pausado) return;
    if (!ativo()) return;        // as que já estavam no ar quando ele pediu calma contam uma vez só
    const espera = Math.min(o.pausaMs || 60000, 5000 * 2 ** recuo++), antes = limite;
    limite = Math.max(LIMITE_MIN, Math.floor(limite / 2)); certas = 0;
    pausaAte = Date.now() + espera;
    (o.log || (() => {}))(o.nome + ': ' + String(e && e.message || e).slice(0, 160) + '; ' + Math.round(espera / 1000) + ' s ' + o.enquanto + ', e depois ' + limite + ' juntas (eram ' + antes + ')');
  }
  /** Espera a pausa acabar, se faltar no máximo ms. Devolve se já dá para chamar. */
  async function esperar(ms) {
    const falta = pausaAte - Date.now();
    if (falta > 0 && falta <= ms) await new Promise(r => setTimeout(r, falta + 5));
    return ativo();
  }
  return { ativo, chamar, frear, esperar, limite: () => limite };
}

/** o: { raiz (no G:), drive (a API), raizId (promessa ou função que diz o id da raiz), log, maxTam, validadeMs, pausaMs, tempoMs, guardaMs, maxGuardados, maxBytes } */
function criar(o) {
  const log = o.log || (() => {});
  const maxTam = o.maxTam || 20 * 1024 * 1024, validadeMs = o.validadeMs || 10 * 60000, pausaMs = o.pausaMs || 60000, tempoMs = o.tempoMs || 30000;
  const guardaMs = o.guardaMs || 10 * 60000, maxGuardados = o.maxGuardados || 500, maxBytes = o.maxBytes || 150 * 1024 * 1024;
  const pastas = new Map();      // caminho relativo -> { em, p: promessa de Map(nome -> arquivo) }
  const guardados = new Map();   // caminho -> { em, b, f }: o que a leitura adiantada já trouxe
  const conta = { google: 0, g: 0 };
  const cota = o.cota || null, maxPeloG = o.maxPeloG == null ? 16 : o.maxPeloG;   // a cota do Google por minuto (cota-do-google.js)
  let peloG = 0;
  const vez = limitador({ maxJuntas: o.maxJuntas, pausaMs, log, nome: 'leitura pelo Google', enquanto: 'lendo pelo G:' });
  const chamar = vez.chamar, ativo = vez.ativo;
  const usados = new Map();      // caminho -> arquivo do Google cujo conteúdo o lote leu e conferiu (quem move por lá usa o id)
  // o que saiu da pasta pela API (movido ou tirado): o G: ainda o mostra por uns segundos. Ler de novo o mesmo arquivo dá ENOENT ("saiu da pasta"):
  // tratado outra vez, ele viraria "já arquivado" e o próprio arquivo já no destino iria para a lixeira
  const sairam = new Map();      // caminho -> { size, mtime }
  function marcarSaida(caminho) {
    const f = usados.get(caminho); if (!f) return;
    usados.delete(caminho);
    if (sairam.size > 20000) sairam.delete(sairam.keys().next().value);
    sairam.set(caminho, { size: +f.size, mtime: Date.parse(f.modifiedTime) });
  }
  let bytes = 0, raizId = null;

  function falhou(e) {
    const cod = codigoDe(e);
    if (cod !== 404) vez.frear(e);     // 404: só este arquivo saiu do lugar
  }
  async function idDaRaiz() {
    if (!raizId) raizId = Promise.resolve(typeof o.raizId === 'function' ? o.raizId() : o.raizId);
    try { return await raizId; } catch (e) { raizId = null; throw e; }
  }
  /** O id de uma pasta (caminho relativo à raiz), ou null se o Google ainda não a tem. */
  async function idDaPasta(rel) {
    if (!rel || rel === '.') return idDaRaiz();
    const mae = path.dirname(rel) === '.' ? '' : path.dirname(rel), nome = chave(path.basename(rel));
    let m = await pasta(mae);
    if (!m.has(nome)) m = await pasta(mae, Date.now() - 60000);
    const f = m.get(nome);
    return f && f.mimeType === PASTA ? f.id : null;
  }
  async function listar(id) {
    const m = new Map(); let pageToken;
    do {
      if (cota) cota.gastar(PRECO.listar);
      const r = (await chamar(() => o.drive.files.list({ q: "'" + id + "' in parents and trashed = false", fields: 'nextPageToken, files(id, name, size, md5Checksum, mimeType, modifiedTime)', pageSize: 1000, pageToken }, { timeout: tempoMs, retry: false }))).data;
      // o nome repetido na mesma pasta aparece no G: como "nome (1)": não dá para saber qual é qual
      for (const f of r.files || []) { const k = chave(f.name); m.set(k, m.has(k) ? null : f); }
      pageToken = r.nextPageToken;
    } while (pageToken);
    return m;
  }
  function pasta(rel, novaDesde) {
    const k = chave(rel), tem = pastas.get(k);
    if (tem && Date.now() - tem.em < validadeMs && !(novaDesde && tem.em < novaDesde)) return tem.p;
    const p = (async () => {
      if (!rel) return listar(await idDaRaiz());
      const f = (await pasta(path.dirname(rel) === '.' ? '' : path.dirname(rel))).get(chave(path.basename(rel)));
      return f && f.mimeType === PASTA ? listar(f.id) : new Map();
    })();
    if (pastas.size > 2000) pastas.clear();
    pastas.set(k, { em: Date.now(), p });
    p.catch(() => { if ((pastas.get(k) || {}).p === p) pastas.delete(k); });
    return p;
  }
  /** A cota do minuto acabou: este é lido no G:, e vale como o do Google se o md5 for o que o Google informa. */
  async function lerNoG(caminho, f) {
    peloG++;
    try { const b = await fs.promises.readFile(caminho); return crypto.createHash('md5').update(b).digest('hex') === f.md5Checksum ? { b, f, peloG: true } : null; }
    catch (e) { return null; } finally { peloG--; }
  }
  /** O conteúdo pelo Google, com o md5 conferido; null quando não dá (aí é pelo G:). */
  async function baixar(caminho) {
    if (!ativo()) return null;
    const rel = path.relative(o.raiz, caminho);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    try {
      const dir = path.dirname(rel) === '.' ? '' : path.dirname(rel), nome = chave(path.basename(rel));
      let m = await pasta(dir);
      if (!m.has(nome)) m = await pasta(dir, Date.now() - 60000);   // chegou depois da lista: olha de novo, no máximo 1x por minuto
      const f = m.get(nome);
      if (!f || !f.md5Checksum || !(+f.size > 0) || +f.size > maxTam) return null;
      if (cota && !cota.tentar(PRECO.ler)) { if (peloG < maxPeloG) return await lerNoG(caminho, f); await cota.pegar(PRECO.ler); }
      const r = await chamar(() => o.drive.files.get({ fileId: f.id, alt: 'media' }, { responseType: 'arraybuffer', timeout: tempoMs, retry: false }));
      const b = Buffer.from(r.data);
      return crypto.createHash('md5').update(b).digest('hex') === f.md5Checksum ? { b, f } : null;
    } catch (e) { falhou(e); return null; }
  }
  function tirar(caminho) {
    const x = guardados.get(caminho);
    if (x) { guardados.delete(caminho); bytes -= x.b.length; }
    return x || null;
  }
  /** Cabe mais leitura adiantada? (o que ninguém veio buscar em 10 min sai) */
  function cabe() {
    for (const [c, x] of guardados) { if (Date.now() - x.em < guardaMs) break; tirar(c); }
    return guardados.size < maxGuardados && bytes < maxBytes;
  }
  /** A leitura adiantada: guarda o conteúdo até o lote dele. Devolve false quando não deu (quem chamou adianta pelo G:). */
  async function adiantar(caminho) {
    const x = await baixar(caminho);
    if (!x) return false;
    tirar(caminho);
    guardados.set(caminho, { em: Date.now(), b: x.b, f: x.f, peloG: x.peloG }); bytes += x.b.length;
    return true;
  }
  /** O arquivo para o lote: { b, mtime }. O que não existe mais no G: dá ENOENT, como o fs.readFile. */
  async function ler(caminho) {
    const st = await fs.promises.stat(caminho);
    const s = sairam.get(caminho);
    if (s && s.size === st.size && Math.abs(s.mtime - st.mtimeMs) <= 2000) throw Object.assign(new Error('ENOENT: já saiu da pasta: ' + caminho), { code: 'ENOENT' });
    const x = tirar(caminho) || await baixar(caminho);
    if (x && x.b.length === st.size && Math.abs(Date.parse(x.f.modifiedTime) - st.mtimeMs) <= 2000) {
      if (x.peloG) conta.g++; else conta.google++;
      if (usados.size > 5000) usados.clear(); usados.set(caminho, x.f);
      return { b: x.b, mtime: st.mtime };
    }
    conta.g++; usados.delete(caminho);
    return { b: await fs.promises.readFile(caminho), mtime: st.mtime };
  }
  /** Quantos vieram de cada lado desde a última pergunta. */
  function contar() { const r = { google: conta.google, g: conta.g }; if (cota && cota.saldo) r.saldo = cota.saldo(); conta.google = conta.g = 0; return r; }
  return { ler, adiantar, cabe, contar, ativo, _limite: vez.limite, pasta, idDaPasta, marcarSaida, lido: c => usados.get(c) || null, _guardados: guardados };
}

module.exports = { criar, limitador, codigoDe, chave };
