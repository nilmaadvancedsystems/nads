// @nads/core/lancatudo — o extrato do banco em lançamentos contábeis prontos para o Alterdata (17/11/2026: "um Mister
// dentro do nads"). Lê o que o Extrator já guardou; a contrapartida vem da pessoa, das regras da empresa, do que o nads
// aprendeu ou da sugestão pelo razão. TypeScript puro.
export type {
  SentidoDaRegra, TipoDaRegra, RegraDoLancatudo, ContaLembrada, ConfigDoLancatudo, DecisaoDaLinha, ExportacaoFeita, MesDoLancatudo,
  OrigemDaConta, SituacaoDaLinha, LinhaDoRegistro, TotaisDoRegistro, TipoDaPartida, PartidaDaLinha, NotaAssociada, SaldoCertoDoMes,
  TipoDaLimpeza, LimpezaDasRegras, ResumoDaLimpeza, Lugar, LevadoDoMes,
} from './tipos';
export { TIPOS_DE_PARTIDA, sinalDaPartida, valorDoPrincipal, problemaDasPartidas } from './regras/partidas';
export { historicoLimpo, documentoNoHistorico, chaveDoFavorecido, chaveLembrada, expressaoCasa, regraCasa, regraDaLinha, contarLinhasDasRegras, expressaoLimpa, historicoPelaRegra, regraSugerida } from './regras/motor';
export { dadosDoBanco, mesesComExtrato, chavesDasLinhas, problemaDaConta, montarRegistro, totaisDoRegistro, percentualConciliado, faixaDoExtratoNoMes, type FaixaDoExtrato, type DadosDoBanco, type EntradaDoRegistro } from './regras/registro';
export {
  configVazia, mesVazio, problemaDaRegra, criarRegra, editarRegra, excluirRegras, escolherConta, removerConta, voltarAoAutomatico, editarHistorico,
  ignorarLinha, esquecerLembrada, dispensarOferta, voltarAOferecer, registrarExportacao, linhasJaExportadas, separarJaExportadas, type SistemaDaExportacao, gravarLinha, definirContaDoBanco, contaDoBancoNaConfig,
  comprovantesDoMes, adicionarComprovantes, mesmoComprovante, removerComprovante, ligarComprovante, recusarComprovante, notaDaLinha, associarNota, linhasDasNotas, type DadosDaRegra, type RascunhoDaLinha,
  mesmaNota, chaveDaNota, type NotaComparavel, parcelasPagas, type ParcelaPaga, type ParcelasPagas,
} from './regras/mudancas';
export { linhasParaExportar, lancamentoDaLinha, lancamentosDaLinha, lancamentosParaImportar, planilhaDaConferencia, linhasDaConferencia, quantidadeNaConferencia, ROTULO_DA_SITUACAO_NA_CONFERENCIA, planilhaDasBaixas, quantasBaixas, nomeDoArquivoDoLancatudo, TIPO_XLSX } from './regras/exportacao';
export { linhasDoPlano, linhasVisiveisDoPlano, gruposFechadosNoInicio, type LinhaDoPlano } from './regras/plano';
export { razaoDaContaDoServidor, comRazaoDoServidor } from './regras/razaoDoServidor';
export { textoEmLinhas, lerComprovante, pareceExtrato, repartirComprovantes, identificadorDoComprovante, casarComprovantes, podeCasarCom, comprovantesDeOutraConta, comprovantesDaLinha, idsCasados, faltaNoLote, historicoDeLote, textoParaAsRegras, textoParaAprender, type ComprovanteDoLancatudo, type ComprovantesCasados, type LinhaParaCasar, type ComprovanteLido, type TipoDeComprovante } from './regras/comprovantes';
export { configDoDocumento, mesDoDocumento, documentoDaConfig, documentoDoMes, idDaChave, limpezasDoDocumento, documentoDasLimpezas } from './regras/documento';
export { comprovantesRepetidos, mesmoPagamento } from './regras/repetidos';
// a conta aprendida que se repetiu vira a oferta de uma regra (18/12/2026): só oferece, quem cria é a pessoa
export { VEZES_PARA_VIRAR_REGRA, ofertasDeRegra, regraDaLembrada, type OfertaDeRegra, type LinhaDaOferta } from './regras/ofertaDeRegra';
// a conferência das regras na tela das Regras (17/12/2026): só avisa, não muda nada
export { conferirRegras, contagemDosAvisos, vencedorasDoMes, TIPOS_DO_AVISO_DA_REGRA, type AvisoDaRegra, type TipoDoAvisoDaRegra, type DadosDaConferencia } from './regras/conferenciaDasRegras';
// limpar as regras pela conferência (18/12/2026): só pelo clique, com confirmação e o Desfazer (até 30 dias, a última primeiro)
export {
  DIAS_PARA_DESFAZER, LIMITE_DE_BYTES, repetidasSeguras, semLinhaNoMes, apagarComLimpeza, juntarRegras, desfazerLimpeza, mesmaRegra, podarLimpezas,
  bytesDoDocumento, limpezasParaGravar, loteParaDesfazer, resumoDoLote, type DadosDaLimpeza,
} from './regras/limpezaDasRegras';
// o saldo ligado entre os meses (18/12/2026): só avisa, na página Extrato bancário
export { saldoEntreMeses, saldoCertoDoMes, saldoEntreMesesAberto, marcarSaldoCerto, type SaldoEntreMeses } from './regras/saldoEntreMeses';
// o comprovante de outro mês ou banco (18/12/2026): onde casaria, o levar e o devolver (só pelo clique, com confirmação)
export {
  FOLGA_DO_MES_EM_DIAS, dentroDaFolga, mesesParaProcurar, outrosLugares, levarComprovantes, devolverComprovantes, jaLevado, arquivoLevado,
  type ExtratoDeUmLugar, type OutroLugar, type LinhaDeOutroLugar, type ComprovantesLevados,
} from './regras/outroLugar';
// o resumo do fechamento do mês (18/12/2026): o que falta em cada empresa, na lista de empresas; "mês fechado" é calculado
export {
  resumoDoBancoNoMes, resumosIguais, comprovantesSemLinha, fechamentoDaEmpresa, textoDasFaltas,
  type ResumoDoFechamento, type EntradaDoResumo, type FaltaNoFechamento, type SecaoDaFalta, type SituacaoDoFechamento, type BancoDoCadastroNoFechamento, type FechamentoDaEmpresa,
} from './regras/fechamento';
