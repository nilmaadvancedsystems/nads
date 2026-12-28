// O ISS retido da NFS-e nacional: tpRetISSQN 2 (tomador) ou 3 (intermediário), com o valor em vISSQN (28/12/2026).
// Rode:  node teste-sieg-iss-retido.js   (sem rede e sem banco)
'use strict';
const sx = require('./sieg-xmls');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}

const xml = tp => '<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"><infNFSe Id="NFS1"><nNFSe>7</nNFSe><valores><vISSQN>35.53</vISSQN><vLiq>914.47</vLiq></valores>'
  + '<DPS><infDPS><valores><vServPrest><vServ>950.00</vServ></vServPrest><trib><tribMun><tpRetISSQN>' + tp + '</tpRetISSQN></tribMun></trib></valores></infDPS></DPS></infNFSe></NFSe>';
igual('retido pelo tomador', sx.resumoDaNota(xml(2)).retencoes, [{ imposto: 'ISS', valor: 35.53 }]);
igual('retido pelo intermediário', sx.resumoDaNota(xml(3)).retencoes, [{ imposto: 'ISS', valor: 35.53 }]);
igual('não retido', sx.resumoDaNota(xml(1)).retencoes, []);

console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' verificações' : 'OK - ' + total + ' verificações');
process.exit(falhas ? 1 : 0);
