// @nads/core/lancatudo — o extrato do banco em lançamentos contábeis prontos para o Alterdata (17/11/2026: "um Mister
// dentro do nads"). Lê o que o Extrator já guardou; a contrapartida vem da pessoa, das regras da empresa, do que o nads
// aprendeu ou da sugestão pelo razão. TypeScript puro.
export type {
  SentidoDaRegra, TipoDaRegra, RegraDoLancatudo, ContaLembrada, ConfigDoLancatudo, DecisaoDaLinha, ExportacaoFeita, MesDoLancatudo,
  OrigemDaConta, SituacaoDaLinha, LinhaDoRegistro, TotaisDoRegistro, TipoDaPartida, PartidaDaLinha, NotaAssociada,
} from './tipos';
export { TIPOS_DE_PARTIDA, sinalDaPartida, valorDoPrincipal, problemaDasPartidas } from './regras/partidas';
export { historicoLimpo, documentoNoHistorico, chaveDoFavorecido, chaveLembrada, expressaoCasa, regraCasa, regraDaLinha, contarLinhasDasRegras, expressaoLimpa, historicoPelaRegra, regraSugerida } from './regras/motor';
export { dadosDoBanco, mesesComExtrato, chavesDasLinhas, problemaDaConta, montarRegistro, totaisDoRegistro, percentualConciliado, faixaDoExtratoNoMes, type FaixaDoExtrato, type DadosDoBanco, type EntradaDoRegistro } from './regras/registro';
export {
  configVazia, mesVazio, problemaDaRegra, criarRegra, editarRegra, excluirRegras, escolherConta, removerConta, voltarAoAutomatico, editarHistorico,
  ignorarLinha, esquecerLembrada, registrarExportacao, linhasJaExportadas, separarJaExportadas, type SistemaDaExportacao, gravarLinha, definirContaDoBanco, contaDoBancoNaConfig,
  comprovantesDoMes, adicionarComprovantes, removerComprovante, ligarComprovante, recusarComprovante, notaDaLinha, associarNota, linhasDasNotas, type DadosDaRegra, type RascunhoDaLinha,
  mesmaNota, parcelasPagas, type ParcelaPaga, type ParcelasPagas,
} from './regras/mudancas';
export { linhasParaExportar, lancamentoDaLinha, lancamentosDaLinha, lancamentosParaImportar, planilhaDaConferencia, linhasDaConferencia, quantidadeNaConferencia, ROTULO_DA_SITUACAO_NA_CONFERENCIA, planilhaDasBaixas, quantasBaixas, nomeDoArquivoDoLancatudo, TIPO_XLSX } from './regras/exportacao';
export { linhasDoPlano, linhasVisiveisDoPlano, gruposFechadosNoInicio, type LinhaDoPlano } from './regras/plano';
export { razaoDaContaDoServidor, comRazaoDoServidor } from './regras/razaoDoServidor';
export { textoEmLinhas, lerComprovante, pareceExtrato, repartirComprovantes, identificadorDoComprovante, casarComprovantes, comprovantesDeOutraConta, comprovantesDaLinha, idsCasados, faltaNoLote, historicoDeLote, textoParaAsRegras, textoParaAprender, type ComprovanteDoLancatudo, type ComprovantesCasados, type LinhaParaCasar, type ComprovanteLido, type TipoDeComprovante } from './regras/comprovantes';
export { configDoDocumento, mesDoDocumento, documentoDaConfig, documentoDoMes, idDaChave } from './regras/documento';
export { comprovantesRepetidos, mesmoPagamento } from './regras/repetidos';
// a conferência das regras na tela das Regras (17/12/2026): só avisa, não muda nada
export { conferirRegras, contagemDosAvisos, TIPOS_DO_AVISO_DA_REGRA, type AvisoDaRegra, type TipoDoAvisoDaRegra, type DadosDaConferencia } from './regras/conferenciaDasRegras';
