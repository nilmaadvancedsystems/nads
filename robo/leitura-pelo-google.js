// Ler os arquivos da Claudio Secretario direto do Google (30/12/2026): o programa do Drive (G:) entrega ~200 a 300 arquivos por minuto e o Google,
// ~800 a 1.400, medido no servidor com arquivos reais; e o fôlego do G: é um só para baixar, mover, contar a pasta e extrair. Aqui só se LÊ:
// mover e renomear continuam pelo G:.
//
// Só vale o que confere: o md5 que o Google informa, e o tamanho e a data que o G: mostra na hora de usar (quem mudou o arquivo no PC e ainda não
// subiu, ou o arquivo trocado depois da leitura adiantada, cai fora). Qualquer dúvida ou erro: lê pelo G:, como sempre foi.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PASTA = 'application/vnd.google-apps.folder';
const chave = s => String(s).normalize('NFC').toLowerCase();

/** o: { raiz (no G:), drive (a API), raizId (promessa ou função que diz o id da raiz), log, maxTam, validadeMs, pausaMs, tempoMs, guardaMs, maxGuardados, maxBytes } */
function criar(o) {
  const log = o.log || (() => {});
  const maxTam = o.maxTam || 20 * 1024 * 1024, validadeMs = o.validadeMs || 10 * 60000, pausaMs = o.pausaMs || 60000, tempoMs = o.tempoMs || 30000;
  const guardaMs = o.guardaMs || 10 * 60000, maxGuardados = o.maxGuardados || 500, maxBytes = o.maxBytes || 150 * 1024 * 1024;
  const pastas = new Map();      // caminho relativo -> { em, p: promessa de Map(nome -> arquivo) }
  const guardados = new Map();   // caminho -> { em, b, f }: o que a leitura adiantada já trouxe
  const conta = { google: 0, g: 0 };
  // quantas chamadas juntas (30/12/2026): sobe 4 a cada 100 que dão certo; quando o Google pede calma, cai pela metade e espera, 5 s na primeira vez e
  // o dobro a cada nova até pausaMs. Quem espera a vez não vai para o G:
  const LIMITE_MIN = 4, LIMITE_MAX = o.maxJuntas || 64;
  let limite = Math.min(LIMITE_MAX, 32), usando = 0, certas = 0, recuo = 0;
  const vez = [];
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
  let pausaAte = 0, bytes = 0, raizId = null;

  const ativo = () => Date.now() >= pausaAte;
  function falhou(e) {
    if (e && e.pausado) return;
    const cod = +(e && (e.code || e.status || (e.response && e.response.status))) || 0;
    if (cod === 404) return;     // só este arquivo saiu do lugar
    if (!ativo()) return;        // as que já estavam no ar quando ele pediu calma contam uma vez só
    const espera = Math.min(pausaMs, 5000 * 2 ** recuo++), antes = limite;
    limite = Math.max(LIMITE_MIN, Math.floor(limite / 2)); certas = 0;
    pausaAte = Date.now() + espera;
    log('leitura pelo Google: ' + String(e && e.message || e).slice(0, 160) + '; ' + Math.round(espera / 1000) + ' s lendo pelo G:, e depois ' + limite + ' juntas (eram ' + antes + ')');
  }
  async function idDaRaiz() {
    if (!raizId) raizId = Promise.resolve(typeof o.raizId === 'function' ? o.raizId() : o.raizId);
    try { return await raizId; } catch (e) { raizId = null; throw e; }
  }
  async function listar(id) {
    const m = new Map(); let pageToken;
    do {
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
    guardados.set(caminho, { em: Date.now(), b: x.b, f: x.f }); bytes += x.b.length;
    return true;
  }
  /** O arquivo para o lote: { b, mtime }. O que não existe mais no G: dá ENOENT, como o fs.readFile. */
  async function ler(caminho) {
    const st = await fs.promises.stat(caminho);
    const x = tirar(caminho) || await baixar(caminho);
    if (x && x.b.length === st.size && Math.abs(Date.parse(x.f.modifiedTime) - st.mtimeMs) <= 2000) { conta.google++; return { b: x.b, mtime: st.mtime }; }
    conta.g++;
    return { b: await fs.promises.readFile(caminho), mtime: st.mtime };
  }
  /** Quantos vieram de cada lado desde a última pergunta. */
  function contar() { const r = { google: conta.google, g: conta.g }; conta.google = conta.g = 0; return r; }
  return { ler, adiantar, cabe, contar, ativo, _limite: () => limite, _guardados: guardados };
}

module.exports = { criar };
