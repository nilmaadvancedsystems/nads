// @nads/ui — View compartilhada por todos os aplicativos do nads: o design-n1 em React.
// O CSS vem de '@nads/ui/estilo.css' (src/estilo/nads.css, cópia fiel do visual da Conferência).
export { Icone, JogoDeIcones, DefsMarca, MarcaN, type NomeIcone } from './icones';
export { logoNilmaParaImprimir, type LogoParaImprimir } from './logoParaImprimir';
export { RetornoProvider, useRetorno, classeDaJanela, ordemDosBotoes, type Retorno, type OpcoesAviso, type OpcoesModal, type BotaoModal } from './retorno';
export { useTema, SeletorTema, type Tema } from './tema';
export { useVisual, VISUAIS, type Visual } from './visual';
export { Alerta, Esqueleto, NumeroQueConta, MensagemFlutuante, CampoArquivo, CampoArquivos, SoltarArquivos, Segmentado, BlocosDeEscolha, Stat, Interruptor, SeletorMes, BotaoAcao, BotaoIcone, BotaoFechar, Vazio, ConfigLinha, ConfigSecao, Dica, CampoData, CampoReais, useEstadoPorChave, MenuSuspenso, CampoEscolha, TituloDaConta, MedalhaGov, type ItemMenu } from './componentes';
export { CalendarioDoMes, CampoDataComCalendario, somarMeses } from './calendario';
export { useJanela } from './janela';
export { FelizNadstal, NeveDeNatal, PiscaPisca, PiscaPiscaColorido, rajadaDeNeve, TrenoDoPapaiNoel } from './natal';
export { forcarNeveDaGaveta } from './natalGaveta';
export { brincarNoTitulo } from './natalTitulo';
export { Casca, abrirBytesNaAba, baixarArquivo, baixarBytes, type SecaoCasca, type PaginaCasca } from './casca';
export { EscolherEmpresa, type EmpresaNaLista, type PropsEscolherEmpresa } from './escolherEmpresa';
export { LOGOS_BANDEIRAS } from './logosBandeiras';
export { BarraDeCarregamento, carregandoAte, motivoParaEsperar, trocarDeTelaComBarra, useCarregando, useMotivoParaEsperar, useOcupado } from './carregamento';
export { MOLA, MOLA_VIVA, molaViva, mola, garantir, tudoAnima, entradasFeitas, semMovimento, semMovimentoForte, animacoesPedidas, nivelDeAnimacao, definirNivelDeAnimacao, usarNivelDeAnimacaoNestaVisita, NIVEIS_DE_ANIMACAO, type NivelDeAnimacao, useEntradaAnimada, useLinhasQueSeMovem, useIndicador, useNumeroAnimado, lerNumero, contar, desenharCheck, revelarTitulo, digitarTitulo, encerrarPaginas, moverIndicador, marcarOrigem, pegarOrigem, origemDe, crescerDaOrigem, voltarParaOrigem, apagarFundo, type Origem, type FormaDoIndicador, animar, entrar, sairComo, afundar, voltar, definirJeito, jeitoAtual, JEITOS, ENTRAR, MOVER, GAVETA, SUAVE, type Jeito, type Peca } from './animacao';
export { iniciarAnimador } from './animador';
export { atualizarVersao, iniciarAtualizacaoPorInatividade, useVersaoNova, TravaDeVersaoNova } from './versaoNova';
export { aplicarTabelasCompactas, definirLateralOculta, definirTabelasCompactas, lerLateralOculta, lerTabelasCompactas } from './preferencias';
export { iniciarContinuidade, atualizarSemPerder, estamosAtualizando } from './continuidade';
export { origemConfiavel, origemDoPai, useAbasParaAEtapa, useAlturaNaEtapa, useFerramentaNaEtapa, type AbaDaEtapa } from './etapa';
export { fundoSuaveDoBanco, LogoBanco, LogoDrive, LogoEcontador, LogoExcel, LogoFgts, LogoGmail, LogoGovernoMinas, LogoInss, LogoReceitaFederal, LogoSieg, LogoSimplesDaAba, LogoSped, LogoSci, LogoSciReport, LogoSimplesNacional, LogoWhatsApp, preCarregarLogosDosApps, urlDoLogoBanco, urlDoLogoNilma } from './logos';
export { AberturaN } from './abertura';
export { RoscaComLegenda, BarrasEmColuna, AnelDeContagem, CartaoComAnel, MapaDeCalor, Variacao, type FatiaDaRosca, type ColunaDasBarras, type TomDoPainel } from './paineis';
export { destacarNaTela } from './destaque';
export { CampoAssinatura, CancelarComProgresso } from './componentes';
export { IconeDeArquivo, FORMATOS_DE_ARQUIVO, formatoPeloNome, type FormatoDoArquivo } from './iconeDeArquivo';
