// @nads/core/extrator — Model do Extrator (extrato bancário × lançamentos contábeis).
// Lê os extratos (PDF, OFX) e o razão da conta do banco (Excel, CSV, PDF), guarda só os
// lançamentos e confere: faltando, diferentes, a mais e duplicados. TypeScript puro.
export type {
  Lado, Lancamento, LancamentoDoArquivo, ModoImportacao, ArquivoImportado, RegistroAuditoria, EmpresaExtrator, BancoAdicionado, PedidoRegistrado,
  ArquivoLido, Situacao, TipoDiferenca, LinhaConferencia, Conferencia, ConferenciaPeloSaldo,
} from './tipos';
export { centavos, temSinal, lerData, numeroDoDia, dataBR, competencia, valorBR, reaisBR, palavras, parecido } from './regras/texto';
export { aplicarReleituras, type ReleituraDaEmpresa } from './regras/releituraGeral';
export { montarLinhas, anoDoTexto, lancamentosDoPdf, paginasPorMes, ehFaturaDeCartao, ehItauMensal, type ItemDeTexto } from './regras/extrato';
export { extratoPorMes, pdfComAsPaginas, nomeDoExtratoDoMes, type ExtratoDoMes } from './arquivos/porMes';
export { lancamentosDaPlanilha, type Celula } from './regras/planilha';
export { ehOfx, identificacaoDoOfx, lancamentosDoOfx } from './regras/ofx';
export { conferir, totais, rotuloSituacao, csvConferencia, PARECIDO_MESMO_DIA, PARECIDO_OUTRO_DIA, PARECIDO_DUPLICADO } from './regras/conferencia';
export {
  empresaNova, normalizarEmpresa, lancamentosDe, periodo, rotuloPeriodo, competencias, jaTemNoPeriodo, soNovos,
  importar, excluirArquivo, excluirMesesDoArquivo, bytesNoBanco, linhasAuditoria, extratosParaReler, extratosParaRelerPeloDrive, leituraCobreOArquivo, pareceDeOutraConta, releituraPerderiaMes, releituraPioraOSaldo, tirarSobreposicaoDosExtratos, relerExtrato, semOConsolidadoNoMes, extratoSemAplicacoesNoMes, osCompletos, VERSAO_DO_LEITOR, type ResultadoImportacao,
} from './regras/importacao';
export { EXTENSOES_EXTRATO, EXTENSOES_SISTEMA, EXTENSOES_IMAGEM, MAIOR_ARQUIVO_PARA_IMPORTAR, abasDaPlanilha, lerArquivo, problemaDoArquivoParaImportar } from './arquivos/leitura';
export { definirWorkerDoPdf, definirOcr, ehPdf, itensDoPdf, type Ocr } from './arquivos/pdf';
export type { RepoExtrator } from './repo';
export { arquivoDeTeste } from './regras/teste';
export { bancoDoArquivo, copiasNaLinhaGenerica, tirarCopiasDaLinhaGenerica, bancosNaCompetencia, bancosDaEmpresaNa, arquivosDoBanco, soAPontaDoMes, indiceDosArquivos, adicionarBanco } from './regras/bancos';
export {
  bancoOkNoPeriodo, situacaoDoBancoNoPeriodo, conferenciaDoBanco, diasNegativos, chequeEspecialNoRazao, pontaFechadaPeloSaldo, pontaSemOExtratoDoMes,
  type SituacaoDoBanco, type DiaNegativo, type ConferenciaDoBanco, type ChequeNoRazao,
} from './regras/situacaoDoBanco';
export { resumoDosBancos, categoriaDoLancamento, ROTULO_CATEGORIA, type ResumoDoBanco, type CategoriaBancaria, type CategoriaNoPeriodo, type MesDoBanco, type SocioDoCadastro } from './regras/resumoDosBancos';
export { saldoDoPeriodo, partesForaDoRazao, razaoDeTesteDaExclusao, type SaldoDoPeriodo, type DiaDoSaldo, type ParteEsperada, type ParteComSinal } from './regras/saldoDoPeriodo';
export { movimentoDoExtrato, TODOS_OS_MESES, extratosSemSaldoAnterior, definirSaldoAnterior, definirDriveDoArquivo, type LinhaDoMovimento, type MovimentoDoExtrato } from './regras/movimento';
export { requisitosDaImportacao, requisitosDasNotas, requisitosDoChequeEspecial, type ImportadosDaConferencia, type RequisitosDaImportacao } from './regras/requisitos';
export { correcoesDoRazao, ROTULO_CORRECAO, type CorrecaoDoRazao, type TipoCorrecao } from './regras/correcoes';
export { chequeEspecialDoBanco, contaDoChequeNoRazao, lancamentosDoChequeEspecial, type ChequeEspecialDoBanco } from './regras/chequeEspecial';
export { lancamentosParaOSistema, sugestoesPorPendente, lancamentosDoQueFaltaNoRazao, type PendenteDoBanco, type SugestaoDeLancamento } from './regras/lancamentosParaOSistema';
export { acharExtratoNoDrive, arquivoDoBanco, arquivosDoMesNoDrive, caminhoAtePasta, conteudoDaPasta, extratosVizinhosNoDrive, leituraDeOutroMes, mensagemDaBuscaDoExtrato, mesesDaLeitura, noPeriodoDoNome, pastaInicialDoMes, type ContaProcurada } from './regras/drive';
export { bancoDoTexto, contasDoConsolidado, contasDoTexto, deOutraConta, deOutroBanco, preVerificarExtrato, type NaoEExtrato, type OutroDocumento } from './regras/preVerificacao';
export { comprovantesDoBanco, comprovantesNoDrive, mesDoComprovante, nomeDoComprovante, nomeDoComprovanteDoMes, type ComprovanteNoDrive } from './regras/comprovantes';
export { linhaDoRecebido, type ExtratoRecebido, type LinhaParaRecebido } from './regras/recebidos';
export { gravacao, semMudanca, empresaDoBanco, lotesDaGravacao, LIMITE_DO_DOCUMENTO, type Gravacao, type DocEmpresaExtrator } from './regras/banco';
export { criarRepoExtratorMemoria, type Guarda } from './repo.memoria';
export {
  assuntoDoPedido, competenciaDoPedido, competenciasPorExtenso, linkDoWhatsApp, mesPorExtenso, rotuloDoBanco, telefoneParaWhatsApp, textoDoPedido,
  documentosDoPedido, textoDoWhatsApp, nomeDoPdfDoPedido, WHATSAPP_PARA_RESPONDER, registrarPedido, prazoPadrao, dataPorExtenso, nomeComCompetencias,
  type BancoDoPedido, type CanalDoPedido, type PedidoDeExtratos, type DocumentoDoPedido,
} from './regras/pedido';
export { htmlDoPedido, type OpcoesDoEmail } from './regras/email';
export { EMPRESAS_EXEMPLO, empresasDeExemplo } from './__exemplos__/empresas';
