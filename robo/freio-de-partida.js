// O freio de reinício do vigia: cada partida lê umas 450 coisas do banco, e um vigia que cai e religa sem parar acaba com a cota
// do dia. Partida logo depois de outra espera cada vez mais: 1, 2, 4... até 30 min.
// 23/12/2026: a atualização pedida (o "systemctl stop" com o robô já no ar) contava como queda; três publicações da Sona seguidas
// deixaram o WhatsApp 8 min sem responder. Quem sai com calma, depois de ter ligado direito, zera a conta. Queda continua contando.
const fs = require('fs');

const JANELA_MS = 10 * 60000;
function esperaAntesDeLigar(arquivo, agoraMs) {
  let p = { ultima: 0, seguidas: 0 };
  try { p = Object.assign(p, JSON.parse(fs.readFileSync(arquivo, 'utf8'))); } catch (e) {}
  const seguidas = agoraMs - p.ultima < JANELA_MS ? p.seguidas + 1 : 0;
  try { fs.writeFileSync(arquivo, JSON.stringify({ ultima: agoraMs, seguidas })); } catch (e) {}
  return seguidas < 2 ? 0 : Math.min(30, Math.pow(2, seguidas - 2)) * 60000;
}
/** a atualização pedida, com o robô no ar: a próxima partida não é queda */
function saiuPorAtualizacao(arquivo) {
  try { fs.writeFileSync(arquivo, JSON.stringify({ ultima: 0, seguidas: 0 })); } catch (e) {}
}
module.exports = { esperaAntesDeLigar, saiuPorAtualizacao };
