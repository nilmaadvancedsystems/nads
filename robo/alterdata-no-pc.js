// O robô dos relatórios do Alterdata num PC Windows qualquer (16/11/2026, Vitor: "quero que voce puxe a logica robo de
// relatorios do alterdata do servidor, quero instalar no meu pc"). É o mesmo robô do NILMA-SERVER (alterdata.js: o balancete,
// o razão, a importação de lançamentos e as notas do Fiscal), sozinho num processo, usando o Contábil e o Fiscal que alguém
// deixa ABERTOS E LOGADOS neste PC. A fila é a mesma do servidor (pedidosAlterdata): cada pedido é pego numa transação, então
// o PC e o servidor juntos nunca fazem o mesmo; quem estiver com o Contábil pronto pega.
//
// Atualiza sozinho: a cada minuto olha o ramo desenvolvimento no GitHub; se chegou commit que muda o robo/, pede para sair com
// calma (termina o pedido do meio, não pega outro) e o iniciar.cmd puxa o código novo e liga de novo.
//
// Instalação: robo/pc-alterdata/LEIAME.md. Rodar à mão: node alterdata-no-pc.js
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

// o nome deste PC na fila e no estado (robo/alterdata.maquinas.<onde>); a pasta de trabalho dos pedidos no disco local
process.env.ALTERDATA_ONDE = process.env.ALTERDATA_ONDE || ('pc-' + String(process.env.COMPUTERNAME || 'windows').toLowerCase());
// as planilhas saem em Downloads\\robo (17/11/2026, Vitor: "C:\\Users\\Vitor\\Downloads\\robo\\ sao onde vao ficar os arquivos";
// depois: "excluir o arquivo fisico depois de upar"): cada pedido trabalha numa subpasta de lá; com a planilha no nads, a
// subpasta é apagada (a que deu erro fica, para ver o que houve)
process.env.ALTERDATA_PEDIDOS = process.env.ALTERDATA_PEDIDOS || path.join(process.env.USERPROFILE || __dirname, 'Downloads', 'robo');
// só os pedidos do dono deste PC (17/11/2026, Vitor: "se todo mundo for usar meu pc, lascou"): a conta dele está em
// packages/core/src/robos/robosDePc.json, pela máquina (pc-<computador>); o alterdata.js confere. PC fora da lista: não pega nada.
process.env.ALTERDATA_SO_DONO = '1';
// as fotos da tela (o erro de janela) ficam fora do Downloads
process.env.ALTERDATA_TELA = process.env.ALTERDATA_TELA || path.join(process.env.LOCALAPPDATA || __dirname, 'nads-alterdata', 'tela');
// a marca da faxina dos razões também (30/12/2026): sem ela, ligar relê uns 3 mil pedidos, e os Downloads a pessoa limpa. A que já
// estava lá vem junto, para a mudança de lugar não custar mais uma leitura
if (!process.env.ALTERDATA_MARCA_RAZOES) {
  process.env.ALTERDATA_MARCA_RAZOES = path.join(process.env.LOCALAPPDATA || __dirname, 'nads-alterdata', 'razoes-limpos.json');
  try {
    fs.mkdirSync(path.dirname(process.env.ALTERDATA_MARCA_RAZOES), { recursive: true });
    fs.copyFileSync(path.join(path.dirname(process.env.ALTERDATA_PEDIDOS), 'razoes-limpos.json'), process.env.ALTERDATA_MARCA_RAZOES, fs.constants.COPYFILE_EXCL);
  } catch (e) { /* não havia marca nos Downloads, ou a daqui já existe */ }
}

const log = (...m) => console.log(new Date().toLocaleString('pt-BR'), '[alterdata-pc]', ...m);

// ---------- um só ----------
const TRAVA = path.join(__dirname, 'alterdata-no-pc.lock');
try {
  const pid = parseInt(fs.readFileSync(TRAVA, 'utf8'), 10);
  if (pid && pid !== process.pid) { if (require('./trava').roboVivo(pid)) { log('já existe um robô do Alterdata rodando neste PC (processo ' + pid + ')'); process.exit(3); } }
} catch (e) { /* sem trava */ }
fs.writeFileSync(TRAVA, String(process.pid));
process.on('exit', () => { try { if (parseInt(fs.readFileSync(TRAVA, 'utf8'), 10) === process.pid) fs.unlinkSync(TRAVA); } catch (e) { /* segue */ } });

const ocupado = require('./ocupado');
ocupado.iniciar({ nome: 'alterdata-pc', log, sair: () => setTimeout(() => process.exit(0), 300) });
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
process.on('unhandledRejection', err => log('erro não tratado (segui rodando):', err && err.message ? err.message : String(err)));

const { getDb, credencialUsada } = require('./firestore-client');
const db = getDb('entregas-2e5e2');
log('banco: credencial ' + credencialUsada());
require('./consumo').instalar(db, { log, tarefa: 'alterdata' });
let controle = null;
try { controle = require('./alterdata').iniciarAlterdata(db, log); log('ligado neste PC como "' + process.env.ALTERDATA_ONDE + '"'); }
catch (err) { log('Alterdata não ligou:', err.message); }
try { require('./chave-do-github').iniciarChaveDoGithub({ db, log }); } catch (err) { log('a chave do GitHub não ligou:', err.message); }
// o Pausar e o Play pela Central e pela barra do nads (10/12/2026, pausa-remota-pc.js)
if (controle) { try { require('./pausa-remota-pc').ligarPausaRemota({ db, onde: process.env.ALTERDATA_ONDE, controle, log }); } catch (err) { log('a pausa remota não ligou:', err.message); } }

// ---------- o que foi ensinado (17/11/2026, Vitor: "consegue entrar no diretorio do meu pc C:\\nads\\robo\\ensino e puxar
// sozinho?") ----------
// Cada gravação do modo de ensinar (alterdata_ensinar.py, robo\\ensino\\ensino-*.txt) sobe para o banco em robosEnsino, uma
// vez: quem ensina o robô lê de lá. Só o robô (conta do firebase login) grava e lê: as regras do app não abrem a coleção.
const PASTA_ENSINO = path.join(__dirname, 'ensino');
const ENVIADOS = path.join(PASTA_ENSINO, '.enviados.json');
async function subirEnsino() {
  let feitos = [];
  try { feitos = JSON.parse(fs.readFileSync(ENVIADOS, 'utf8')); } catch (e) { /* nenhum ainda */ }
  let arquivos = [];
  try { arquivos = fs.readdirSync(PASTA_ENSINO).filter(n => /^ensino-.*\.txt$/.test(n) && !feitos.includes(n)); } catch (e) { return; }
  for (const nome of arquivos) {
    try {
      const texto = fs.readFileSync(path.join(PASTA_ENSINO, nome), 'utf8');
      const ref = db.collection('robosEnsino').doc(process.env.ALTERDATA_ONDE + '-' + nome.replace(/\.txt$/, ''));
      // as fotos do Gravador de rotinas (gravador.py, 02/12/2026): uma por clique, na pasta <nome>-fotos ao lado; sobem antes do
      // texto, em robosEnsino/{id}/fotos/{nnn.png} (base64), para quem lê o texto já achar as fotos
      const pastaFotos = path.join(PASTA_ENSINO, nome.replace(/\.txt$/, '') + '-fotos');
      let fotos = 0;
      if (fs.existsSync(pastaFotos)) {
        for (const f of fs.readdirSync(pastaFotos).filter(n => /\.png$/.test(n)).sort()) {
          const buf = fs.readFileSync(path.join(pastaFotos, f));
          if (buf.length > 700000) continue;
          await ref.collection('fotos').doc(f).set({ nome: f, dados: buf.toString('base64'), tamanho: buf.length });
          fotos++;
        }
      }
      await ref.set({
        maquina: process.env.ALTERDATA_ONDE, nome, texto: texto.slice(0, 900000), tamanho: texto.length, fotos, em: new Date().toISOString(),
      });
      feitos.push(nome);
      fs.writeFileSync(ENVIADOS, JSON.stringify(feitos));
      log('ensino: subi ' + nome + ' para o banco (robosEnsino)');
    } catch (err) { log('ensino: não subi ' + nome + ':', err.message); }
  }
}
setInterval(() => { void subirEnsino(); }, 30 * 1000).unref();

// o atalho do Gravador de rotinas na área de trabalho (02/12/2026, Vitor: "tem como montar um app pra dar play e salvar? com
// interface?"): cria uma vez, se não existir (apagou, volta na próxima vez que o robô ligar)
function atalhoDoGravador() {
  if (process.platform !== 'win32') return;
  const pasta = __dirname.replace(/'/g, "''");
  const ps = "$a = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Gravador de rotinas.lnk'; "
    + "$l = (New-Object -ComObject WScript.Shell).CreateShortcut($a); $l.TargetPath = '" + pythonDoGravador().replace(/'/g, "''") + "'; $l.Arguments = '-I \"" + path.join(__dirname, 'gravador.py').replace(/'/g, "''") + "\"'; $l.WorkingDirectory = '" + pasta + "'; "
    + "$l.IconLocation = '" + path.join(__dirname, 'gravador.ico').replace(/'/g, "''") + ",0'; $l.Description = 'Gravar uma rotina para ensinar o robô'; $l.Save(); 'criado'";
  execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { windowsHide: true, timeout: 30 * 1000 },
    (err, out) => { if (err) log('atalho do Gravador: não criei:', err.message); else if (String(out).includes('criado')) log('atalho do Gravador de rotinas criado na área de trabalho'); });
}
setTimeout(atalhoDoGravador, 8 * 1000).unref();
// e no menu Iniciar (02/12/2026, Vitor: "fixa ele no menu inicar pra mim"): o atalho em Programas (aparece em Todos os apps e
// na busca); o Windows não deixa programa nenhum fixar sozinho, o "Fixar em Iniciar" é um clique com o botão direito nele
function atalhoNoIniciar() {
  if (process.platform !== 'win32') return;
  const exe = pythonDoGravador().replace(/'/g, "''");
  const script = path.join(__dirname, 'gravador.py').replace(/'/g, "''");
  const pasta = __dirname.replace(/'/g, "''");
  const ps = "$a = Join-Path ([Environment]::GetFolderPath('Programs')) 'Gravador de rotinas.lnk'; "
    + "$l = (New-Object -ComObject WScript.Shell).CreateShortcut($a); $l.TargetPath = '" + exe + "'; $l.Arguments = '-I \"" + script + "\"'; "
    + "$l.WorkingDirectory = '" + pasta + "'; $l.IconLocation = '" + path.join(__dirname, 'gravador.ico').replace(/'/g, "''") + ",0'; $l.Description = 'Gravar uma rotina para ensinar o robô'; $l.Save(); 'ok'";
  execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { windowsHide: true, timeout: 30 * 1000 },
    (err, out) => { if (err) log('atalho do Gravador no Iniciar: não criei:', err.message); else if (String(out).includes('ok')) log('atalho do Gravador de rotinas no menu Iniciar'); });
}
setTimeout(atalhoNoIniciar, 10 * 1000).unref();
// o pythonw ao lado do Python do robô (sem console); sem ele, o python
function pythonDoGravador() {
  let py = process.env.PYTHON_EXE || ['D:\\Programas\\Python313\\python.exe'].find(p => fs.existsSync(p)) || '';
  if (!py) {
    try { py = String(require('child_process').execFileSync('where', ['python'], { windowsHide: true })).split(/\r?\n/).map(x => x.trim()).find(x => x && !/WindowsApps/i.test(x)) || 'python'; }
    catch (e) { py = 'python'; }
  }
  const pyw = path.join(path.dirname(py), 'pythonw.exe');
  return fs.existsSync(pyw) ? pyw : py;
}
// e abre o Gravador (02/12/2026, Vitor: "consegue abrir ele pra mim" / "nao, abre ele ai"): uma vez por marca (a ensino\.gravador-aberto-N);
// pelo Python do robô (o pythonw ao lado do python.exe), direto, sem o cmd; o que o Python disser vai para ensino\gravador-abrir.log
const MARCA_DO_GRAVADOR = '.gravador-aberto-3';   // cada "abre ele ai" do Vitor sobe o número
function abrirGravadorUmaVez() {
  if (process.platform !== 'win32') return;
  const marca = path.join(PASTA_ENSINO, MARCA_DO_GRAVADOR);
  if (fs.existsSync(marca)) return;
  try { fs.mkdirSync(PASTA_ENSINO, { recursive: true }); fs.writeFileSync(marca, new Date().toISOString()); } catch (e) { return; }
  const { spawn } = require('child_process');
  const exe = pythonDoGravador();
  try {
    const saida = fs.openSync(path.join(PASTA_ENSINO, 'gravador-abrir.log'), 'a');
    const filho = spawn(exe, ['-I', path.join(__dirname, 'gravador.py')], { cwd: __dirname, detached: true, stdio: ['ignore', saida, saida] });
    filho.on('error', err => log('não abri o Gravador (' + exe + '):', err.message));
    filho.on('exit', c => { if (c) log('o Gravador fechou com erro ' + c + ' (veja ensino\\gravador-abrir.log e ensino\\gravador.log)'); });
    filho.unref();
    log('abri o Gravador de rotinas (' + exe + ')');
  } catch (err) { log('não abri o Gravador:', err.message); }
}
setTimeout(abrirGravadorUmaVez, 12 * 1000).unref();
setTimeout(() => { void subirEnsino(); }, 5 * 1000).unref();

// ---------- a barra suspensa (07/12/2026): o tempo, a fila, Pausar e Parar, em cima da barra de tarefas ----------
if (controle && process.platform === 'win32') setTimeout(() => {
  try { require('./painel-do-robo').ligarPainel({ python: pythonDoGravador(), controle, log }); } catch (err) { log('a barra do robô não abriu:', err.message); }
  // a moldura azul piscando enquanto o robô mexe (09/12/2026)
  try { require('./painel-do-robo').ligarMoldura({ python: pythonDoGravador(), controle, log }); } catch (err) { log('a moldura do robô não abriu:', err.message); }
}, 2000).unref();

// ---------- o código novo do GitHub ----------
const RAIZ = path.dirname(__dirname);
const GIT = process.env.GIT_EXE || 'git';
const git = args => new Promise(resolve => execFile(GIT, ['-C', RAIZ, ...args], { windowsHide: true, timeout: 120 * 1000 }, (err, out) => resolve(err ? null : String(out || '').trim())));
const { usados, mudouParaMim } = require('./mudou-para-mim');
const atualizacao = require('./alterdata-atualizar-pc').criarAtualizacaoDoPc({
  git, log,
  // ao lado do registro, só neste PC (fora do git): o commit pelo qual saiu da última vez
  arquivo: path.join(__dirname, 'alterdata-no-pc.saiu.json'),
  meus: arquivos => mudouParaMim(arquivos, usados('robo/alterdata-no-pc.js')),
  podeOlhar: () => {
    if (ocupado.parando()) return false;
    // pausado no meio de um pedido: a atualização espera (senão, em 10 min o robô sairia e largaria a tela no meio)
    const e = controle && controle.estado();
    return !(e && e.pausado && e.rodando);
  },
  sair: motivo => { void ocupado.pedirParada(motivo); },
});
// a cada 15 s (03/12/2026, Vitor: "fazer em tempo real ... tira esse delay"; antes, a cada minuto): o git fetch é barato
if (!process.env.ALTERDATA_SEM_ATUALIZAR) setInterval(() => { void atualizacao.olhar(); }, 15 * 1000).unref();
setTimeout(() => { void atualizacao.olhar(); }, 8 * 1000).unref();
