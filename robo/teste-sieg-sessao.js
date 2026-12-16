// Testes da sessão do portal do SIEG (16/12/2026: o login feito com o "entrar" se perdia: a renovação da sessão velha, que
// estava na memória do robô, apagava o arquivo com a sessão nova). Rode:  node teste-sieg-sessao.js   (sem rede, sem Chrome)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sieg-sessao-'));
process.env.NADS_LOCAL = tmp;   // antes do require: a pasta do perfil e da sessão é a temporária
const sp = require('./sieg-portal');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}
const SESSAO = path.join(path.dirname(sp.PERFIL), 'sieg-sessao.txt');

(async () => {
  fs.mkdirSync(path.dirname(SESSAO), { recursive: true });
  // 1) a sessão nova no disco (gravada pelo entrar) vale mais que a velha recusada: nada é apagado
  fs.writeFileSync(SESSAO, 'nova=1');
  igual('renovar com a sessão nova no disco: usa a nova', await sp.cookiesDoPortal(true, 'velha=1'), 'nova=1');
  igual('o arquivo da sessão nova continua lá', fs.existsSync(SESSAO), true);
  // 2) recusada a sessão atual (a da memória e a do disco são a mesma): apaga e vai ao perfil (que, aqui, não existe)
  let erro = '';
  try { await sp.cookiesDoPortal(true, 'nova=1'); } catch (e) { erro = e.message; }
  igual('renovar com a recusada no disco: apaga o arquivo', fs.existsSync(SESSAO), false);
  igual('e vai ao perfil, que diz o que falta', /pediu login de novo \(o perfil do robô ainda não existe/.test(erro), true);

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' verificações' : 'OK - ' + total + ' verificações');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
