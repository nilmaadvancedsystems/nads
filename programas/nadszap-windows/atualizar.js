// O aplicativo se atualiza sozinho (22/12/2026, o dono: "o app pra pc tem como atualizar sozinho?"). As telas são o site e já vêm
// novas; aqui é o programa (a janela, os cartões, o ícone). Procura a versão nova na nads-windows do GitHub (latest.yml), baixa
// calado, confere o arquivo (sha512) e instala quando não atrapalha: ao Sair, ou com a janela escondida há meia hora e sem cartão.
const fs = require('fs');
const path = require('path');

const DE_QUANTO_EM_QUANTO_MS = 4 * 3600000;
const ESCONDIDA_HA_MS = 1800000;
/** instala agora sem ninguém perceber? */
const podeInstalar = ({ pronta, visivel, cartoes, escondidaHa }) => !!pronta && !visivel && !cartoes && escondidaHa >= ESCONDIDA_HA_MS;

/** O recado da versão velha para a nova: quem estava escondido volta escondido (perto do relógio). */
const recado = pasta => path.join(pasta, 'atualizou.json');
function voltarEscondido(pasta) {
  try { const r = JSON.parse(fs.readFileSync(recado(pasta), 'utf8')); fs.unlinkSync(recado(pasta)); return !!r.escondido && Date.now() - r.em < 600000; } catch { return false; }
}

/**
 * `ocioso`: () => { visivel, cartoes, escondidaHa }; `mudou`: a versão nova ficou pronta (o menu do ícone mostra); `saindo`: avisa
 * o aplicativo que agora é para fechar de verdade. Devolve { pronta(), instalar(escondido), procurar() }.
 */
function ligarAtualizacao({ atualizador, pasta, ocioso, mudou, saindo, log = () => {}, primeiraEm = 60000, conferirEm = 60000 }) {
  let pronta = '', instalando = false;
  atualizador.autoDownload = true;
  atualizador.autoInstallOnAppQuit = true;
  atualizador.allowDowngrade = false;
  // o nome do arquivo é sempre o mesmo: não há o pedaço velho para comparar, baixa inteiro
  atualizador.disableDifferentialDownload = true;
  // sem internet, ou o arquivo no meio da troca: na próxima vez
  atualizador.on('error', e => log('atualização: ' + String((e && e.message) || e).slice(0, 300)));
  atualizador.on('update-downloaded', i => { pronta = String((i && i.version) || ''); log('pronta ' + pronta); mudou(pronta); });
  const procurar = () => { if (!pronta) void Promise.resolve().then(() => atualizador.checkForUpdates()).catch(() => { /* o 'error' já anotou */ }); };
  const instalar = escondido => {
    if (!pronta || instalando) return;
    instalando = true;
    try { fs.writeFileSync(recado(pasta), JSON.stringify({ escondido, em: Date.now() })); } catch { /* abre à vista */ }
    saindo();
    atualizador.quitAndInstall(true, true);
  };
  setTimeout(procurar, primeiraEm);
  setInterval(procurar, DE_QUANTO_EM_QUANTO_MS);
  setInterval(() => { if (podeInstalar({ pronta, ...ocioso() })) instalar(true); }, conferirEm);
  return { pronta: () => pronta, instalar, procurar };
}

module.exports = { ligarAtualizacao, podeInstalar, voltarEscondido, ESCONDIDA_HA_MS };
