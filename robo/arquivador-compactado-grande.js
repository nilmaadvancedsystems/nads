// O .rar/.zip/.7z GRANDE da Claudio Secretario (30/12/2026: "nao tem como ele extrair?"; um .rar de 8 GB ficou parado).
//
// O arquivador abre o compactado lendo o arquivo inteiro para a memória, e o Node não lê acima de 2 GB. O grande passa por aqui:
//   1. extrai no fundo, com o programa de fora (UnRAR, se houver, ou o tar do Windows), para "_extraindo <nome>" na pasta "extraidos" do
//      disco do robô (30/12/2026: extraindo dentro do G:, milhares de arquivos subiam ao Drive só para mudar de lugar, e o arquivador caiu de 78 para 2
//      por minuto). Pasta com "_" o arquivador não lê, então nada é arquivado pela metade;
//   2. deu tudo certo, a pasta vira "<nome>" e os arquivos entram na fila como qualquer pasta posta lá;
//   3. o compactado vai para "_já extraídos" (nunca apagado).
// Um de cada vez, sem segurar a fila. Robô religado no meio: continua de onde parou (religar não conta como falha). Falhou
// MAX_TENTATIVAS vezes: para de tentar e avisa. Pouco espaço no disco: espera haver (ou para no meio e apaga a própria "_extraindo").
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
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
// os arquivos gravados de uma data em diante, um por linha em base64 (o nome tem acento), e o FIM com a contagem. A data já vem na lista da
// pasta: não abre arquivo por arquivo
const LISTAR = "$ErrorActionPreference='Stop'; $d=[DateTimeOffset]::FromUnixTimeMilliseconds([long]$env:NADS_DESDE).UtcDateTime; $n=0; "
  + "foreach($f in ([IO.DirectoryInfo]$env:NADS_PASTA).EnumerateFiles('*','AllDirectories')){ $n++; if($f.LastWriteTimeUtc -ge $d){ 'A '+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($f.FullName)) } }; 'FIM '+$n";
const JA_EXTRAIDOS = '_já extraídos';
const gb = n => (n / 1024 ** 3).toFixed(1).replace('.', ',') + ' GB';
const existe = p => fs.promises.access(p).then(() => true, () => false);
const dormir = ms => new Promise(s => setTimeout(s, ms));

/** opcoes: { origem, controle, extraidos?: a pasta local (sem ela, extrai ao lado do compactado), log, atividade(texto, detalhe, erro), fazendo(texto|null), aposExtrair(rel), grande?, livre?() } */
function criar(o) {
  const grande = o.grande || GRANDE;
  const destino = o.extraidos || o.origem;
  // extraindo no G:, quem enche é o disco do Windows (o Drive guarda lá o que ainda não subiu)
  const livre = o.livre || (async () => { const s = await fs.promises.statfs(path.parse(path.resolve(o.extraidos || os.homedir())).root); return s.bavail * s.bsize; });
  const arq = path.join(o.controle, 'compactados-grandes.json');
  let estado = {};
  try { estado = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { /* o primeiro */ }
  // sem parar o programa (30/12/2026: uma gravação dessas segurou o arquivador por 12 s); quem precisa dela gravada espera
  const escrita = require('./gravar-no-fundo').criar({ arquivo: arq, log: m => o.log('compactado grande: ' + m) });
  const salvar = () => escrita.gravar(JSON.stringify(estado));
  let parado = false, processo = null, atual = null, fila = Promise.resolve();
  const naFila = new Set();

  /** Roda o programa; aCada() confere o disco de 15 em 15 s. Devolve { ok, erro, saida }. */
  function rodar(programa, args, { aoLer, aCada, env } = {}) {
    // o pedido para sair chegou enquanto não havia programa nenhum rodando (30/12/2026: na conferência dos já extraídos; o UnRAR nascia depois e
    // segurava a religada por 10 min)
    if (parado) return Promise.resolve({ ok: false, cortado: true, erro: 'o robô está saindo' });
    return new Promise(pronto => {
      let erro = '', motivo = '', resto = '';
      const p = spawn(programa, args, { windowsHide: true, stdio: ['ignore', aoLer ? 'pipe' : 'ignore', 'pipe'], ...(env ? { env: { ...process.env, ...env } } : {}) });
      processo = p;
      p.stderr.on('data', d => { if (erro.length < 2000) erro += d.toString('utf8'); });
      if (aoLer) p.stdout.on('data', d => { const l = (resto + d.toString('latin1')).split(/\r?\n/); resto = l.pop(); l.forEach(aoLer); });
      const prazo = setTimeout(() => { motivo = 'passou de 12 horas'; p.kill(); }, PRAZO_MS);
      const vigia = aCada ? setInterval(() => { aCada().then(m => { if (m && !motivo) { motivo = m; p.kill(); } }, () => {}); }, 15000) : null;
      const fim = (ok, m) => { clearTimeout(prazo); clearInterval(vigia); processo = null; pronto({ ok: ok && !motivo, cortado: !!motivo, erro: motivo || m || erro.trim().split(/\r?\n/).slice(0, 3).join(' · ').slice(0, 400) || '' }); };
      p.on('error', e => fim(false, e.message));
      p.on('close', c => fim(c === 0, c === 0 ? '' : erro.trim() ? '' : 'o programa saiu com o código ' + c));
    });
  }
  /** Quanto dá aberto e quantos arquivos ({ bytes, arquivos }), pela lista do tar; null quando ele não lê. */
  async function medir(abs) {
    let bytes = 0, arquivos = 0;
    const r = await rodar(TAR, ['-tvf', abs], { aoLer: l => { const m = /^-\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s/.exec(l); if (m) { bytes += +m[1]; arquivos++; } } });
    return arquivos && !r.cortado ? { bytes, arquivos } : null;   // um nome estranho faz o tar reclamar no fim, com a lista pronta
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

  /** O nome que o tar do Windows abre: acento composto, sem letra de outro alfabeto, sem espaço nem ponto antes da extensão. */
  const nomeSimples = nome => {
    const ext = path.extname(nome);
    return (path.basename(nome, ext).normalize('NFC').replace(/[^\x20-\x7e\xa1-\xff]/g, '_').replace(/[ .]+$/, '') || 'compactado') + ext;
  };
  /** Religou no meio: tira só o que estava sendo gravado na hora (a data é a de agora; o que terminou tem a data de dentro do compactado). */
  async function tirarPelaMetade(dir, desde) {
    // 30/12/2026: perguntar a data de cada um dos 277 mil arquivos da FABIANA, na mesma fila do arquivador, passava de meia hora a cada
    // religada. O Windows lista tudo num programa à parte
    const novos = []; let contou = false;
    const r = await rodar(o.powershell || POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', LISTAR], {
      env: { NADS_PASTA: path.resolve(dir), NADS_DESDE: String(Math.floor(desde)) },
      aoLer: l => { if (l.startsWith('A ')) novos.push(Buffer.from(l.slice(2), 'base64').toString('utf8')); else if (/^FIM \d+$/.test(l)) contou = true; },
    });
    if (parado) return;
    // a lista incompleta não vale: um arquivo pela metade passaria por inteiro
    if (!r.ok || !contou) { o.log('compactado grande: a lista rápida não deu (' + (r.erro || 'veio pela metade') + '), confiro um por um'); return tirarUmPorUm(dir, desde); }
    for (const c of novos) { if (parado) return; await fs.promises.unlink(c); }
  }
  async function tirarUmPorUm(dir, desde) {
    for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
      if (parado) return;
      const c = path.join(dir, e.name);
      if (e.isDirectory()) await tirarUmPorUm(c, desde);
      else if ((await fs.promises.stat(c)).mtimeMs >= desde) await fs.promises.unlink(c);
    }
  }
  async function contarArquivos(dir) {
    let n = 0;
    for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) n += e.isDirectory() ? await contarArquivos(path.join(dir, e.name)) : 1;
    return n;
  }
  /** Acabou: a "_extraindo" que a versão antiga deixou no G: sai (só ela, criada por este módulo) e o compactado é guardado. */
  async function encerrar(rel) {
    if (o.extraidos) await fs.promises.rm(path.join(o.origem, path.dirname(rel), '_extraindo ' + path.basename(rel).replace(COMPACTADO, '')), { recursive: true, force: true }).catch(e => o.log('compactado grande: sobrou a _extraindo no G::', e.message));
    await guardar(rel);
  }
  const ESTRAGADO = /truncat|damaged|corrupt|crc|checksum|unexpected|failed to open|password|encrypt|unsupported|unrecognized|no space/i;

  async function extrair(rel) {
    let abs = path.join(o.origem, rel);
    let st; try { st = await fs.promises.stat(abs); } catch (e) { return; }   // alguém já tirou
    const simples = nomeSimples(path.basename(rel));
    if (simples !== path.basename(rel)) {
      const novoAbs = path.join(path.dirname(abs), simples);
      if (!(await existe(novoAbs))) { await renomear(abs, novoAbs); rel = path.join(path.dirname(rel), simples); abs = novoAbs; }
    }
    const chave = rel + '|' + st.size + '|' + Math.round(st.mtimeMs);
    const e = estado[chave] || (estado[chave] = { tentativas: 0 });
    if (e.feito) { await encerrar(rel); delete estado[chave]; await salvar(); return; }   // religou depois de extrair e antes de guardar
    if (e.desistiu) return;
    const nome = path.basename(rel);
    // o que pode se resolver (o espaço, a pasta de mesmo nome): avisa uma vez e olha de novo depois
    const avisarUmaVez = (texto, detalhe, tipo) => { if (e.aviso === tipo) return; e.aviso = tipo; salvar(); o.log('compactado grande: ' + texto + ': ' + detalhe); o.atividade(texto, detalhe, true); };
    if (/\.part\d+\.rar$/i.test(nome)) { avisarUmaVez('Não extraí ' + nome, 'o .rar veio dividido em partes: extraia à mão e ponha a pasta aqui', 'partes'); return; }
    const aoLado = abs.replace(COMPACTADO, '');
    let pasta = path.join(destino, rel.replace(COMPACTADO, ''));
    const tmp = path.join(path.dirname(pasta), '_extraindo ' + path.basename(pasta));
    if (!e.extraido) {
      if (await existe(aoLado)) { avisarUmaVez('Não extraí ' + nome, 'já existe a pasta "' + path.basename(aoLado) + '" no mesmo lugar: alguém pode ter extraído à mão', 'pasta'); return; }
      if (e.tentativas >= MAX_TENTATIVAS) { e.desistiu = true; avisarUmaVez('Desisti de extrair ' + nome, 'falhou ' + MAX_TENTATIVAS + ' vezes: ' + e.erro, 'desistiu'); return; }
      o.fazendo('Extraindo ' + nome + ' (' + gb(st.size) + ')');
      o.log('compactado grande: extraindo ' + rel + ' (' + gb(st.size) + ')' + (e.tentativas ? ', depois de ' + e.tentativas + ' falha(s)' : ''));
      const t0 = Date.now();
      // medir lê o compactado inteiro: uma vez só (a chave tem o tamanho e a data; mudou o arquivo, mede de novo)
      // o tar não conseguiu ler (a FABIANA): na volta não lê os 7 GB de novo à toa
      const retomando = await existe(tmp);
      const tamanho = e.tamanho || (e.semMedida && retomando ? null : await medir(abs));
      if (parado) return;
      if (tamanho && !e.tamanho) { e.tamanho = tamanho; await salvar(); }
      if (!tamanho && !e.semMedida) { e.semMedida = true; await salvar(); }
      const falta = async () => { const l = await livre(); return l < FOLGA ? 'pouco espaço no disco (' + gb(l) + ' livres)' : ''; };
      const l = await livre(), precisa = (retomando ? 0 : tamanho ? tamanho.bytes : st.size * 2) + FOLGA;
      if (l < precisa) { avisarUmaVez('Não extraí ' + nome + ' ainda', 'falta espaço no disco: precisa de ' + gb(precisa) + ' e há ' + gb(l) + '. Tento de novo quando houver', 'espaco'); return; }
      if (retomando) await tirarPelaMetade(tmp, e.comecouEm || (await fs.promises.stat(tmp)).birthtimeMs);
      else await fs.promises.mkdir(tmp, { recursive: true });
      if (parado) return;                                                      // o comecouEm antigo vale: a volta confere de novo
      delete e.aviso; e.comecouEm = Date.now(); await salvar();
      if (tamanho) o.atividade((retomando ? 'Continuando a extração de ' : 'Extraindo ') + nome, tamanho.arquivos.toLocaleString('pt-BR') + ' arquivos, ' + gb(tamanho.bytes) + ' depois de aberto');
      // o que já saiu não é gravado de novo (-o- e -k)
      let r = { ok: false, erro: '' };
      if (/\.rar$/i.test(rel) && await existe(UNRAR)) r = await rodar(UNRAR, ['x', '-o-', '-inul', '-p-', abs, tmp + path.sep], { aCada: falta });
      if (!r.ok && !parado && !(await falta())) r = await rodar(TAR, ['-xkf', abs, '-C', tmp], { aCada: falta });
      if (parado) return;                                                      // o robô vai religar: continua dali na volta
      const saiu = await contarArquivos(tmp);
      // um nome que o Windows não escreve faz o tar pular só aquele arquivo e reclamar no fim: os outros valem
      if (!r.ok && tamanho && !r.cortado && !ESTRAGADO.test(r.erro) && saiu >= tamanho.arquivos - Math.max(5, tamanho.arquivos * 0.01)) {
        o.atividade('Extraí ' + nome + ' quase todo', saiu.toLocaleString('pt-BR') + ' de ' + tamanho.arquivos.toLocaleString('pt-BR') + ' arquivos; o que faltou está no original: ' + r.erro, true);
        r = { ok: true, erro: '' };
      }
      if (r.ok && !saiu) r = { ok: false, erro: 'não saiu nenhum arquivo' };
      if (!r.ok) {
        e.tentativas++; e.erro = r.erro; await salvar();
        await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {});   // só a pasta que este módulo criou
        o.log('compactado grande: ' + rel + ' não abriu: ' + r.erro);
        o.atividade('Não consegui extrair ' + nome + ' (tentativa ' + e.tentativas + ' de ' + MAX_TENTATIVAS + ')', r.erro, true);
        return;
      }
      e.extraido = saiu; await salvar();
      o.log('compactado grande: ' + rel + ' extraído em ' + Math.round((Date.now() - t0) / 60000) + ' min');
    }
    // a pasta apareceu enquanto extraía (alguém extraiu à mão): a do robô ganha número; o repetido o arquivador reconhece
    const semNumero = pasta;
    for (let n = 2; await existe(pasta); n++) pasta = semNumero + ' (' + n + ')';
    try { await renomear(tmp, pasta); }
    catch (err) {
      if (err.code === 'ENOENT') { delete e.extraido; await salvar(); }              // a pasta extraída sumiu: extrai de novo
      else if (!parado) avisarUmaVez('Extraí ' + nome + ' mas o Drive não liberou a pasta', err.message + '. Tento de novo daqui a pouco', 'renomear');
      return;
    }
    e.feito = true;
    // esta na hora: religar entre a pasta pronta e o "feito" faria extrair tudo de novo
    try { escrita.agora(JSON.stringify(estado)); } catch (err) { o.log('compactado grande: não gravei o estado: ' + err.message); }
    o.atividade('Extraiu ' + nome, e.extraido.toLocaleString('pt-BR') + ' arquivos entraram na fila. O original foi para "' + JA_EXTRAIDOS + '"');
    o.aposExtrair(path.relative(destino, pasta));
    await encerrar(rel); delete estado[chave]; await salvar();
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
