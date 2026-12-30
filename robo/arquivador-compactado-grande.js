// O .rar/.zip/.7z GRANDE da Claudio Secretario (30/12/2026: "nao tem como ele extrair?"; um .rar de 8 GB ficou parado).
//
// O arquivador abre o compactado lendo o arquivo inteiro para a memória, e o Node não lê acima de 2 GB. O grande passa por aqui:
//   1. extrai no fundo, com o programa de fora (UnRAR, se houver, ou o tar do Windows), para "_extraindo <nome>" ao lado dele: pasta com
//      "_" o arquivador não lê, então nada é arquivado pela metade;
//   2. deu tudo certo, a pasta vira "<nome>" e os arquivos entram na fila como qualquer pasta posta lá;
//   3. o compactado vai para "_já extraídos" (nunca apagado).
// Um de cada vez, sem segurar a fila. Robô religado no meio: começa de novo por cima do que já saiu. Falhou MAX_TENTATIVAS vezes: para de
// tentar e avisa. Pouco espaço no disco: não começa (ou para no meio e apaga a própria pasta "_extraindo").
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const GRANDE = 500 * 1024 * 1024;
const FOLGA = 10 * 1024 ** 3;          // o que sempre sobra no disco
const MAX_TENTATIVAS = 5;
const PRAZO_MS = 12 * 36e5;
const COMPACTADO = /\.(zip|rar|7z)$/i;
const TAR = 'C:\\Windows\\System32\\tar.exe';
const UNRAR = 'C:\\Program Files\\WinRAR\\UnRAR.exe';
const JA_EXTRAIDOS = '_já extraídos';
const gb = n => (n / 1024 ** 3).toFixed(1).replace('.', ',') + ' GB';
const existe = p => fs.promises.access(p).then(() => true, () => false);
const dormir = ms => new Promise(s => setTimeout(s, ms));

/** opcoes: { origem, controle, log, atividade(texto, detalhe, erro), fazendo(texto|null), aposExtrair(rel), grande?, livre?() } */
function criar(o) {
  const grande = o.grande || GRANDE;
  // o Drive guarda o que ainda não subiu no disco do Windows: é ele que enche
  const livre = o.livre || (async () => { const s = await fs.promises.statfs(path.parse(os.homedir()).root); return s.bavail * s.bsize; });
  const arq = path.join(o.controle, 'compactados-grandes.json');
  let estado = {};
  try { estado = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { /* o primeiro */ }
  const salvar = () => { try { fs.writeFileSync(arq + '.tmp', JSON.stringify(estado)); fs.renameSync(arq + '.tmp', arq); } catch (e) { o.log('compactado grande: não gravei o estado:', e.message); } };
  let parado = false, processo = null, atual = null, fila = Promise.resolve();
  const naFila = new Set();

  /** Roda o programa; aCada() confere o disco de 15 em 15 s. Devolve { ok, erro, saida }. */
  function rodar(programa, args, { aoLer, aCada } = {}) {
    return new Promise(pronto => {
      let erro = '', motivo = '', resto = '';
      const p = spawn(programa, args, { windowsHide: true, stdio: ['ignore', aoLer ? 'pipe' : 'ignore', 'pipe'] });
      processo = p;
      p.stderr.on('data', d => { if (erro.length < 2000) erro += d.toString('utf8'); });
      if (aoLer) p.stdout.on('data', d => { const l = (resto + d.toString('latin1')).split(/\r?\n/); resto = l.pop(); l.forEach(aoLer); });
      const prazo = setTimeout(() => { motivo = 'passou de 12 horas'; p.kill(); }, PRAZO_MS);
      const vigia = aCada ? setInterval(() => { aCada().then(m => { if (m && !motivo) { motivo = m; p.kill(); } }, () => {}); }, 15000) : null;
      const fim = (ok, m) => { clearTimeout(prazo); clearInterval(vigia); processo = null; pronto({ ok: ok && !motivo, erro: motivo || m || erro.trim().split(/\r?\n/)[0] || '' }); };
      p.on('error', e => fim(false, e.message));
      p.on('close', c => fim(c === 0, c === 0 ? '' : erro.trim() ? '' : 'o programa saiu com o código ' + c));
    });
  }
  /** Quanto dá aberto e quantos arquivos ({ bytes, arquivos }), pela lista do tar; null quando ele não lê. */
  async function medir(abs) {
    let bytes = 0, arquivos = 0;
    const r = await rodar(TAR, ['-tvf', abs], { aoLer: l => { const m = /^-\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s/.exec(l); if (m) { bytes += +m[1]; arquivos++; } } });
    return r.ok && arquivos ? { bytes, arquivos } : null;
  }
  async function temArquivo(dir) {
    for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) if (!e.isDirectory() || await temArquivo(path.join(dir, e.name))) return true;
    return false;
  }
  // o Drive segura a pasta um instante enquanto sobe: tenta algumas vezes
  async function renomear(de, para) {
    for (let i = 0; ; i++) { try { return await fs.promises.rename(de, para); } catch (e) { if (i >= 9 || e.code === 'ENOENT' || parado) throw e; await dormir(o.esperaMs == null ? 5000 : o.esperaMs); } }
  }
  /** O compactado já extraído sai da fila para "_já extraídos" (sem sobrescrever). */
  async function guardar(rel) {
    const dir = path.join(o.origem, JA_EXTRAIDOS, path.dirname(rel));
    await fs.promises.mkdir(dir, { recursive: true });
    const ext = path.extname(rel), base = path.basename(rel, ext);
    let alvo = path.join(dir, base + ext);
    for (let n = 2; await existe(alvo); n++) alvo = path.join(dir, base + ' (' + n + ')' + ext);
    await renomear(path.join(o.origem, rel), alvo);
  }

  async function extrair(rel) {
    const abs = path.join(o.origem, rel);
    let st; try { st = await fs.promises.stat(abs); } catch (e) { return; }   // alguém já tirou
    const chave = rel + '|' + st.size + '|' + Math.round(st.mtimeMs);
    const e = estado[chave] || (estado[chave] = { tentativas: 0 });
    if (e.feito) { await guardar(rel); delete estado[chave]; salvar(); return; }   // religou depois de extrair e antes de guardar
    if (e.desistiu) return;
    const nome = path.basename(rel);
    const desistir = (texto, detalhe) => { e.desistiu = true; salvar(); o.log('compactado grande: ' + texto + ': ' + detalhe); o.atividade(texto, detalhe, true); };
    const pasta = abs.replace(COMPACTADO, ''), tmp = path.join(path.dirname(abs), '_extraindo ' + path.basename(pasta));
    if (await existe(pasta)) { desistir('Não extraiu ' + nome, 'já existe a pasta "' + path.basename(pasta) + '" no mesmo lugar: alguém pode ter extraído à mão'); return; }
    if (e.tentativas >= MAX_TENTATIVAS) { desistir('Não extraiu ' + nome, 'falhou ' + MAX_TENTATIVAS + ' vezes: ' + (e.erro || 'o robô foi religado no meio')); return; }
    e.tentativas++; salvar();
    o.fazendo('Extraindo ' + nome + ' (' + gb(st.size) + ')');
    o.log('compactado grande: extraindo ' + rel + ' (' + gb(st.size) + '), tentativa ' + e.tentativas);
    const t0 = Date.now();
    const tamanho = await medir(abs);
    if (parado) return;
    const falta = async () => { const l = await livre(); return l < FOLGA ? 'pouco espaço no disco (' + gb(l) + ' livres)' : ''; };
    const l = await livre(), precisa = (tamanho ? tamanho.bytes : st.size * 2) + FOLGA;
    if (l < precisa) { desistir('Não extraiu ' + nome, 'falta espaço no disco: precisa de ' + gb(precisa) + ' e há ' + gb(l)); return; }
    if (tamanho) { o.atividade('Extraindo ' + nome, tamanho.arquivos.toLocaleString('pt-BR') + ' arquivos, ' + gb(tamanho.bytes) + ' depois de aberto'); }
    await fs.promises.mkdir(tmp, { recursive: true });
    let r = { ok: false, erro: '' };
    if (/\.rar$/i.test(rel) && await existe(UNRAR)) r = await rodar(UNRAR, ['x', '-o+', '-inul', '-p-', abs, tmp + path.sep], { aCada: falta });
    if (!r.ok && !parado && !(await falta())) r = await rodar(TAR, ['-xf', abs, '-C', tmp], { aCada: falta });
    if (parado) return;                                                        // o robô vai religar: continua na volta
    if (r.ok && !(await temArquivo(tmp))) r = { ok: false, erro: 'não saiu nenhum arquivo' };
    if (!r.ok) {
      e.erro = r.erro; salvar();
      await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {});   // só a pasta que este módulo criou
      o.log('compactado grande: ' + rel + ' não abriu: ' + r.erro);
      o.atividade('Não consegui extrair ' + nome + ' (tentativa ' + e.tentativas + ' de ' + MAX_TENTATIVAS + ')', r.erro, true);
      return;
    }
    await renomear(tmp, pasta);
    e.feito = true; salvar();
    o.log('compactado grande: ' + rel + ' extraído em ' + Math.round((Date.now() - t0) / 60000) + ' min');
    o.atividade('Extraiu ' + nome, (tamanho ? tamanho.arquivos.toLocaleString('pt-BR') + ' arquivos entraram na fila. ' : '') + 'O original foi para "' + JA_EXTRAIDOS + '"');
    o.aposExtrair(rel.replace(COMPACTADO, ''));
    await guardar(rel); delete estado[chave]; salvar();
  }

  const ehGrande = (rel, tam) => COMPACTADO.test(rel) && tam >= grande;
  /** Põe na fila (o mesmo só uma vez). Devolve a promessa do fim da fila. */
  function pedir(rel) {
    if (parado || naFila.has(rel)) return fila;
    naFila.add(rel);
    fila = fila.then(async () => {
      if (parado) return;
      atual = rel;
      try { await extrair(rel); } catch (e) { o.log('compactado grande: ' + rel + ':', e.message); }
      finally { atual = null; naFila.delete(rel); o.fazendo(null); }
    });
    return fila;
  }
  /** Os grandes soltos na raiz, sem esperar a passada chegar neles. */
  async function olharRaiz(estavelMs = 10 * 60000) {
    let es; try { es = await fs.promises.readdir(o.origem, { withFileTypes: true }); } catch (e) { return; }
    for (const e of es) {
      if (!e.isFile() || !COMPACTADO.test(e.name)) continue;
      let st; try { st = await fs.promises.stat(path.join(o.origem, e.name)); } catch (x) { continue; }
      if (ehGrande(e.name, st.size) && Date.now() - Math.max(st.mtimeMs, st.birthtimeMs || 0) >= estavelMs) pedir(e.name);
    }
  }
  return { ehGrande, pedir, olharRaiz, atual: () => atual, parar: () => { parado = true; if (processo) processo.kill(); }, _estado: () => estado };
}

module.exports = { criar, JA_EXTRAIDOS, GRANDE };
