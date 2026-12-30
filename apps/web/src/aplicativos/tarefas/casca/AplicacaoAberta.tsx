// Rota de uma aplicação da Tarefas: /tarefas/:app/:pagina. Monta a casca e escolhe a tela; as
// aplicações que ainda não foram feitas mostram "Em desenvolvimento". O Cadastro tem rota própria (CadastroAberto).
import { InfinitoAnimado } from '@nads/ui';
import { useEffect } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { abrirWhatsapp } from '../../../comum/abrirWhatsapp';
import { useNovidade } from '../../../comum/novidades';
import { NaEspera, pedaco } from '../../../comum/pedaco';
import { TopoProvider } from '../../../comum/topo';
import { ABAS_DO_PAINEL, type AbaDoPainel } from '../telas/dp/abasDoPainel';
import { registrarTelas } from './adiantarTela';
import { CascaTarefas } from './CascaTarefas';
import { aplicacao, aplicacoesDe, BASE, caminhoDaPagina, caminhoDeVolta, AREA_CLIENTE_NA_TELA_NOVA, CARTEIRA_PARA_O_FINANCEIRO, ehDoPonto, RELATORIOS_DO_FISCAL, RELATORIOS_PARA_O_FISCAL, type IdAplicacao } from './navegacao';
import { useOperador, type Operador } from './operador';
import type { IdPaginaAdmin } from '../../admin/casca/navegacao';

// cada tela é um pedaço à parte (revisão da UI, 18/10/2026: o pacote inicial tinha 4 MB): baixa quando a pessoa abre a
// página, com o Esqueleto no lugar enquanto chega (comum/pedaco.tsx).
const UsuariosDoNads = pedaco(() => import('../telas/cadastro/usuarios/UsuariosDoNads'), 'UsuariosDoNads');
const TelaDoAdmin = pedaco(() => import('../telas/configuracoes/TelaDoAdmin'), 'TelaDoAdmin');
const ReleituraDosExtratos = pedaco(() => import('../telas/configuracoes/releitura/ReleituraDosExtratos'), 'ReleituraDosExtratos');
const VisaoContabil = pedaco(() => import('../telas/contabil/VisaoContabil'), 'VisaoContabil');
const ExploradorDoDrive = pedaco(() => import('../telas/drive/ExploradorDoDrive'), 'ExploradorDoDrive');
const CaixaDoRobo = pedaco(() => import('../telas/gmail/CaixaDoRobo'), 'CaixaDoRobo');
const HistoricoDoRobo = pedaco(() => import('../telas/gmail/HistoricoDoRobo'), 'HistoricoDoRobo');
const MinhasEmpresas = pedaco(() => import('../telas/empresas/MinhasEmpresas'), 'MinhasEmpresas');
const Inicio = pedaco(() => import('../telas/inicio/Inicio'), 'Inicio');
const Administrativo = pedaco(() => import('../telas/administrativo/Administrativo'), 'Administrativo');
const Insights = pedaco(() => import('../telas/insights/Insights'), 'Insights');
const Lancatudo = pedaco(() => import('../telas/lancatudo/Lancatudo'), 'Lancatudo');
const ModuloLcdpr = pedaco(() => import('../telas/empresa/lcdpr/ModuloLcdpr'), 'ModuloLcdpr');
const ErrosDoBalancete = pedaco(() => import('../telas/contabil/alterdata/ErrosDoBalancete'), 'ErrosDoBalancete');
const ModuloDefis = pedaco(() => import('../telas/defis/ModuloDefis'), 'ModuloDefis');
const ModuloAlterdata = pedaco(() => import('../telas/contabil/alterdata/ModuloAlterdata'), 'ModuloAlterdata');
const ShadersCi = pedaco(() => import('../telas/shadersci/ShadersCi'), 'ShadersCi');
const ComprasForestry = pedaco(() => import('../telas/contabil/forestry/ComprasForestry'), 'ComprasForestry');
const ControleDoContabil = pedaco(() => import('../telas/contabil/controle/ControleDoContabil'), 'ControleDoContabil');
const OutrosSites = pedaco(() => import('../telas/desenvolvedor/OutrosSites'), 'OutrosSites');
const CentralDosRobos = pedaco(() => import('../telas/configuracoes/CentralDosRobos'), 'CentralDosRobos');
const AjustesDaSona = pedaco(() => import('../telas/configuracoes/sona/AjustesDaSona'), 'AjustesDaSona');
const GestaoDeDocumentos = pedaco(() => import('../telas/configuracoes/documentos/GestaoDeDocumentos'), 'GestaoDeDocumentos');
const EmDesenvolvimento = pedaco(() => import('../telas/em-desenvolvimento/EmDesenvolvimento'), 'EmDesenvolvimento');
const Reinf = pedaco(() => import('../telas/fiscal/reinf/Reinf'), 'Reinf');
const PainelDoDp = pedaco(() => import('../telas/dp/PainelDoDp'), 'PainelDoDp');
const SenhasDasEmpresas = pedaco(() => import('../telas/senhas/SenhasDasEmpresas'), 'SenhasDasEmpresas');
const AcessoAoCofre = pedaco(() => import('../telas/senhas/AcessoAoCofre'), 'AcessoAoCofre');
const Certificados = pedaco(() => import('../telas/senhas/Certificados'), 'Certificados');
const ContasGov = pedaco(() => import('../telas/senhas/ContasGov'), 'ContasGov');
const FgtsDoDp = pedaco(() => import('../telas/dp/FgtsDoDp'), 'FgtsDoDp');
const EnviosDoDp = pedaco(() => import('../telas/dp/EnviosDoDp'), 'EnviosDoDp');
const LegislacaoDoDp = pedaco(() => import('../telas/dp/LegislacaoDoDp'), 'LegislacaoDoDp');
const PaginaSintegra = pedaco(() => import('../telas/fiscal/sintegra/PaginaSintegra'), 'PaginaSintegra');
const FaturamentoDosClientes = pedaco(() => import('../telas/fiscal/faturamento/FaturamentoDosClientes'), 'FaturamentoDosClientes');
const AntecipacaoIcms = pedaco(() => import('../telas/fiscal/antecipacao/AntecipacaoIcms'), 'AntecipacaoIcms');
const AuditoriaDeItens = pedaco(() => import('../telas/fiscal/auditoria/AuditoriaDeItens'), 'AuditoriaDeItens');
const CartasDoFiscal = pedaco(() => import('../telas/fiscal/cartas/CartasDoFiscal'), 'CartasDoFiscal');
const RelatorioGeral = pedaco(() => import('../telas/fiscal/relatorio/RelatorioGeral'), 'RelatorioGeral');
const RateioDeFrete = pedaco(() => import('../telas/fiscal/rateio/RateioDeFrete'), 'RateioDeFrete');
const ProjecaoDoFatorR = pedaco(() => import('../telas/fiscal/fatorR/ProjecaoDoFatorR'), 'ProjecaoDoFatorR');
const BaixarDoSieg = pedaco(() => import('../telas/fiscal/sieg/BaixarDoSieg'), 'BaixarDoSieg');
const CalculadoraDoSimples = pedaco(() => import('../telas/fiscal/simples/CalculadoraDoSimples'), 'CalculadoraDoSimples');
const TabelasDaReforma = pedaco(() => import('../telas/fiscal/reforma/TabelasDaReforma'), 'TabelasDaReforma');
const ConfiguracoesDoDp = pedaco(() => import('../telas/dp/ConfiguracoesDoDp'), 'ConfiguracoesDoDp');
// a Área do Cliente refeita (26/11/2026): as cinco seções
const HojeDaArea = pedaco(() => import('../telas/area-cliente/hoje/Hoje'), 'Hoje');
const SolicitacoesDaArea = pedaco(() => import('../telas/area-cliente/solicitacoes/Solicitacoes'), 'Solicitacoes');
const DocumentosDaArea = pedaco(() => import('../telas/area-cliente/documentos/Documentos'), 'Documentos');
// a Área do Cliente por setor (30/12/2026, só no dev): o único ponto de troca entre a tela de antes e a nova
const AreaDoSetor = pedaco(() => import('../telas/area-cliente/setor/AreaDoSetor'), 'AreaDoSetor');
const AberturaDaArea = () => (useNovidade('area-cliente-por-setor') ? <AreaDoSetor /> : <HojeDaArea />);
const ComunicadosAosClientes = pedaco(() => import('../telas/area-cliente/comunicados/Comunicados'), 'Comunicados');
const AtendimentosDaArea = pedaco(() => import('../telas/area-cliente/atendimentos/Atendimentos'), 'Atendimentos');
const ClientesDaArea = pedaco(() => import('../telas/area-cliente/clientes/Clientes'), 'Clientes');
import { LoginLiberadoNoFinanceiro } from '../telas/acesso/LoginLiberadoNoFinanceiro';
const ConfiguracoesDoFinanceiro = pedaco(() => import('../telas/financeiro/ConfiguracoesDoFinanceiro'), 'ConfiguracoesDoFinanceiro');
const NotasFiscais = pedaco(() => import('../telas/financeiro/NotasFiscais'), 'NotasFiscais');
const Caixa = pedaco(() => import('../telas/financeiro/Caixa'), 'Caixa');
const Honorarios = pedaco(() => import('../telas/financeiro/Honorarios'), 'Honorarios');
const PlanoDeContas = pedaco(() => import('../telas/financeiro/PlanoDeContas'), 'PlanoDeContas');
const PainelFinanceiro = pedaco(() => import('../telas/financeiro/PainelFinanceiro'), 'PainelFinanceiro');
const Devedores = pedaco(() => import('../telas/financeiro/Devedores'), 'Devedores');
const ImportarExtrato = pedaco(() => import('../telas/financeiro/ImportarExtrato'), 'ImportarExtrato');
const ContasAPagar = pedaco(() => import('../telas/financeiro/ContasAPagar'), 'ContasAPagar');
const Boletos = pedaco(() => import('../telas/financeiro/Boletos'), 'Boletos');
const ArquivoFisico = pedaco(() => import('../telas/arquivo-fisico/ArquivoFisico'), 'ArquivoFisico');
const Ponto = pedaco(() => import('../telas/ponto/Ponto'), 'Ponto');
const Ferramentas = pedaco(() => import('../telas/ferramentas/Ferramentas'), 'Ferramentas');
// os papéis do mês para imprimir, na aba Relatórios do Fiscal (02/12/2026)
const Relatorios = pedaco(() => import('../telas/relatorios/Relatorios'), 'Relatorios');
const Carteira = pedaco(() => import('../telas/carteira/Carteira'), 'Carteira');
// o lado do Financeiro da Carteira, no Financeiro (12/11/2026)
const ComissoesDaEquipe = pedaco(() => import('../telas/carteira/ComissoesDaEquipe'), 'ComissoesDaEquipe');
const EnviarHolerites = pedaco(() => import('../telas/carteira/EnviarHolerites'), 'EnviarHolerites');
const Insumos = pedaco(() => import('../telas/carteira/Insumos'), 'Insumos');
const EquipeDoFinanceiro = pedaco(() => import('../telas/financeiro/EquipeDoFinanceiro'), 'EquipeDoFinanceiro');
const NovaEntrega = pedaco(() => import('../telas/entregas/NovaEntrega'), 'NovaEntrega');
const PainelDeEntregas = pedaco(() => import('../telas/entregas/PainelDeEntregas'), 'PainelDeEntregas');
const RotaDeEntregas = pedaco(() => import('../telas/entregas/RotaDeEntregas'), 'RotaDeEntregas');

function Tela({ app, pagina }: { app: IdAplicacao; pagina: string }) {
  switch (app) {
    case 'inicio': return <Inicio />;
    case 'minhas-empresas': return <MinhasEmpresas />;
    // as Empresas, o Painel, a Visão geral e as Paradas do Fiscal saíram (27/10/2026): ficam as ferramentas
    case 'fiscal': return pagina === 'sintegra' ? <PaginaSintegra /> : pagina === 'faturamento' ? <FaturamentoDosClientes /> : pagina === 'simples' ? <CalculadoraDoSimples /> : pagina === 'rateio-frete' ? <RateioDeFrete /> : pagina === 'fator-r' ? <ProjecaoDoFatorR /> : pagina === 'sieg' ? <BaixarDoSieg /> : pagina === 'antecipacao-es' ? <AntecipacaoIcms /> : pagina === 'auditoria-itens' ? <AuditoriaDeItens /> : pagina === 'cartas' ? <CartasDoFiscal /> : pagina.startsWith('papel-') ? <Relatorios pagina={pagina.slice('papel-'.length)} /> : pagina === 'tabelas-reforma' ? <TabelasDaReforma /> : pagina === 'relatorio-presumido' || pagina === 'particularidades-presumido' ? <RelatorioGeral regime="lp" /> : pagina === 'relatorio-simples' || pagina === 'relatorio' || pagina === 'controle-tributos' || pagina === 'particularidades-simples' ? <RelatorioGeral regime="sn" /> : <Reinf />;
    // o Ponto do escritório (07/12/2026, no lugar do Expert Ponto) é uma aba do DP desde 08/12/2026
    case 'dp': return ehDoPonto(pagina) ? <Ponto pagina={pagina.slice('ponto-'.length)} /> : ABAS_DO_PAINEL.includes(pagina as AbaDoPainel) ? <PainelDoDp aba={pagina as AbaDoPainel} /> : pagina === 'configuracoes' ? <ConfiguracoesDoDp /> : pagina === 'fgts' ? <FgtsDoDp /> : pagina === 'envios' ? <EnviosDoDp /> : pagina === 'legislacao' ? <LegislacaoDoDp /> : <VisaoContabil pagina={pagina} dep="dp" />;
    case 'senhas': return pagina === 'acesso' ? <AcessoAoCofre /> : pagina === 'gov' ? <ContasGov /> : pagina === 'certificados' ? <Certificados /> : <SenhasDasEmpresas />;
    // as Configurações (28/10/2026): a Equipe e as páginas do admin (as Empresas têm rota própria, CadastroAberto)
    case 'cadastro': return pagina === 'usuarios' ? <UsuariosDoNads /> : pagina === 'robos' ? <CentralDosRobos /> : pagina === 'sona' ? <AjustesDaSona /> : pagina === 'gestao-de-documentos' ? <GestaoDeDocumentos /> : pagina === 'releitura' ? <ReleituraDosExtratos /> : <TelaDoAdmin pagina={pagina as IdPaginaAdmin} />;
    // a Área do Cliente refeita (26/11/2026): Hoje, Solicitações, Documentos, Comunicados e Clientes; o Mandei saiu (26/11/2026)
    case 'area-cliente': return pagina === 'solicitacoes' ? <SolicitacoesDaArea /> : pagina === 'documentos' ? <DocumentosDaArea /> : pagina === 'comunicados' ? <ComunicadosAosClientes /> : pagina === 'atendimentos' ? <AtendimentosDaArea /> : pagina === 'clientes' ? <ClientesDaArea /> : <AberturaDaArea />;
    case 'financeiro': return <LoginLiberadoNoFinanceiro>{pagina === 'painel' ? <PainelFinanceiro /> : pagina === 'devedores' ? <Devedores /> : pagina === 'resultado' ? <PainelFinanceiro comResultado /> : pagina === 'extrato' || pagina === 'conciliacao' ? <ImportarExtrato /> : pagina === 'configuracoes' ? <ConfiguracoesDoFinanceiro /> : pagina === 'caixa' ? <Caixa /> : pagina === 'honorarios' ? <Honorarios /> : pagina === 'pagar' ? <ContasAPagar /> : pagina === 'comissoes-equipe' ? <ComissoesDaEquipe /> : pagina === 'holerites-equipe' ? <EnviarHolerites /> : pagina === 'insumos-equipe' ? <Insumos /> : pagina === 'equipe' ? <EquipeDoFinanceiro /> : pagina === 'boletos' ? <Boletos /> : pagina === 'plano' ? <PlanoDeContas /> : <NotasFiscais />}</LoginLiberadoNoFinanceiro>;
    // a entrega de documentos aos clientes, trazida do Entregas (16/10/2026)
    case 'entregas': return pagina === 'painel' ? <PainelDeEntregas /> : pagina === 'nova' ? <NovaEntrega /> : <RotaDeEntregas />;
    case 'drive': return <ExploradorDoDrive />;
    // as Ferramentas de documentos (30/10/2026): PDF e planilha, no navegador
    case 'ferramentas': return <Ferramentas />;
    // o Arquivo físico (19/11/2026): as caixas e os envelopes do arquivo do escritório
    case 'arquivo-fisico': return <ArquivoFisico pagina={pagina} />;
    case 'contato': return pagina === 'historico' ? <HistoricoDoRobo /> : <CaixaDoRobo />;
    // a Carteira (12/11/2026): por enquanto só o Vitor; os outros, a tela "em desenvolvimento"
    case 'carteira': return <Carteira pagina={pagina} />;
    case 'administrativo': return <Administrativo pagina={pagina} />;
    // a Tela de Insights (18/11/2026, ficha tela-de-insights): só Diretor e admin
    case 'insights': return <Insights pagina={pagina} />;
    case 'lancatudo': return <Lancatudo pagina={pagina} />;
    // o Alterdata (02/12/2026, só no modo desenvolvedor): o balancete e o razão lidos do backup
    case 'alterdata': return pagina === 'erros' ? <ErrosDoBalancete /> : <ModuloAlterdata />;
    // a DEFIS (07/12/2026): a planilha preenchida pelo backup
    case 'defis': return <ModuloDefis />;
    // o LCDPR (03/12/2026, só o Gustavo.S): as telas da etapa LCDPR fora da rotina
    case 'lcdpr': return <ModuloLcdpr pagina={pagina} />;
    // o ShadersCI (23/11/2026): os lançamentos para o SCI
    case 'shadersci': return <ShadersCi />;
    // o Controle contábil (23/11/2026): o mês feito de cada empresa no ano
    case 'controle-contabil': return pagina === 'compras' ? <ComprasForestry /> : <ControleDoContabil />;
    // o Desenvolvedor (13/11/2026): a Área do Cliente e a Central dos robôs, só no modo desenvolvedor
    case 'desenvolvedor': return <OutrosSites />;
    default: return <EmDesenvolvimento nome={aplicacao(app)?.nome || app} />;
  }
}

// a Tela não usa hook nenhum: chamada assim, ela só diz qual é a tela da página (o mouse em cima do menu, adiantarTela.ts)
registrarTelas((app, pagina) => Tela({ app, pagina }));

/** o endereço do módulo WhatsApp de antes (19/12/2026, virou a janela do canto): abre a janela e vai para o Início */
function WhatsappDeAntes() {
  useEffect(() => { abrirWhatsapp(); }, []);
  return <Navigate to={BASE + '/inicio'} replace />;
}

/** os endereços da Área do Cliente antes de 26/11/2026 e para onde levam agora */
const AREA_CLIENTE_ANTES: Record<string, string> = {
  chamados: caminhoDaPagina('area-cliente', 'solicitacoes'), recebidos: caminhoDaPagina('area-cliente', 'documentos'),
  meus: caminhoDaPagina('area-cliente', 'hoje'), central: caminhoDaPagina('area-cliente', 'hoje'),
};

export function AplicacaoAberta() {
  const { app = '', pagina: naUrl = '' } = useParams();
  // o Início é /tarefas/inicio (sem página no endereço); o endereço de antes (minhas-empresas/inicio) leva para lá
  const pagina = app === 'inicio' && !naUrl ? 'inicio' : naUrl;
  const op = useOperador().operador as Operador;
  // as Tarefas do Início novo usam a barra lateral padrão (Minhas tarefas, Delegadas por mim, Concluídas)
  const [params] = useSearchParams();
  const tarefasNoInicioNovo = useNovidade('inicio-novo') && app === 'inicio' && params.get('aba') === 'tarefas';
  const arquivoFisicoNovo = useNovidade('arquivo-fisico-novo');
  const areaPorSetor = useNovidade('area-cliente-por-setor');
  // o Mandei entrou na Área do Cliente (19/10/2026): os links antigos levam para lá, na mesma página
  if (app === 'minhas-empresas' && pagina === 'inicio') return <Navigate to={BASE + '/inicio'} replace />;
  // as tarefas foram para o Início (09/11/2026): os links antigos levam para lá, na mesma página
  // os endereços das abas de antes (o módulo Minhas tarefas e as páginas do Início): a tela é uma só, a aba vai no ?aba=
  if (app === 'minhas-tarefas' || (app === 'inicio' && ['minhas', 'delegadas', 'concluidas'].includes(pagina))) return <Navigate to={BASE + '/inicio?aba=' + (pagina === 'delegadas' || pagina === 'concluidas' ? pagina : 'minhas')} replace />;
  // a Área do Cliente refeita (26/11/2026): os endereços de antes levam para a seção nova; o Mandei voltou a ser aplicação
  if (app === 'area-cliente' && AREA_CLIENTE_ANTES[pagina]) return <Navigate to={AREA_CLIENTE_ANTES[pagina]} replace />;
  // o Mandei saiu (26/11/2026: "remove o madei"): o endereço dele leva para a Área do Cliente
  // o módulo Relatórios virou a aba Relatórios do Fiscal (02/12/2026): os endereços dele levam para lá
  if (app === 'relatorios') return <Navigate to={caminhoDaPagina('fiscal', RELATORIOS_PARA_O_FISCAL[pagina] || RELATORIOS_DO_FISCAL[0])} replace />;
  // o módulo Ponto virou a aba Ponto do DP (08/12/2026)
  if (app === 'ponto') return <Navigate to={caminhoDaPagina('dp', 'ponto-' + (pagina || 'folha'))} replace />;
  if (app === 'mandei') return <Navigate to={caminhoDaPagina('area-cliente', 'hoje')} replace />;
  if (app === 'whatsapp') return <WhatsappDeAntes />;
  // as Comissões da equipe e o Enviar holerites saíram da Carteira para o Financeiro (12/11/2026): os links antigos levam para lá
  if (app === 'carteira' && CARTEIRA_PARA_O_FINANCEIRO[pagina]) return <Navigate to={caminhoDaPagina('financeiro', CARTEIRA_PARA_O_FINANCEIRO[pagina])} replace />;
  const a = aplicacoesDe(op).find(x => x.id === app);
  if (!a) return <Navigate to={caminhoDeVolta(op)} replace />;
  // o Encontrar do Arquivo físico (23/12/2026): na tela nova a busca fica nas Prateleiras; o link antigo vai com o que procurava
  if (a.id === 'arquivo-fisico' && pagina === 'encontrar' && arquivoFisicoNovo) return <Navigate to={{ pathname: caminhoDaPagina('arquivo-fisico', 'caixas'), search: params.toString() }} replace />;
  // a Área do Cliente por setor: Solicitações e Documentos viraram abas da abertura; o link antigo vai com o que ia abrir (?abrir=, ?relacao=)
  if (a.id === 'area-cliente' && areaPorSetor && AREA_CLIENTE_NA_TELA_NOVA.includes(pagina)) return <Navigate to={{ pathname: caminhoDaPagina('area-cliente', 'hoje'), search: params.toString() }} replace />;
  // os links antigos do Cadastro (Sistema e agentes, Painel do robô e Uso do sistema foram para o site do admin; 22/10/2026) e
  // qualquer página que não existe caem, sem erro, na primeira página liberada, pelo redirecionamento abaixo (Empresas)
  // a página Links saiu (o link vive no Cadastro, na janela da empresa; 17/10/2026): o link antigo cai em Chamados, pelo redirecionamento abaixo
  // a página que não existe, ou que está em desenvolvimento (o link direto; 21/10/2026), cai na primeira liberada
  if (!a.paginas.some(p => p.id === pagina && !p.emDesenvolvimento)) return <Navigate to={caminhoDaPagina(a.id, (a.paginas.find(p => !p.emDesenvolvimento) || a.paginas[0]).id)} replace />;
  return (
    <TopoProvider>
      <CascaTarefas app={a.id} pagina={pagina} telaInteira={a.id === 'drive'} semLateral={(a.id === 'inicio' && !tarefasNoInicioNovo) || (a.id === 'carteira' && a.paginas.length <= 1) || (a.id === 'area-cliente' && a.paginas.length <= 1) || a.id === 'minhas-empresas' || a.id === 'contato' || a.id === 'ferramentas' || a.id === 'desenvolvedor' || a.id === 'lancatudo' || a.id === 'defis' || a.id === 'shadersci'} larga>
        <NaEspera espera={a.id === 'lancatudo' ? <div className="lt-carregando" role="status"><InfinitoAnimado /><span>Carregando…</span></div> : undefined}><Tela app={a.id} pagina={pagina} /></NaEspera>
      </CascaTarefas>
    </TopoProvider>
  );
}
