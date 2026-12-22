// O "Relatório - Títulos por Período" da cobrança do Sicoob (22/12/2026, os "CRED LIQUIDACAO MMAAAA.pdf" que paravam em NÃO IDENTIFICADOS):
// CONTÁBIL\RECEBIMENTO DE CLIENTES\ANO\MÊS, pela conta do cadastro ou pelo cedente. Nomes, contas e valores inventados.
//   node teste-arquivador-recebimentos.js
'use strict';
const R = require('./arquivador-regras');
const M = require('./arquivador-manual');
let total = 0, falhas = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(a), '\n  esperado:', JSON.stringify(b)); } };
const c = (codigo, razao, doc) => ({ codigo, razao, cnpj: doc, doc, documento: doc, regime: 'Simples Nacional', enquadramento: 'Simples Nacional', ativo: true });
const linhas = [c(701, 'MASSAS MODELO ALIMENTOS LTDA', '11222333000181'), c(702, 'MERCADO SACADO EXEMPLO LTDA', '11444777000161')];
const contexto = comConta => {
  const cad = R.montarCadastro(linhas, linhas.map(l => l.codigo + ' - ' + l.razao));
  R.comAnosEMapa(cad, new Map([[2026, linhas.map(l => l.codigo + ' - ' + l.razao)]]), require('./arquivador-migracao').carregar({}));
  cad.contas = comConta ? [{ codigo: 701, banco: 'SICOOB', agencia: { base: '3144', dv: '5' }, conta: { base: '34567', dv: '8' } }] : [];
  return { cadastro: cad, hoje: new Date(2026, 11, 22), contas: {}, confirmados: new Map() };
};
const TITULOS = 'Sacado Nosso Número Seu Número Dt. Previsão Crédito Vencimento Dt. Pgto\nLimite\nValor (R$) Vlr. Mora Vlr. Desc. Vlr. Acresc. Outros\nDt. Liquid. Vlr. Cobrado\nMERCADO SACADO EXEMPLO LTDA 1234-5 9001/1/1 03/11/2026 02/10/2026 1.111,17 0,00 0,00 0,00 03/11/2026 1.111,17\n';
const TEXTO = 'Tipo Consulta: Data Inicial: Data Final:\nLiquidação e baixa 01/11/2026 30/11/2026\nRelatório - Títulos por Período\nCedente: 700001 - MASSAS MODELO ALIMENTOS LTDA\nConta Corrente: 345678\nCod. Contrato: 500001\n58-LIQUIDAÇÃO - VIA COMPENSAÇÃO\n' + TITULOS + 'Gerado em: 03/12/2026 15:11:51';
// os mesmos campos com os rótulos depois (a ordem do texto do PDF varia)
const TROCADO = 'Relatório - Títulos por Período\n' + TITULOS + 'Cod. Contrato: 500001\nConta Corrente: 345678\nCedente: 700001 - MASSAS MODELO ALIMENTOS LTDA\nData Inicial: 01/11/2026\nData Final: 30/11/2026\nGerado em: 03/12/2026 15:11:51';
const entrada = (texto, nome, rel) => ({ nome, rel: rel || '20261217-NOVO\\Financeiro.rar\\' + nome, texto: [texto], tamanho: 1000 });
const dest = d => [d.acao, d.cliente, (d.caminho || []).join('\\'), d.nomeFinal];
const CERTO = ['ARQUIVAR', 701, 'CONTÁBIL\\RECEBIMENTO DE CLIENTES\\2026\\11', 'SICOOB 11-2026.pdf'];

igual('pela conta do cadastro, sem o traço', dest(R.decidir(entrada(TEXTO, 'CRED LIQUIDACAO 112026.pdf'), contexto(true))), CERTO);
igual('... e a conta é a evidência', R.decidir(entrada(TEXTO, 'a.pdf'), contexto(true)).evidencias.some(e => /a conta do cadastro/.test(e)), true);
igual('sem a conta no cadastro: pelo cedente, não pelo sacado', dest(R.decidir(entrada(TEXTO, 'relatorio.pdf'), contexto(false))), CERTO);
igual('os campos em outra ordem', dest(R.decidir(entrada(TROCADO, 'relatorio.pdf'), contexto(true))), CERTO);
igual('o mês é o do período, não o do vencimento nem o de "Gerado em"', R.decidir(entrada(TEXTO, 'x.pdf'), contexto(true)).competencia, { mes: 11, ano: 2026 });
igual('sem o período no texto: o mês do nome do arquivo', dest(R.decidir(entrada(TEXTO.replace('Liquidação e baixa 01/11/2026 30/11/2026\n', ''), 'CRED LIQUIDACAO 112026.pdf'), contexto(true))), CERTO);
igual('cedente que não é cliente: não arquiva no sacado', R.decidir(entrada(TEXTO.replace('MASSAS MODELO ALIMENTOS LTDA', 'EMPRESA DE FORA QUALQUER LTDA'), 'relatorio.pdf'), contexto(false)).acao, 'NAO_IDENTIFICADO');
igual('outro relatório com "títulos por período", sem o cedente: não é este', R.bancoDoTexto('Relatório - Títulos por Período\nNosso Número\nCod. Contrato: 1', true), null);

// o "Arquivar em…"
const tipo = M.tiposDoFormulario().find(t => t.id === 'RECEBIMENTO_CLIENTES');
igual('o tipo está no formulário e pede o mês', tipo && tipo.precisa, 'mes');
const manual = (texto, nome) => { const d = M.decidirManual(entrada(texto, nome), contexto(true), { codigo: 701, tipoDoc: 'RECEBIMENTO_CLIENTES', competencia: '2026-11', por: 'Teste' }); return [d.acao, d.destinoRelativo, d.nomeFinal]; };
igual('escolhido à mão', manual(TEXTO, 'CRED LIQUIDACAO 112026.pdf'), ['ARQUIVAR', '701 - MASSAS MODELO ALIMENTOS LTDA\\' + CERTO[2], CERTO[3]]);
igual('... sem o banco no texto: o nome original', manual('papel sem nada conhecido', 'Titulos.pdf'), ['ARQUIVAR', '701 - MASSAS MODELO ALIMENTOS LTDA\\' + CERTO[2], 'Titulos.pdf']);

console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
process.exit(falhas ? 1 : 0);
