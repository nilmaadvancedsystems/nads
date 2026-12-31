// Testes da pasta de trabalho do escritório (arquivador-pasta-de-trabalho.js).
// Rode:  node teste-arquivador-pasta-de-trabalho.js     (cadastro de mentira; não lê o Drive nem o banco)
'use strict';
const R = require('./arquivador-regras');
const P = require('./arquivador-pasta-de-trabalho');
const AUD = require('./arquivador-auditoria');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
const cad = R.montarCadastro([
  { codigo: 700, razao: 'MERCADO EXEMPLO CENTRAL LTDA', doc: '36.462.778/0001-60', regime: 'Simples' },
  { codigo: 701, razao: 'PAPELARIA MODELO NORTE LTDA', doc: '45.997.418/0001-53', regime: 'Presumido' },
], ['700 - MERCADO EXEMPLO CENTRAL LTDA', '701 - PAPELARIA MODELO NORTE LTDA']);
const anos = new Map(); for (let a = 2015; a <= 2025; a++) anos.set(a, ['700 - MERCADO EXEMPLO CENTRAL LTDA', '701 - PAPELARIA MODELO NORTE LTDA']);
R.comAnosEMapa(cad, anos, null);
const ctx = { cadastro: cad, hoje: new Date(2026, 11, 31) };
const M = 'MERCADO EXEMPLO CENTRAL LTDA\\';
const ir = (rel, extra, d) => {
  const r = P.decidir(Object.assign({ nome: rel.split('\\').pop(), rel: '20261220-NOVO\\' + rel }, extra), ctx, Object.assign({ acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', cliente: null, evidencias: [] }, d));
  return r && r.anoRaiz + '|' + r.caminho.join('\\') + '|' + r.nomeFinal;
};
const S = 'FISCAL\\SIMPLES NACIONAL\\', C = 'CONTÁBIL\\';
function chave(cnpj, aamm, modelo) {
  const b = '31' + aamm + cnpj + modelo + '001' + '000000123' + '1' + '12345678';
  let s = 0, p = 2; for (let i = 42; i >= 0; i--) { s += +b[i] * p; p = p === 9 ? 2 : p + 1; }
  const dv = 11 - (s % 11); return b + (dv > 9 ? 0 : dv);
}
const MINHA = chave('36462778000160', '2405', '55'), CUPOM = chave('36462778000160', '2405', '65'), DE_FORA = chave('11222333000181', '2404', '55');

// a conferência fiscal
igual('o CFOP do mês', ir(M + '2024\\05-2024\\Saídas\\CFOP 5405.xls'), '2024|' + S + 'PAPÉIS DE TRABALHO\\2024\\05|CFOP 5405.xls');
igual('a mesma lista da NFC-e diz o modelo no nome', ir(M + '2024\\05-2024\\Saídas\\NFCe\\CFOP 5405.xls'), '2024|' + S + 'PAPÉIS DE TRABALHO\\2024\\05|CFOP 5405 - NFC-e.xls');
igual('as correções em Word, na pasta "2025\\03"', ir(M + '2025\\03\\CORREÇÕES REF. 03-2025.docx', {}, { motivo: 'FORMATO_SEM_REGRA' }), '2025|' + S + 'PAPÉIS DE TRABALHO\\2025\\03|CORREÇÕES REF. 03-2025.docx');
igual('a consultoria com o ano na pasta e o mês no nome', ir(M + 'DOCUMENTOS\\Arquivos Fiscais - Consultoria\\2019\\e-Recuperador_07-2019.pdf', {}, { motivo: 'COMPETENCIA_AUSENTE' }), '2019|' + S + 'PAPÉIS DE TRABALHO\\2019\\07|e-Recuperador_07-2019.pdf');
igual('o mês escrito por extenso', ir(M + '2019\\NOTAS SOLICITADAS\\2018\\Agosto\\123.pdf'), '2018|' + S + 'PAPÉIS DE TRABALHO\\2018\\08|123.pdf');
igual('a consultoria sem ano nenhum fica', ir(M + 'DOCUMENTOS\\Consultoria\\Relatorio - Total.pdf'), null);
igual('o ano antes de 2015 fica', ir(M + '2019\\NOTAS SOLICITADAS\\2014\\Agosto\\123.pdf'), null);
igual('o inventário segue no CONTÁBIL', ir(M + '2024\\12-2024\\INVENTARIO.xls'), '2024|' + C + 'PAPÉIS DE TRABALHO\\2024|INVENTARIO.xls');
igual('o regime é o do cadastro', ir('PAPELARIA MODELO NORTE LTDA\\2024\\05-2024\\Saídas\\CFOP 5102.xls'), '2024|FISCAL\\LUCRO PRESUMIDO\\PAPÉIS DE TRABALHO\\2024\\05|CFOP 5102.xls');

igual('o mês só no nome', ir(M + 'DOCUMENTOS\\Conferecia 2021 e 2022\\08-2021.xlsx'), '2021|' + S + 'PAPÉIS DE TRABALHO\\2021\\08|08-2021.xlsx');
igual('"CONSULTORIA" no nome da empresa não é a pasta da consultoria', ir(M + '2024\\05-2024\\OUTRA CONSULTORIA\\CERTIDAO.pdf'), null);

// as notas
igual('NF-e emitida pela chave (o mês é o da chave)', ir(M + '2024\\06-2024\\Saídas\\NFE\\PDF\\' + MINHA + '.pdf'), '2024|' + S + '03. DOCUMENTOS FISCAIS\\05\\EMITIDOS|' + MINHA + '.pdf');
igual('NF-e recebida pela chave', ir(M + '2024\\05-2024\\Entradas\\NFE\\PDF\\' + DE_FORA + '.pdf'), '2024|' + S + '03. DOCUMENTOS FISCAIS\\04\\RECEBIDOS\\NF-e|' + DE_FORA + '.pdf');
igual('a devolução guardada em Entradas é emitida pelo cliente', ir(M + '2024\\05-2024\\Entradas\\NFE\\PDF\\DEVOLUÇÃO\\0 - 12.pdf', { texto: ['CHAVE DE ACESSO ' + MINHA.replace(/(\d{4})/g, '$1 ')] }), '2024|' + S + '03. DOCUMENTOS FISCAIS\\05\\EMITIDOS|0 - 12.pdf');
igual('NFC-e emitida pela chave', ir(M + '2024\\05-2024\\Saídas\\NFCe\\PDF\\' + CUPOM + '-1.pdf'), '2024|' + S + '03. DOCUMENTOS FISCAIS\\05\\EMITIDOS\\NFC-e|' + CUPOM + '-1.pdf');
igual('a chave de outro na pasta de Saídas fica', ir(M + '2024\\05-2024\\Saídas\\' + DE_FORA + '.pdf'), null);
igual('a chave com o dígito errado não vale', P.chaveDe(MINHA.slice(0, 43) + ((+MINHA[43] + 1) % 10) + '.pdf', ''), null);
igual('duas chaves no texto: não escolhe', P.chaveDe('x.pdf', MINHA + ' e ' + DE_FORA), null);
igual('a devolução sem a chave fica', ir(M + '2024\\05-2024\\Entradas\\NFE\\PDF\\DEVOLUÇÃO\\12.pdf'), null);
igual('a carta de correção de Saídas', ir(M + '2024\\05-2024\\Saídas\\NFE\\PDF\\1.465 - CCE.pdf'), '2024|' + S + '03. DOCUMENTOS FISCAIS\\05\\EMITIDOS\\CANCELADAS|1.465 - CCE.pdf');
igual('o e-mail que pede a carta de correção é papel de trabalho', ir(M + '2023\\10-2023\\Entradas\\NFe\\Gmail - SOLICITAÇÃO DE CARTA DE CORREÇÃO REF. NFE 8.pdf'), '2023|' + S + 'PAPÉIS DE TRABALHO\\2023\\10|Gmail - SOLICITAÇÃO DE CARTA DE CORREÇÃO REF. NFE 8.pdf');
igual('a nota de serviço tomada', ir(M + '2024\\10-2024\\Entradas\\NFSE\\4915.pdf', {}, { motivo: 'EMITENTE_INDETERMINADO' }), '2024|' + S + '03. DOCUMENTOS FISCAIS\\10\\RECEBIDOS\\NFS-e TOMADAS|4915.pdf');
igual('a nota de telefone', ir(M + '2025\\04\\Entradas\\NFST\\641.pdf', {}, { motivo: 'CONTEUDO_SEM_TEXTO' }), '2025|' + C + 'PAGAMENTOS DE FORNECEDORES\\2025\\04\\COMUNICAÇÃO|641.pdf');

igual('a nota cancelada', ir(M + '2024\\05-2024\\Saídas\\NFE\\NFE 349 - CANCELADA.pdf'), '2024|' + S + '03. DOCUMENTOS FISCAIS\\05\\EMITIDOS\\CANCELADAS|NFE 349 - CANCELADA.pdf');
igual('o ofício na gaveta das notas não é nota', ir(M + '2024\\05-2024\\Saídas\\NFSE\\OF 2866 REF. NFSE 4.pdf'), null);
igual('o parcelamento, o ano pela data da pasta', ir(M + 'PARCELAMENTO\\SIMPLES NACIONAL 26.01.2026\\Recibo de Desistência.pdf', {}, { motivo: 'ANO_INDETERMINADO' }), '2026|' + S + '06. PARCELAMENTOS|Recibo de Desistência.pdf');

// as contas, as guias e os empréstimos
igual('a conta de água', ir(M + '2024\\01-2024\\Financeiro\\COPASA.pdf'), '2024|' + C + 'PAGAMENTOS DE FORNECEDORES\\2024\\01\\COPASA|COPASA.pdf');
igual('o DAE vai para o mês da referência', ir(M + 'DAE SEM PAGAMENTO - MERCADO\\DAE ICMS-ST REF. 08-2023 - 1.pdf', {}, { motivo: 'VENCIMENTO_AUSENTE' }), '2023|' + S + '02. DAE\\08|DAE ICMS-ST REF. 08-2023 - 1.pdf');
igual('a GNRE, o mês pela pasta', ir(M + '2024\\09-2024\\Impostos\\COMPROVANTE GNRE REF. NFE 2995.pdf'), '2024|' + S + '02. DAE\\09|COMPROVANTE GNRE REF. NFE 2995.pdf');
igual('a parcela do Pronampe ganha o mês', ir(M + '2024\\04-2024\\Financeiro\\PARCELA PRONAMPE.pdf', {}, { motivo: 'VOCABULARIO_AUSENTE' }), '2024|' + C + 'OPERAÇÕES DE CRÉDITO\\2024\\EMPRÉSTIMO|04-2024 - PARCELA PRONAMPE.pdf');
igual('as contas pagas do mês já dizem o mês', ir(M + '2022\\09-2022\\contas pagas setembro22.pdf', {}, { motivo: 'CONFIANCA_ABAIXO_DO_LIMIAR' }), '2022|' + C + 'OUTROS DOCUMENTOS\\2022|contas pagas setembro22.pdf');

// o que continua como está
igual('o extrato fica', ir(M + '2024\\Extratos Bancários\\BANCO SICOOB 05.2024.xls', {}, { motivo: 'BANCO_AUSENTE' }), null);
igual('o comprovante solto do banco fica', ir(M + '2024\\05-2024\\Financeiro\\Comprovante_24-05-2024.pdf', {}, { motivo: 'BANCO_NAO_CADASTRADO_NO_CLIENTE' }), null);
igual('a decisão do dono de ficar vale', ir(M + '2024\\05-2024\\Saídas\\CFOP 5405.xls', {}, { ficaNi: true }), null);
igual('o cliente em dúvida fica', ir(M + '2024\\05-2024\\Saídas\\CFOP 5405.xls', {}, { motivo: 'CLIENTE_AMBIGUO' }), null);
igual('a pasta de quem não é cliente fica', ir('FULANO DE TAL LTDA\\2024\\05-2024\\Saídas\\CFOP 5405.xls'), null);
igual('o CNPJ só de outro cliente no papel: fica', ir(M + '2024\\05-2024\\Financeiro\\COPASA.pdf', { texto: ['CNPJ 45.997.418/0001-53'] }), null);
igual('o conteúdo já disse outro cliente: fica', ir(M + '2024\\05-2024\\Financeiro\\COPASA.pdf', {}, { cliente: 701 }), null);
igual('a imagem não entra', ir(M + '2024\\05-2024\\Saídas\\CFOP 5405.jpg'), null);

// o XML da nota de serviço da prefeitura (<tcListaNFse>)
const nfse = (num, dia, prest) => '<Nfse><DataEmissao>' + dia + 'T00:00:00.000-03:00</DataEmissao><IdentificacaoNfse><Numero>' + num + '</Numero></IdentificacaoNfse><DadosPrestador><IdentificacaoPrestador><CpfCnpj>' + prest + '</CpfCnpj></IdentificacaoPrestador></DadosPrestador><DadosTomador><IdentificacaoTomador><CpfCnpj>11222333000181</CpfCnpj></IdentificacaoTomador></DadosTomador></Nfse>';
const lista = (...xs) => '<?xml version="1.0" encoding="UTF-8"?><tcListaNFse xmlns="http://www.el.com.br/nfse/xsd/el-nfse.xsd">' + xs.join('') + '</tcListaNFse>';
const xml = t => { const r = R.decidir({ nome: '61.xml', rel: M + '2020\\07\\61.xml', xml: t }, ctx); return r.acao === 'ARQUIVAR' ? r.anoRaiz + '|' + r.caminho.join('\\') + '|' + r.nomeFinal : r.motivo; };
igual('uma nota de serviço', xml(lista(nfse(61, '2020-07-29', '36462778000160'))), '2020|' + S + '12. XML\\NFS-e\\07|07-2020_NFS-e_61.xml');
igual('o mês inteiro num arquivo', xml(lista(nfse(61, '2020-07-29', '36462778000160'), nfse(64, '2020-07-30', '36462778000160'))), '2020|' + S + '12. XML\\NFS-e\\07|07-2020_NFS-e_61 A 64.xml');
igual('dois meses no mesmo arquivo: fica', xml(lista(nfse(61, '2020-07-29', '36462778000160'), nfse(64, '2020-08-30', '36462778000160'))), 'TIPO_XML_NAO_TRATADO');
igual('dois prestadores no mesmo arquivo: fica', xml(lista(nfse(61, '2020-07-29', '36462778000160'), nfse(64, '2020-07-30', '45997418000153'))), 'TIPO_XML_NAO_TRATADO');

// a auditoria aceita a pasta nova
if (AUD.analisarLocal) {
  const a = AUD.analisarLocal(['FISCAL', 'SIMPLES NACIONAL', 'PAPÉIS DE TRABALHO', '2024', '05'], 'CFOP 5405.xls', cad.porCod.get(700));
  igual('a auditoria não acusa PAPÉIS DE TRABALHO no FISCAL', { tipo: a.tipo, achados: a.achados.map(x => x.problema) }, { tipo: 'PAPEL DE TRABALHO', achados: [] });
}

console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : 'ok: ' + total + ' testes');
process.exit(falhas ? 1 : 0);
