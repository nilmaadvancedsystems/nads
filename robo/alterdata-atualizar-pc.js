// Quando o robô do Alterdata num PC sai para pegar código novo (30/12/2026). Ele saía sempre que o GitHub tinha código que a pasta não
// tinha; com o git pull falhando no iniciar.cmd, ligava de novo no código velho, via o mesmo "código novo" e saía outra vez, a tarde
// inteira, relendo o banco a cada volta. Agora ele anota em arquivo, neste PC, o commit pelo qual saiu e o código que a pasta tinha:
// se ligou de novo e nada mudou, segue trabalhando no código que tem. Volta a sair quando chega outro commit que mexe neste robô, quando
// a pasta muda, ou 2 h depois: o pull só roda quando ele sai, e uma falha passageira (a rede) não pode prendê-lo no código velho.
// Nada aqui lê ou grava o banco: só o git e o arquivo.
'use strict';
const fs = require('fs');

const COMMIT = /^[0-9a-f]{40}$/;
const PRAZO_MS = 2 * 60 * 60 * 1000;   // de quanto em quanto tempo sai de novo pelo mesmo commit, com o pull travado

/**
 * o: { git(args) → Promise<texto ou null>, arquivo (a anotação), meus(arquivos) → os que são deste robô, podeOlhar() → false para
 * esperar, sair(motivo), log, agoraMs() }. Devolve { olhar() }, que devolve true quando pediu para sair.
 */
function criarAtualizacaoDoPc({ git, arquivo, meus, podeOlhar = () => true, sair, log, agoraMs = Date.now }) {
  // o commit com que este robô ligou: comparar com o HEAD não bastava. Se outro programa do PC puxava o código antes, a pasta já estava
  // em dia, a diferença sumia e o robô seguia a tarde inteira com o código velho na memória
  let ligouCom = '';
  void git(['rev-parse', 'HEAD']).then(h => { if (COMMIT.test(h || '')) { ligouCom = h; log('ligou com o código ' + h.slice(0, 9)); } });
  const avisados = new Set();   // uma linha no log por motivo, não uma a cada 15 s
  const avisar = (chave, texto) => { if (!avisados.has(chave)) { avisados.add(chave); log(texto); } };

  // uma olhada de cada vez: o fetch pode levar 2 min, e a segunda leria a anotação que a primeira acabou de fazer
  let olhando = false;
  async function olhar() {
    if (olhando || !podeOlhar()) return false;
    olhando = true;
    try { return await conferir(); } finally { olhando = false; }
  }
  async function conferir() {
    if (await git(['fetch', '-q', 'origin', 'desenvolvimento']) === null) return false;
    const mudou = await git(['diff', '--name-only', ligouCom || 'HEAD', 'origin/desenvolvimento', '--', 'robo', 'packages/core/src/robos']);
    if (!mudou) return false;
    // só o que é deste robô (22/12/2026): a mudança na Sona ou em outro robô fica para a próxima vez que ele ligar
    const deste = meus(mudou.split('\n').map(f => f.trim()).filter(Boolean));
    if (!deste.length) return false;
    // o último commit que mexeu no que é deste robô, e não a ponta do ramo: com o pull travado, cada envio do site o tiraria do ar
    let remoto = await git(['log', '-1', '--format=%H', 'origin/desenvolvimento', '--', ...deste]);
    if (!COMMIT.test(remoto || '')) remoto = await git(['rev-parse', 'origin/desenvolvimento']);
    const local = await git(['rev-parse', 'HEAD']);
    if (!COMMIT.test(remoto || '') || !COMMIT.test(local || '')) return false;   // o git falhou agora: olha de novo daqui a pouco
    if (!podeOlhar()) return false;   // pausaram, ou já mandaram sair, enquanto o git respondia
    let antes = null;
    try { antes = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { /* nunca saiu por código novo */ }
    const idade = antes ? agoraMs() - Date.parse(antes.em) : NaN;   // data estragada ou no futuro conta como vencida
    if (antes && antes.remoto === remoto && antes.local === local && idade >= 0 && idade < PRAZO_MS) {
      avisar(remoto, 'já saí pelo código ' + remoto.slice(0, 9) + ' e a pasta continua no ' + local.slice(0, 9)
        + ' (o git pull do iniciar.cmd não passou; veja o erro acima): sigo trabalhando e tento de novo em 2 h, ou quando chegar outro');
      return false;
    }
    // sem a anotação, a próxima ligada não teria como saber que já saiu por este commit: melhor ficar do que voltar ao círculo
    try { fs.writeFileSync(arquivo, JSON.stringify({ remoto, local, em: new Date(agoraMs()).toISOString() })); }
    catch (e) { avisar('disco', 'chegou código novo, mas não consegui anotar a saída (' + e.message + '): sigo no código que tenho'); return false; }
    log('chegou código novo do robô (' + deste.slice(0, 6).join(', ') + '): saio com calma para o iniciar.cmd atualizar');
    sair('atualização do GitHub');
    return true;
  }
  return { olhar };
}

module.exports = { criarAtualizacaoDoPc };
