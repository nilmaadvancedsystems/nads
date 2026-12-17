// Teste da auditoria × o jeito de hoje do arquivador (17/12/2026: a auditoria de 17/12 marcou como erro o que as regras de
// hoje fazem — o fiscal por mês, o PDF junto do XML, as pastas novas — e o plano tirava os arquivos da pasta do mês).
// Os casos são os exemplos do relatório de G:\Meu Drive\2026 (17/12/2026). Só funções puras: nada de Drive.
//   node teste-arquivador-auditoria.js
'use strict';
const A = require('./arquivador-auditoria');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const o = JSON.stringify(obtido), e = JSON.stringify(esperado);
  if (o !== e) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + o + '\n        esperado: ' + e); }
}
const SN = { codigo: 1, regime: 'SIMPLES NACIONAL' };
const PF = { codigo: 2, regime: 'PESSOA FISICA' };
const LP = { codigo: 3, regime: 'LUCRO PRESUMIDO' };
const an = (cam, cli) => { const p = cam.split('\\'); return A.analisarLocal(p.slice(0, -1), p[p.length - 1], cli); };
const resumo = r => r.achados.map(a => [a.g, a.sugestao ? a.sugestao.join('\\') : null]);

// ---------- o que está certo hoje: nenhum achado ----------
const certos = [
  ['FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\11\\EMITIDOS\\NFC-e\\15-11-2026 - NFC-e 8038.pdf', SN],
  ['FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\09\\EMITIDOS\\RELATÓRIO MENSAL\\09-2026 - RELATORIO NOTAS EMITIDAS NFC-e - GAS TAIOBEIRAS.pdf', SN],
  ['FISCAL\\PESSOA FISICA\\06. XML\\NF-e\\04\\04-2026_NF-e_51383369.pdf', PF],
  ['FISCAL\\SIMPLES NACIONAL\\12. XML\\NFC-e\\INUTILIZAÇÕES\\05\\18-05-2026 - INUTILIZACAO NFC-e 1681 SERIE 1.xml', SN],
  ['FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\08\\RECEBIDOS\\NF-e\\12-08-2026 - NF-e 168 - AUTO POSTO.pdf', SN],
  ['FISCAL\\SIMPLES NACIONAL\\01. DAS\\10\\10-2026.pdf', SN],
  ['FISCAL\\SIMPLES NACIONAL\\01. DAS\\08\\08-2026 - APURACAO SN SCI.pdf', SN],
  ['FISCAL\\SIMPLES NACIONAL\\08. DAM\\04\\DECLARAÇÕES\\Recibo DEISS - 04.2023.pdf', SN],
  ['FISCAL\\LUCRO PRESUMIDO\\04. MIT\\03\\03-2026 - 03149551-MIT-202603.json', LP],
  ['FISCAL\\LUCRO PRESUMIDO\\01. SPED FISCAL\\01\\SPED00524_01_2025.REC', LP],
  ['FISCAL\\LUCRO PRESUMIDO\\08. PARCELAMENTOS\\DAE 20º SPIROU AI 299185-2022 20-60 R$ 20.005,05.pdf', LP],
  ['FISCAL\\PESSOA FISICA\\01. DOCUMENTOS FISCAIS\\08\\EMITIDOS\\ESPECÍFICOS\\AGRO\\GADO\\24-08-2026 - NFA-e 52948375 - LUCAS.pdf', PF],
  ['CONTÁBIL\\SEGUROS\\2026\\APÓLICE SAVEIRO.pdf', LP],
  ['CONTÁBIL\\RELATÓRIOS ALTERDATA\\MOVIMENTO CONTABIL 2026 FREEDOM.xlsx', LP],
  ['SOCIETÁRIO\\RURAL\\GTA\\2026\\gtaU-995562.pdf', PF],
  ['DEPARTAMENTO PESSOAL\\10\\FOLHA\\Folha 10-2026.pdf', SN],
  ['FISCAL\\SIMPLES NACIONAL\\RELATÓRIOS ALTERDATA\\2026\\DEFIS 2025.xlsx', SN],
];
for (const [cam, cli] of certos) igual('certo hoje: ' + cam, resumo(an(cam, cli)), []);

// ---------- o que está errado de verdade: o destino com a pasta do mês ----------
igual('PDF da NF-e solto em RECEBIDOS (na pasta do mês): vai para MM\\RECEBIDOS\\NF-e, sem perder o mês',
  resumo(an('FISCAL\\PESSOA FISICA\\01. DOCUMENTOS FISCAIS\\08\\RECEBIDOS\\12-08-2026 - NF-e 168 - AUTO POSTO DIVISA ALEGRE.pdf', PF)),
  [['ERRADO-PASTA', 'FISCAL\\PESSOA FISICA\\01. DOCUMENTOS FISCAIS\\08\\RECEBIDOS\\NF-e']]);
igual('o DAS solto (antes de 17/12): vai para 01. DAS\\MM',
  resumo(an('FISCAL\\SIMPLES NACIONAL\\01. DAS\\10-2026.pdf', SN)),
  [['ERRADO-PASTA', 'FISCAL\\SIMPLES NACIONAL\\01. DAS\\10']]);
igual('a NFC-e do jeito antigo (NFC-e\\AAAA\\MM): vai para MM\\EMITIDOS\\NFC-e',
  resumo(an('FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\EMITIDOS\\NFC-e\\2026\\10\\05-10-2026 - NFC-e 31 - X.pdf', SN)),
  [['ERRADO-PASTA', 'FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\10\\EMITIDOS\\NFC-e']]);
igual('a NF-e recebida fora do mês E solta em RECEBIDOS: direto para MM\\RECEBIDOS\\NF-e, num passo só',
  resumo(an('FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\RECEBIDOS\\06-10-2026 - NF-e 799 - LUCIMAR.pdf', SN)),
  [['ERRADO-PASTA', 'FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\10\\RECEBIDOS\\NF-e']]);
igual('o XML fora do mês: XML\\<tipo>\\MM',
  resumo(an('FISCAL\\SIMPLES NACIONAL\\12. XML\\NF-e\\10-2026_NF-e_254.xml', SN)),
  [['ERRADO-PASTA', 'FISCAL\\SIMPLES NACIONAL\\12. XML\\NF-e\\10']]);
igual('subpasta inventada dentro do DAS do mês continua erro',
  an('FISCAL\\SIMPLES NACIONAL\\01. DAS\\10\\ANTIGOS\\10-2026.pdf', SN).achados.map(a => a.g), ['ERRADO-PASTA']);
igual('o XML dentro de DOCUMENTOS FISCAIS continua erro',
  an('FISCAL\\SIMPLES NACIONAL\\03. DOCUMENTOS FISCAIS\\11\\RECEBIDOS\\CANCELADAS\\16-11-2026 - CANCELAMENTO DE NFS-E NFS-e 16.xml', SN).achados.map(a => a.g), ['ERRADO-PASTA']);
igual('uma planilha dentro da pasta XML continua erro',
  an('FISCAL\\SIMPLES NACIONAL\\12. XML\\NF-e\\10\\controle.xlsx', SN).achados.map(a => a.g), ['ERRADO-PASTA']);

// ---------- a pasta do cliente sem o código ----------
const cad = { porCod: new Map([[603, { codigo: 603, razao: 'WB SUSHI LTDA' }], [604, { codigo: 604, razao: 'OUTRO CLIENTE QUALQUER LTDA' }]]), porNome: new Map(), pastas: new Map([[603, '603 - WB SUSHI LTDA']]), fonte: 'teste' };
const R = require('./arquivador-regras');
for (const [c, x] of cad.porCod) cad.porNome.set(R.chaveNome(x.razao), [c]);
const pc = A.analisarPastaCliente('WB SUSHI', cad);
igual('a pasta "WB SUSHI": é do 603, juntar na pasta dele', [pc.juntarEm, /juntar na pasta dele/.test(pc.achados[0].problema)], [603, true]);
igual('a pasta "QUALQUER COISA": de ninguém, só o aviso', A.analisarPastaCliente('QUALQUER COISA', cad).juntarEm, undefined);

console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' testes' : 'ok: ' + total + ' testes');
process.exitCode = falhas ? 1 : 0;
