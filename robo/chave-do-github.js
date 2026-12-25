'use strict';
// A chave de leitura do GitHub que cada máquina faz sozinha (25/12/2026; o dono: "nao sei nem como tira do publico"). Com o
// repositório privado, o robô só baixa o código com uma "deploy key" (só lê, e só o nads). Este módulo:
//   - cria a chave nesta máquina, uma vez; a parte secreta não sai daqui;
//   - deixa a parte PÚBLICA em robosGithub/{computador}, para ser cadastrada no GitHub (só o Admin SDK lê e grava);
//   - a cada 10 min confere se a chave já lê o repositório; quando lê, passa o código daqui a usá-la e marca ligada: true.
// Até lá nada muda: o endereço público continua valendo. No Windows quem faz é o servidor/chave-do-github.ps1.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const RAIZ = path.dirname(__dirname);
const SSH = 'git@github.com:nilmaadvancedsystems/nads.git';
const A_CADA_MS = 10 * 60 * 1000;

const rodarDeVerdade = (exe, args, env) => new Promise(resolve => {
  execFile(exe, args, { windowsHide: true, timeout: 120 * 1000, env: Object.assign({}, process.env, env) }, (err, out) => resolve({ ok: !err, texto: String(out || '').trim() }));
});
const acharPublica = texto => (String(texto).match(/^ssh-ed25519 [A-Za-z0-9+/=]+( [\w.-]+)?$/m) || [''])[0];

function criarChave({ raiz = RAIZ, windows = process.platform === 'win32', casa = os.homedir(), computador = os.hostname(), rodar = rodarDeVerdade } = {}) {
  const ps = (...mais) => rodar('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(raiz, 'robo', 'servidor', 'chave-do-github.ps1'), '-Codigo', raiz, ...mais]);
  const chave = path.posix.join(casa, '.nads', 'github-leitura');
  const comando = `ssh -i ${chave} -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=${chave}.conhecidos`;
  return {
    /** a parte pública, criando a chave se ainda não há ('' quando não deu) */
    async publica() {
      if (windows) return acharPublica((await ps()).texto);
      if (!fs.existsSync(chave)) {
        fs.mkdirSync(path.dirname(chave), { recursive: true, mode: 0o700 });
        await rodar('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'nads-' + computador, '-f', chave]);
      }
      return acharPublica(fs.readFileSync(chave + '.pub', 'utf8'));
    },
    /** passa o código a usar a chave; false se ela ainda não lê o repositório (e nada muda) */
    async ligar() {
      // a troca no Windows confere, grava e só então muda o endereço; se algo falha, ela mesma desfaz (chave-do-github.ps1)
      if (windows) return (await ps('-Ligar')).ok;
      if (!(await rodar('git', ['ls-remote', '--exit-code', SSH, 'refs/heads/desenvolvimento'], { GIT_SSH_COMMAND: comando })).ok) return false;
      return (await rodar('git', ['-C', raiz, 'config', 'core.sshCommand', comando])).ok
        && (await rodar('git', ['-C', raiz, 'remote', 'set-url', 'origin', SSH])).ok;
    },
  };
}

function iniciarChaveDoGithub({ db, log, chave = criarChave(), computador = os.hostname(), esperaMs = 60 * 1000 }) {
  const doc = db.collection('robosGithub').doc(String(computador).toLowerCase());
  let timer = null, parado = false, guardada = false;
  async function tique() {
    try {
      if (!guardada) {
        const publica = await chave.publica();
        if (!publica) throw new Error('a chave não foi criada');
        await doc.set({ computador, publica, ligada: false, em: new Date().toISOString() });
        guardada = true;
      }
      if (await chave.ligar()) {
        await doc.set({ ligada: true, em: new Date().toISOString() }, { merge: true });
        log('GitHub: o código desta máquina vem com a chave de leitura');
        return true;
      }
    } catch (e) { log('GitHub: a chave de leitura não ficou pronta -', e.message); }
    if (!parado) { timer = setTimeout(() => void tique(), A_CADA_MS); timer.unref(); }
    return false;
  }
  if (esperaMs !== null) { timer = setTimeout(() => void tique(), esperaMs); timer.unref(); }
  return { tique, parar: () => { parado = true; clearTimeout(timer); } };
}

module.exports = { iniciarChaveDoGithub, criarChave, acharPublica };
