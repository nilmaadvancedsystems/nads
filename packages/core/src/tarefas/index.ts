// @nads/core/tarefas — Model da Tarefas: a rotina de cada departamento em etapas, o andamento de
// cada empresa na competência, o check automático, as objeções e a visão de cima. TypeScript puro.
export * from './tipos';
export { ROTINA_CONTABIL } from './rotinas/contabil';
export { ROTINA_FISCAL } from './rotinas/fiscal';
export { ROTINA_DP } from './rotinas/dp';
export { ROTINA_LCDPR } from './rotinas/lcdpr';
export { rotinaDaEmpresa, rotinaDo } from './rotinas/rotinaDo';
export * from './regras/execucao';
export * from './regras/gravacaoDaExecucao';
export * from './regras/verificacao';
export * from './regras/competencias';
export * from './regras/visao';
export * from './regras/quando';
export * from './regras/folha';
export * from './regras/planilha';
export * from './regras/zip';
export * from './regras/razao';
export * from './regras/replicarDoAnoAnterior';
export * from './regras/f7NosZerados';
export * from './regras/pagamentoDeTitulo';
export * from './regras/inssPorFuncionario';
export * from './regras/feriasDoDp';
export * from './regras/folhaDoDp';
export * from './regras/diario';
export * from './regras/sugestaoDeConta';
export * from './regras/proLabore';
export * from './regras/emprestimos';
export * from './regras/inss';
export * from './regras/fgts';
export * from './regras/simples';
export * from './regras/bens';
export * from './regras/honorarios';
export * from './regras/etiquetasDaFolha';
export * from './regras/etiquetasDoEnvelope';
export * from './regras/protocoloDeTributos';
export * from './regras/controleDeTributos';
export * from './regras/controleContabil';
export * from './regras/protocolosDoAno';
export * from './regras/prazosDoDp';
// a tabela única de prazos das etapas (plano do Acessórias, 17/11/2026, ficha E02): o legal, o interno e a multa
export * from './regras/prazos';
// o que está pendente numa empresa quando ela muda de responsável (plano do Acessórias, ficha M02)
export * from './regras/pendenciasNaTroca';
// os prazos do mês: cada obrigação de cada empresa com a situação pelo prazo (plano do Acessórias, ficha E04)
export * from './regras/situacaoDoPrazo';
export * from './regras/despesasDoBalancete';
export * from './regras/inicio';
export * from './regras/enviosDoDp';
// o envio agendado dos lotes do DP e do Fiscal (plano do Acessórias, 17/11/2026, ficha E17)
export * from './regras/agendamento';
export * from './regras/viaDoLote';
export * from './regras/configuracoesDoDp';
// o 13º salário do DP (as parcelas e quando estão prontas; a tabela do DP e o botão da Rota do Entregas)
export * from './regras/decimoTerceiro';
export { idDaExecucao, type RepoTarefas } from './repo';
export { criarRepoTarefasMemoria, execucoesDeExemplo, execucoesVariadas, type GuardaTarefas } from './repo.memoria';
export * from './reinf/reinf';
export * from './reinf/cobrancaDaReinf';
export * from './regras/deTeste';
export * from './regras/caixaNoBanco';
export * from './regras/adiantamentoSalarial';
export * as sieg from './sieg';
// o faturamento fiel do Simples pelo extrato do PGDAS-D no e-CAC (25/11/2026): tarefas.pgdas.*
export * as pgdas from './pgdas';
// as certidões que o robô emite (27/11/2026; a municipal de Taiobeiras primeiro): tarefas.certidoes.*
export * as certidoes from './certidoes';
// a Projeção do Fator R (26/11/2026: a planilha do Fiscal em Fiscal › Ferramentas): tarefas.fatorR.*
export * as fatorR from './fatorR';
export * as sintegra from './sintegra';
export * as auditoriaItens from './auditoriaItens';
export * as painel from './painel';
// o delegador de tarefas (28/10/2026, o "Minhas Tarefas" do Toriba): tarefas.delegadas.*
export * as delegadas from './regras/delegadas';
// o checklist nos Detalhes da tarefa (02/12/2026): tarefas.checklist.*
export * as checklist from './regras/checklist';
// a frase das notificações das tarefas (14/12/2026): tarefas.notificacao.*
export * as notificacao from './regras/fraseDaNotificacao';
// o Início novo (13/11/2026): os grupos Hoje / Amanhã / Esta semana, o calendário, os comentários e as notificações
export * as agenda from './regras/agenda';
// os feriados e os pontos facultativos de Taiobeiras (o calendário do Início; 15/11/2026): tarefas.feriados.*
export * as feriados from './regras/feriados';
// o calendário único de dias úteis (plano do Acessórias, 17/11/2026, ficha E01): tarefas.diasUteis.*
export * as diasUteis from './regras/diasUteis';
// a tarefa recorrente e o próximo dia útil (18/11/2026): tarefas.recorrencia.*
export * as recorrencia from './regras/recorrencia';
// a saudação do Início novo (13/11/2026): pelo turno, a segunda-feira, o aniversário e as frases personalizadas
export * as saudacao from './regras/saudacao';
// as reuniões das Notificações do Início novo (13/11/2026): o Sênior pede, o Diretor e o Dono aprovam e marcam direto
export * as reunioes from './regras/reunioes';
export * from './regras/historicosDoContabil';
export * from './regras/insights';
// o "Chamar na mesa" do treinamento (10/12/2026): o júnior chama o supervisor, que responde "Já vou" ou pede 1, 5 ou 10 min
export * as mesa from './mesa';
