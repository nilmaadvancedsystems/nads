// Liga o React ao repositório da Tarefas (ver fonte.ts). Os ViewModels usam estes hooks; nenhuma
// View importa o repositório.
import type { empresas, entregas, tarefas, usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { RepoAcesso } from './acesso';
import { repoDeBoletos, repoDaForestry, assinarRegimesDoEntregas, bancosDoEntregas, contatosDoEntregas, dadosDaEmpresaNoEntregas, versaoDosRegimesDoEntregas, gravarLeituraDoRobo, ouvirLeituraDoRobo, repoDaAreaCliente, repoDeAcesso, repoDoCadastro, repoDoDrive, repoDoGmail, repoDaSaude, repoDoPainelRobo, repoDaIA, repoDeFeedback, repoDeAvisos, repoDeReunioes, repoDasEntradas, assinarTesteDasEntradas, versaoDoTesteDasEntradas, testeDasEntradasLigado, ligarTesteDasEntradas, repoDeUso, repoDeParcelamentos, repoDeCategoriasDp, repoDoControleTributos, repoDaReinf, repoDoControleContabil, repoDoFatorR, repoDeLegislacaoDp, repoDoArquivoFisico, repoDoLcdpr, repoDoLancatudo, repoDoSci, repoDoArquivador, repoDosAgentes, repoDoFgts, repoDoAlterdata, repoDeEnviosDp, repoDoLoteDp, repoDoLoteFiscal, repoDasCartasDoFiscal, repoDeNfse, repoDoCaixa, repoDeHonorarios, repoDeContasPagar, repoDoSieg, repoPessoal, repoDasAnotacoes, repoDoCofre, repoDeTarefasDelegadas, assinarTesteDoInicio, versaoDoTesteDoInicio, testeDoInicioLigado, ligarTesteDoInicio, agindoComoNoTeste, agirComoNoTeste, perfisFicticios, mudarPerfilFicticio, repoDaCarteira, assinarTesteDaCarteira, versaoDoTesteDaCarteira, testeDaCarteiraLigado, ligarTesteDaCarteira, repoDosInsights, repoDaConfigSci, repoDosPlanosSci, repoDoRhNet, } from './fonte';
import type { RepoCofre } from './cofre';
import type { RepoAgentes } from './agentes';
import type { RepoSieg } from './sieg';
import type { RepoFgts } from './fgts';
import type { RepoAlterdata } from './alterdata';
import type { RepoSci } from './sci';
import type { RepoEnviosDp } from './enviosDp';
import type { RepoLoteDp } from './loteDp';
import type { RepoLoteFiscal } from './loteFiscal';
import type { RepoEnvioPgdas } from './envioPgdas';
import { repoDoEnvioPgdas } from './fonte';
import type { RepoCartasFiscal } from './cartasFiscal';
import type { RepoCaixa } from './caixa';
import type { RepoHonorarios } from './honorarios';
import type { RepoBoletos } from './boletos';
import type { RepoContasPagar } from './contasPagar';
import type { RepoCarteira } from './carteira';
import { repoDosInsumos, repoDoPonto } from './fonte';
import type { RepoInsumos } from './insumos';
import type { RepoPonto } from './ponto';
import type { RepoNfse } from './nfse';
import { repoDeEntregasDeDocumentos } from './fonte';
import type { RepoEntregasDeDocumentos } from './entregasDeDocumentos';
import type { RepoArquivador } from './arquivador';
import type { RepoIA } from './ia';
import type { RepoPessoal } from './pessoal';
import type { RepoFeedback } from './feedback';
import type { RepoTarefasDelegadas } from './tarefasDelegadas';
import type { RepoUso } from './uso';
import type { RepoParcelamentos } from './parcelamentos';
import type { RepoCategoriasDp } from './categoriasDp';
import type { RepoConfigSci } from './configSci';
import type { RepoPlanosSci } from './planosSci';
import type { RepoRhNet } from './rhNet';
import type { RepoControleTributos } from './controleTributos';
import type { RepoReinf } from './reinf';
import type { RepoControleContabil } from './controleContabil';
import type { RepoForestry } from './forestry';
import type { RepoFatorR } from './fatorR';
import type { RepoLegislacaoDp } from './legislacaoDp';
import type { RepoArquivoFisico } from './arquivoFisico';
import type { RepoAnotacoes } from './anotacoes';
import type { RepoInsights } from './insights';
import type { RepoAreaCliente } from './areaCliente';
import type { RepoLcdpr } from './lcdpr';
import type { RepoLancatudo } from './lancatudo';

type Repo = tarefas.RepoTarefas;

const Ctx = createContext<Repo | null>(null);

export function RepoProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  return <Ctx.Provider value={repo}>{children}</Ctx.Provider>;
}

export function useRepo(): Repo {
  const r = useContext(Ctx);
  if (!r) throw new Error('useRepo fora do RepoProvider');
  return r;
}

/** Redesenha a cada mudança no repositório. */
export function useVersaoDoRepo(): number {
  const repo = useRepo();
  return useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
}

/** As execuções da competência (e se já chegaram do banco), sempre as mais novas. */
export function useExecucoes(competencia: string, departamento: usuarios.Departamento) {
  const repo = useRepo();
  useVersaoDoRepo();
  return { execucoes: repo.execucoes(competencia, departamento), carregada: repo.carregada(competencia, departamento) };
}

/** As execuções de cada competência do período (a Etapa com vários meses), e se todas já chegaram do banco. */
export function useExecucoesDoPeriodo(competencias: string[], departamento: usuarios.Departamento) {
  const repo = useRepo();
  useVersaoDoRepo();
  const porMes = competencias.map(c => ({ competencia: c, execucoes: repo.execucoes(c, departamento), carregada: repo.carregada(c, departamento) }));
  return { porMes, carregada: porMes.every(m => m.carregada) };
}

export interface CadastroAoVivo {
  cadastro: empresas.cadastro.CadastroDaEmpresa;
  plano: empresas.cadastro.PlanoDeContas | null;
  /** o cadastro e o plano já chegaram do banco (antes disso, nada é gravado) */
  carregada: boolean;
  exemplos: boolean;
  /** grava; a promessa diz se o banco aceitou (o erro já vira aviso na tela) */
  salvar: (c: empresas.cadastro.CadastroDaEmpresa) => Promise<boolean>;
  /** o cadastro de agora: depois de uma pergunta na tela, o desenhado antes já pode estar velho (28/12/2026) */
  obter: () => Promise<empresas.cadastro.CadastroDaEmpresa>;
  salvarPlano: (p: empresas.cadastro.PlanoDeContas, c: empresas.cadastro.CadastroDaEmpresa) => Promise<boolean>;
}

/** O cadastro da empresa, sempre o mais novo (o que o Extrator ou o Creditor mudarem chega na hora). */
export function useCadastro(nome: string, codigo: number | null): CadastroAoVivo {
  const repo = repoDoCadastro();
  const { toast } = useRetorno();
  useEffect(() => { repo.definirAviso(toast); }, [repo, toast]);
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  const salvar = useCallback((c: empresas.cadastro.CadastroDaEmpresa) => repo.salvar(nome, c), [repo, nome]);
  const salvarPlano = useCallback((p: empresas.cadastro.PlanoDeContas, c: empresas.cadastro.CadastroDaEmpresa) => repo.salvarPlano(nome, p, c), [repo, nome]);
  const obter = useCallback(() => repo.obter(nome, codigo), [repo, nome, codigo]);
  return { cadastro: repo.cadastro(nome, codigo), plano: repo.plano(nome), carregada: repo.carregada(nome), exemplos: repo.exemplos, salvar, obter, salvarPlano };
}

/**
 * Muda o cadastro de qualquer empresa (as telas em lote: Cadastro › Responsáveis e as Configurações do DP): espera o
 * cadastro dela chegar do banco (o repositório só grava depois disso), aplica a mudança e grava.
 */
export function useGravarCadastro() {
  const repo = repoDoCadastro();
  return useCallback(async (nome: string, codigo: number | null, mudar: (c: empresas.cadastro.CadastroDaEmpresa) => empresas.cadastro.CadastroDaEmpresa) => {
    const atual = await repo.obter(nome, codigo);
    const novo = mudar(atual);
    if (novo !== atual) repo.salvar(nome, novo);
  }, [repo]);
}

/** Todos os cadastros (sem os planos), para a lista de empresas do Cadastro. */
export function useTodosOsCadastros() {
  const repo = repoDoCadastro();
  const { toast } = useRetorno();
  useEffect(() => { repo.definirAviso(toast); }, [repo, toast]);
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo.todos();
}

/** Os bancos que o Entregas já sabe de cada cliente (por código do ERP). */
export function useBancosDoEntregas(): { carregado: boolean; porCodigo: ReadonlyMap<number, empresas.cadastro.BancosDoEntregas> } {
  const [estado, setEstado] = useState<{ carregado: boolean; porCodigo: ReadonlyMap<number, empresas.cadastro.BancosDoEntregas> }>({ carregado: false, porCodigo: new Map() });
  useEffect(() => {
    let vale = true;
    void bancosDoEntregas().then(m => { if (vale) setEstado({ carregado: true, porCodigo: m }); });
    return () => { vale = false; };
  }, []);
  return estado;
}

/** Os dados da empresa que o Entregas tem (o CNPJ, o cadastro de lá e a Receita); carregado = já leu. */
export function useDadosDaEmpresaNoEntregas(codigo: number | null): { carregado: boolean; dados: empresas.cadastro.DadosDaEmpresaNoEntregas | null } {
  const [estado, setEstado] = useState<{ carregado: boolean; dados: empresas.cadastro.DadosDaEmpresaNoEntregas | null }>({ carregado: false, dados: null });
  useEffect(() => {
    let vale = true;
    void dadosDaEmpresaNoEntregas().then(m => { if (vale) setEstado({ carregado: true, dados: codigo != null ? m.get(codigo) || null : null }); });
    return () => { vale = false; };
  }, [codigo]);
  return estado;
}

/** O e-mail e o WhatsApp que o Entregas tem da empresa (null = ainda lendo, ou não tem). */
export function useContatoDoEntregas(codigo: number | null): empresas.cadastro.ContatoDoEntregas | null {
  const [contato, setContato] = useState<empresas.cadastro.ContatoDoEntregas | null>(null);
  useEffect(() => {
    let vale = true;
    if (codigo != null) void contatosDoEntregas().then(m => { if (vale) setContato(m.get(codigo) || null); });
    return () => { vale = false; };
  }, [codigo]);
  return contato;
}

/** O e-mail e o WhatsApp que o Entregas tem de todos os clientes, por código (vazio enquanto lê). */
export function useContatosDoEntregas(): Map<number, empresas.cadastro.ContatoDoEntregas> {
  const [contatos, setContatos] = useState<Map<number, empresas.cadastro.ContatoDoEntregas>>(() => new Map());
  useEffect(() => {
    let vale = true;
    void contatosDoEntregas().then(m => { if (vale) setContatos(m); });
    return () => { vale = false; };
  }, []);
  return contatos;
}

/** O interruptor do robô que lê a agência e a conta dos extratos: ao vivo, e como mudar. */
export function useLeituraDoRobo(): { carregado: boolean; ligado: boolean; mudar: (ligado: boolean) => Promise<void> } {
  const [estado, setEstado] = useState<{ carregado: boolean; ligado: boolean }>({ carregado: false, ligado: true });
  useEffect(() => ouvirLeituraDoRobo(ligado => setEstado({ carregado: true, ligado }), () => setEstado(e => ({ ...e, carregado: true }))), []);
  return { ...estado, mudar: gravarLeituraDoRobo };
}

/** O Drive do escritório (o mapa ao vivo e os pedidos ao robô). */
export function useDriveDoEntregas(): entregas.RepoDriveDoEntregas {
  const repo = repoDoDrive();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A caixa do robô do Gmail, ao vivo. */
export function useGmailDoEntregas(): entregas.RepoGmailDoEntregas {
  const repo = repoDoGmail();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A saúde do robô do Entregas: lê enquanto a tela está aberta (a cada 30 s). */
export function useSaudeDoRobo(): entregas.DocsDaSaude | null {
  const repo = repoDaSaude();
  useEffect(() => repo.acompanhar(), [repo]);
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo.docs();
}

/** O painel do robô (Cadastro › Painel do robô), ao vivo enquanto a tela está aberta. */
export function usePainelRobo(): entregas.DocsDoPainelRobo & { exemplos: boolean } {
  const repo = repoDoPainelRobo();
  useEffect(() => repo.acompanhar(), [repo]);
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return { ...repo.docs(), exemplos: repo.exemplos };
}

/** O cofre de senhas gov.br e certificados, ao vivo. */
export function useCofreRepo(): RepoCofre {
  const repo = repoDoCofre();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O SIEG no Fiscal, ao vivo. */
export function useSieg(): RepoSieg {
  const repo = repoDoSieg();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O FGTS Digital pelo robô, ao vivo: o estado do robô e os pedidos de guia. */
export function useFgts(): RepoFgts {
  const repo = repoDoFgts();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O balancete e o razão do Alterdata pelo robô, ao vivo: os pedidos da empresa, a fila e o Contábil do robô. */
export function useAlterdata(): RepoAlterdata {
  const repo = repoDoAlterdata();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O balancete e o razão do SCI lidos do banco pelo robô, ao vivo: os pedidos da empresa e o leitor do robô. */
export function useSci(): RepoSci {
  const repo = repoDoSci();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O DP › Envios, ao vivo: os documentos do DP de cada mês nas pastas e os envios aos clientes. */
export function useEnviosDp(): RepoEnviosDp {
  const repo = repoDeEnviosDp();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O lote do DP › Envios, ao vivo: os lotes de quem está no nads. */
export function useLoteDp(): RepoLoteDp {
  const repo = repoDoLoteDp();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O envio do relatório do PGDAS-D (Relatório › Extratos do PGDAS-D): grava o lote com os PDFs e acompanha o robô. */
export function useEnvioPgdas(): RepoEnvioPgdas {
  const repo = repoDoEnvioPgdas();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O lote de guias do Fiscal (Relatório › Enviar guias), ao vivo: os lotes de quem está no nads e o modelo do e-mail. */
export function useLoteFiscal(): RepoLoteFiscal {
  const repo = repoDoLoteFiscal();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Fiscal › Cartas, ao vivo: os pedidos da Carta de balanço e o Checklist mensal (o que o robô mandou e a configuração). */
export function useCartasDoFiscal(): RepoCartasFiscal {
  const repo = repoDasCartasDoFiscal();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O emissor de NFS-e do financeiro, ao vivo: as notas, a configuração e o robô. */
export function useNfse(): RepoNfse {
  const repo = repoDeNfse();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O caixa e o plano de contas do financeiro, ao vivo (19/10/2026). */
export function useCaixa(): RepoCaixa {
  const repo = repoDoCaixa();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os honorários dos clientes, ao vivo: os contratos e os recebimentos (19/10/2026). */
export function useHonorarios(): RepoHonorarios {
  const repo = repoDeHonorarios();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O lote de boletos de honorários (10/11/2026). */
export function useBoletos(): RepoBoletos {
  const repo = repoDeBoletos();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** As contas a pagar e os fornecedores do financeiro, ao vivo (28/10/2026). */
/** A Carteira da pessoa (e o lado do Financeiro), ao vivo (12/11/2026). */
export function useCarteira(): RepoCarteira {
  useSyncExternalStore(assinarTesteDaCarteira, versaoDoTesteDaCarteira, versaoDoTesteDaCarteira);
  const repo = repoDaCarteira();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os dados de teste da Carteira (o ⚡ de todas as páginas da Carteira e do lado dela no Financeiro): o que está ligado e como ligar. */
export function useTesteDaCarteira() {
  useSyncExternalStore(assinarTesteDaCarteira, versaoDoTesteDaCarteira, versaoDoTesteDaCarteira);
  return { ...testeDaCarteiraLigado(), ligar: ligarTesteDaCarteira };
}

/** O Ponto do escritório (07/12/2026). */
export function usePontoRepo(): RepoPonto {
  const repo = repoDoPonto();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os Insumos da Carteira (12/11/2026). */
export function useInsumos(): RepoInsumos {
  useSyncExternalStore(assinarTesteDaCarteira, versaoDoTesteDaCarteira, versaoDoTesteDaCarteira);
  const repo = repoDosInsumos();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

export function useContasPagar(): RepoContasPagar {
  const repo = repoDeContasPagar();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A entrega de documentos aos clientes, ao vivo: a rota, o painel do mês e os clientes do Entregas (16/10/2026). */
export function useEntregasDeDocumentos(): RepoEntregasDeDocumentos {
  const repo = repoDeEntregasDeDocumentos();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O painel dos agentes do Claude Code, ao vivo: os computadores cadastrados e as conversas de cada um. */
export function useAgentes(): RepoAgentes {
  const repo = repoDosAgentes();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O arquivador (o "Arquivar agora"), ao vivo: o ponto do PC e os últimos pedidos. */
export function useArquivador(): RepoArquivador {
  const repo = repoDoArquivador();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O controle de tributos do Fiscal, ao vivo (o mês pedido). */
export function useControleTributos(): RepoControleTributos {
  const repo = repoDoControleTributos();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O andamento da REINF do Fiscal, ao vivo (só começa a ouvir quando a tela pede o andamento()). */
export function useReinfDoFiscal(): RepoReinf {
  const repo = repoDaReinf();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** As compras Forestry do mês pedido, ao vivo. */
export function useForestry(): RepoForestry {
  const repo = repoDaForestry();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O Controle contábil, ao vivo (o ano pedido). */
export function useControleContabil(): RepoControleContabil {
  const repo = repoDoControleContabil();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A Projeção do Fator R (a empresa pedida, lida uma vez). */
export function useFatorR(): RepoFatorR {
  const repo = repoDoFatorR();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** As categorias novas de obrigações do DP, ao vivo (a lista; o admin cria e tira). */
export function useCategoriasDp(): RepoCategoriasDp {
  const repo = repoDeCategoriasDp();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A integração com as APIs da SCI (config/sci), ao vivo (24/11/2026). */
/** Os planos de contas do SCI gravados pelo escritório (26/11/2026), ao vivo. */
export function usePlanosSci(): RepoPlanosSci {
  const repo = repoDosPlanosSci();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

export function useConfigSci(): RepoConfigSci {
  const repo = repoDaConfigSci();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os pedidos ao RH NET da SCI, ao vivo (25/11/2026). */
export function useRhNet(): RepoRhNet {
  const repo = repoDoRhNet();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A Tela de Insights (o resumo que o robô monta), ao vivo (plano do Acessórias, 18/11/2026, ficha tela-de-insights; frases do dono: "a Tela de Insights eu quero", "esses paineis so vao ser vistos por diretor e admin", "Todos os seis"). */
export function useInsightsDoBanco(): RepoInsights {
  const repo = repoDosInsights();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A legislação do DP cadastrada no nads (as novas e as do Toriba editadas), ao vivo. */
export function useLegislacaoDp(): RepoLegislacaoDp {
  const repo = repoDeLegislacaoDp();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** As Anotações da pessoa (o rascunho estilo Notion), ao vivo. */
export function useAnotacoes(): RepoAnotacoes {
  const repo = repoDasAnotacoes();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O arquivo físico (as caixas e os envelopes): lido uma vez, sem ficar ouvindo. */
export function useArquivoFisico(): RepoArquivoFisico {
  const repo = repoDoArquivoFisico();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A Área do Cliente vista pelo escritório (links, chamados e recebidos), ao vivo. */
export function useAreaCliente(): RepoAreaCliente {
  const repo = repoDaAreaCliente();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O Importador LCDPR (as regras e os cadastros do lcdpr/config), ao vivo. */
export function useLcdpr(): RepoLcdpr {
  const repo = repoDoLcdpr();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O Lançatudo (as regras da empresa e as decisões do mês), ao vivo. */
export function useRepoLancatudo(): RepoLancatudo {
  const repo = repoDoLancatudo();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os feedbacks (enviar; o admin vê todos), ao vivo. */
export function useFeedback(): RepoFeedback {
  const repo = repoDeFeedback();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O mural de avisos do escritório (o Início), ao vivo. */
export function useAvisos() {
  useSyncExternalStore(assinarTesteDoInicio, versaoDoTesteDoInicio, versaoDoTesteDoInicio);
  const repo = repoDeAvisos();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** As reuniões das Notificações do Início novo, ao vivo (o ⚡ troca pelas de exemplo). */
export function useReunioes() {
  useSyncExternalStore(assinarTesteDoInicio, versaoDoTesteDoInicio, versaoDoTesteDoInicio);
  const repo = repoDeReunioes();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** As entradas de clientes do Administrativo, ao vivo (o ⚡ troca pelas de exemplo). */
export function useEntradas() {
  useSyncExternalStore(assinarTesteDasEntradas, versaoDoTesteDasEntradas, versaoDoTesteDasEntradas);
  const repo = repoDasEntradas();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return { repo, teste: testeDasEntradasLigado(), ligarTeste: ligarTesteDasEntradas };
}

/** Os dados de teste do Início (o ⚡ do modo desenvolvedor): o que está ligado e como ligar. */
export function useTesteDoInicio() {
  useSyncExternalStore(assinarTesteDoInicio, versaoDoTesteDoInicio, versaoDoTesteDoInicio);
  const equipe = useAcesso().equipe().lista;
  return {
    tarefas: testeDoInicioLigado('tarefas'), avisos: testeDoInicioLigado('avisos'), ligar: ligarTesteDoInicio,
    /** o "Agir como" das tarefas de teste (26/11/2026): quem o Início está sendo (null = quem entrou) e a equipe para escolher */
    agindo: agindoComoNoTeste(),
    agirComo: agirComoNoTeste,
    equipe: equipe.filter(p => p.ativo && p.uid).map(p => ({ uid: p.uid, nome: p.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  };
}

/** O delegador de tarefas (a Central de tarefas e o correio), ao vivo. */
export function useTarefasDelegadas(): RepoTarefasDelegadas {
  useSyncExternalStore(assinarTesteDoInicio, versaoDoTesteDoInicio, versaoDoTesteDoInicio);
  const repo = repoDeTarefasDelegadas();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O chat com a IA do escritório, ao vivo (a disponibilidade, as conversas e as mensagens). */
export function useIA(): RepoIA {
  const repo = repoDaIA();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** O que é só da pessoa (a Minha página): as cobranças, as anotações e os arquivados da caixa de entrada, ao vivo. */
export function useRepoPessoal(): RepoPessoal {
  const repo = repoPessoal();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** A proteção do login, a equipe e as configurações do nads, ao vivo. */
export function useAcesso(): RepoAcesso {
  // os perfis fictícios do modo desenvolvedor entram e saem da equipe com as tarefas de exemplo (26/11/2026)
  useSyncExternalStore(assinarTesteDoInicio, versaoDoTesteDoInicio, versaoDoTesteDoInicio);
  const repo = repoDeAcesso();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os perfis fictícios e o "Agir como" (modo desenvolvedor, 26/11/2026): a troca de perfil no centro da tela. */
export function usePerfisDeTeste() {
  useSyncExternalStore(assinarTesteDoInicio, versaoDoTesteDoInicio, versaoDoTesteDoInicio);
  return { perfis: perfisFicticios(), agindo: agindoComoNoTeste(), agirComo: agirComoNoTeste, mudar: mudarPerfilFicticio };
}

/** Só a regra "presta serviços?" do Cadastro da empresa (null = não informado, ou o cadastro ainda não chegou). */
/** O Cadastro diz que a empresa tem cartão empresarial? (true, false ou null = não informado/ainda carregando) */
export function useCartaoEmpresarial(nome: string | null, codigo: number | null): boolean | null {
  const repo = repoDoCadastro();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  if (!nome || !repo.carregada(nome)) return null;
  return repo.cadastro(nome, codigo).cartaoEmpresarial ?? null;
}

/** O Cadastro diz que a empresa vende no cartão (a etapa Vendas no cartão, o Conciliadorzinho)? (true, false ou null) */
export function useVendeNoCartao(nome: string | null, codigo: number | null): boolean | null {
  const repo = repoDoCadastro();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  if (!nome || !repo.carregada(nome)) return null;
  return repo.cadastro(nome, codigo).vendeNoCartao ?? null;
}

/** As bandeiras da maquininha e a conta contábil de cada uma no Cadastro (a etapa Vendas no cartão; 21/12/2026): null = carregando. */
export function useMaquininhaDoCartao(nome: string | null, codigo: number | null): MaquininhaDoCartao | null {
  const repo = repoDoCadastro();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  if (!nome || !repo.carregada(nome)) return null;
  const c = repo.cadastro(nome, codigo);
  return { bandeiras: c.bandeirasDoCartao || [], contas: c.contasDasBandeiras || {}, fiscal: c.fiscal, contasDeVendas: c.contasDeVendas || {}, taxas: c.contasDoCartao?.taxas || '', caixa: c.contasDoCartao?.caixa || '', prestaServico: c.prestaServico ?? null };
}
export interface MaquininhaDoCartao {
  bandeiras: readonly empresas.cadastro.BandeiraDoCartao[];
  contas: Partial<Record<empresas.cadastro.BandeiraDoCartao, string>>;
  /** os parâmetros do Fiscal mudados no Cadastro (o Segmento vale junto com a planilha do Fiscal) */
  fiscal?: empresas.cadastro.ParametrosDoFiscal;
  /** a conta de vendas de cada segmento */
  contasDeVendas: Partial<Record<empresas.cadastro.SegmentoFiscal, string>>;
  /** a conta de taxas da maquininha e a do caixa (21/12/2026: tudo na primeira tela) */
  taxas: string;
  caixa: string;
  /** a empresa presta serviços? (o do Cadastro; false tira o segmento Serviço) */
  prestaServico: boolean | null;
}

/** O Cadastro diz que a empresa recebe liquidação de cobrança no caixa (o Creditor)? (true, false ou null) */
export function useCredLiquidacao(nome: string | null, codigo: number | null): boolean | null {
  const repo = repoDoCadastro();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  if (!nome || !repo.carregada(nome)) return null;
  return repo.cadastro(nome, codigo).credLiquidacao ?? null;
}

export function usePrestaServico(nome: string | null, codigo: number | null): boolean | null {
  const repo = repoDoCadastro();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  if (!nome || !repo.carregada(nome)) return null;
  return repo.cadastro(nome, codigo).prestaServico ?? null;
}

/**
 * Desenha de novo quando os regimes do Entregas chegam (o enquadramento e a Receita; 13/10/2026): quem mostra o regime ou
 * monta a rotina chama este gancho (t.regimeDaEmpresa já lê o que chegou).
 */
export function useRegimesDoEntregas(): void {
  useSyncExternalStore(assinarRegimesDoEntregas, versaoDosRegimesDoEntregas, () => null);
}

/** O mapa de uso do sistema (o interruptor ao vivo; os dias, lidos na hora). */
export function useUso(): RepoUso {
  const repo = repoDeUso();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

/** Os parcelamentos dos clientes (os do Entregas), ao vivo. */
export function useParcelamentos(): RepoParcelamentos {
  const repo = repoDeParcelamentos();
  useSyncExternalStore(repo.assinar, repo.versao, repo.versao);
  return repo;
}

