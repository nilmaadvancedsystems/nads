// As gravações do Gravador de rotinas no Drive (02/12/2026, Vitor: "o robo ja grava e ja bota no diretorio que voce le? se nao
// ja faz isso"). O robô do PC dele sobe cada gravação para o banco (robosEnsino, com as fotos em robosEnsino/{id}/fotos); este
// servidor, que vê o G:, copia cada uma para G:\Meu Drive\Claudio Secretario\Gravações do robô\<id>\ (o texto e as fotos),
// uma vez, e marca noDrive no documento. Quem escreve os roteiros lê a pasta pelo Drive.
//
// Só escreve na pasta das gravações: não apaga nada, nem no Drive nem no banco.
'use strict';
const fs = require('fs');
const path = require('path');

const PASTA = path.join(process.env.ARQUIVO_DRIVE || 'G:\\Meu Drive', 'Claudio Secretario', 'Gravações do robô');
const A_CADA = 2 * 60 * 1000;

const nomeSeguro = n => String(n || 'arquivo').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);

// A consulta era refeita a cada 2 min (as mesmas 30 gravações, ~900 leituras por hora). Desde 28/12/2026 um ouvinte guarda a
// lista e só cobra o que muda; a volta de 2 min olha essa lista, sem ler o banco: dá tempo de as fotos subirem e tenta de
// novo quando o G: ainda não montou.
function iniciar({ db, log }, { pasta: PASTA_DAQUI = PASTA, aCada = A_CADA } = {}) {
  let rodando = false;
  let docs = [];
  async function tique() {
    if (rodando) return;
    rodando = true;
    try {
      if (!fs.existsSync(path.dirname(PASTA_DAQUI))) return;   // sem o G: (ainda montando): tenta na próxima
      for (const d of docs) {
        const x = d.data() || {};
        if (x.noDrive) continue;
        const pasta = path.join(PASTA_DAQUI, nomeSeguro(d.id));
        fs.mkdirSync(pasta, { recursive: true });
        fs.writeFileSync(path.join(pasta, nomeSeguro(x.nome || d.id + '.txt')), String(x.texto || ''), 'utf8');
        let fotos = 0;
        if (x.fotos) {
          const fs2 = await d.ref.collection('fotos').get();
          for (const f of fs2.docs) {
            const fd = f.data() || {};
            if (!fd.dados) continue;
            fs.writeFileSync(path.join(pasta, nomeSeguro(fd.nome || f.id)), Buffer.from(fd.dados, 'base64'));
            fotos++;
          }
        }
        await d.ref.update({ noDrive: path.join('Claudio Secretario', 'Gravações do robô', nomeSeguro(d.id)), noDriveEm: new Date().toISOString() });
        log('gravações: copiei ' + d.id + ' para o Drive (' + fotos + ' fotos)');
      }
    } catch (err) {
      log('gravações no Drive:', err.message);
    } finally {
      rodando = false;
    }
  }
  const parar = require('./listas-do-banco').ouvirConsulta(db, 'robosEnsino', 'ultimas-30', () => db.collection('robosEnsino').orderBy('em', 'desc').limit(30), snap => { docs = snap.docs; }, log);
  const relogio = setInterval(() => { void tique(); }, aCada);
  relogio.unref();
  setTimeout(() => { void tique(); }, 30 * 1000).unref();
  log('gravações do Gravador de rotinas: copio para ' + PASTA_DAQUI);
  return { tique, parar: () => { clearInterval(relogio); parar(); } };
}

module.exports = { iniciar, PASTA };
