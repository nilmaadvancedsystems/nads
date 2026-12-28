// O Importador LCDPR (16/10/2026: "quero integrar no app o importador lcpr e o entregas, só que preciso que fique tudo no
// visual igual para não destoar do app"): o que era do lcdpr.html do Entregas, puro (sem tela e sem banco). Lê os
// relatórios do SIEG, classifica pelas regras de NCM, guarda as regras no lcdpr/config e monta a planilha .xls. Desde 11/11/2026, mês a mês (os lançamentos guardados, com a conta de pagamento) e puxando do SIEG.
export * from './tipos';
export { EMPRESAS_COM_LCDPR, QUEM_VE_O_MODULO_LCDPR, temLcdpr, veOModuloLcdpr } from './empresas';
export { MODELOS, configPadrao, itemEmBranco } from './padrao';
export {
  HISTORICO_SEM_REGRA, aplicarCategoria, aplicarModelo, aplicarRegraNosPendentes, categoriaDaConta, classificarCte, classificarNota, cpfCnpjFormatado,
  gruposParaRevisar, lancamentoDoDocumento, lancamentosVisiveis, ncmCompleto, ncmDoLancamento, porData, regraNoFiltro, regraQuePega, regraSugerida,
  semEntidades, soDigitos, umaLinha, type DocumentoDoSieg, type GrupoParaRevisar,
} from './classificar';
export { dataBr, dataDaCelula, fretesDoCte, lerRelatorio, linhasDoArquivo, notasDoDetalhamento, numeroDaCelula, numeroDoDocumento, serieNormal, tipoDoRelatorio, valorDigitado, type LeituraDoRelatorio, type TipoDeRelatorio } from './relatorios';
export { ABA_DA_PLANILHA, COLUNAS_DA_PLANILHA, NOME_DA_PLANILHA, linhasDaPlanilha, planilhaDoLcdpr } from './planilha';
export {
  IMPORTACOES_GUARDADAS, alternarMes, aplicarContaCredora, baseDoMes, mesDoId, mesesAte, mesesDoAno, porMes, chaveDoLancamento, comContaDosFornecedores, contasDePagamento, contasDoDocumento, documentoDoMes, juntarNoMes,
  lancamentoGuardado, lembrarContas, marcaDaConta, mesDoDocumento, mesVazio, proximoIdDoMes, rotuloDaConta, situacaoDoMes,
  type ContasDosFornecedores, type ImportacaoDoMes, type MesDoLcdpr, type SituacaoDoMes,
} from './mes';
export {
  aplicarAutomatico, aplicarHistoricoPadrao, contasDaPesquisa, historicosDaPesquisa, imoveisDaPesquisa, lancamentoDoRascunho, mudarNoRascunho, nomeNaPesquisa, pesquisar,
  problemasDoRascunho, rascunhoDoLancamento, rascunhoNovo, type ContaDaEmpresa, type ItemDePesquisa, type RascunhoDoLancamento,
} from './manual';
export {
  FORNECEDOR_MIN_USOS, FORNECEDOR_PARCELA, cadastrosDoDocumento, cadastrosDoMovimento, cadastrosVazios, cnpjDoTexto, cnpjValido, comContaDosAnosAnteriores, fornecedorDosAnosAnteriores, fornecedoresDasLinhas,
  linhasDaPlanilhaDoMovimento, modeloDoHistorico, type CadastrosDoAlterdata, type ContaAprendida, type FornecedorAprendido, type HistoricoAprendido, type LinhaDoFornecedor,
} from './historicos';
export { RESUMO_DO_LCDPR, lerDoSieg, notaDoLancamento, notaParaVer, resumoServeParaOLcdpr, type LeituraDoSieg, type NotaParaVer } from './sieg';
export { NOME_DO_BACKUP, backupDaConfig, configDoBackup, configDoDocumento, documentoDaConfig } from './documento';
export {
  anoDoAlterdata, conferirComOAlterdata, doMesNoAlterdata, fornecedoresDoAlterdata, numeroDaNota,
  type AnoDoAlterdata, type ConferenciaComOAlterdata, type ItemDaConferencia, type LancamentoDoAlterdata, type ResultadoDaConferencia,
} from './alterdata';
export {
  chaveDaNota, chaveValida, comContaDeCostume, contaDeCostume, ehCombustivel, dataDaNota, dataDoPagamento, dividirEmParcelas, lancamentoDaChave, lancamentosDoNumero, marcarPagamento, mesDaNotaDoLancamento, mesParaOndeFoi, partesDaChave, vieramDeOutroMes,
  type NotaMovida, type PagamentoDaNota, type ParcelaPaga,
} from './pagamento';
export { FOLHA_E_GUIAS, anoDoLcdpr, type MesDoAno } from './ano';
export {
  chavesDoTexto, confrontarPapeis, documentosDoTexto, lerPagina, linhaDaConta, linhaDoBoleto, numeroCurto, parcelasDosBoletos, referenciaDoTexto, ultimoDiaDoMes, vencimentoDoFator,
  type ConfrontoDosPapeis, type DocumentoDoPapel, type PaginaLida, type ParcelaDoPapel, type SituacaoDoPapel, type TipoDoPapel,
} from './papel';
export { anotacaoDaResposta, anotacaoDoDocumento, completarPagina, contaDaAnotacao, dataDaAnotacao, impressoDaResposta, type AnotacaoDoPapel, type ImpressoDoPapel } from './anotacao';
export { TIPOS_DA_FOLHA, comInss, folhaParaMarcar, itensDaFolha, juntarFolha, lancamentoDaFolha, vencimentoDaGuia, type ItemDaFolha, type TipoDaFolha } from './folha';
