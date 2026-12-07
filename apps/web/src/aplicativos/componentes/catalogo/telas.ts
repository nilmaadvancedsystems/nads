// As telas do nads (o menu lateral do catálogo), por aplicativo.
import type { IdTipo, Tela, Tipo } from './tipos';

export const TIPOS: Tipo[] = [
  { id: 'botoes', prefixo: 'BT', nome: 'Botões', icone: 'zap', descricao: 'Todos os botões: de texto, de ícone, do cabeçalho, das etapas' },
  { id: 'selos', prefixo: 'SE', nome: 'Selos', icone: 'checkCircle', descricao: 'Ok, Conferido, diferença, situações e etiquetas' },
  { id: 'icones', prefixo: 'IC', nome: 'Ícones', icone: 'grade', descricao: 'Os ícones do sistema (traço 1,75) e a marca' },
  { id: 'logos', prefixo: 'LG', nome: 'Logos', icone: 'landmark', descricao: 'Bancos, aplicativos e a Nilma' },
  { id: 'campos', prefixo: 'CP', nome: 'Campos', icone: 'fileText', descricao: 'Busca, texto, seleção, checkbox, interruptor, data, mês e arquivo' },
  { id: 'tabelas', prefixo: 'TB', nome: 'Tabelas', icone: 'list', descricao: 'Tabelas, linhas e células' },
  { id: 'menus', prefixo: 'MN', nome: 'Menus suspensos', icone: 'caretDown', descricao: 'Todos os menus que abrem de um botão (▾)' },
  { id: 'janelas', prefixo: 'JN', nome: 'Janelas', icone: 'maximizar', descricao: 'Todas as janelas (popups) do sistema' },
  { id: 'avisos', prefixo: 'AV', nome: 'Avisos', icone: 'alert', descricao: 'Alertas, toasts, mensagens flutuantes e faixas' },
  { id: 'abas', prefixo: 'AB', nome: 'Abas', icone: 'painel', descricao: 'Abas, segmentados, passos e trilhas' },
  { id: 'cabecalhos', prefixo: 'CB', nome: 'Cabeçalhos', icone: 'menu', descricao: 'O cabeçalho de cada página' },
  { id: 'laterais', prefixo: 'LT', nome: 'Menus laterais', icone: 'chevronsLeft', descricao: 'A barra lateral de cada página' },
  { id: 'cartoes', prefixo: 'CT', nome: 'Cartões', icone: 'cartao', descricao: 'Cartões, números, caixas e painéis' },
  { id: 'listas', prefixo: 'LS', nome: 'Listas', icone: 'checklist', descricao: 'Listas, checklists, chips e contadores' },
  { id: 'carregamento', prefixo: 'CR', nome: 'Carregamento', icone: 'girar', descricao: 'Barra do topo, rodinha, esqueleto e a abertura com o N' },
  { id: 'graficos', prefixo: 'GR', nome: 'Gráficos', icone: 'barChart', descricao: 'Barras, ranking, progresso e grade de períodos' },
  { id: 'cores', prefixo: 'CO', nome: 'Cores', icone: 'sun', descricao: 'As cores do sistema (claro e escuro) e o seletor de tema' },
];

export const TELAS: Tela[] = [
  // Tarefas
  { id: 't-entrar', app: 'Tarefas', nome: 'Entrar' },
  { id: 't-empresas', app: 'Tarefas', nome: 'Minhas empresas' },
  { id: 't-inicio', app: 'Tarefas', nome: 'Início (avisos e a última empresa)' },
  // o delegador de tarefas (28/10/2026, o "Minhas Tarefas" do Toriba): pelo perfil e pelo correio do pé do menu ☰
  { id: 't-central-tarefas', app: 'Tarefas', nome: 'Central de tarefas (o delegador)' },
  { id: 't-senhas', app: 'Tarefas', nome: 'Senhas (gov.br e certificados)' },
  { id: 't-dp-fgts', app: 'Tarefas', nome: 'DP › FGTS Digital' },
  { id: 't-dp-resumo', app: 'Tarefas', nome: 'DP › Resumo' },
  { id: 't-dp-obrigacoes', app: 'Tarefas', nome: 'DP › Obrigações' },
  { id: 't-dp-config', app: 'Tarefas', nome: 'DP › Configurações' },
  { id: 't-dp-legislacao', app: 'Tarefas', nome: 'DP › Legislação' },
  { id: 't-fiscal-sintegra', app: 'Tarefas', nome: 'Fiscal › SINTEGRA (leitor)' },
  { id: 't-fiscal-rateio', app: 'Tarefas', nome: 'Fiscal › Rateio de frete' },
  { id: 't-fiscal-auditoria', app: 'Tarefas', nome: 'Fiscal › Auditoria de itens' },
  { id: 't-fiscal-faturamento', app: 'Tarefas', nome: 'Fiscal › Faturamento (e o detalhe do cliente)' },
  { id: 't-fiscal-simples', app: 'Tarefas', nome: 'Fiscal › Simples Nacional (calculadora)' },
  { id: 't-fiscal-controle', app: 'Tarefas', nome: 'Fiscal › Relatório Simples / Presumido (a Retificação)' },
  { id: 't-financeiro-painel', app: 'Tarefas', nome: 'Financeiro › Painel (e o Resultado por conta)' },
  { id: 't-financeiro-honorarios', app: 'Tarefas', nome: 'Financeiro › Honorários (e o Reajuste)' },
  { id: 't-financeiro-devedores', app: 'Tarefas', nome: 'Financeiro › Devedores' },
  { id: 't-financeiro-conciliacao', app: 'Tarefas', nome: 'Financeiro › Importar extrato do banco' },
  { id: 't-insights', app: 'Tarefas', nome: 'Insights' },
  { id: 't-contabil', app: 'Tarefas', nome: 'Contábil' },
  { id: 't-alterdata-erros', app: 'Tarefas', nome: 'Alterdata › Erros do balancete' },
  { id: 't-empresa', app: 'Tarefas', nome: 'Página da empresa' },
  { id: 't-empresa-lcdpr', app: 'Tarefas', nome: 'Página da empresa › LCDPR' },
  { id: 't-exec-importacao', app: 'Tarefas', nome: 'Executor › Importação' },
  { id: 't-exec-cheque', app: 'Tarefas', nome: 'Executor › Cheque especial' },
  { id: 't-exec-fiscal', app: 'Tarefas', nome: 'Executor › Conferência fiscal' },
  { id: 't-exec-folha', app: 'Tarefas', nome: 'Executor › Contabilização da Folha' },
  { id: 't-exec-bancos', app: 'Tarefas', nome: 'Executor › Relatório Bancário' },
  { id: 't-exec-clientes', app: 'Tarefas', nome: 'Executor › Clientes' },
  { id: 't-fiscal-painel', app: 'Tarefas', nome: 'Fiscal › Painel (todos os clientes do mês)' },
  { id: 't-exec-fiscal-rotina', app: 'Tarefas', nome: 'Executor › Rotina do Fiscal (checklist disfarçada)' },
  { id: 't-cadastro', app: 'Tarefas', nome: 'Cadastro (lista)' },
  { id: 't-cadastro-janela', app: 'Tarefas', nome: 'Cadastro › Janela da empresa' },
  { id: 't-drive', app: 'Tarefas', nome: 'Drive' },
  { id: 't-gmail', app: 'Tarefas', nome: 'Gmail' },
  { id: 't-mandei', app: 'Tarefas', nome: 'Área do Cliente › Tickets (o Mandei)' },
  { id: 't-area-chamados', app: 'Tarefas', nome: 'Área do Cliente › Chamados' },
  { id: 't-area-recebidos', app: 'Tarefas', nome: 'Área do Cliente › Recebidos' },
  { id: 't-entregas', app: 'Tarefas', nome: 'Entregas (Nova entrega, Rota e Painel)' },
  { id: 't-fin-caixa', app: 'Tarefas', nome: 'Financeiro › Caixa' },
  { id: 't-fin-honorarios', app: 'Tarefas', nome: 'Financeiro › Honorários' },
  { id: 't-fin-plano', app: 'Tarefas', nome: 'Financeiro › Plano de contas' },
  // as Ferramentas de documentos (12/11/2026): o botão Ferramentas no pé da gaveta
  { id: 't-ferramentas', app: 'Tarefas', nome: 'Ferramentas de documentos (PDF, imagem e planilha)' },
  // o site do admin (Vitor, 21/10/2026): só para quem é admin
  { id: 'a-visao-geral', app: 'Admin', nome: 'Visão geral' },
  { id: 'a-robo', app: 'Admin', nome: 'Robô' },
  { id: 'a-saude-robos', app: 'Admin', nome: 'Saúde dos robôs' },
  { id: 'a-arquivador', app: 'Admin', nome: 'Arquivador' },
  { id: 'a-uso', app: 'Admin', nome: 'Uso do sistema' },
  { id: 'a-banco', app: 'Admin', nome: 'Saúde do banco' },
  { id: 'a-cota', app: 'Admin', nome: 'Cota e custos' },
  { id: 'a-feedbacks', app: 'Admin', nome: 'Feedbacks' },
  { id: 'a-sistema', app: 'Admin', nome: 'Sistema e agentes' },
  // Mandei: o formulário que o cliente abre pelo link
  { id: 'm-formulario', app: 'Mandei', nome: 'Formulário do cliente' },
  // Área do Cliente: o link secreto de cada empresa (Vitor, 16/10/2026)
  { id: 'c-cliente', app: 'Área do Cliente', nome: 'Visão geral' },
  { id: 'c-cliente-documentos', app: 'Área do Cliente', nome: 'Documentos' },
  { id: 'c-cliente-guias', app: 'Área do Cliente', nome: 'Guias e obrigações' },
  { id: 'c-cliente-dp', app: 'Área do Cliente', nome: 'Departamento pessoal' },
  { id: 'c-cliente-chamados', app: 'Área do Cliente', nome: 'Solicitações' },
  // Extratudo
  { id: 'e-entrada', app: 'Extratudo', nome: 'Entrar no Extratudo' },
  { id: 'e-importacao', app: 'Extratudo', nome: 'Extrator › Importação (bancos)' },
  { id: 'e-arquivos', app: 'Extratudo', nome: 'Extrator › Arquivos' },
  { id: 'e-conferencia', app: 'Extratudo', nome: 'Extrator › Extrato × sistema' },
  { id: 'e-historico', app: 'Extratudo', nome: 'Extrator › Histórico' },
  { id: 'e-cheque', app: 'Extratudo', nome: 'Cheque especial' },
  { id: 'e-creditor', app: 'Extratudo', nome: 'Creditor' },
  // Concilia aí
  { id: 'c-entrada', app: 'Concilia aí', nome: 'Entrar' },
  { id: 'c-importacao', app: 'Concilia aí', nome: 'Importação' },
  { id: 'c-relatorio', app: 'Concilia aí', nome: 'Relatório' },
  { id: 'c-naturezas', app: 'Concilia aí', nome: 'Naturezas de CFOP' },
  { id: 'c-verificar', app: 'Concilia aí', nome: 'Verificar por conta' },
  { id: 'c-consulta', app: 'Concilia aí', nome: 'Consulta' },
  { id: 'c-cadastro', app: 'Concilia aí', nome: 'Cadastro › Configurações' },
  { id: 'c-auditoria', app: 'Concilia aí', nome: 'Auditoria' },
  // Conciliadorzinho
  { id: 'z-entrada', app: 'Conciliadorzinho', nome: 'Entrar' },
  { id: 'z-etapas', app: 'Conciliadorzinho', nome: 'Conciliação (etapas)' },
];

/** Atalhos de grupos de telas (para dizer "em todas as telas de…"). */
const tudoDe = (app: string) => TELAS.filter(t => t.app === app).map(t => t.id);
export const TODAS = TELAS.map(t => t.id);
export const TAREFAS = tudoDe('Tarefas');
export const EXTRATUDO = tudoDe('Extratudo');
export const CONCILIA = tudoDe('Concilia aí');
export const EXECUTOR = ['t-exec-importacao', 't-exec-cheque', 't-exec-fiscal', 't-exec-folha', 't-exec-bancos', 't-exec-clientes', 't-exec-fiscal-rotina'];

export type { IdTipo };
