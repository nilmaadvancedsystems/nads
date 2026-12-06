'use strict';
// Os dados dos testes da conferência da rescisão: o caso de 03/12/2026 na 363 (os números de lá; o nome é inventado)
const N = 'FULANO DE TAL';
const trct = [
  [], [null, null, null, null, 'TERMO DE RESCISÃO DO CONTRATO DE TRABALHO'],
  [null, '10  PIS/PASEP ', null, null, null, '11  Nome '], [null, '00000000000', null, null, null, N],
  [null, '23  Remuneração Mês Ant. ', null, null, null, '24  Data de Admissão ', null, null, '25  Data do Aviso Prévio ', null, null, '26  Data de Afastamento ', null, null, '27  Cód.Afastamento '],
  [null, null, 1621, null, null, 45992, null, null, 46195, null, null, 46195, null, null, null, 'SJ1'],
  [null, null, null, null, null, null, 'DISCRIMINAÇÃO DAS VERBAS RESCISÓRIAS'], [null, 'VERBAS RESCISÓRIAS'],
  [null, 'Rubrica', null, null, null, 'Valor', 'Rubrica', null, null, null, null, 'Valor', 'Rubrica', null, null, null, 'Valor'],
  [null, '50 Saldo de 20 /dias Salário', null, null, null, '1.080,66', '51 Comissões', null, null, null, null, '0,00', '52 Gratificação', null, null, null, '0,00'],
  [null, '62 Salário-Família', null, null, null, '49,53', '63 13º Salário Proporcional', null, null, null, null, '810,50', '65 Férias Proporc              ', null, null, null, '945,58'],
  [null, '66.1 Férias Venc. Per. Aquis.', null, null, null, '0,00', '67.1 Férias Vencidas', null, null, null, null, '0,00', '68 Terço Constituc. de', null, null, null, '315,19'],
  [null, null, null, null, null, null, '99 Ajuste do Saldo Devedor', null, null, null, null, '0,00', 'TOTAL BRUTO', null, null, 3201.46],
  [null, 'DEDUÇÕES'], [null, 'Desconto', null, null, null, 'Valor'],
  [null, '105.1 Empréstimo em', null, null, null, '483,29', '106 Vale-Transporte', null, null, null, null, '0,00', '107 Reembolso do', null, null, null, '0,00'],
  [null, '111 Contribuição Sindical', null, null, null, '0,00', '112.1 Previdência Social', null, null, null, null, '81,04', '112.2 Prev Social - 13º', null, null, null, '60,78'],
  [null, '115.1 Desconto de Vales', null, null, null, '2.170,00'],
  [null, null, null, null, null, null, null, null, null, null, null, null, 'TOTAL DEDUÇÕES', null, null, 2795.11],
  [null, null, null, null, null, null, null, null, null, null, null, null, 'VALOR LÍQUIDO', null, null, null, 406.3499999999999],
  [null, null, null, 'TERMO DE QUITAÇÃO DE RESCISÃO DO CONTRATO DE TRABALHO'], [null, '10  PIS/PASEP ', null, null, '11  Nome '], [null, '0', null, null, N],
];
const cab = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo', 'Observação'];
const L = (dt, cp, desc, v, h) => ['Falso', 'Conciliação manual', dt, '', cp, desc, v, '', h + ' <06/2026> ' + N, 0];
const r21303 = [cab,
  L(46195, '31506', 'Rescisões', -2170, 'Pelo valor de desconto de Vales Avulsos à pagar ?'),
  L(46195, '31506', 'Rescisões', -108.07, 'Por faltas no período a deduzir na rescisão.'),
  L(46195, '21401', 'INSS á recolher', -81.04, 'Pelo valor de INSS a recolher descontado em rescisão'),
  L(46195, '21401', 'INSS á recolher', -60.78, 'Pelo valor de INSS a recolher descontado em rescisão'),
  L(46195, '31506', 'Rescisões', 315.19, 'Pelo valor de 1/3 de férias a pagar em rescisão'),
  L(46195, '31506', 'Rescisões', 810.5, 'Pelo valor de décimo terceiro salário a pagar em rescisão.'),
  L(46195, '31506', 'Rescisões', 945.58, 'Pelo valor de férias proporcionais a pagar em rescisão'),
  L(46195, '31506', 'Rescisões', 1188.73, 'Pelo valor de saldo de salário a pagar em rescisão.'),
  L(46203, '21307', 'Crédito Consignado - Intermédio CEF/FGTS', -483.29, 'Pelo valor do Empréstimo Crédito Trabalhador'),
  L(46204, '10101', 'Caixa', -840.11, 'Pagamento de Rescisão'),
];
const M = (dt, cp, desc, v, h, mes) => ['Falso', 'Conciliação manual', dt, '', cp, desc, v, '', h + ' <' + mes + '> ' + N, 0];
const r21301 = [cab,
  M(46173, '31501', 'Folha de Pagamento', 1621, 'Pelo valor de salários e ordenados a pagar ?', '05/2026'),
  M(46179, '10101', 'Caixa', -1083.68, 'Pagamento de salários e ordenados ref.', '05/2026'),
  M(46195, '21401', 'INSS á recolher', 49.53, 'Pelo valor de salário família a pagar', '06/2026'),
  M(46209, '10101', 'Caixa', -49.53, 'Pagamento de salários e ordenados ref.', '06/2026'),
];

module.exports = { N, trct, cab, L, r21303, r21301 };
