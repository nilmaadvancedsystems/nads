// A Área do Cliente (Vitor, 16/10/2026): o site que o cliente abre por um LINK SECRETO, um por empresa, sem senha.
// Interface do repositório + os tipos do que a tela precisa; a versão de exemplo é areaCliente.memoria.ts e a do banco é
// areaCliente.firestore.ts (lê o espelho areasCliente/{token} que o robô grava; o cliente só cria nas caixas
// areaClienteEnvios e areaClienteChamados).
// As seções que vieram do protótipo do Vitor (documentos, certificado, empregados, ficha da empresa, atendimento, avisos e
// guias pagas) ainda não têm tipo no core nem fonte no banco: os tipos simples ficam aqui, só a versão de exemplo os
// preenche, e `secoes` diz à tela o que esconder quando o repositório não tem de onde tirar.
import type { areaCliente as ac, mandei } from '@nads/core';
import type { FormatoDoArquivo } from '@nads/ui';
import type { DanfeNoEspelho } from './biblioteca';

/** a área do escritório que mandou o documento */
export type AreaDoDocumento = 'fiscal' | 'dp' | 'contabil' | 'societario';
export const ROTULO_DA_AREA: Record<AreaDoDocumento, string> = { fiscal: 'Fiscal', dp: 'Pessoal', contabil: 'Contábil', societario: 'Societário' };

/** Um documento que o escritório deixou para o cliente (balancete, folha, certidão…). */
export interface DocumentoDoCliente {
  id: string;
  nome: string;
  /** a linha de baixo: o que é, em português simples */
  descricao: string;
  area: AreaDoDocumento;
  /** 'aaaa-mm'; '' = não é de um mês (certidão, contrato) */
  competencia: string;
  /** ISO */
  enviadoEm: string;
  /** o cliente ainda não baixou */
  novo: boolean;
  formato: FormatoDoArquivo;
  /** o que o próprio cliente mandou por e-mail vai em Enviados por você (28/12/2026); a certidão vai na pasta Certidões da Central; o resto, em Do escritório (plano do Acessórias, 18/11/2026, ficha certidoes) */
  pasta?: 'certidoes' | 'enviados';
  /** por onde o cliente mandou, quando não foi por e-mail (28/12/2026) */
  canal?: 'whatsapp';
  /** o valor da guia antiga que o robô leu no PDF (28/12/2026: "cade o valor do das") */
  valor?: number;
  /** a validade da certidão ('aaaa-mm-dd'): o sino avisa perto de vencer */
  validoAte?: string;
}

/** O formato do arquivo (o ícone da Central de documentos sai dele; o IconeDeArquivo do @nads/ui). */
export type { FormatoDoArquivo };

/** O certificado digital da empresa (o e-CNPJ). */
export interface CertificadoDigital { tipo: 'A1' | 'A3'; titular: string; /** 'aaaa-mm-dd' */ validoAte: string }

/** A ficha cadastral da empresa. */
export interface FichaDaEmpresa {
  razaoSocial: string;
  nomeFantasia?: string;
  cnpj: string;
  inscricaoEstadual?: string;
  inscricaoMunicipal?: string;
  regime: string;
  cnae: string;
  /** 'aaaa-mm-dd' */
  abertura?: string;
  endereco: string;
  /** a participação só no exemplo: a Receita não informa (ficha dados-cadastrais, 18/11/2026) */
  socios: { nome: string; participacao?: string }[];
}

/** Quem atende o cliente no escritório e por onde. */
export interface Atendimento {
  equipe: string;
  horario: string;
  /** cada setor com o e-mail e o WhatsApp dele (13/11/2026: "colocar número dos setores do WhatsApp") */
  setores: { nome: string; email: string; whatsapp?: string }[];
}

/** Um recado do escritório (ex.: mandar os extratos até o dia 5). */
export interface AvisoDoEscritorio { id: string; titulo: string; texto: string; /** a aba que resolve */ ir?: 'documentos' | 'guias' | 'dp' | 'chamados';
  /** o que falta mandar: o tipo do envio que resolve (a janela já abre nele) (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino") */ tipo?: ac.TipoDeEnvio }

/** O que vai no quadradinho da guia: os tipos do core, mais os das guias pagas (DARF, INSS, DCTFWeb e os honorários). */
export type TipoDoQuadradinho = ac.TipoDeGuia | 'DARF' | 'INSS' | 'DCTFWeb' | 'HON';

/** Uma guia já paga no mês, com o comprovante. */
export interface GuiaPaga { id: string; /** de que é (a logo do órgão no quadradinho); sem ele, o ✓ */ tipo?: TipoDoQuadradinho; nome: string; competencia: string; valor: number; /** 'dd/mm/aaaa' */ pagoEm: string; /** a paga do espelho: para a mesma guia não voltar pelo SCI Report */ vencimento?: string; /** o PDF da guia ainda está guardado */ temPdf?: boolean; temComprovante: boolean }

/**
 * As seções que o repositório consegue preencher. false = não tem fonte (o banco, por enquanto): a tela esconde o item do
 * menu, os cards e os avisos que dependem dela, em vez de mostrar uma lista vazia que parece verdade ("nada pago",
 * "nenhum funcionário"). O certificado e a ficha da empresa não precisam disto: sem eles (null), a tela já esconde.
 */
export interface SecoesDaArea {
  /** a Central de documentos (os documentos que o escritório deixa para o cliente) */
  documentos: boolean;
  /** o Registro (12/11/2026): os funcionários pelas guias do FGTS e os documentos do DP; no banco, quando o robô gravou */
  dp: boolean;
  /** as guias já pagas, com o comprovante */
  pagas: boolean;
}
export const TODAS_AS_SECOES: SecoesDaArea = { documentos: true, dp: true, pagas: true };
/**
 * o que o banco tem hoje (17/10/2026): o robô espelha guias, agenda, recibos de envio e chamados; o Registro (12/11/2026)
 * fica sempre no menu ("as opções do dp que pedi"): sem funcionário nem documento ainda, a aba diz o que vai aparecer
 */
export const SECOES_DO_BANCO: SecoesDaArea = { documentos: false, dp: true, pagas: false };

/** Tudo o que o link mostra, já filtrado pelo robô. */
export interface EstadoDaArea {
  carregado: boolean;
  /** ainda carregando, mas já se sabe que o link abre: a tela mostra o esqueleto da Área. Antes disso, uma tela lisa: o link
   *  que pede senha mostrava a moldura da empresa e só depois a tela de entrar (28/12/2026, o dono: "ainda pisca o fundo da empresa") */
  abrindo?: boolean;
  /** false = o link não existe ou foi trocado: a tela não mostra dado nenhum */
  valido: boolean;
  /** o link pede senha e ninguém com acesso entrou: a tela de entrar (o nome do link para o topo) (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma por pessoa") */
  pedeLogin: { nome: string } | null;
  /** o banco não respondeu por outro motivo (não é o link): a frase para o cliente; '' = sem problema */
  erro: string;
  /** true = dados de exemplo (nada vai para o escritório) */
  exemplos: boolean;
  /** o que este link consegue mostrar (o resto some da tela) */
  secoes: SecoesDaArea;
  resumo: ac.ResumoDoCliente | null;
  guias: ac.GuiaDoCliente[];
  /** a linha digitável de cada guia (id da guia → código), quando tem */
  codigos: Record<string, string>;
  pagas: GuiaPaga[];
  /**
   * Todas as guias de imposto que o escritório emitiu, a pagar e pagas (24/11/2026: "o darf tem que aparecer aqui
   * tambem"): a tabela de Impostos conta o emitido, não o que falta pagar (a guia paga pelo extrato saía da conta).
   */
  emitidas: ac.GuiaDoQuadro[];
  /**
   * Os boletos dos honorários do escritório já enviados por e-mail (24/11/2026, ficha 50; tipo HON): fora das guias de
   * imposto (não entram em total, vencida, sino nem Pagas); a tela mostra num quadro próprio, sem situação.
   */
  honorarios: ac.GuiaDoCliente[];
  /** um item por mês de vencimento (areasCliente/{token}/agenda/{AAAA-MM}) */
  agenda: ac.AgendaDoMes[];
  envios: ac.ReciboDeEnvio[];
  /** a relação de documentos do mês (29/12/2026); null = a empresa ainda não tem, e o Enviar abre a janela de sempre */
  relacao: RelacaoDoLink | null;
  chamados: ac.ChamadoDoCliente[];
  documentos: DocumentoDoCliente[];
  certificado: CertificadoDigital | null;
  /** o Registro (12/11/2026): os funcionários (resumo/pessoal) e os documentos do DP (documentos com tipo 'dp') */
  pessoal: ac.ResumoDoPessoal | null;
  documentosDp: ac.DocumentoDoDp[];
  /** o Faturamento (12/11/2026): os 12 meses de cada empresa pelas notas emitidas no SIEG (resumo/faturamento) */
  faturamento: ac.ResumoDoFaturamento | null;
  /** a logo da empresa (12/11/2026), que o gestor põe no nads: data URL (resumo/marca); null = o ícone do prédio */
  logo: string | null;
  /** as DANFEs que o cliente já pediu e estão no espelho (documentos/danfe-<chave>): a pasta Notas da Central */
  danfes: DanfeNoEspelho[];
  ficha: FichaDaEmpresa | null;
  atendimento: Atendimento | null;
  avisos: AvisoDoEscritorio[];
  /** os comunicados do escritório que valem hoje para o link (22/11/2026, ficha comunicados) */
  comunicados: ac.ComunicadoNaArea[];
  /**
   * Os tickets do Mandei esperando o cliente (11/11/2026: o que o escritório pede, num lugar só, como no Liscio e no G-Click
   * da Omie). Por enquanto só nos dados de exemplo: o banco ainda não liga o Mandei (o robô não espelha os tickets).
   */
  tickets: mandei.TicketNaArea[];
  /** os atendimentos do WhatsApp, em Solicitações (28/12/2026): só o assunto e a situação; a conversa fica lá */
  atendimentosDoWhatsapp: ac.AtendimentoNaArea[];
  /** as entregas que esperam o cliente confirmar que recebeu (plano do Acessórias, 18/11/2026, ficha confirmar-entrega) */
  entregas: ac.EntregaParaConfirmar[];
  /** os parcelamentos ativos, com a parcela e o próximo vencimento (plano do Acessórias, 18/11/2026, ficha parcelamentos; frase do dono: "Serve, seguir") */
  parcelamentos: ac.ParcelamentoNaArea[];
}

export const AREA_VAZIA: EstadoDaArea = {
  carregado: false, valido: false, pedeLogin: null, erro: '', exemplos: false, secoes: SECOES_DO_BANCO, resumo: null, guias: [], codigos: {}, pagas: [], emitidas: [], honorarios: [], agenda: [], envios: [], relacao: null, chamados: [],
  documentos: [], certificado: null, pessoal: null, documentosDp: [], faturamento: null, logo: null, danfes: [], ficha: null, atendimento: null, avisos: [], comunicados: [], tickets: [], atendimentosDoWhatsapp: [], entregas: [], parcelamentos: [],
};

/** O que o cadastro da empresa diz para o checklist: o segmento, os bancos, o que foi desmarcado e o que o escritório
 *  conferiu na mão ('2026-11:entradas'). */
export interface RelacaoDoLink extends ac.EmpresaDaRelacao { desmarcados: string[]; conferidos: string[] }

/** Quem entrou com a senha (19/11/2026, senha parte 2): o e-mail e as empresas que o login abre */
export interface ContaDoCliente { email: string; empresas: { token: string; nome: string }[] }

export interface RepoAreaCliente {
  /** acompanha o link: chama já com o que tem e de novo a cada mudança; devolve a função que para */
  assinar(token: string, aoMudar: (e: EstadoDaArea) => void): () => void;
  /** manda os arquivos (caixa areaClienteEnvios); o recibo volta pelo assinar. Erro: joga um Error em português */
  enviar(token: string, tipo: ac.TipoDeEnvio, arquivos: File[]): Promise<void>;
  /** tira arquivos que o cliente mandou (29/12/2026: "da a opcao de remover tbm"; "um botao tbm de apagar todos"). Só onde dá:
   *  a caixa do banco ainda não aceita (falta o robô tirar do Drive), e sem este método os botões não aparecem */
  removerEnvios?(token: string, ids: readonly string[]): Promise<void>;
  /** abre um chamado novo (caixa areaClienteChamados); devolve o id. Na admissão, a foto do funcionário vai junto
   *  (o JPEG 256×256 em base64, sem o prefixo data:; só no exemplo: a caixa do banco ainda não tem campo para ela).
   *  Erro (link revogado, sem rede): joga um Error com a mensagem em português */
  abrirChamado(token: string, dados: { tipo: ac.TipoDeChamado; texto: string; foto?: string }): Promise<string>;
  /** a resposta do cliente num chamado que já existe */
  responderChamado(token: string, id: string, texto: string): Promise<void>;
  /** o PDF da guia; null quando não tem */
  baixarGuia(token: string, id: string): Promise<{ nome: string; arquivo: Blob } | null>;
  /** o arquivo de um documento do escritório (deixa de ser "novo"); null quando não tem */
  baixarDocumento(token: string, id: string): Promise<{ nome: string; arquivo: Blob } | null>;
  /** o que o cliente mandou pela Área, pelo id do recibo (28/12/2026); o que ainda não está no espelho, o robô busca no Drive */
  baixarEnviado(token: string, id: string): Promise<{ nome: string; arquivo: Blob } | { erro: string }>;
  /** o comprovante de uma guia paga; null quando não tem */
  baixarComprovante(token: string, id: string): Promise<{ nome: string; arquivo: Blob } | null>;
  /** um documento do DP do Registro (a folha, o recibo, as férias…); null quando não tem */
  baixarDocumentoDp(token: string, id: string): Promise<{ nome: string; arquivo: Blob } | null>;
  /** as notas emitidas de um mês da empresa (o relatório do dia; resumo/notas-{código}-{mês}); null = ainda não chegou */
  notasDoMes(token: string, codigo: number, mes: string): Promise<ac.NotaDoRelatorio[] | null>;
  /** as notas de entrada do mês com a destinação de cada uma (30/12/2026; resumo/entradas-{código}-{mês}); null = não há */
  entradasDoMes(token: string, codigo: number, mes: string): Promise<ac.EntradasDoMes | null>;
  /** guarda a destinação das notas que mudaram (cada nota inteira; sem partes, volta a ficar sem destino). Erro: joga um Error em português */
  destinarNotas(token: string, codigo: number, mes: string, mudou: ac.DestinosDoMes): Promise<void>;
  /** os lançamentos do mês pelos extratos (13/11/2026; resumo/extrato-{código}-{mês}); null = ainda não chegou */
  extratoDoMes(token: string, codigo: number, mes: string): Promise<{ lancamentos: ac.LancamentoDoCliente[]; cortados: number } | null>;
  /** a DANFE da nota (12/11/2026): pede ao robô pela caixa dos chamados e espera o PDF no espelho; ou o porquê de não vir */
  pedirDanfe(token: string, chave: string): Promise<{ nome: string; arquivo: Blob } | { erro: string }>;
  /** A nota da solicitação concluída: o pedido marcado vai para o robô (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir") */
  avaliarChamado(token: string, chamadoId: string, nota: number, comentario: string): Promise<void>;
  /** "Confirmar que recebi" a entrega: o pedido marcado vai para o robô (plano do Acessórias, 18/11/2026, ficha confirmar-entrega) */
  confirmarRecebido(token: string, entregaId: string): Promise<void>;
  /** o aceite da política de privacidade (22/11/2026, ficha aceite-lgpd): o registro por link e versão */
  aceitarPolitica(token: string, versao: string): Promise<void>;
  /** "Não tive movimento" no mês (22/11/2026, Documentos do cliente): o pedido marcado vai para o robô, que marca o mês sem movimento */
  marcarSemMovimento(token: string, competencia: string): Promise<void>;
  /** entra com o e-mail e a senha (o link que pede senha) (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma por pessoa"); o erro já vem em português */
  entrar(token: string, email: string, senha: string): Promise<void>;
  /** entra sem o link, só com o e-mail e a senha (23/12/2026, pelo site institucional), e devolve as empresas que a pessoa abre;
   *  continuar = false: o login vale só nesta aba. O erro já vem em português e nunca diz se o e-mail existe */
  entrarSemLink(email: string, senha: string, continuar: boolean): Promise<{ token: string; nome: string }[]>;
  /** manda o e-mail do Firebase para criar ou trocar a senha (volta para este link) */
  criarSenha(token: string, email: string): Promise<void>;
  /** o mesmo pedido na entrada sem o link (24/12/2026): o e-mail do Firebase. Nunca diz se o e-mail existe */
  criarSenhaSemLink(email: string): Promise<void>;
  /** sai da conta neste aparelho */
  sair(): Promise<void>;
  /** o login em uso está guardado só NESTA aba (entrou aqui sem "Continuar conectado")? Falso quando é o do aparelho, que
   *  outra aba guardou: a parada desta aba não pode derrubar esse (24/12/2026) */
  loginSoDestaAba(): boolean;
  /** quem entrou com a senha neste aparelho e as empresas (os links) que o login abre; null = ninguém (19/11/2026, senha
   *  parte 2: o Sair e a lista das empresas da pessoa). Chama já e a cada mudança; devolve a função que para */
  acompanharConta(aoMudar: (c: ContaDoCliente | null) => void): () => void;
  /** a página própria de criar a senha (19/11/2026; o dono, sobre a página "Senha alterada" do Firebase: "tem como melhorar isso?"): o e-mail do código que veio no link */
  conferirCodigoDaSenha(codigo: string): Promise<string>;
  /** grava a senha nova, entra e devolve as empresas (os links) que a pessoa abre */
  gravarSenha(codigo: string, senha: string): Promise<{ token: string; nome: string }[]>;
}
