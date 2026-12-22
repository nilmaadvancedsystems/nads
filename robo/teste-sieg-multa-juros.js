// Testes das notas de multa e juros do SIEG (22/12/2026: "quero que o sieg (robo) identifique e separe elas"). Os XMLs são
// montados pelo leiaute da NT 2025.002 (ainda sem nota real). Rode:  node teste-sieg-multa-juros.js   (sem rede e sem banco)
'use strict';
const sx = require('./sieg-xmls');
const S = require('./sieg');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}
const chave = n => '3126121122233300018155001' + String(n).padStart(9, '0') + '1000000010';
const nfe = (n, ide, { item = '', vNF = '12.50', fim = '' } = {}) => '<nfeProc><NFe><infNFe versao="4.00" Id="NFe' + chave(n) + '"><ide><mod>55</mod><serie>1</serie><nNF>' + n + '</nNF><dhEmi>2026-12-10T10:00:00-03:00</dhEmi><tpNF>1</tpNF>' + ide
  + '</ide><emit><CNPJ>11222333000181</CNPJ><xNome>EU</xNome></emit><dest><CNPJ>44555666000172</CNPJ><xNome>CLIENTE</xNome></dest><det nItem="1"><prod><NCM>1</NCM><CFOP>5102</CFOP><vProd>12.50</vProd></prod>' + item
  + '</det><total><ICMSTot><vNF>' + vNF + '</vNF></ICMSTot>' + fim + '</total></infNFe></NFe></nfeProc>';
const le = (...a) => { const r = sx.resumoDaNota(nfe(...a)); return [r.multaJuros, r.origem, r.valor]; };
const doItem = '<DFeReferenciado><chaveAcesso>' + chave(5) + '</chaveAcesso><nItem>1</nItem></DFeReferenciado>';

igual('débito 04, com a origem no item', le(9, '<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito>', { item: doItem }), ['debito', [chave(5)], 12.5]);
igual('crédito 01, com a origem no cabeçalho', le(9, '<finNFe>5</finNFe><tpNFCredito>01</tpNFCredito><NFref><refNFe>' + chave(6) + '</refNFe></NFref>'), ['credito', [chave(6)], 12.5]);
igual('a mesma origem nos dois lugares entra uma vez', le(9, '<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito><NFref><refNFe>' + chave(5) + '</refNFe></NFref>', { item: doItem })[1], [chave(5)]);
igual('sem o vNF, o vNFTot', le(9, '<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito>', { vNF: '0.00', fim: '<vNFTot>13.10</vNFTot>' }), ['debito', null, 13.1].map(v => v === null ? undefined : v));
igual('sem os dois, os itens', le(9, '<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito>', { vNF: '0.00' })[2], 12.5);
igual('débito de pagamento antecipado não é', le(9, '<finNFe>6</finNFe><tpNFDebito>06</tpNFDebito>')[0], undefined);
igual('crédito 04 (redução de valores) não é', le(9, '<finNFe>5</finNFe><tpNFCredito>04</tpNFCredito>')[0], undefined);
igual('venda com origem não ganha nada', Object.keys(sx.resumoDaNota(nfe(9, '<finNFe>1</finNFe><NFref><refNFe>' + chave(5) + '</refNFe></NFref>'))).filter(k => k === 'origem' || k === 'multaJuros'), []);

const emitidas = [sx.resumoDaNota(nfe(8, '<finNFe>1</finNFe>', { vNF: '100.00' })), sx.resumoDaNota(nfe(9, '<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito>', { item: doItem }))];
igual('na sequência das saídas o número fica e o valor não soma', S.saidasParaGravar({}, emitidas).series, [{ modelo: '55', serie: '1', numeros: [8, 9], canceladas: [], valor: 100 }]);

console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' verificações' : 'OK - ' + total + ' verificações');
process.exit(falhas ? 1 : 0);
