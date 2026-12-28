// A nota de entrada (tpNF 0) que o próprio cliente emite (a compra do produtor rural) não é venda: fica na numeração da
// série, mas fora do valor (28/12/2026). Rode:  node teste-sieg-nota-de-entrada.js   (sem rede e sem banco)
'use strict';
const S = require('./sieg');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}

const emitidas = [
  { tipo: 'NF-e', serie: '1', numero: 1, valor: 1000, chave: 'a' },
  { tipo: 'NF-e', serie: '1', numero: 2, valor: 50000, chave: 'b', entrada: true },
];
const esperado = [{ modelo: '55', serie: '1', numeros: [1, 2], canceladas: [], valor: 1000 }];
igual('do resumo: a entrada fica na sequência e fora do valor', S.saidasParaGravar({}, emitidas).series, esperado);

const xml = (numero, tpNF, valor) => '<NFe><infNFe Id="NFe' + String(numero).padStart(44, '0') + '"><ide><mod>55</mod><serie>1</serie><nNF>' + numero
  + '</nNF><tpNF>' + tpNF + '</tpNF></ide><total><ICMSTot><vNF>' + valor + '</vNF></ICMSTot></total></infNFe></NFe>';
igual('pela API (o XML): também fora do valor', S.seriesDasNotas([S.lerXml(xml(1, 1, '1000.00')), S.lerXml(xml(2, 0, '50000.00'))]), esperado);

console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' verificações' : 'OK - ' + total + ' verificações');
process.exit(falhas ? 1 : 0);
