// De onde vêm os dados da Tarefas (VITE_FONTE):
//   "banco"    → o Firestore da Conferência, coleção `tarefas` (ver tarefas.firestore.ts), com a lista
//                de empresas do escritório; o check automático lê o que o Extrator guardou no banco;
//   "exemplos" → a lista de empresas do escritório com andamentos inventados (concluídas, em andamento,
//                paradas), neste navegador; nada vai para o banco. O check lê o Extrator de exemplo.
// Quem está trabalhando: no banco, o login com as contas do Entregas (entregas.firestore.ts, 30/09/2026);
// nos exemplos, a pessoa escolhe o nome na lista da equipe (não há login).
// O repositório e a sessão são criados uma vez, quando alguém abre a Tarefas. O do Cadastro, quando alguém abre o Cadastro.
import { demo, empresas, entregas, extrator, financeiro, formatos, tarefas, usuarios } from '@nads/core';
import { criarAcessoMemoria, type RepoAcesso } from './acesso';
import { criarAcessoFirestore } from './acesso.firestore';
import { criarDriveFirestore } from './drive.firestore';
import { criarSessaoEntregas, type SessaoEntregas } from './entregas.firestore';
import { criarGmailFirestore } from './gmail.firestore';
import { criarArquivadorMemoria, type RepoArquivador } from './arquivador';
import { criarFgtsMemoria, type RepoFgts } from './fgts';
import { criarFgtsFirestore } from './fgts.firestore';
import { criarAlterdataMemoria, type RepoAlterdata } from './alterdata';
import { criarAlterdataFirestore } from './alterdata.firestore';
import { criarSciMemoria, type RepoSci } from './sci';
import { criarSciFirestore } from './sci.firestore';
import { criarEnviosDpMemoria, type RepoEnviosDp } from './enviosDp';
import { criarEnviosDpFirestore } from './enviosDp.firestore';
import { criarLoteDpMemoria, type RepoLoteDp } from './loteDp';
import { criarLoteDpFirestore } from './loteDp.firestore';
import { criarBoletosFirestore } from './boletos.firestore';
import { criarLoteFiscalMemoria, type RepoLoteFiscal } from './loteFiscal';
import { criarLoteFiscalFirestore } from './loteFiscal.firestore';
import { criarEnvioPgdasMemoria, type RepoEnvioPgdas } from './envioPgdas';
import { criarEnvioPgdasFirestore } from './envioPgdas.firestore';
import { criarCartasFiscalMemoria, type RepoCartasFiscal } from './cartasFiscal';
import { criarCartasFiscalFirestore } from './cartasFiscal.firestore';
import { criarCaixaMemoria, type RepoCaixa } from './caixa';
import { criarCaixaFirestore } from './caixa.firestore';
import { criarHonorariosMemoria, type RepoHonorarios } from './honorarios';
import { criarBoletosMemoria, whatsappDoBoleto, type RepoBoletos } from './boletos';
import { criarHonorariosFirestore } from './honorarios.firestore';
import { criarContasPagarMemoria, type RepoContasPagar } from './contasPagar';
import { criarCarteiraMemoria, type RepoCarteira } from './carteira';
import { criarAnotacoesMemoria, type RepoAnotacoes } from './anotacoes';
import { criarAnotacoesFirestore } from './anotacoes.firestore';
import { criarCarteiraFirestore } from './carteira.firestore';
import { criarInsumosMemoria, type RepoInsumos } from './insumos';
import { criarInsumosFirestore } from './insumos.firestore';
import { criarPontoMemoria, type RepoPonto } from './ponto';
import { criarPontoFirestore } from './ponto.firestore';
import { criarContasPagarFirestore } from './contasPagar.firestore';
import { criarNfseMemoria, type RepoNfse } from './nfse';
import { criarNfseFirestore } from './nfse.firestore';
import { criarEntregasDeDocumentosMemoria, type RepoEntregasDeDocumentos } from './entregasDeDocumentos';
import { criarEntregasDeDocumentosFirestore } from './entregasDeDocumentos.firestore';
import { criarSiegMemoria, type RepoSieg } from './sieg';
import { criarSiegFirestore } from './sieg.firestore';
import { criarArquivadorFirestore } from './arquivador.firestore';
import { criarIAMemoria, type RepoIA } from './ia';
import { criarIAFirestore } from './ia.firestore';
import { criarFeedbackMemoria, type RepoFeedback } from './feedback';
import { criarCategoriasDpMemoria, type RepoCategoriasDp } from './categoriasDp';
import { criarControleTributosMemoria, type RepoControleTributos } from './controleTributos';
import { criarControleTributosFirestore } from './controleTributos.firestore';
import { criarReinfMemoria, type RepoReinf } from './reinf';
import { criarReinfFirestore } from './reinf.firestore';
import { criarControleContabilMemoria, type RepoControleContabil } from './controleContabil';
import { criarControleContabilFirestore } from './controleContabil.firestore';
import { criarForestryMemoria, type RepoForestry } from './forestry';
import { criarForestryFirestore } from './forestry.firestore';
import { criarFatorRMemoria, exemploDoFatorR, type RepoFatorR } from './fatorR';
import { criarFatorRFirestore } from './fatorR.firestore';
import { criarCategoriasDpFirestore } from './categoriasDp.firestore';
import { criarConfigSciMemoria, type RepoConfigSci } from './configSci';
import { criarConfigSciFirestore } from './configSci.firestore';
import { criarPlanosSciMemoria, type RepoPlanosSci } from './planosSci';
import { criarPlanosSciFirestore } from './planosSci.firestore';
import { criarRhNetMemoria, type RepoRhNet } from './rhNet';
import { criarRhNetFirestore } from './rhNet.firestore';
import { criarLegislacaoDpMemoria, type RepoLegislacaoDp } from './legislacaoDp';
import { criarArquivoFisicoMemoria, type RepoArquivoFisico } from './arquivoFisico';
import { criarArquivoFisicoFirestore } from './arquivoFisico.firestore';
import { criarInsightsMemoria, type RepoInsights } from './insights';
import { criarInsightsFirestore } from './insights.firestore';
import { criarLegislacaoDpFirestore } from './legislacaoDp.firestore';
import { criarAreaClienteMemoria, type RepoAreaCliente } from './areaCliente';
import { criarAreaClienteFirestore } from './areaCliente.firestore';
import { criarLcdprMemoria, type RepoLcdpr } from './lcdpr';
import { criarLcdprFirestore } from './lcdpr.firestore';
import { criarLancatudoMemoria, type RepoLancatudo } from './lancatudo';
import { criarLancatudoFirestore } from './lancatudo.firestore';
import { criarFeedbackFirestore } from './feedback.firestore';
import { criarAvisosFirestore } from './avisos.firestore';
import { criarAvisosMemoria, type RepoAvisos } from './avisos';
import { criarReunioesFirestore } from './reunioes.firestore';
import { criarReunioesMemoria, type RepoReunioes } from './reunioes';
import { criarEntradasMemoria, type RepoEntradas } from './administrativo';
import { criarTarefasDelegadasMemoria, type RepoTarefasDelegadas } from './tarefasDelegadas';
import { criarTarefasDelegadasFirestore } from './tarefasDelegadas.firestore';
import { criarUsoMemoria, type RepoUso } from './uso';
import { criarUsoFirestore } from './uso.firestore';
import { criarParcelamentosMemoria, type RepoParcelamentos } from './parcelamentos';
import { criarParcelamentosFirestore } from './parcelamentos.firestore';
import { criarPessoalMemoria, type RepoPessoal } from './pessoal';
import { criarPessoalFirestore } from './pessoal.firestore';
import { criarSaudeMemoria, type RepoSaude } from './saude';
import { criarSaudeFirestore } from './saude.firestore';
import { criarPainelRoboMemoria, type RepoPainelRobo } from './painelRobo';
import { criarPainelRoboFirestore } from './painelRobo.firestore';
import { ativarNoEntregas, nomearNoEntregas, balanceteNoEntregas, bytesDoCcmeiNoBanco, ccmeiNoBanco, clientesNoEntregas, conferenciaNoBanco, gravarLeituraDeContas, guardarCcmeiNoBanco, ouvirLeituraDeContas, portaCadastroFirestore, type CcmeiNoBanco } from './cadastro.firestore';
import { criarRepoTarefasFirestore, extratorNoBanco, type RepoTarefasFirestore } from './tarefas.firestore';
import { ligadoAoBanco } from '../../../comum/modoDesenvolvedor';
import { definirEmpresasExtras } from '../../../comum/empresaDaRota';
import { criarCofreMemoria, type RepoCofre } from './cofre';
import { criarCofreFirestore, certificadosDoRobo, gravarAvisoDeCertificados, ouvirAvisoDeCertificados } from './cofre.firestore';
import { criarAgentesMemoria, type RepoAgentes } from './agentes';
import { criarAgentesFirestore } from './agentes.firestore';
import { criarGuardadoFirestore } from './guardado.firestore';
import { ligarGuardadoRemoto } from '../../../comum/guardado';

export const noBanco = ligadoAoBanco(); // no modo desenvolvedor, os dados de exemplo (nada vai para o banco)

let repo: tarefas.RepoTarefas | null = null;
let sessao: SessaoEntregas | null = null;

/** O login do Entregas (só no banco; nos exemplos, null: a pessoa escolhe o nome). */
export function sessaoDaTarefas(): SessaoEntregas | null {
  if (!noBanco) return null;
  if (!sessao) sessao = criarSessaoEntregas();
  return sessao;
}

export function repoDaTarefas(): tarefas.RepoTarefas {
  // a empresa de teste (Personaly Company) fica neste navegador; o resto, no banco (ou nos exemplos)
  if (!repo) {
    const r = demo.tarefasComDemo(noBanco ? criarRepoTarefasFirestore(empresas.EMPRESAS_COM_DP) : tarefas.criarRepoTarefasMemoria({ empresas: empresas.EMPRESAS_COM_DP }));
    // a lista do escritório com as empresas cadastradas pelo nads (Cadastro › Nova empresa)
    const listar = r.listarEmpresas.bind(r);
    // sem as empresas desativadas no Cadastro (02/12/2026: "um botão para desativar uma empresa que já foi baixada"): saem
    // das listas e das rotinas; o Cadastro continua mostrando todas (lê a lista inteira)
    let cache: { base: readonly empresas.EmpresaDoEscritorio[]; novas: readonly empresas.EmpresaDoEscritorio[]; ver: number; junto: readonly empresas.EmpresaDoEscritorio[] } | null = null;
    r.listarEmpresas = () => {
      const base = listar();
      const novas = empresasNovas();
      const cad = repoDoCadastro();
      const ver = cad.versao();
      if (!cache || cache.base !== base || cache.novas !== novas || cache.ver !== ver) {
        const todas = novas.length ? [...base, ...novas] : base;
        const porId = cad.todos().porId;
        const ativas = todas.filter(e => !empresas.cadastro.empresaInativa(porId.get(formatos.slug(e.nome))));
        cache = { base, novas, ver, junto: ativas.length === todas.length ? todas : ativas };
      }
      return cache.junto;
    };
    definirEmpresasExtras(empresasNovas);
    // e no DP (17/12/2026: a 615 não aparecia no checklist do DP): as criadas pelo Cadastro, menos as desativadas
    empresas.usarEmpresasNovasNoDp(novasAtivas);
    // o regime do Cadastro › Empresa vale no lugar do da lista (13/10/2026): muda as etapas da rotina
    tarefas.usarRegimesDoCadastro(regimeNoCadastro);
    // as etapas que cada empresa tem de diferente (Cadastro › Obrigações, ficha E08)
    tarefas.usarAjustesDoCadastro(codigo => cadastroPorCodigo(codigo)?.etapas);
    // o "onde parou" da Tarefa também no banco (16/10/2026): no banco, sim; nos exemplos e no modo desenvolvedor, não
    if (noBanco) ligarGuardadoRemoto(criarGuardadoFirestore(() => quemPede()?.nome || ''));
    repo = r;
  }
  return repo;
}

let novasCache: { ver: number; lista: readonly empresas.EmpresaDoEscritorio[] } | null = null;
/** As empresas cadastradas pelo nads (no cadastro, com o regime), sem as que já estão na lista do escritório. */
export function empresasNovas(): readonly empresas.EmpresaDoEscritorio[] {
  const c = repoDoCadastro();
  const ver = c.versao();
  if (novasCache && novasCache.ver === ver) return novasCache.lista;
  const ja = new Set(empresas.EMPRESAS_COM_DP.map(e => e.nome));
  const lista = empresas.cadastro.empresasCadastradasNoNads(c.todos().porId.values()).filter(e => !ja.has(e.nome));
  novasCache = { ver, lista };
  return lista;
}

let ativasCache: { de: readonly empresas.EmpresaDoEscritorio[]; ver: number; lista: readonly empresas.EmpresaDoEscritorio[] } | null = null;
/** As empresas cadastradas pelo nads que não foram desativadas no Cadastro (a mesma lista enquanto nada muda). */
function novasAtivas(): readonly empresas.EmpresaDoEscritorio[] {
  const de = empresasNovas();
  const c = repoDoCadastro();
  const ver = c.versao();
  if (!ativasCache || ativasCache.de !== de || ativasCache.ver !== ver) {
    const porId = c.todos().porId;
    ativasCache = { de, ver, lista: de.filter(e => !empresas.cadastro.empresaInativa(porId.get(formatos.slug(e.nome)))) };
  }
  return ativasCache.lista;
}

let cadastrosCache: { ver: number; mapa: Map<number, empresas.cadastro.CadastroDaEmpresa> } | null = null;
// o regime que o Entregas tem (o enquadramento e a Receita; 13/10/2026): lido uma vez, dos mesmos clientes dos bancos
let regimesEntregas: ReadonlyMap<number, empresas.cadastro.RegimeDoEntregas> | null = null;
let pedidoRegimes: Promise<void> | null = null;
const ouvintesRegimes = new Set<() => void>();
function carregarRegimesDoEntregas(): void {
  if (pedidoRegimes) return;
  pedidoRegimes = clientesDoEntregas().then(docs => {
    regimesEntregas = empresas.cadastro.regimesDoEntregasPorCodigo(docs);
    for (const f of ouvintesRegimes) f();
  });
}
/** Para a tela desenhar de novo quando os regimes do Entregas chegam. */
export function assinarRegimesDoEntregas(f: () => void): () => void {
  carregarRegimesDoEntregas();
  ouvintesRegimes.add(f);
  return () => { ouvintesRegimes.delete(f); };
}
export const versaoDosRegimesDoEntregas = () => regimesEntregas;
/** O que o Entregas diz do regime da empresa (o enquadramento e a Receita), ou null. */
export function regimeNoEntregas(codigo: number | null | undefined): empresas.cadastro.RegimeDoEntregas | null {
  carregarRegimesDoEntregas();
  return codigo == null ? null : regimesEntregas?.get(codigo) || null;
}

/**
 * O regime da empresa fora da lista fixa: o escolhido no cadastro do nads; sem ele, o do Entregas (o enquadramento; sem
 * ele, a Receita quando diz Simples ou MEI). '' = vale o da lista do escritório.
 */
function regimeNoCadastro(codigo: number, competencia?: string): string {
  return regimeEscolhidoNoNads(codigo, competencia) || empresas.cadastro.regimeDoEntregas(regimeNoEntregas(codigo));
}

/**
 * O cadastro da empresa pelo código. Pelo nome (o cadastro é por nome): os dois códigos de uma empresa com o mesmo nome
 * (ex.: 358 e 359) seguem o mesmo cadastro.
 */
function cadastroPorCodigo(codigo: number): empresas.cadastro.CadastroDaEmpresa | undefined {
  const c = repoDoCadastro();
  const ver = c.versao();
  if (!cadastrosCache || cadastrosCache.ver !== ver) {
    const porId = c.todos().porId;
    const mapa = new Map<number, empresas.cadastro.CadastroDaEmpresa>();
    for (const e of [...empresas.EMPRESAS_COM_DP, ...empresasNovas()]) {
      const x = e.codigo != null ? porId.get(formatos.slug(e.nome)) : undefined;
      if (x && e.codigo != null) mapa.set(e.codigo, x);
    }
    cadastrosCache = { ver, mapa };
  }
  return cadastrosCache.mapa.get(codigo);
}

/** O regime escolhido no cadastro da empresa no nads ('' = nenhum); com a competência, o daquele mês (ficha E10). */
function regimeEscolhidoNoNads(codigo: number, competencia?: string): string {
  const x = cadastroPorCodigo(codigo);
  if (!x) return '';
  return competencia ? empresas.cadastro.regimeNaCompetencia(x, competencia) : empresas.cadastro.regimeDoCadastro(x);
}

/** Os erros do banco (salvar/ler) vão para o toast da tela. */
export function avisarErrosDoBanco(r: tarefas.RepoTarefas, aviso: (mensagem: string) => void): void {
  if (noBanco) (r as RepoTarefasFirestore).definirAviso(aviso);
}

/** O que o Extrator guardou da empresa (arquivos e bancos adicionados), para o check automático e a página da empresa. */
export async function extratorDaEmpresa(nome: string): Promise<extrator.EmpresaExtrator> {
  if (demo.ehEmpresaDemo(nome)) return demo.extratorDaDemo();
  if (noBanco) return extratorNoBanco(nome);
  // exemplos: o Extrator de exemplo guarda neste navegador; lê de novo a cada conferência
  return extrator.criarRepoExtratorMemoria({ exemplos: true }).obter(nome) || extrator.empresaNova(nome);
}

let cadastro: empresas.cadastro.RepoCadastro | null = null;

/**
 * O Cadastro (contas bancárias, plano de contas, contas padrão): no banco, a coleção `cadastro` do Entregas
 * (ver cadastro.firestore.ts); nos exemplos, neste navegador.
 */
export function repoDoCadastro(): empresas.cadastro.RepoCadastro {
  if (!cadastro) {
    cadastro = noBanco
      ? empresas.cadastro.criarRepoCadastro(demo.portaCadastroComDemo(portaCadastroFirestore()), false)
      : empresas.cadastro.criarRepoCadastro(demo.portaCadastroComDemo(empresas.cadastro.portaCadastroMemoria()), true);
    // a razão social trocada no Cadastro › Empresa (13/11/2026) vale para mostrar e buscar; a chave continua o nome
    const c = cadastro;
    empresas.usarRazoesSociais(nome => c.todos().porId.get(formatos.slug(nome))?.razaoSocial?.atual || '');
  }
  return cadastro;
}

/** O documento da empresa na Conferência (para montar o plano pelo balancete). Nos exemplos, não há. */
export async function conferenciaDaEmpresa(nome: string): Promise<Record<string, unknown> | null> {
  return noBanco && !demo.ehEmpresaDemo(nome) ? conferenciaNoBanco(nome) : null;
}

/** O balancete de Clientes › Balancetes do Entregas (para montar o plano). Nos exemplos, não há. */
export async function balanceteDoEntregas(codigo: number | null): Promise<Record<string, unknown> | null> {
  return noBanco && codigo != null && codigo !== demo.EMPRESA_DEMO.codigo ? balanceteNoEntregas(codigo) : null;
}

/** Clientes de exemplo do Entregas (os bancos que o robô teria aprendido; o 292 com a Receita discordando do regime). */
const CLIENTES_EXEMPLO: Record<string, unknown>[] = [
  { codigoOrigem: '292', enquadramento: 'Presumido', documento: '11.222.333/0001-81', nomeFantasia: 'Exemplo Comércio', inscricaoEstadual: '001.234.567.0089', cidade: 'Montes Claros/MG',
    receita: { simples: true, razaoSocial: 'EXEMPLO COMERCIO DE ALIMENTOS LTDA', situacao: 'ATIVA', situacaoDesde: '2015-03-02', cnae: '4721-1/02',
      cnaeDescricao: 'Padaria e confeitaria com predominância de revenda', naturezaJuridica: '206-2 - Sociedade Empresária Limitada', porte: 'ME',
      abertura: '2015-03-02', endereco: 'Rua Exemplo, 100, Centro, Montes Claros/MG', socios: ['FULANO DE TAL', 'BELTRANA DA SILVA'], conferidoEm: '2026-10-01T10:00:00Z' },
    bancos: ['sicoob', 'bb'], contasBancarias: [{ banco: 'sicoob', agencia: '3144-5', conta: '12.345-6' }] },
  { codigoOrigem: '14', bancos: ['itau'], contasBancarias: [{ banco: 'itau', agencia: '0412', conta: '99887-7' }] },
  { codigoOrigem: '58', bancos: ['sicoob', 'nubank'], telefone: '(11) 99999-0000' },
];

let docsDoEntregas: Promise<Record<string, unknown>[]> | null = null;
let doEntregas: Promise<Map<number, empresas.cadastro.BancosDoEntregas>> | null = null;
let contatosEntregas: Promise<Map<number, empresas.cadastro.ContatoDoEntregas>> | null = null;
let dadosEntregas: Promise<Map<number, empresas.cadastro.DadosDaEmpresaNoEntregas>> | null = null;

/** Os dados da empresa que o Entregas tem (o CNPJ, o cadastro e a Receita), por código (14/10/2026). Os mesmos documentos. */
export function dadosDaEmpresaNoEntregas(): Promise<Map<number, empresas.cadastro.DadosDaEmpresaNoEntregas>> {
  if (!dadosEntregas) dadosEntregas = clientesDoEntregas().then(docs => empresas.cadastro.dadosDaEmpresaNoEntregasPorCodigo(docs)).catch(() => new Map());
  return dadosEntregas;
}

/** Liga ou desliga a empresa no Entregas pelo código (o Desativar do Cadastro, 02/12/2026); nos exemplos, nada muda. */
/** A razão social trocada no Cadastro vira o nome do cliente no Entregas. Nos exemplos, nada. */
export function nomearEmpresaNoEntregas(codigo: number, nome: string): Promise<number> {
  return noBanco ? nomearNoEntregas(codigo, nome) : Promise.resolve(0);
}

export function ativarEmpresaNoEntregas(codigo: number, ativo: boolean): Promise<number> {
  return noBanco ? ativarNoEntregas(codigo, ativo) : Promise.resolve(0);
}

/** Os clientes do Entregas (só leitura), lidos uma vez por sessão e usados pelos bancos e pelo contato (falha = vazio). */
function clientesDoEntregas(): Promise<Record<string, unknown>[]> {
  if (!docsDoEntregas) docsDoEntregas = (noBanco ? clientesNoEntregas() : Promise.resolve(CLIENTES_EXEMPLO)).catch(() => []);
  return docsDoEntregas;
}

// o CCMEI do MEI (01/12/2026): no banco, cadastro/{slug}/documentos/ccmei; no modo desenvolvedor, só nesta aba
export type { CcmeiNoBanco };
const ccmeisDeExemplo = new Map<string, { info: CcmeiNoBanco; bytes: Uint8Array }>();
export function guardarCcmei(nome: string, a: { nome: string; bytes: Uint8Array }, cnpj: string, por: string): Promise<void> {
  if (noBanco) return guardarCcmeiNoBanco(nome, a, cnpj, por);
  ccmeisDeExemplo.set(formatos.slug(nome), { info: { arquivo: a.nome, tamanho: a.bytes.length, cnpj, enviadoEm: new Date().toISOString(), enviadoPor: por }, bytes: a.bytes });
  return Promise.resolve();
}
export function ccmeiDaEmpresa(nome: string): Promise<CcmeiNoBanco | null> {
  return noBanco ? ccmeiNoBanco(nome) : Promise.resolve(ccmeisDeExemplo.get(formatos.slug(nome))?.info ?? null);
}
export function bytesDoCcmei(nome: string): Promise<Uint8Array> {
  if (noBanco) return bytesDoCcmeiNoBanco(nome);
  const x = ccmeisDeExemplo.get(formatos.slug(nome));
  return x ? Promise.resolve(x.bytes) : Promise.reject(new Error('O CCMEI não está salvo.'));
}

/** Os bancos que o Entregas já sabe de cada cliente, por código do ERP (lido uma vez por sessão; falha = vazio). */
export function bancosDoEntregas(): Promise<Map<number, empresas.cadastro.BancosDoEntregas>> {
  if (!doEntregas) doEntregas = clientesDoEntregas().then(docs => empresas.cadastro.bancosDoEntregasPorCodigo(docs)).catch(() => new Map());
  return doEntregas;
}

/**
 * O e-mail e o WhatsApp que o Entregas já tem de cada cliente, por código do ERP (Vitor, 08/10/2026): o Mandei usa quando o
 * Cadastro do nads não tem. Os mesmos documentos dos bancos (sem leitura nova).
 */
export function contatosDoEntregas(): Promise<Map<number, empresas.cadastro.ContatoDoEntregas>> {
  if (!contatosEntregas) contatosEntregas = clientesDoEntregas().then(docs => empresas.cadastro.contatosDoEntregasPorCodigo(docs)).catch(() => new Map());
  return contatosEntregas;
}

/**
 * O interruptor do robô que lê a agência e a conta dos extratos (no banco: config/indiceDrive.contas do Entregas;
 * nos exemplos, só neste navegador enquanto a página está aberta).
 */
let leituraExemplo = true;
const ouvintesExemplo = new Set<(ligado: boolean) => void>();
export function ouvirLeituraDoRobo(aoMudar: (ligado: boolean) => void, aoFalhar: (err: Error) => void): () => void {
  if (noBanco) return ouvirLeituraDeContas(aoMudar, aoFalhar);
  ouvintesExemplo.add(aoMudar);
  aoMudar(leituraExemplo);
  return () => { ouvintesExemplo.delete(aoMudar); };
}
export async function gravarLeituraDoRobo(ligado: boolean): Promise<void> {
  if (noBanco) return gravarLeituraDeContas(ligado);
  leituraExemplo = ligado;
  for (const f of ouvintesExemplo) f(ligado);
}

/** Quem está logado (vai nos pedidos ao robô do Entregas). */
export function quemPede(): entregas.Quem | null {
  const u = sessaoDaTarefas()?.estado().usuario;
  return u ? { nome: u.nome, uid: u.uid, email: u.email } : null;
}

let drive: entregas.RepoDriveDoEntregas | null = null;
let gmail: entregas.RepoGmailDoEntregas | null = null;

/** O Drive do escritório pelo robô do Entregas (o mapa das pastas e os pedidos de abrir e baixar). */
export function repoDoDrive(): entregas.RepoDriveDoEntregas {
  if (!drive) drive = noBanco ? criarDriveFirestore(quemPede) : entregas.criarDriveDoEntregasMemoria();
  return drive;
}

/** A caixa do robô do Gmail (o que ele viu e a fila de pedidos). */
export function repoDoGmail(): entregas.RepoGmailDoEntregas {
  if (!gmail) {
    const mes = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    gmail = noBanco ? criarGmailFirestore(quemPede, mes) : entregas.criarGmailDoEntregasMemoria();
  }
  return gmail;
}

let saude: RepoSaude | null = null;

/** A saúde do robô do Entregas (Cadastro › Configurações). */
export function repoDaSaude(): RepoSaude {
  if (!saude) saude = noBanco ? criarSaudeFirestore() : criarSaudeMemoria();
  return saude;
}

let painelRobo: RepoPainelRobo | null = null;

/** O painel do robô (Cadastro › Painel do robô, 21/10/2026): os dois robôs, as filas, a atividade e o que foi arquivado. */
export function repoDoPainelRobo(): RepoPainelRobo {
  if (!painelRobo) painelRobo = noBanco ? criarPainelRoboFirestore() : criarPainelRoboMemoria();
  return painelRobo;
}

let pessoal: RepoPessoal | null = null;

/** O que é só da pessoa (a Minha página): as cobranças dela, as anotações e o que ela arquivou na caixa de entrada. */
export function repoPessoal(): RepoPessoal {
  if (!pessoal) {
    pessoal = noBanco ? criarPessoalFirestore(() => { const q = quemPede(); return q ? { uid: q.uid, email: q.email } : null; }) : criarPessoalMemoria();
  }
  return pessoal;
}

let anotacoesRepo: RepoAnotacoes | null = null;
/** As Anotações (21/12/2026, o rascunho estilo Notion): as páginas da pessoa, em usuarios/{uid}/rascunhos; nos exemplos, na memória. */
export function repoDasAnotacoes(): RepoAnotacoes {
  if (!anotacoesRepo) anotacoesRepo = noBanco ? criarAnotacoesFirestore(() => { const q = quemPede(); return q ? { uid: q.uid } : null; }) : criarAnotacoesMemoria();
  return anotacoesRepo;
}

let cofreRepo: RepoCofre | null = null;

/** O cofre de senhas gov.br e certificados (07/10/2026). */
/**
 * Os certificados do cofre que pedem atenção (o resumo do robô, robo/certificados), para a faixa do admin (19/10/2026).
 * Nos exemplos: um vencido e um vencendo.
 */
let avisoExemplo = true;
const ouvintesDoAviso = new Set<(ligado: boolean) => void>();
/** O aviso de certificado vencendo ligado ou não (config/avisoCertificados; nos exemplos, na memória). */
export function ouvirAvisoDeCertificadosLigado(chegou: (ligado: boolean) => void): () => void {
  if (noBanco) return ouvirAvisoDeCertificados(chegou);
  ouvintesDoAviso.add(chegou);
  chegou(avisoExemplo);
  return () => { ouvintesDoAviso.delete(chegou); };
}
export async function ligarAvisoDeCertificados(ligado: boolean): Promise<void> {
  if (noBanco) return gravarAvisoDeCertificados(ligado, quemPede()?.nome || '');
  avisoExemplo = ligado;
  for (const f of ouvintesDoAviso) f(ligado);
}

export async function certificadosParaOAviso(): Promise<{ empresa: string; codigo: number | null; validade: string }[]> {
  if (noBanco) return (await certificadosDoRobo().catch(() => null))?.atencao || [];
  const dia = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  return [{ empresa: 'EMPRESA EXEMPLO VENCIDA LTDA', codigo: 901, validade: dia(-4) }, { empresa: 'EMPRESA EXEMPLO VENCENDO LTDA', codigo: 902, validade: dia(12) }];
}

export function repoDoCofre(): RepoCofre {
  if (!cofreRepo) {
    cofreRepo = noBanco ? criarCofreFirestore(() => { const q = quemPede(); return q ? { uid: q.uid, nome: q.nome } : null; })
      : criarCofreMemoria(() => { try { const n = localStorage.getItem('nads-tarefas-operador'); return n ? { uid: n, nome: n } : null; } catch { return null; } });
  }
  return cofreRepo;
}

let sieg: RepoSieg | null = null;

/** O SIEG no Fiscal: as notas do mês e a sequência das saídas (o robô do PC do escritório). */
export function repoDoSieg(): RepoSieg {
  if (!sieg) sieg = noBanco ? criarSiegFirestore(() => { const q = quemPede(); return q ? { nome: q.nome, uid: q.uid } : null; }) : criarSiegMemoria();
  return sieg;
}

let fgts: RepoFgts | null = null;

/** O FGTS Digital pelo robô da nuvem (07/10/2026): os pedidos de guia do DP e o estado do robô. */
export function repoDoFgts(): RepoFgts {
  if (!fgts) fgts = noBanco ? criarFgtsFirestore(() => { const q = quemPede(); return q ? { nome: q.nome, uid: q.uid } : null; }) : criarFgtsMemoria();
  return fgts;
}

let alterdata: RepoAlterdata | null = null;

/** O balancete e o razão do Alterdata pelo robô do servidor (04/11/2026): os pedidos mensais de cada empresa. */
export function repoDoAlterdata(): RepoAlterdata {
  if (!alterdata) alterdata = noBanco ? criarAlterdataFirestore(() => { const q = quemPede(); return q ? { nome: q.nome, uid: q.uid } : null; }) : criarAlterdataMemoria();
  return alterdata;
}

let sci: RepoSci | null = null;

/** O balancete e o razão do SCI lidos do banco Firebird pelo robô do servidor (02/12/2026): os pedidos de cada empresa. */
export function repoDoSci(): RepoSci {
  if (!sci) sci = noBanco ? criarSciFirestore(() => { const q = quemPede(); return q ? { nome: q.nome, uid: q.uid } : null; }) : criarSciMemoria();
  return sci;
}

let enviosDp: RepoEnviosDp | null = null;

/** O DP › Envios (27/10/2026): os documentos do DP de cada mês nas pastas e os envios aos clientes pelo robô da nuvem. */
export function repoDeEnviosDp(): RepoEnviosDp {
  if (!enviosDp) enviosDp = noBanco ? criarEnviosDpFirestore(quemPede) : criarEnviosDpMemoria();
  return enviosDp;
}

let loteDp: RepoLoteDp | null = null;

/** O lote do DP › Envios (28/10/2026): os arquivos que a tela sobe, lidos pelo robô, revisados e disparados por cliente. */
export function repoDoLoteDp(): RepoLoteDp {
  if (!loteDp) loteDp = noBanco ? criarLoteDpFirestore(quemPede) : criarLoteDpMemoria();
  return loteDp;
}

let loteFiscal: RepoLoteFiscal | null = null;

/**
 * O lote de guias do Fiscal › Relatório › Enviar guias (03/11/2026): as guias que a tela sobe, lidas pelo robô, revisadas e
 * disparadas por cliente; o robô preenche o Relatório. Nos exemplos, o disparo preenche o controle de tributos da memória.
 */
export function repoDoLoteFiscal(): RepoLoteFiscal {
  if (!loteFiscal) loteFiscal = noBanco ? criarLoteFiscalFirestore(quemPede) : criarLoteFiscalMemoria(repoDoControleTributos);
  return loteFiscal;
}

let envioPgdas: RepoEnvioPgdas | null = null;

/** O envio do relatório do PGDAS-D ao cliente (Fiscal › Relatório › Extratos do PGDAS-D, 16/12/2026): os PDFs que a tela desenhou, mandados pelo robô (em modo teste, só ao escritório). */
export function repoDoEnvioPgdas(): RepoEnvioPgdas {
  if (!envioPgdas) envioPgdas = noBanco ? criarEnvioPgdasFirestore(quemPede) : criarEnvioPgdasMemoria();
  return envioPgdas;
}

let cartasDoFiscal: RepoCartasFiscal | null = null;

/** Fiscal › Cartas (12/11/2026): a Carta de balanço (pedidos ao robô) e o Checklist mensal (o que o robô mandou). */
export function repoDasCartasDoFiscal(): RepoCartasFiscal {
  if (!cartasDoFiscal) cartasDoFiscal = noBanco ? criarCartasFiscalFirestore(quemPede) : criarCartasFiscalMemoria();
  return cartasDoFiscal;
}

let notasFiscais: RepoNfse | null = null;

/** O emissor de NFS-e do financeiro (15/10/2026): as notas de honorários, a configuração e o token, emitidas pelo robô da nuvem. */
export function repoDeNfse(): RepoNfse {
  if (!notasFiscais) notasFiscais = noBanco ? criarNfseFirestore(() => { const q = quemPede(); return q ? { nome: q.nome, uid: q.uid } : null; }) : criarNfseMemoria();
  return notasFiscais;
}

let caixa: RepoCaixa | null = null;

/** O caixa e o plano de contas do financeiro (19/10/2026): o Movimento de Caixa e o Plano de Contas que vieram do Toriba. */
export function repoDoCaixa(): RepoCaixa {
  if (!caixa) caixa = noBanco ? criarCaixaFirestore() : criarCaixaMemoria();
  return caixa;
}

let honorarios: RepoHonorarios | null = null;

/** Os honorários dos clientes (19/10/2026, fase 2 do Financeiro): os contratos e os recebimentos por competência. */
let boletos: RepoBoletos | null = null;
/** O lote de boletos de honorários (10/11/2026): no banco, financeiroBoletos; nos exemplos, nada grava. */
export function repoDeBoletos(): RepoBoletos {
  if (!boletos) boletos = noBanco ? criarBoletosFirestore(quemPede, emailsDoContrato, whatsappDoContrato) : criarBoletosMemoria();
  return boletos;
}

/**
 * Para quem vai o boleto (10/11/2026): o e-mail do Cadastro do nads e os outros dele (contato.outrosEmails); sem nenhum, o
 * do Entregas (clientes, pelo código). Só os que parecem e-mail.
 */
async function emailsDoContrato(c: financeiro.ContratoDeHonorario): Promise<string[]> {
  const codigo = Number(c.codigo);
  if (!Number.isInteger(codigo) || codigo <= 0) return [];
  const empresa = [...empresas.EMPRESAS_COM_DP, ...empresasNovas()].find(x => x.codigo === codigo);
  const cad = await repoDoCadastro().obter(empresa?.nome || c.nome, codigo).catch(() => null);
  const doNads = [cad?.contato?.email || '', ...(cad?.contato?.outrosEmails || [])];
  const todos = doNads.some(x => x.trim()) ? doNads : [(await contatosDoEntregas()).get(codigo)?.email || ''];
  return financeiro.separarEmails(todos.join(' ')).filter(financeiro.emailValido);
}

/** O WhatsApp do cliente do boleto (30/12/2026), das listas que a tela já lê: '' = falta; null = não deu para saber. */
async function whatsappDoContrato(c: financeiro.ContratoDeHonorario): Promise<string | null> {
  return whatsappDoBoleto(c, repoDoCadastro().todos(), await clientesDoEntregas());
}

export function repoDeHonorarios(): RepoHonorarios {
  if (!honorarios) honorarios = noBanco ? criarHonorariosFirestore() : criarHonorariosMemoria();
  return honorarios;
}

let carteiraRepo: RepoCarteira | null = null;

// o ⚡ das Comissões da equipe no modo desenvolvedor (13/11/2026: "SEMPRE desenvolver formas de preenchimento de dados
// ficticios"): enquanto ligado, a Carteira vem da memória (com ou sem a % própria de exemplo), nada vai para o banco
const testeDaCarteira: { repo: RepoCarteira | null; insumos: RepoInsumos | null; oculta: boolean; ver: number } = { repo: null, insumos: null, oculta: false, ver: 0 };
const ouvintesDaCarteira = new Set<() => void>();
export const assinarTesteDaCarteira = (f: () => void) => { ouvintesDaCarteira.add(f); return () => { ouvintesDaCarteira.delete(f); }; };
export const versaoDoTesteDaCarteira = () => testeDaCarteira.ver;
export const testeDaCarteiraLigado = () => ({ comissoes: !!testeDaCarteira.repo, oculta: testeDaCarteira.oculta });

/**
 * Liga os exemplos da Carteira inteira (13/11/2026: "coloca dados testes para a carteira, por favor, todos os tipos"): as
 * comissões (lançada, aprovada, recusada e paga), os holerites e os pagamentos e os insumos (impressão, envelope e caixa, do
 * Cadastro e avulsos). oculta: quem está registra a comissão escondida (16/11/2026). false desliga (volta ao que estava).
 */
export function ligarTesteDaCarteira(ligar: false | 'comissoes' | 'oculta') {
  testeDaCarteira.repo = ligar ? criarCarteiraMemoria(quemDasTarefas, ligar === 'oculta') : null;
  testeDaCarteira.insumos = ligar ? criarInsumosMemoria(quemDasTarefas) : null;
  testeDaCarteira.oculta = ligar === 'oculta';
  testeDaCarteira.ver++;
  for (const f of ouvintesDaCarteira) f();
}

/** A Carteira (12/11/2026): as comissões, as finanças, os holerites e as contas ligadas à pessoa; e o lado do Financeiro. */
export function repoDaCarteira(): RepoCarteira {
  if (testeDaCarteira.repo) return testeDaCarteira.repo;
  if (!carteiraRepo) carteiraRepo = noBanco ? criarCarteiraFirestore(quemDasTarefas) : criarCarteiraMemoria(quemDasTarefas);
  return carteiraRepo;
}

let pontoRepo: RepoPonto | null = null;

/** O Ponto do escritório (07/12/2026). */
export function repoDoPonto(): RepoPonto {
  if (!pontoRepo) pontoRepo = noBanco ? criarPontoFirestore(quemDasTarefas) : criarPontoMemoria(quemDasTarefas);
  return pontoRepo;
}

let insumosRepo: RepoInsumos | null = null;

/** Os Insumos da Carteira (12/11/2026): impressões, pastas, envelopes e caixas de cada pessoa, por cliente. */
export function repoDosInsumos(): RepoInsumos {
  if (testeDaCarteira.insumos) return testeDaCarteira.insumos;
  if (!insumosRepo) insumosRepo = noBanco ? criarInsumosFirestore(quemDasTarefas) : criarInsumosMemoria(quemDasTarefas);
  return insumosRepo;
}

let contasPagar: RepoContasPagar | null = null;

/** As contas a pagar do escritório (28/10/2026: "o Contas a Pagar do Toriba, no nads"): os fornecedores e as contas. */
export function repoDeContasPagar(): RepoContasPagar {
  if (!contasPagar) contasPagar = noBanco ? criarContasPagarFirestore() : criarContasPagarMemoria();
  return contasPagar;
}

let entregasDeDocumentos: RepoEntregasDeDocumentos | null = null;

/** A entrega de documentos aos clientes (16/10/2026): a rota e o painel do Entregas, nos mesmos documentos de lá. */
export function repoDeEntregasDeDocumentos(): RepoEntregasDeDocumentos {
  if (!entregasDeDocumentos) entregasDeDocumentos = noBanco ? criarEntregasDeDocumentosFirestore(() => { const u = sessaoDaTarefas()?.estado().usuario; return u ? { nome: u.nome, papeis: [...u.papeis] } : null; }) : criarEntregasDeDocumentosMemoria();
  return entregasDeDocumentos;
}

let agentes: RepoAgentes | null = null;

/** O painel dos agentes do Claude Code (14/10/2026): os computadores cadastrados (painelMaquinas) e as conversas que cada um grava; só o admin. */
export function repoDosAgentes(): RepoAgentes {
  if (!agentes) agentes = noBanco ? criarAgentesFirestore() : criarAgentesMemoria();
  return agentes;
}

let arquivador: RepoArquivador | null = null;

/** O "Arquivar agora" (o arquivador do PC do escritório, o mesmo das Pendências do Entregas). */
export function repoDoArquivador(): RepoArquivador {
  if (!arquivador) {
    arquivador = noBanco ? criarArquivadorFirestore(() => { const q = quemPede(); return q ? { nome: q.nome, uid: q.uid } : null; })
      : criarArquivadorMemoria(() => { try { const n = localStorage.getItem('nads-tarefas-operador'); return n ? { nome: n } : null; } catch { return null; } });
  }
  return arquivador;
}

let ia: RepoIA | null = null;

/** O chat com a IA do escritório (o mesmo do Entregas: conversasIA, respondido pelo robô). */
let feedback: RepoFeedback | null = null;

/** Os feedbacks (o print e o que melhorar): no banco, a coleção feedbacks do Entregas; nos exemplos, na memória. */
export function repoDeFeedback(): RepoFeedback {
  if (!feedback) {
    feedback = noBanco
      ? criarFeedbackFirestore(() => { const q = quemPede(); return q ? { uid: q.uid, email: q.email, nome: q.nome } : null; })
      : criarFeedbackMemoria(() => { try { return localStorage.getItem('nads-tarefas-operador') || ''; } catch { return ''; } });
  }
  return feedback;
}

// o ⚡ do Início no modo desenvolvedor (10/11/2026; "em todas as telas, no modo desenvolvedor, a opção de nutrir com dados de
// teste"): enquanto ligado, as tarefas e os avisos vêm da memória, nada vai para o banco, e somem ao recarregar
const teste: { tarefas: RepoTarefasDelegadas | null; avisos: RepoAvisos | null; reunioes: RepoReunioes | null; ver: number } = { tarefas: null, avisos: null, reunioes: null, ver: 0 };
const ouvintesDoTeste = new Set<() => void>();

export type DadosDeTesteDoInicio = 'tarefas' | 'avisos';
export const assinarTesteDoInicio = (f: () => void) => { ouvintesDoTeste.add(f); return () => { ouvintesDoTeste.delete(f); }; };
export const versaoDoTesteDoInicio = () => teste.ver;
export const testeDoInicioLigado = (q: DadosDeTesteDoInicio) => !!teste[q];

/** Liga ou desliga os dados de teste do Início (desligar volta ao que estava na tela). */
export function ligarTesteDoInicio(q: DadosDeTesteDoInicio, ligar: boolean) {
  // os avisos de exemplo levam junto as reuniões de exemplo (as Notificações do Início novo)
  if (q === 'avisos') { teste.avisos = ligar ? criarAvisosMemoria(true) : null; teste.reunioes = ligar ? criarReunioesMemoria(quemDasTarefas, true) : null; }
  else { teste.tarefas = ligar ? criarTarefasDelegadasMemoria(() => agindoComo || quemDasTarefas(), true) : null; if (!ligar) agindoComo = null; }
  teste.ver++;
  for (const f of ouvintesDoTeste) f();
}

/**
 * Os dois perfis fictícios do modo desenvolvedor (26/11/2026: "No modo desenvolvedor coloca uma funcao de 2 usuarios ficticios,
 * onde eu posso escolher o setor e a hierarquia"; "ai eu posso alterar entre os perfis"; "E ser duas pessoas diferentes vendo o
 * nads"): ficam neste navegador e entram na equipe só com as tarefas de exemplo ligadas (nada vai para o banco).
 */
export interface PerfilFicticio { uid: string; nome: string; departamento: usuarios.Departamento; nivel: usuarios.Nivel }
// o modo convidado (26/11/2026: "O modo guest, apos ligar o desenvolvedor, fica 2 convidados no modo desenvolvedor")
const CHAVE_DOS_FICTICIOS = 'nads-dev-convidados';
const FICTICIOS_PADRAO: readonly PerfilFicticio[] = [
  { uid: 'convidado-1', nome: 'Convidado 1', departamento: 'contabil', nivel: 'pleno' },
  { uid: 'convidado-2', nome: 'Convidado 2', departamento: 'fiscal', nivel: 'junior' },
];
let ficticios: PerfilFicticio[] = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_DOS_FICTICIOS) || 'null') as PerfilFicticio[] | null;
    if (Array.isArray(v) && v.length === 2) return FICTICIOS_PADRAO.map((p, i) => ({ ...p, ...v[i], uid: p.uid }));
  } catch { /* sem storage */ }
  return FICTICIOS_PADRAO.map(p => ({ ...p }));
})();
export const perfisFicticios = (): readonly PerfilFicticio[] => ficticios;
/** Muda o nome, o setor ou a hierarquia de um perfil fictício (e o "Agir como", se for ele). */
export function mudarPerfilFicticio(uid: string, mudar: Partial<Omit<PerfilFicticio, 'uid'>>) {
  ficticios = ficticios.map(p => (p.uid === uid ? { ...p, ...mudar, nome: (mudar.nome ?? p.nome).slice(0, 40) || p.nome } : p));
  try { localStorage.setItem(CHAVE_DOS_FICTICIOS, JSON.stringify(ficticios)); } catch { /* sem storage */ }
  if (agindoComo?.uid === uid) { const p = ficticios.find(x => x.uid === uid)!; agindoComo = { uid: p.uid, nome: p.nome }; }
  teste.ver++;
  for (const f of ouvintesDoTeste) f();
}
/** A pessoa fictícia como alguém da equipe. */
const comoUsuario = (p: PerfilFicticio): usuarios.Usuario => ({ uid: p.uid, nome: p.nome, email: '', departamento: p.departamento, nivel: p.nivel, papeis: [], ativo: true, fotoPerfil: null });

/**
 * O "Agir como" das tarefas de teste (26/11/2026: "quero simular a rotina de requerer documentos, por parte de quem ta pedindo e por
 * parte de quem ta recebendo"): com as tarefas de exemplo ligadas, o Início passa a ser o de outra pessoa da equipe (só na memória;
 * nada vai para o banco). null = volta a ser quem entrou.
 */
let agindoComo: { uid: string; nome: string } | null = null;
export const agindoComoNoTeste = () => agindoComo;
export function agirComoNoTeste(p: { uid: string; nome: string } | null) {
  // ser um perfil fictício liga as tarefas de exemplo: ele só existe na memória
  if (p && !teste.tarefas && ficticios.some(f => f.uid === p.uid)) teste.tarefas = criarTarefasDelegadasMemoria(() => agindoComo || quemDasTarefas(), true);
  agindoComo = teste.tarefas ? p : null;
  teste.ver++;
  for (const f of ouvintesDoTeste) f();
}

// o Administrativo (13/11/2026, protótipo do modo desenvolvedor): as entradas de clientes só na memória; o ⚡ troca pelas de exemplo
let entradas: RepoEntradas | null = null;
let entradasDeTeste: RepoEntradas | null = null;
const ouvintesDasEntradas = new Set<() => void>();
let versaoDasEntradas = 0;
export const assinarTesteDasEntradas = (f: () => void) => { ouvintesDasEntradas.add(f); return () => { ouvintesDasEntradas.delete(f); }; };
export const versaoDoTesteDasEntradas = () => versaoDasEntradas;
export const testeDasEntradasLigado = () => !!entradasDeTeste;
export function ligarTesteDasEntradas(ligar: boolean) {
  entradasDeTeste = ligar ? criarEntradasMemoria(true) : null;
  versaoDasEntradas++;
  for (const f of ouvintesDasEntradas) f();
}
export function repoDasEntradas(): RepoEntradas {
  if (entradasDeTeste) return entradasDeTeste;
  if (!entradas) entradas = criarEntradasMemoria();
  return entradas;
}

let avisos: RepoAvisos | null = null;

/** O mural de avisos do escritório (o Início): no banco, a coleção nadsAvisos do Entregas; nos exemplos, na memória. */
export function repoDeAvisos(): RepoAvisos {
  if (teste.avisos) return teste.avisos;
  if (!avisos) avisos = noBanco ? criarAvisosFirestore() : criarAvisosMemoria();
  return avisos;
}

let reunioes: RepoReunioes | null = null;

/** As reuniões das Notificações (13/11/2026): no banco, a coleção nadsReunioes do Entregas; nos exemplos, na memória. */
export function repoDeReunioes(): RepoReunioes {
  if (teste.reunioes) return teste.reunioes;
  if (!reunioes) reunioes = noBanco ? criarReunioesFirestore(() => { const q = quemPede(); return q ? { uid: q.uid, nome: q.nome } : null; }) : criarReunioesMemoria(quemDasTarefas);
  return reunioes;
}

let tarefasDelegadas: RepoTarefasDelegadas | null = null;

/**
 * O delegador de tarefas (28/10/2026, o "Minhas Tarefas" do Toriba): no banco, a coleção nadsTarefasDelegadas do Entregas
 * (quem está é o login); nos exemplos, na memória (quem está é a pessoa escolhida na lista da equipe, com o uid de exemplo).
 */
export function repoDeTarefasDelegadas(): RepoTarefasDelegadas {
  if (teste.tarefas) return teste.tarefas;
  if (!tarefasDelegadas) tarefasDelegadas = noBanco ? criarTarefasDelegadasFirestore(quemDasTarefas) : criarTarefasDelegadasMemoria(quemDasTarefas);
  return tarefasDelegadas;
}

function quemDasTarefas() {
  if (noBanco) { const q = quemPede(); return q ? { uid: q.uid, nome: q.nome } : null; }
  let nome = '';
  try { nome = localStorage.getItem('nads-tarefas-operador') || ''; } catch { /* sem storage */ }
  const u = usuarios.EQUIPE_EXEMPLO.find(x => x.nome === nome);
  return u ? { uid: u.uid, nome: u.nome } : nome ? { uid: nome, nome } : null;
}

let parcelamentos: RepoParcelamentos | null = null;

/** Os parcelamentos dos clientes (Heverton, 20/10/2026): no banco, a coleção parcelamentos do Entregas; nos exemplos, na memória. */
export function repoDeParcelamentos(): RepoParcelamentos {
  if (!parcelamentos) parcelamentos = noBanco ? criarParcelamentosFirestore(quemPede) : criarParcelamentosMemoria(() => { try { return localStorage.getItem('nads-tarefas-operador') || ''; } catch { return ''; } });
  return parcelamentos;
}

let usoDoSistema: RepoUso | null = null;

/** O mapa de uso do sistema (Gustavo, 20/10/2026): no banco, config/uso e uso/{dia}; nos exemplos, na memória (90 dias inventados). */
export function repoDeUso(): RepoUso {
  if (!usoDoSistema) usoDoSistema = noBanco ? criarUsoFirestore(() => quemPede()?.nome || '') : criarUsoMemoria();
  return usoDoSistema;
}

let controleTributos: RepoControleTributos | null = null;

/** O controle de tributos do Fiscal: no banco, controleTributos e controleTributosFolha; nos exemplos, na memória. */
export function repoDoControleTributos(): RepoControleTributos {
  if (!controleTributos) controleTributos = noBanco ? criarControleTributosFirestore(() => quemPede()?.nome || '') : criarControleTributosMemoria();
  return controleTributos;
}

let reinfDoFiscal: RepoReinf | null = null;

/** O andamento da REINF (22/12/2026): no banco, reinfFiscal/andamento; nos exemplos, na memória, a partir do Notion do Heverton. */
export function repoDaReinf(): RepoReinf {
  if (!reinfDoFiscal) reinfDoFiscal = noBanco ? criarReinfFirestore(() => quemPede()?.nome || '') : criarReinfMemoria();
  return reinfDoFiscal;
}

let forestryCompras: RepoForestry | null = null;

/** As compras Forestry (08/12/2026): no banco, forestryCompras (o robô) e forestryDestinos (o Fernando); nos exemplos, na memória. */
export function repoDaForestry(): RepoForestry {
  if (!forestryCompras) forestryCompras = noBanco ? criarForestryFirestore(() => quemPede()?.nome || '') : criarForestryMemoria();
  return forestryCompras;
}

let controleContabil: RepoControleContabil | null = null;

/**
 * O Controle contábil (23/11/2026): no banco, controleContabil/{ano}_{código}; nos exemplos, na memória, com as 18 primeiras
 * empresas do Contábil em situações variadas.
 */
export function repoDoControleContabil(): RepoControleContabil {
  if (!controleContabil) controleContabil = noBanco ? criarControleContabilFirestore(() => quemPede()?.nome || '')
    : criarControleContabilMemoria(ano => tarefas.linhasDeExemploContabil(ano,
      tarefas.empresasDaRotina('contabil', repoDaTarefas().listarEmpresas()).map(e => e.codigo).filter((c): c is number => c != null).slice(0, 18),
      tarefas.mesEsperadoContabil(ano, new Date())));
  return controleContabil;
}

let fatorR: RepoFatorR | null = null;

/** A Projeção do Fator R (26/11/2026): no banco, fatorR/{ano}_{código} e o pgdas/{código}; nos exemplos, números inventados. */
export function repoDoFatorR(): RepoFatorR {
  if (!fatorR) fatorR = noBanco ? criarFatorRFirestore(() => quemPede()?.nome || '') : criarFatorRMemoria(codigo => exemploDoFatorR(codigo, new Date()));
  return fatorR;
}

let categoriasDp: RepoCategoriasDp | null = null;

/** As categorias novas de obrigações do DP: no banco, config/dpCategorias; nos exemplos, na memória. */
export function repoDeCategoriasDp(): RepoCategoriasDp {
  if (!categoriasDp) categoriasDp = noBanco ? criarCategoriasDpFirestore(() => quemPede()?.nome || '') : criarCategoriasDpMemoria();
  return categoriasDp;
}

let configSci: RepoConfigSci | null = null;

/** A integração com as APIs da SCI (24/11/2026): no banco, config/sci; nos exemplos, na memória. */
export function repoDaConfigSci(): RepoConfigSci {
  if (!configSci) configSci = noBanco ? criarConfigSciFirestore(() => quemPede()?.nome || '') : criarConfigSciMemoria();
  return configSci;
}

let planosSci: RepoPlanosSci | null = null;

/** Os planos de contas do SCI adicionados ou atualizados pelo escritório (26/11/2026): no banco, config/sciPlanos; nos exemplos, na memória. */
export function repoDosPlanosSci(): RepoPlanosSci {
  if (!planosSci) planosSci = noBanco ? criarPlanosSciFirestore(() => quemPede()?.nome || '') : criarPlanosSciMemoria();
  return planosSci;
}

let rhNet: RepoRhNet | null = null;

/** Os pedidos ao RH NET da SCI (25/11/2026): no banco, a fila do robô (solicitacoesEmail tipo 'rhnet'); nos exemplos, na memória. */
export function repoDoRhNet(): RepoRhNet {
  if (!rhNet) rhNet = noBanco ? criarRhNetFirestore(() => quemPede()?.nome || '') : criarRhNetMemoria();
  return rhNet;
}

let insights: RepoInsights | null = null;
/** A Tela de Insights: no banco, nadsInsights/atual; nos exemplos, na memória (plano do Acessórias, 18/11/2026, ficha tela-de-insights; frases do dono: "a Tela de Insights eu quero", "esses paineis so vao ser vistos por diretor e admin", "Todos os seis"). */
export function repoDosInsights(): RepoInsights {
  if (!insights) insights = noBanco ? criarInsightsFirestore() : criarInsightsMemoria();
  return insights;
}

let legislacaoDp: RepoLegislacaoDp | null = null;

/** A legislação do DP cadastrada no nads: no banco, legislacaoDp/{id}; nos exemplos, na memória. */
export function repoDeLegislacaoDp(): RepoLegislacaoDp {
  if (!legislacaoDp) legislacaoDp = noBanco ? criarLegislacaoDpFirestore(() => quemPede()?.nome || '') : criarLegislacaoDpMemoria();
  return legislacaoDp;
}

let arquivoFisico: RepoArquivoFisico | null = null;

/** O arquivo físico do escritório (19/11/2026): no banco, arquivoFisico/{caixa}; nos exemplos, na memória. */
export function repoDoArquivoFisico(): RepoArquivoFisico {
  if (!arquivoFisico) arquivoFisico = noBanco ? criarArquivoFisicoFirestore(() => quemPede()?.nome || '') : criarArquivoFisicoMemoria(() => 'exemplo');
  return arquivoFisico;
}

let areaCliente: RepoAreaCliente | null = null;

/** A Área do Cliente vista pelo escritório (links, chamados, recebidos): no banco, areasCliente e vizinhas; nos exemplos, na memória. */
export function repoDaAreaCliente(): RepoAreaCliente {
  if (!areaCliente) {
    const quem = () => {
      if (noBanco) return quemPede()?.nome || '';
      try { return localStorage.getItem('nads-tarefas-operador') || ''; } catch { return ''; }
    };
    areaCliente = noBanco ? criarAreaClienteFirestore(quem) : criarAreaClienteMemoria(quem);
  }
  return areaCliente;
}

let lcdprRepo: RepoLcdpr | null = null;

/** O Importador LCDPR (16/10/2026): as regras e os cadastros no lcdpr/config do Entregas (o mesmo da página antiga); nos exemplos, na memória. */
export function repoDoLcdpr(): RepoLcdpr {
  if (!lcdprRepo) lcdprRepo = noBanco ? criarLcdprFirestore(() => quemPede()?.nome || '') : criarLcdprMemoria();
  return lcdprRepo;
}

let lancatudoRepo: RepoLancatudo | null = null;

/** O Lançatudo (17/11/2026): as regras e os meses de cada empresa, ao lado do Extrator (banco da Conferência); nos exemplos, na memória. */
export function repoDoLancatudo(): RepoLancatudo {
  if (!lancatudoRepo) lancatudoRepo = noBanco ? criarLancatudoFirestore(() => quemPede()?.nome || '') : criarLancatudoMemoria();
  return lancatudoRepo;
}

export function repoDaIA(): RepoIA {
  if (!ia) ia = noBanco ? criarIAFirestore(() => { const q = quemPede(); return q ? { uid: q.uid, email: q.email } : null; }) : criarIAMemoria();
  return ia;
}

let acesso: RepoAcesso | null = null;
let acessoComFicticios: RepoAcesso | null = null;

/** A proteção do login, a equipe e as configurações do nads (config/nads). */
export function repoDeAcesso(): RepoAcesso {
  // com as tarefas de exemplo (modo desenvolvedor), a equipe ganha os dois perfis fictícios (26/11/2026)
  if (teste.tarefas) {
    const base = repoDeAcessoDoBanco();
    if (!acessoComFicticios) acessoComFicticios = { ...base, equipe: () => { const e = base.equipe(); return { ...e, lista: [...e.lista, ...ficticios.map(comoUsuario)] }; } };
    return acessoComFicticios;
  }
  return repoDeAcessoDoBanco();
}

function repoDeAcessoDoBanco(): RepoAcesso {
  if (!acesso) {
    acesso = noBanco
      ? criarAcessoFirestore(() => {
        const u = sessaoDaTarefas()?.estado().usuario;
        return u ? { uid: u.uid, nome: u.nome, email: u.email, admin: u.papeis.includes('admin') } : null;
      })
      // nos exemplos, quem está é a pessoa escolhida na lista da equipe (operador.tsx guarda o nome neste navegador)
      : criarAcessoMemoria(() => {
        let nome = 'você';
        try { nome = localStorage.getItem('nads-tarefas-operador') || nome; } catch { /* sem storage */ }
        return { nome };
      });
  }
  return acesso;
}

