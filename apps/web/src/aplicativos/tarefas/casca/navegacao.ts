// Navegação da Tarefas: as aplicações ficam na gaveta ☰; a barra lateral mostra as páginas da
// aplicação aberta. Fiscal e Contábil aparecem para quem é do departamento (ou admin).
// URL: /tarefas/<aplicação>/<página>; a página de uma empresa é /tarefas/minhas-empresas/empresa/<empresa>;
// o executor das etapas é /tarefas/executar/<empresa>/<competência>.
// O Cadastro é a lista de empresas (/tarefas/cadastro/empresas); a empresa abre numa janela por cima da lista,
// com as abas dela: /tarefas/cadastro/empresas/<empresa>/<aba>.
import { carteira, lcdpr, tarefas as t, usuarios, type uso } from '@nads/core';
import type { NomeIcone } from '@nads/ui';
import { PAGINAS_NO_MENU } from '../../admin/casca/navegacao';
import type { Operador } from './operador';
import { novidadeLigada } from '../../../comum/novidades';
import { modoDesenvolvedor } from '../../../comum/modoDesenvolvedor';

export const BASE = '/tarefas';

/**
 * As páginas do Fiscal que ficam dentro da aba "Ferramentas" (09/11/2026: "coloque uma aba superior, chamada Ferramentas;
 * dentro dela, deixe no menu lateral…"): no alto ficam os relatórios, a REINF, o SIEG e a Ferramentas. Os endereços não mudam.
 */
export const FERRAMENTAS_DO_FISCAL: readonly string[] = ['sintegra', 'faturamento', 'rateio-frete', 'simples', 'fator-r', 'antecipacao-es', 'auditoria-itens', 'tabelas-reforma'];
/**
 * As páginas do Fiscal dentro da aba "Relatórios", ao lado da Ferramentas (02/12/2026: "nao e para ficar em relatorios,
 * preciso que fique na aba do fiscal, apenas eles utilizam essa bomba de imprimir arquivo!"): as Cartas aos clientes e os
 * papéis do mês (eram a janela "Papéis do mês" do Cadastro). Foram um módulo próprio na gaveta por algumas horas; os
 * endereços dele (/tarefas/relatorios/...) levam para cá.
 */
export const RELATORIOS_DO_FISCAL: readonly string[] = ['cartas', 'papel-etiquetas', 'papel-protocolo', 'papel-extratos', 'papel-reinf'];
/** /tarefas/relatorios/<página> (o módulo de 02/12/2026) -> a página do Fiscal */
export const RELATORIOS_PARA_O_FISCAL: Record<string, string> = { cartas: 'cartas', etiquetas: 'papel-etiquetas', protocolo: 'papel-protocolo', extratos: 'papel-extratos', reinf: 'papel-reinf' };

export type IdAplicacao = 'inicio' | 'minhas-empresas' | 'lancatudo' | 'alterdata' | 'defis' | 'lcdpr' | 'shadersci' | 'controle-contabil' | 'contabil' | 'cadastro' | 'fiscal' | 'dp' | 'senhas' | 'drive' | 'contato' | 'mandei' | 'financeiro' | 'entregas' | 'area-cliente' | 'ferramentas' | 'arquivo-fisico' | 'carteira' | 'administrativo' | 'insights' | 'desenvolvedor';

export interface Pagina {
  id: string; rotulo: string; icone: NomeIcone; titulo: string; /** a logo da marca no lugar do ícone (fgts na lateral; as outras nas abas do Fiscal) */ marca?: 'fgts' | 'simples' | 'receita' | 'sped' | 'sieg' | 'coruja';
  /** apagada na lateral; o clique avisa que está em desenvolvimento e não abre (Vitor, 21/10/2026) */
  emDesenvolvimento?: boolean;
  /** só o admin vê (as páginas do Admin nas Configurações; 28/10/2026) */
  soAdmin?: boolean;
  /** só quem tem o papel Desenvolvedor vê (a Central dos robôs nas Configurações; 09/12/2026) */
  soDesenvolvedor?: boolean;
  /** o nome do bloco na barra lateral, em cima da primeira página dele (Cadastro, Admin) */
  secao?: string;
}
export interface Aplicacao {
  id: IdAplicacao; nome: string; icone: NomeIcone; paginas: Pagina[]; pronta: boolean;
  /** o grupo na gaveta ☰ (14/10/2026: "melhore, atualize ícones") e a logo da marca no lugar do ícone (o Drive, o Gmail) */
  grupo: 'Rotinas' | 'Comunicação' | 'Escritório'; marca?: 'drive' | 'gmail' | 'minimum' | 'infinitus' | 'whatsapp';
}

/**
 * O Importador LCDPR (o que era o lcdpr.html do Entregas), só nas empresas com ele (16/10/2026: "coloque o lcdpr como
 * parte da empresa 62 de carlos lucas apenas"; a lista é lcdpr.EMPRESAS_COM_LCDPR, no core). Depois, no mesmo dia ("ele só
 * precisa do lcdpr"), ele virou a rotina do Contábil dessas empresas: a etapa LCDPR do executor, com estas telas nas abas
 * de cima (executor/etapas/lcdpr). O endereço antigo da página da empresa (…/empresa/<código>/lcdpr/<página>) volta
 * para a página da empresa, que abre o executor.
 */
export const PAGINAS_DO_LCDPR: readonly Pagina[] = [
  { id: 'lancamentos', rotulo: 'Lançamentos', icone: 'dinheiro', titulo: 'Importar e conferir' },
  { id: 'categorias', rotulo: 'Categorias', icone: 'grade', titulo: 'Categorias' },
  { id: 'regras', rotulo: 'Regras de NCM', icone: 'hash', titulo: 'Regras de NCM' },
  { id: 'plano', rotulo: 'Plano de contas', icone: 'list', titulo: 'Plano de contas' },
  { id: 'tabelas', rotulo: 'Tabelas de apoio', icone: 'fileText', titulo: 'Tabelas de apoio' },
  { id: 'configuracao', rotulo: 'Configuração', icone: 'settings', titulo: 'Configuração geral' },
];

export const APLICACOES: readonly Aplicacao[] = [
  // o Início (27/10/2026): os avisos do escritório e a última empresa em que a pessoa mexeu, com o progresso dela. Uma tela
  // à parte (27/10/2026: "pq o minhas empresas ta junto do inicio?"): /tarefas/inicio, pelo "Início" da gaveta ☰
  { id: 'inicio', nome: 'Início', icone: 'home', grupo: 'Rotinas', pronta: true, paginas: [
    // uma tela só, sem a barra lateral (Vitor, 09/11/2026: "coloque o que está no menu lateral em uma tela só"): os avisos, a
    // última empresa e, embaixo, as tarefas delegadas com as abas (Minhas, Delegadas, Concluídas); os links antigos caem aqui, com ?aba=
    { id: 'inicio', rotulo: 'Início', icone: 'home', titulo: 'Início' },
  ] },
  // o nome voltou a ser Minhas empresas para todos (Vitor, 09/11/2026: foi Contábil de 06/11 a 09/11; cada um vê a rotina do
  // setor dele nela). O ícone segue a balança (06/11/2026: "muda o icone também")
  { id: 'minhas-empresas', nome: 'Minhas empresas', icone: 'scale', grupo: 'Rotinas', pronta: true, paginas: [
    // o painel do progresso das empresas (27/10/2026: "a parte de minhas empresas vai virar um dashboard de progresso")
    // uma tela só, sem a barra lateral (27/10/2026: "coloque paradas e configuracoes tudo em uma so tela aqui nesse
    // inicial, remove a barra lateral"): a lista, as etapas paradas e os históricos do Creditor. Os Insights saíram
    { id: 'empresas', rotulo: 'Empresas', icone: 'list', titulo: 'Minhas empresas' },
    // as Justificativas e as Configurações abrem em janela, pelos botões da barra da lista (Vitor, 28/10/2026: "remover esse
    // menu superior e colocar uns ícones de botões de justificativas e configurações aparecer uma popup")
  ] },
  // o Lançatudo (17/11/2026: "um Mister dentro do nads"): o extrato do banco em lançamentos prontos para o Alterdata, com as
  // regras da empresa; o Contábil e o admin, só no modo desenvolvedor até o Vitor aprovar (a novidade 'lancatudo')
  // uma tela só, sem a barra lateral (18/11/2026: "remove essa barra lateral"): as Regras abrem em janela, pelo botão da barra
  // de cima; o link antigo /tarefas/lancatudo/regras abre a tela com a janela das Regras
  // o Infinitus (16/12/2026: "o nome vai ser Infinitus… coloque como módulo separado… no estilo do minimum"): o Lançatudo com o
  // nome novo e a marca como a do minimum (a letra numa serifada bem pesada); o id e os endereços continuam 'lancatudo'
  { id: 'lancatudo', nome: 'Infinitus', icone: 'infinito', marca: 'infinitus', grupo: 'Rotinas', pronta: true, paginas: [
    { id: 'lancamentos', rotulo: 'Lançamentos', icone: 'list', titulo: 'Lançamentos do extrato' },
    // sem barra lateral, não aparece em lugar nenhum: só faz o link das Regras abrir a tela com a janela delas
    { id: 'regras', rotulo: 'Regras', icone: 'settings', titulo: 'Lançamentos do extrato' },
  ] },
  // o Alterdata (02/12/2026: "coloca a tela como um módulo próprio"): o balancete e o razão lidos do backup, escolhendo a empresa
  // e o mês; o Contábil e o admin, só no modo desenvolvedor. A Correção geral (07/12/2026): o que o supervisor corrige
  // o LCDPR como módulo (03/12/2026: "deixa apenas para gustavo.s um modulo do lcdpr", depois que a 62 saiu do Contábil): as
  // mesmas telas da etapa LCDPR, com a lateral; a empresa e os meses no topo. Só quem está em lcdpr.QUEM_VE_O_MODULO_LCDPR
  { id: 'lcdpr', nome: 'LCDPR', icone: 'dinheiro', grupo: 'Rotinas', pronta: true, paginas: [...PAGINAS_DO_LCDPR] },
  // a DEFIS (07/12/2026: "coloca como modulo"): a planilha da declaração anual do Simples preenchida pelo backup do Alterdata;
  // o Fiscal e o admin; o Contábil, no modo desenvolvedor (quem vê está em aplicacoesDe). Uma tela só
  { id: 'defis', nome: 'DEFIS', icone: 'recibo', grupo: 'Rotinas', pronta: true, paginas: [
    { id: 'planilha', rotulo: 'Planilha', icone: 'recibo', titulo: 'DEFIS' },
  ] },
  { id: 'alterdata', nome: 'Alterdata', icone: 'fileDown', grupo: 'Rotinas', pronta: true, paginas: [
    { id: 'balancete', rotulo: 'Balancete e Razão', icone: 'fileDown', titulo: 'Balancete e Razão' },
    { id: 'erros', rotulo: 'Correção geral', icone: 'checklist', titulo: 'Correção geral' },
  ] },
  // o ShadersCI (23/11/2026: "Quero fazer uma aba de lançamento mais clean, a do meu sistema SCI é horrivel"): os lançamentos digitados
  // para o SCI, pelos planos padrão 90113 e 90011, e a planilha do gerador do SCI; uma tela só, sem a barra lateral. O Contábil e o
  // admin; 24/11/2026: "ShadersCI troca para minimum, o nome"; na versão final desde 25/11/2026, só com os Lançamentos (o Extratudo
  // fica no modo desenvolvedor: useShadersCi)
  // o m da logo do minimum no lugar do ícone, na gaveta (25/11/2026: "Coloca o m de minimum, na logo do menu lateral")
  { id: 'shadersci', nome: 'minimum', icone: 'list', marca: 'minimum', grupo: 'Rotinas', pronta: true, paginas: [
    { id: 'lancamentos', rotulo: 'Lançamentos', icone: 'list', titulo: 'minimum' },
  ] },
  // o Controle contábil (23/11/2026: a planilha "CONTROLE CONTÁBIL 2026" do Fernando virou módulo): até que mês a contabilidade
  // de cada empresa está feita no ano, a situação e a pendência; uma tela só, sem a barra lateral. Na versão final só para o
  // Fernando (25/11/2026: "Controle forestry somente para fernando, depois peco para liberar para algum usuario")
  // o nome (25/11/2026: "O nome da aplicacao será Controle Forestry"); o id e o banco continuam controle-contabil
  { id: 'controle-contabil', nome: 'Controle Forestry', icone: 'checklist', grupo: 'Rotinas', pronta: true, paginas: [
    { id: 'empresas', rotulo: 'Empresas', icone: 'list', titulo: 'Controle Forestry' },
    // a destinação das compras (08/12/2026): a planilha do Aegro com as notas do backup do Alterdata, conferida como o LCDPR
    { id: 'compras', rotulo: 'Compras', icone: 'recibo', titulo: 'Compras Forestry' },
  ] },
  // o Contábil saiu da gaveta (27/10/2026): a Visão geral foi removida e as Paradas e as Configurações foram para
  // Minhas empresas; os links antigos (/tarefas/contabil/...) caem lá
  // o Fiscal no mesmo modelo do Contábil (Vitor, 05/10/2026): as empresas com a rotina do Fiscal, a visão e as paradas
  { id: 'fiscal', nome: 'Fiscal', icone: 'recibo', grupo: 'Rotinas', pronta: true, paginas: [
    // Empresas, Painel, Visão geral e Paradas saíram (27/10/2026: "essas abas que estão marcadas de vermelho vão ser
    // removidas"): a empresa se abre por Minhas empresas, escolhendo o setor; ficam as ferramentas do Fiscal
    // o menu em duas partes (28/10/2026: "separa nessa ordem: Empresas … Ferramentas: o restante"): em Empresas, o Relatório
    // de cada regime (a planilha RELATORIO EMPRESA 2026 no estilo das Obrigações do DP, com a REINF; "lucro presumido e
    // simples são diferentes, deixa cada um separado"; tomou o lugar do Controle de tributos: os links antigos caem no Simples;
    // as Particularidades voltaram para a tabela dele, 28/10/2026: os links delas caem no Relatório do regime)
    { id: 'relatorio-simples', rotulo: 'Simples Nacional', icone: 'painel', titulo: 'Relatório Simples', secao: 'Empresas', marca: 'simples' },
    { id: 'relatorio-presumido', rotulo: 'Lucro Presumido', icone: 'painel', titulo: 'Relatório Lucro Presumido', secao: 'Empresas', marca: 'receita' },
    // as Ferramentas: a REINF (o fluxo do Notion do Heverton)
    { id: 'reinf', rotulo: 'REINF', icone: 'fileUp', titulo: 'REINF', secao: 'Ferramentas', marca: 'sped' },
    // o SIEG fora da rotina (31/10/2026: "coloca uma função de baixar do sieg q tinha na rotina … coloca um módulo la")
    { id: 'sieg', rotulo: 'SIEG', icone: 'download', titulo: 'SIEG', secao: 'Ferramentas', marca: 'sieg' },
    // o leitor do SINTEGRA (Vitor, 15/10/2026: "montar um leitor de sintegra")
    { id: 'sintegra', rotulo: 'SINTEGRA', icone: 'fileText', titulo: 'Leitor do SINTEGRA', secao: 'Ferramentas' },
    // a relação de faturamento dos clientes (Heverton, 20/10/2026; o usuário decidiu em 21/10: a receita de cada cliente)
    { id: 'faturamento', rotulo: 'Faturamento', icone: 'dinheiro', titulo: 'Faturamento dos clientes', secao: 'Ferramentas' },
    // o rateio do frete e do desconto de uma nota pelas tributações (Heverton, 22/10/2026: a planilha "RATEIO - FRETE")
    { id: 'rateio-frete', rotulo: 'Rateio de frete', icone: 'caminhao', titulo: 'Rateio de frete', secao: 'Ferramentas' },
    // a calculadora do Simples Nacional, a planilha do Fiscal preenchida com o SIEG e a folha do DP (Heverton, 22/10/2026);
    // "Calculadora do Simples" no menu, para não repetir o Simples Nacional de Empresas
    { id: 'simples', rotulo: 'Calculadora do Simples', icone: 'recibo', titulo: 'Calculadora do Simples Nacional', secao: 'Ferramentas' },
    // a projeção do Fator R (26/11/2026: a planilha "PROJEÇÃO FATOR R 6.0" do Fiscal): a receita do PGDAS-D do robô, a folha
    // do 2.3 dele ou digitada, e o Fator R de cada PA do ano; só o Fiscal e o admin
    { id: 'fator-r', rotulo: 'Projeção do Fator R', icone: 'barChart', titulo: 'Projeção do Fator R', secao: 'Ferramentas' },
    // a antecipação do ICMS do ES (Heverton, 22/10/2026: a planilha "Antecipação ICMS-ES", com as notas do SIEG)
    { id: 'antecipacao-es', rotulo: 'Antecipação ICMS-ES', icone: 'fileSearch', titulo: 'Antecipação de ICMS — ES', secao: 'Ferramentas' },
    // a auditoria tributária dos itens (04/11/2026: o prompt "Gestor Fiscal e Auditor Tributário" virou ferramenta): a
    // planilha de itens ganha o PIS/COFINS (monofásico, alíquota zero) e o ICMS-ST de MG, e sai auditada
    { id: 'auditoria-itens', rotulo: 'Auditoria de itens', icone: 'checklist', titulo: 'Auditoria de itens — PIS/COFINS e ICMS-ST MG', secao: 'Ferramentas' },
    // a aba Relatórios (02/12/2026, RELATORIOS_DO_FISCAL): as Cartas aos clientes (12/11/2026: "preciso de um envio de carta de
    // balanco para varios clientes para o final do ano, e todo mês enviar mandar um cheklist do que ele tem que enviar") e os
    // papéis do mês para imprimir
    { id: 'cartas', rotulo: 'Cartas aos clientes', icone: 'envelope', titulo: 'Cartas aos clientes', secao: 'Cartas' },
    { id: 'papel-etiquetas', rotulo: 'Etiquetas do mês', icone: 'fileText', titulo: 'Etiquetas do mês', secao: 'Papéis do mês' },
    { id: 'papel-protocolo', rotulo: 'Protocolo de tributos', icone: 'list', titulo: 'Protocolo de entrega de tributos', secao: 'Papéis do mês' },
    { id: 'papel-extratos', rotulo: 'Protocolo de extratos', icone: 'landmark', titulo: 'Protocolo de extratos', secao: 'Papéis do ano' },
    { id: 'papel-reinf', rotulo: 'Protocolo da REINF', icone: 'fileUp', titulo: 'Protocolo da REINF', secao: 'Papéis do ano' },
    // as tabelas oficiais da Reforma (22/11/2026: a fase 2 das calculadoras da Receita): o cClassTrib, o CST e as alíquotas
    { id: 'tabelas-reforma', rotulo: 'Tabelas da Reforma', icone: 'fileSearch', titulo: 'Tabelas da Reforma — cClassTrib, CST e alíquotas', secao: 'Ferramentas' },
  ] },
  // o DP (Vitor, 06/10/2026: o Checklist Folha "seria a rotina do dp"): as empresas com a rotina do DP, o painel da
  // planilha (números, gráficos, o progresso por responsável e as obrigações de cada cliente), a visão e as paradas
  { id: 'dp', nome: 'Departamento Pessoal', icone: 'usuario', grupo: 'Rotinas', pronta: true, paginas: [
    // tudo no tabelão (Vitor, 06/10/2026: "sem a parte de checklist"); as páginas na barra lateral ("eu ainda quero uma
    // barra lateral"); em Obrigações, uma tabela só, com as colunas agrupadas (Folha, eSocial, Guias, REINF, Entrega)
    // as Obrigações viram o Início, a primeira página: o DP já abre nela (Vitor, 28/10/2026)
    { id: 'obrigacoes', rotulo: 'Início', icone: 'home', titulo: 'Início' },
    { id: 'resumo', rotulo: 'Resumo', icone: 'painel', titulo: 'Resumo do mês' },
    // a Visão geral saiu do DP (Vitor, 28/10/2026: "remove essa aba"); o link antigo cai no Resumo
    // a guia do FGTS Digital pelo robô da nuvem, com o certificado do escritório (Vitor, 07/10/2026)
    { id: 'fgts', rotulo: 'FGTS Digital', icone: 'fileDown', titulo: 'FGTS Digital', marca: 'fgts' },
    // os documentos do mês que já estão na pasta do cliente, por e-mail pelo robô da nuvem (27/10/2026: "uma aba de envios")
    { id: 'envios', rotulo: 'Envios', icone: 'envelope', titulo: 'Envios ao cliente' },
    // os parâmetros de cada cliente (Vitor, 06/10/2026: "quero que o dp tenha a própria aba de configurações")
    // os textos de consulta que vieram do Toriba (Vitor, 14/10/2026: "importa as legislações em uma aba no DP")
    { id: 'legislacao', rotulo: 'Legislação', icone: 'scale', titulo: 'Legislação' },
    { id: 'configuracoes', rotulo: 'Configurações', icone: 'settings', titulo: 'Configurações' },
    // o Ponto do escritório (no lugar do Expert Ponto), numa aba do DP desde 08/12/2026 ("coloca o ponto dentro do dp"): as páginas
    // dele ficam na barra lateral, como as Ferramentas do Fiscal; só o Diretor e o Dono (aplicacoesDe)
    { id: 'ponto-folha', rotulo: 'Folha de ponto', icone: 'clock', titulo: 'Folha de ponto', secao: 'Ponto' },
    { id: 'ponto-banco', rotulo: 'Banco de horas', icone: 'scale', titulo: 'Banco de horas', secao: 'Ponto' },
    { id: 'ponto-funcionarios', rotulo: 'Funcionários', icone: 'equipe', titulo: 'Funcionários', secao: 'Ponto' },
    { id: 'ponto-importar', rotulo: 'Importar do relógio', icone: 'upload', titulo: 'Importar do relógio', secao: 'Ponto' },
    { id: 'ponto-configuracoes', rotulo: 'Configurações', icone: 'settings', titulo: 'Configurações do ponto', secao: 'Ponto' },
    { id: 'ponto-historico', rotulo: 'Histórico', icone: 'list', titulo: 'Histórico do ponto', secao: 'Ponto' },
  ] },
  // a entrega de documentos aos clientes, trazida do Entregas (16/10/2026: "quero integrar no app … o entregas"; "quero só a
  // parte de entregas"): a Rota (as paradas, Nova entrega, confirmar com a assinatura ou a foto) e o Painel do mês; todo o
  // escritório, como no Entregas (lá qualquer pessoa da equipe vê a Nova entrega, a Rota e o Painel)
  // 16/10/2026 ("só copia o entregas e joga aqui no design n1"): as três abas de lá, na mesma ordem (a Nova entrega primeiro)
  { id: 'entregas', nome: 'Entregas', icone: 'caminhao', grupo: 'Rotinas', pronta: true, paginas: [
    { id: 'nova', rotulo: 'Nova entrega', icone: 'lapis', titulo: 'Nova entrega' },
    { id: 'rota', rotulo: 'Rota', icone: 'caminhao', titulo: 'Rota' },
    { id: 'painel', rotulo: 'Painel', icone: 'painel', titulo: 'Painel do mês' },
    // as Solicitações (16/10/2026) saíram em 30/11/2026 (o dono: "remove isso do módulo de entregas"): o pedido ao office boy
    // é uma tarefa delegada a ele (com a Entrega marcada, vai também a parada na Rota)
  ] },
  // as senhas gov.br e os certificados digitais, no cofre com a chave por pessoa (Vitor, 07/10/2026); todo o escritório
  { id: 'senhas', nome: 'Senhas', icone: 'lock', grupo: 'Escritório', pronta: true, paginas: [
    // os nomes novos (Vitor, 09/12/2026: "ao inves da aba chamar empresas, coloque o nome de certificados e o que esta escrito
    // certificados coloca outro nome, ficou confuso pra mim"; "Contas GOV troca pra senhas gov"); os endereços continuam os mesmos
    { id: 'empresas', rotulo: 'Certificados', icone: 'briefcase', titulo: 'Certificados e gov.br das empresas' },
    // o painel dos certificados: próximos a vencer, vencidos e válidos (07/10/2026)
    { id: 'certificados', rotulo: 'Vencimentos', icone: 'barChart', titulo: 'Vencimentos dos certificados' },
    // as contas gov.br de pessoas (CPF), importadas da planilha (Vitor, 07/10/2026)
    { id: 'gov', rotulo: 'Senhas gov.br', icone: 'usuario', titulo: 'Senhas gov.br' },
    // "Liberação de acessos" (Vitor, 06/11/2026: era "Acesso"); o endereço segue /tarefas/senhas/acesso
    { id: 'acesso', rotulo: 'Liberação de acessos', icone: 'usuario', titulo: 'Liberação de acessos' },
  ] },
  // o arquivo físico (19/11/2026: "os documentos ficam em caixas, e dentro de cada caixa há envelopes … quero saber o que tem em
  // cada caixa e encontrar um documento de forma mais fácil"): todo o escritório; no modo desenvolvedor até ser aprovado
  { id: 'arquivo-fisico', nome: 'Arquivo físico', icone: 'arquivo', grupo: 'Escritório', pronta: true, paginas: [
    { id: 'caixas', rotulo: 'Caixas', icone: 'arquivo', titulo: 'Caixas do arquivo' },
    // os envelopes impressos esperando quem arquive (19/11/2026: "o responsável imprime, coloca o envelope, e outra pessoa arquiva")
    { id: 'arquivar', rotulo: 'A arquivar', icone: 'caixaEntrada', titulo: 'Aguardando arquivamento' },
    { id: 'encontrar', rotulo: 'Encontrar', icone: 'search', titulo: 'Encontrar um documento' },
    { id: 'retirados', rotulo: 'Retirados', icone: 'clock', titulo: 'Retirados' },
    // a volta para o cliente depois de 3 anos no escritório (19/11/2026, eram 2 até 23/12; era o Descarte por prazo de guarda)
    { id: 'devolucao', rotulo: 'Devolução', icone: 'caminhao', titulo: 'Volta para o cliente' },
  ] },
  // o financeiro do escritório (15/10/2026: "vamos criar um emissor de notas fiscais para o financeiro"): as NFS-e de
  // honorários da Nilma (Taiobeiras, E&L), emitidas pelo robô da nuvem; só o admin e o diretor
  { id: 'financeiro', nome: 'Financeiro', icone: 'cartao', grupo: 'Escritório', pronta: true, paginas: [
    // o painel (22/10/2026: "faça um dashboard de entradas, saídas dentre outros"), a primeira página do Financeiro
    { id: 'painel', rotulo: 'Painel', icone: 'barChart', titulo: 'Painel financeiro' },
    // o Movimento de Caixa e o Plano de Contas que vieram do Toriba (19/10/2026), no início do Financeiro
    { id: 'caixa', rotulo: 'Caixa', icone: 'dinheiro', titulo: 'Movimento de caixa' },
    // as contas a pagar (28/10/2026: "o Contas a Pagar do Toriba, no nads"). Os fornecedores viraram um botão dentro dela,
    // numa janela (30/10/2026: "joga essa tela de fornecedores para um botão dentro de contas a pagar")
    { id: 'pagar', rotulo: 'Contas a pagar', icone: 'codigoBarras', titulo: 'Contas a pagar' },
    // o envio dos boletos de honorários aos clientes (10/11/2026)
    { id: 'boletos', rotulo: 'Boletos', icone: 'envelope', titulo: 'Boletos aos clientes' },
    // o extrato do banco (23/10/2026: "vai se tornar um importador de extrato que vai trazer os dados e informações
    // para o dashboard inicial"); o endereço antigo /financeiro/conciliacao abre o importador. O Resultado por conta
    // virou um botão do Painel, numa janela flutuante (22/10/2026). Honorários e Devedores saíram do menu (30/10/2026)
    { id: 'extrato', rotulo: 'Importar extrato', icone: 'fileUp', titulo: 'Importar extrato do banco' },
    { id: 'plano', rotulo: 'Plano de contas', icone: 'list', titulo: 'Plano de contas' },
    { id: 'notas', rotulo: 'Notas fiscais', icone: 'recibo', titulo: 'Notas fiscais' },
    // o lado do Financeiro da Carteira (Vitor, 12/11/2026: "coloque a função carteira aqui no financeiro, essas funções, e
    // remova do carteira"): as comissões do mês de todos (aprovar, recusar, pagar) e o envio dos holerites e comprovantes
    { id: 'comissoes-equipe', rotulo: 'Comissões da equipe', icone: 'checklist', titulo: 'Comissões da equipe' },
    { id: 'holerites-equipe', rotulo: 'Enviar holerites', icone: 'upload', titulo: 'Holerites e comprovantes da equipe' },
    // os Insumos de todos (Vitor, 13/11/2026: "é um só, simples, que aparece no financeiro"): a mesma lista da Carteira
    { id: 'insumos-equipe', rotulo: 'Insumos', icone: 'impressora', titulo: 'Insumos da equipe' },
    // a Equipe (Vitor, 19/11/2026: "Deixa so uma aba equipe... Enviar holerites, insumos, comissoes da equipe, em um menu lateral"):
    // para o Diretor e o Dono, no lugar das três abas e do Plano de contas (que abre pelo Configurar das Configurações)
    { id: 'equipe', rotulo: 'Equipe', icone: 'equipe', titulo: 'Equipe' },
    { id: 'configuracoes', rotulo: 'Configurações', icone: 'settings', titulo: 'Configurações do emissor' },
  ] },
  // a Carteira (12/11/2026): as comissões de cada pessoa e os holerites e pagamentos (o lado do Financeiro foi para o
  // Financeiro). A Visão geral e as Finanças pessoais saíram (Vitor, 12/11/2026: "deixe somente em carteira, o comissões e
  // holerites de pagamento"; os valores foram para os Holerites). Por enquanto só o Vitor usa (carteiraLiberada): os outros
  // veem o botão e a tela "em desenvolvimento"
  // o nome do app (Vitor, 19/11/2026: "Troca o nome do app para Ihul!"); o id e os endereços continuam carteira
  { id: 'carteira', nome: 'Ihul!', icone: 'moedas', grupo: 'Escritório', pronta: true, paginas: [
    // as Comissões e os Holerites numa tela só, o Financeiro (Vitor, 19/11/2026: "Consegue colocar tudo em uma tela so? comissoes e
    // holerites"; "Primeira pagina, Financeiro / Segunda Insumos"); os links antigos (comissoes, documentos) caem nela
    { id: 'financeiro', rotulo: 'Financeiro', icone: 'dinheiro', titulo: 'Seu Financeiro' },
    // os Insumos (Vitor, 12/11/2026: "um menu de Insumos, onde a pessoa registra impressões, pastas, envelopes e caixas
    // criadas"): para toda a equipe, mesmo quem ainda não tem a Carteira
    { id: 'insumos', rotulo: 'Insumos', icone: 'impressora', titulo: 'Insumos' },
  ] },
  // o Administrativo (Vitor, 13/11/2026: "Coloca um botão Admistrativo. Quem vai ter acesso só diretor e dono. Dentro dessa
  // pagina vai ter funcoes do administrativo, contratos, fichar pre cadastrais etc"): a novidade 'administrativo', só no modo
  // desenvolvedor por enquanto
  { id: 'administrativo', nome: 'Administrativo', icone: 'briefcase', grupo: 'Escritório', pronta: true, paginas: [
    { id: 'entradas', rotulo: 'Entrada de clientes', icone: 'usuario', titulo: 'Entrada de clientes' },
    { id: 'contratos', rotulo: 'Contratos', icone: 'fileText', titulo: 'Contratos', emDesenvolvimento: true },
  ] },
  // a Tela de Insights (plano do Acessórias, 18/11/2026, ficha tela-de-insights; frases do dono: "a Tela de Insights eu quero", "esses paineis so vao ser vistos por diretor e admin", "Todos os seis"):
  // só Diretor e admin, e só no modo desenvolvedor até o Vitor aprovar (a novidade 'insights')
  { id: 'insights', nome: 'Insights', icone: 'barChart', grupo: 'Escritório', pronta: true, paginas: [
    // cada assunto numa página do menu lateral (o dono, 18/11/2026: "pode dividir em menu lateral")
    { id: 'painel', rotulo: 'Visão geral', icone: 'painel', titulo: 'Insights do escritório' },
    { id: 'equipe', rotulo: 'Equipe', icone: 'equipe', titulo: 'A equipe no mês' },
    { id: 'dp', rotulo: 'Departamento Pessoal', icone: 'usuario', titulo: 'Departamento Pessoal' },
    { id: 'guias', rotulo: 'Guias', icone: 'fileText', titulo: 'Guias' },
    { id: 'clientes', rotulo: 'Clientes', icone: 'mensagem', titulo: 'Clientes' },
    { id: 'entregas', rotulo: 'Entregas físicas', icone: 'caminhao', titulo: 'Entregas físicas' },
    { id: 'tarefas', rotulo: 'Tarefas atrasadas', icone: 'clock', titulo: 'Tarefas atrasadas' },
  ] },
  // as Configurações (Vitor, 28/10/2026: "Cadastro, esse admin, colocar tudo em um botão Configurações; todos esses botões
  // dos menus nessa tela"): o Cadastro (Empresas e Equipe; o endereço continua /tarefas/cadastro/...) e, só para o admin,
  // as páginas do site do admin, as mesmas telas, aqui dentro (o link Admin da gaveta saiu)
  { id: 'cadastro', nome: 'Configurações', icone: 'settings', grupo: 'Escritório', pronta: true, paginas: [
    { id: 'empresas', rotulo: 'Empresas', icone: 'briefcase', titulo: 'Empresas', secao: 'Cadastro' },
    // a organização nova (Vitor, 13/10/2026: "reveja a estrutura inteira do cadastro"): os Usuários (as pessoas e a proteção
    // do login; era "Equipe" até 28/10/2026: "troque a palavra equipe p/ Usuários")
    { id: 'usuarios', rotulo: 'Usuários', icone: 'usuario', titulo: 'Usuários', secao: 'Cadastro' },
    // a Visão geral, o Robô, a Saúde dos robôs, o Uso do sistema, o Sistema e agentes e a Releitura dos extratos saíram do menu
    // (25/11/2026: "remove isso"); as telas continuam no código
    ...PAGINAS_NO_MENU.map(p => ({ id: p.id, rotulo: p.rotulo, icone: p.icone, titulo: p.titulo, secao: 'Admin', soAdmin: true })),
    // a Central dos robôs (Vitor, 09/12/2026: "a página central de robôs, deixa disponível apenas para desenvolvedores, em
    // configurações"): saiu do módulo Desenvolvedor; abre /robos dentro do nads (rotasDoModoDev.tsx)
    { id: 'robos', rotulo: 'Central dos robôs', icone: 'robo', titulo: 'Central dos robôs', secao: 'Desenvolvedor', soDesenvolvedor: true },
    // os ajustes da Sona (29/12/2026: "nas configuracoes da sona, na aba desenvolvedor e o icone da corujinha"): novidade em teste
    { id: 'sona', rotulo: 'Sona', icone: 'mensagem', titulo: 'Sona', secao: 'Desenvolvedor', soDesenvolvedor: true, marca: 'coruja' },
    // o que cada empresa manda por mês (30/12/2026: "coloca aqui as configs das empresas da gestao de documentos")
    { id: 'gestao-de-documentos', rotulo: 'Gestão de documentos', icone: 'checklist', titulo: 'Gestão de documentos', secao: 'Desenvolvedor', soDesenvolvedor: true },
  ] },
  // as Ferramentas (30/10/2026: "um botão de Ferramentas ao lado da engrenagem"): utilitários de documentos que rodam no
  // navegador (PDF: separar, juntar, girar, tirar páginas, virar imagem ou texto; planilhas). Sem entrada na gaveta: o botão
  // fica no pé dela (useCascaTarefas.ferramentas), para todos
  { id: 'ferramentas', nome: 'Ferramentas', icone: 'wrench', grupo: 'Escritório', pronta: true, paginas: [
    { id: 'documentos', rotulo: 'Documentos', icone: 'fileText', titulo: 'Ferramentas de documentos' },
  ] },
  // a Área do Cliente (Vitor, 16/10/2026): o lado do escritório do site que o cliente abre pelo link secreto. Refeita em
  // 26/11/2026 ("quero que esse modulo seja completamente refeito para suportar e gerenciar de maneira mais simples e
  // coerente a area do cliente como está hoje, preciso que seja o mais bonito e de facil entendimento possivel"; escolhidas
  // as "5 seções"): uma seção para cada pergunta da equipe. O que fazer agora (Hoje), o que o cliente pediu (Solicitações),
  // o que entrou e o que mandamos (Documentos), o que avisamos a todos (Comunicados) e quem tem acesso (Clientes). O Mandei
  // saiu para a aplicação própria, logo abaixo
  { id: 'area-cliente', nome: 'Área do Cliente', icone: 'usuario', grupo: 'Comunicação', pronta: true, paginas: [
    { id: 'hoje', rotulo: 'Hoje', icone: 'home', titulo: 'Área do Cliente' },
    { id: 'solicitacoes', rotulo: 'Solicitações', icone: 'mensagem', titulo: 'Solicitações dos clientes' },
    { id: 'documentos', rotulo: 'Documentos', icone: 'fileText', titulo: 'Documentos dos clientes' },
    // os comunicados aos clientes (22/11/2026, ficha comunicados): a equipe vê; o admin e os diretores publicam
    { id: 'comunicados', rotulo: 'Comunicados', icone: 'sino', titulo: 'Comunicados aos clientes' },
    // como o atendimento pelo WhatsApp está indo (21/12/2026, "queria ter um feedback geral de como tá indo, coloca aqui não?")
    { id: 'atendimentos', rotulo: 'Atendimentos', icone: 'mensagem', titulo: 'Atendimentos pelo WhatsApp' },
    // quem tem acesso (o link, as senhas e a logo): só o admin (30/11/2026: "quem não é adm não deveria ter acesso a essa tela")
    { id: 'clientes', rotulo: 'Clientes', icone: 'equipe', titulo: 'Clientes com acesso', soAdmin: true },
  ] },
  // o Mandei saiu da gaveta (26/11/2026: "remove o madei"); os endereços dele levam para a Área do Cliente
  // o Desenvolvedor (Vitor, 13/11/2026: "quero que a Área do Cliente e a do robô estejam no modo dev do nads"; "um botão que
  // só aparece ou funciona no modo dev"): só com o modo desenvolvedor ligado. Abre, dentro do nads, a Área do Cliente de uma
  // empresa (como o cliente vê) e a Central dos robôs, lendo o banco de verdade e sem gravar nada (rotasDoModoDev.tsx)
  { id: 'desenvolvedor', nome: 'Desenvolvedor', icone: 'monitor', grupo: 'Escritório', pronta: true, paginas: [
    { id: 'sites', rotulo: 'Outros sites', icone: 'monitor', titulo: 'Outros sites no modo desenvolvedor' },
  ] },
  { id: 'drive', nome: 'Drive', icone: 'pasta', grupo: 'Comunicação', marca: 'drive', pronta: true, paginas: [
    { id: 'pastas', rotulo: 'Pastas', icone: 'pasta', titulo: 'Pasta do ano' },
  ] },
  { id: 'contato', nome: 'Gmail', icone: 'envelope', grupo: 'Comunicação', marca: 'gmail', pronta: true, paginas: [
    { id: 'caixa', rotulo: 'E-mails', icone: 'envelope', titulo: 'E-mails do robô' },
    { id: 'historico', rotulo: 'Histórico', icone: 'clock', titulo: 'Execuções do robô' },
  ] },
  // o WhatsApp dos clientes saiu do menu (19/12/2026: "saia de um módulo e vire um popup"): é a janela do botão do canto
  // (telas/whatsapp/JanelaDoWhatsapp); o endereço antigo, /tarefas/whatsapp, abre a janela e volta ao Início (AplicacaoAberta)
];

/**
 * Quem vê e mexe no cadastro das empresas: o admin, o diretor (Vitor, 05/10/2026), o sênior (Vitor, 19/10/2026: "quero
 * que coloque uma opção onde os sênior possam ver e mexer no cadastro das empresas") e o pleno (Vitor, 21/12/2026: "libera
 * o cadastro de empresa para plenos"). Excluir a empresa (só o admin, pelas regras do banco), o Link do cliente
 * (useAcoesDoLink: o admin e o diretor) e trocar os responsáveis (só o diretor) continuam de fora para o sênior e o pleno.
 */
export const podeMexerNoCadastro = (op: Operador | null) => !!op && (op.admin || usuarios.nivelDeDiretor(op.nivel) || op.nivel === 'senior' || op.nivel === 'pleno');

/**
 * O júnior ajusta a empresa dele (30/12/2026, o dono: "da permissão pra júnior entrar aqui, consultar na receita, alterar
 * parâmetros da empresa dele (nada de cadastro) só coisas como contato e afins"): só as Particularidades e o Contato, e só nas
 * empresas em que é responsável (useCartaoDaEmpresa). Os dados do cadastro ele vê e consulta na Receita, sem mudar.
 */
export const podeAjustarAEmpresa = (op: Operador | null) => !!op && (podeMexerNoCadastro(op) || op.nivel === 'junior');
/**
 * Quem abre as Configurações (a engrenagem): quem mexe no Cadastro e, desde 30/12/2026 ("cade as config limitada pros juniors?"),
 * o júnior do Fiscal e do Contábil, só com a lista das empresas dele e as abas de ajuste. O DP não tem responsável por empresa.
 */
export const temConfiguracoes = (op: Operador | null) => podeMexerNoCadastro(op)
  || (podeAjustarAEmpresa(op) && (op?.departamento === 'fiscal' || op?.departamento === 'contabil'));
const ABAS_DE_QUEM_SO_AJUSTA = ['empresa', 'particularidades', 'contabil', 'fiscal', 'contato'];

/** A tela para onde se volta quando a pedida não é da pessoa: Minhas empresas; para quem não tem, o Início. */
export const caminhoDeVolta = (op: Operador | null) => (op && !semMinhasEmpresas(op) ? caminhoDaPagina('minhas-empresas', 'empresas') : BASE + '/inicio');

/** Só o nível Diretor: o admin sem esse nível não conta para o Financeiro (30/10/2026: "remova o acesso de admin ao financeiro"). */
export const temNivelDiretor = (op: Operador | null) => usuarios.nivelDeDiretor(op?.nivel);
/** Quem troca a razão social no Cadastro › Empresa: só o nível Diretor (e o Dono); o admin sem esse nível, não (13/11/2026: "só diretor"). */
export const podeTrocarRazaoSocial = (op: Operador | null) => temNivelDiretor(op);
/** Quem vê o Financeiro (Vitor, 09/11/2026): quem é Diretor já tem, sem como desligar; os outros, só com o papel Financeiro, que só o Diretor autoriza. */
export const podeVerOFinanceiro = (op: Operador | null) => !!op && (temNivelDiretor(op) || !!op.financeiro);

/** A Carteira por enquanto só para o Vitor (12/11/2026); os outros veem o botão e a tela "em desenvolvimento". */
/** quem tem a Carteira inteira: a liberada (o Vitor) e, desde 19/11/2026, o Diretor e o Dono (o nível da conta) */
export const carteiraLiberada = (op: Operador | null) => !!op && (carteira.liberadaPara(op.nome) || usuarios.nivelDeDiretor(op.nivel));
/** o Ihul! (o Seu Financeiro de cada pessoa) para todo o escritório (Vitor, 23/11/2026: "publica o ihul pra todo mundo"); as páginas
 *  da equipe no Financeiro continuam pela carteiraLiberada */
export const ihulParaTodos = (op: Operador | null) => !!op;
/** as páginas do Financeiro que eram da Carteira (12/11/2026); os endereços antigos da Carteira levam para elas */
export const PAGINAS_DA_CARTEIRA_NO_FINANCEIRO = ['comissoes-equipe', 'holerites-equipe'];
export const CARTEIRA_PARA_O_FINANCEIRO: Record<string, string> = { pagamentos: 'comissoes-equipe', enviar: 'holerites-equipe' };

/**
 * Quem abre a rotina e o cadastro de outro setor: o admin e o diretor (Vitor, 06/11/2026: "quem é do fiscal, não é para ter
 * acesso a coisas do contábil"). Os outros ficam no setor deles (o ?dep= de outro setor é ignorado).
 */
export const podeVerOutrosSetores = (op: Operador | null) => !!op && (op.admin || usuarios.nivelDeDiretor(op.nivel));

/**
 * O que só o Diretor (ou o admin) faz; Sênior, Pleno e Júnior de todos os setores não (Vitor, 06/11/2026): excluir
 * certificado, fazer entrega (no Entregas eles só veem o Painel) e trocar empresas entre responsáveis.
 */
export const ehDiretor = (op: Operador | null) => !!op && (op.admin || usuarios.nivelDeDiretor(op.nivel));

/** As abas da janela da empresa no Cadastro que a pessoa vê: as do Contábil só para o Contábil (e quem vê os outros setores). */
export const abasDoCadastroDe = (op: Operador | null) =>
  ABAS_DO_CADASTRO.filter(a => (a.grupo !== 'Contábil' || podeVerOutrosSetores(op) || op?.departamento === 'contabil') && (a.id !== 'obrigacoes' || novidadeLigada('obrigacoes-por-empresa'))
    && (a.id !== 'area-cliente' || (!!op && usuarios.nivelDeDiretor(op.nivel)))
    && (podeMexerNoCadastro(op) || ABAS_DE_QUEM_SO_AJUSTA.includes(a.id))
    // com as Particularidades, os dois Parâmetros saem da lista (estão dentro dela); sem, a aba nova não aparece
    && (novidadeLigada('particularidades') ? a.id !== 'contabil' && a.id !== 'fiscal' : a.id !== 'particularidades')
    // o Plano de contas da empresa desligado por enquanto (26/11/2026: "Plano de contas por enquanto desabilita isso aqui")
    && a.id !== 'plano');

const veODp = (op: Operador) => op.admin || op.departamento === 'dp';
/** O Ponto: só o Diretor e o Dono (o nível, não o admin): tem atestado e falta de cada pessoa. */
const veOPonto = (op: Operador) => usuarios.nivelDeDiretor(op.nivel) && novidadeLigada('ponto');
/** as páginas do Ponto, dentro do DP (08/12/2026) */
export const ehDoPonto = (pagina: string) => pagina.startsWith('ponto-');

/**
 * O Fiscal não vê Minhas empresas (30/12/2026: 'Remove ou oculta a funcao "minhas empresas" para quem tem o cargo do fiscal'): sai do
 * menu, e o link da lista leva ao Início. O Diretor e o admin, que abrem os outros setores, continuam vendo. A página de uma
 * empresa (/minhas-empresas/empresa/<código>), que as tarefas e a busca abrem, continua.
 */
export const semMinhasEmpresas = (op: Pick<Operador, 'admin' | 'departamento' | 'nivel'>) =>
  op.departamento === 'fiscal' && !op.admin && !usuarios.nivelDeDiretor(op.nivel) && novidadeLigada('fiscal-sem-minhas-empresas');

/** O Arquivo físico na tela nova (23/12/2026): os nomes das páginas no menu; os ids e os endereços são os de hoje. */
const ARQUIVO_FISICO_NOVO: Record<string, Pick<Pagina, 'rotulo' | 'titulo'>> = {
  caixas: { rotulo: 'Prateleiras', titulo: 'Prateleiras' }, arquivar: { rotulo: 'A arquivar', titulo: 'A arquivar' },
  retirados: { rotulo: 'Retirados', titulo: 'Retirados' }, devolucao: { rotulo: 'Entrega', titulo: 'Entrega ao cliente' },
};

/** As aplicações que a pessoa vê: Fiscal só para o Fiscal; Contábil só para o Contábil; Drive para todos; Gmail para os dois (admin vê tudo). */
export function aplicacoesDe(op: Operador): Aplicacao[] {
  return APLICACOES.filter(a =>
    // o Início voltou para todos (Vitor, 06/11/2026, à tarde: "eles também não têm acesso à aba Início, resolva"; de manhã
    // tinha saído): todo o escritório vê o mural de avisos
    (a.id !== 'fiscal' || op.admin || op.departamento === 'fiscal') &&
    (a.id !== 'minhas-empresas' || !semMinhasEmpresas(op)) &&
    // o Diretor de outro setor entra no DP só pelo Ponto (as outras páginas saem abaixo)
    (a.id !== 'dp' || veODp(op) || veOPonto(op)) &&
    (a.id !== 'contabil' || op.admin || op.departamento === 'contabil') &&
    (a.id !== 'lancatudo' || ((op.admin || op.departamento === 'contabil') && novidadeLigada('lancatudo'))) &&
    // o Alterdata (o balancete e o razão do backup, em teste): o Contábil e o admin, só com o modo desenvolvedor ligado
    // o LCDPR (03/12/2026): só o Gustavo.S (lcdpr.veOModuloLcdpr), nem o admin
    (a.id !== 'lcdpr' || lcdpr.veOModuloLcdpr(op.nome)) &&
    (a.id !== 'alterdata' || ((op.admin || op.departamento === 'contabil') && modoDesenvolvedor())) &&
    // a DEFIS na versão final para o Fiscal (07/12/2026: "libera pra todos do fiscal o modulo da defis") e o admin; o
    // Contábil, só no modo desenvolvedor
    (a.id !== 'defis' || op.admin || op.departamento === 'fiscal' || (op.departamento === 'contabil' && modoDesenvolvedor())) &&
    // o minimum na versão final para os diretores (27/11/2026: "Publica o minimum na final apenas para diretores, pode publicar
    // direto, irei precisar gravar algumas coisas no banco"); para o resto do Contábil, só no modo desenvolvedor
    (a.id !== 'shadersci' || ehDiretor(op) || ((op.admin || op.departamento === 'contabil') && novidadeLigada('shadersci'))) &&
    // o Controle Forestry só para quem está liberado (25/11/2026: "Controle forestry somente para fernando, depois peco para
    // liberar para algum usuario pra nao ficar muito poluido"): nem o diretor, nem o admin
    (a.id !== 'controle-contabil' || t.controleContabilLiberadoPara(op.nome)) &&
    // o Drive do robô: para toda a equipe (26/10/2026: "libera o drive para todos os usuarios"); o Gmail (01/10/2026): o
    // contábil e o fiscal (cada um vê a caixa da Nilma e a do próprio setor)
    (a.id !== 'contato' || op.admin || op.departamento === 'contabil' || op.departamento === 'fiscal') &&
    // a Área do Cliente só para o Diretor e o Dono (30/12/2026: "area do cliente somente para diretores e donos")
    (a.id !== 'area-cliente' || usuarios.nivelDeDiretor(op.nivel)) &&
    // o Cadastro (empresas e equipe): o admin, o diretor (Vitor, 05/10/2026) e o sênior (19/10/2026)
    (a.id !== 'cadastro' || temConfiguracoes(op)) &&
    // o Financeiro (as notas fiscais do escritório): o Diretor e quem ele autorizar (09/11/2026)
    (a.id !== 'financeiro' || podeVerOFinanceiro(op)) &&
    // o Administrativo: só o Diretor e o Dono (o nível, não o admin), e só no modo desenvolvedor até o Vitor aprovar
    (a.id !== 'administrativo' || (usuarios.nivelDeDiretor(op.nivel) && novidadeLigada('administrativo'))) &&
    // a Tela de Insights: só Diretor e admin (o dono, 18/11/2026: "esses paineis so vao ser vistos por diretor e admin")
    (a.id !== 'insights' || (ehDiretor(op) && novidadeLigada('insights'))) &&
    // o Arquivo físico: todo o escritório, no modo desenvolvedor até ser aprovado (19/11/2026)
    (a.id !== 'arquivo-fisico' || novidadeLigada('arquivo-fisico')) &&
    // a Carteira só no modo desenvolvedor (Vitor, 18/11/2026: "remove o carteira, e apenas no desenvolvedor!!"): some da gaveta e o
    // link direto não abre. Na versão final, só para o Diretor e o Dono, pelo nível da conta (Vitor, 19/11/2026: "divulga a versao
    // final do carteira apenas para os diretores, quero testar, APENAS PARA DIRETORES NA VERSAO FINAL"); desde 23/11/2026, para todos
    // ("publica o ihul pra todo mundo")
    (a.id !== 'carteira' || ihulParaTodos(op)) &&
    // o Desenvolvedor: só para quem é desenvolvedor, com o modo ligado (ligar e desligar recarrega a página)
    (a.id !== 'desenvolvedor' || (op.desenvolvedor && modoDesenvolvedor())))
    // as páginas só do admin (as do Admin, nas Configurações) ficam de fora para os outros
    .map(a => (op.admin || !a.paginas.some(p => p.soAdmin) ? a : { ...a, paginas: a.paginas.filter(p => !p.soAdmin) }))
    .map(a => (op.desenvolvedor || !a.paginas.some(p => p.soDesenvolvedor) ? a : { ...a, paginas: a.paginas.filter(p => !p.soDesenvolvedor) }))
    .map(a => (a.id !== 'cadastro' || novidadeLigada('ajustes-da-sona') ? a : { ...a, paginas: a.paginas.filter(p => p.id !== 'sona') }))
    .map(a => (a.id !== 'cadastro' || novidadeLigada('gestao-de-documentos') ? a : { ...a, paginas: a.paginas.filter(p => p.id !== 'gestao-de-documentos') }))
    // o júnior, nas Configurações, só as Empresas (30/12/2026)
    .map(a => (a.id !== 'cadastro' || podeMexerNoCadastro(op) ? a : { ...a, paginas: a.paginas.filter(p => p.id === 'empresas') }))
    .map(a => (a.id === 'dp' ? { ...a, paginas: a.paginas.filter(p => (ehDoPonto(p.id) ? veOPonto(op) : veODp(op))) } : a))
    // a Área do Cliente por setor (30/12/2026): uma tela no lugar de Hoje, Solicitações e Documentos; os Comunicados saem
    // (o sino da Área do Cliente está oculto) e os Atendimentos pelo WhatsApp ficam com quem abre a Sona (Diretor e Dono)
    .map(a => (a.id !== 'area-cliente' || !novidadeLigada('area-cliente-por-setor') ? a
      : { ...a, paginas: a.paginas.filter(p => !AREA_CLIENTE_NA_TELA_NOVA.includes(p.id) && (p.id !== 'atendimentos' || podeVerOutrosSetores(op))).map(p => (p.id === 'hoje' ? { ...p, rotulo: 'Pedidos e documentos', icone: 'caixaEntrada' as const } : p)) }))
    // a Carteira: quem ainda não tem, só a página de abertura (a tela "em desenvolvimento"); e, no Financeiro, as páginas da
    // Carteira (Comissões da equipe e Enviar holerites) só para quem já tem a Carteira, como antes
    // quem tem a Carteira vê os Insumos na janela Impressões e materiais do Financeiro dela (19/11/2026): a aba some
    .map(a => (a.id === 'carteira' && ihulParaTodos(op) ? { ...a, paginas: a.paginas.filter(p => p.id !== 'insumos') }
      : a.id === 'carteira' && !ihulParaTodos(op) ? { ...a, paginas: a.paginas.filter(p => p.id === 'painel' || p.id === 'insumos') }
      : a.id === 'financeiro' && !carteiraLiberada(op) ? { ...a, paginas: a.paginas.filter(p => !PAGINAS_DA_CARTEIRA_NO_FINANCEIRO.includes(p.id)) } : a))
    // no Entregas, quem não é Diretor só vê o Painel (06/11/2026: "não pode realizar nenhuma entrega"); os links da Nova
    // entrega, da Rota e das Solicitações caem no Painel
    // o Financeiro dos diretores (19/11/2026: "pode publicar tudo para versao final, apenas para diretores"): a aba Equipe no lugar das
    // Comissões da equipe, do Enviar holerites e dos Insumos; os outros, as abas de antes. O Plano de contas voltou a ser aba para
    // todos (19/11/2026: "pode colocar de volta em uma aba separada so que com o visual bonito"); o Configurar das Configurações
    // continua abrindo a mesma tela numa janela
    .map(a => (a.id !== 'financeiro' ? a : usuarios.nivelDeDiretor(op.nivel)
      ? { ...a, paginas: a.paginas.filter(p => !['comissoes-equipe', 'holerites-equipe', 'insumos-equipe'].includes(p.id)) }
      : { ...a, paginas: a.paginas.filter(p => p.id !== 'equipe') }))
    .map(a => (a.id === 'entregas' && !ehDiretor(op) ? { ...a, paginas: a.paginas.filter(p => p.id === 'painel') } : a))
    // a lista dos usuários cadastrados só para o Diretor e o admin (Vitor, 06/11/2026: "O sênior, pleno e júnior não pode em
    // hipótese alguma ter acesso onde ele vê os usuários cadastrados, em qualquer função"): os Usuários das Configurações e a
    // Liberação de acessos das Senhas saem; o link direto cai na primeira página liberada. O Sênior também não abre
    // (Vitor, 09/11/2026: "Usuários, apenas admins e diretores têm acesso")
    .map(a => (ehDiretor(op) ? a : a.id === 'cadastro' ? { ...a, paginas: a.paginas.filter(p => p.id !== 'usuarios') } : a.id === 'senhas' ? { ...a, paginas: a.paginas.filter(p => p.id !== 'acesso') } : a))
    // na tela nova do Arquivo físico a busca fica nas Prateleiras: o Encontrar sai do menu, e o link dele leva para lá (AplicacaoAberta)
    .map(a => (a.id !== 'arquivo-fisico' || !novidadeLigada('arquivo-fisico-novo') ? a
      : { ...a, paginas: a.paginas.filter(p => p.id !== 'encontrar').map(p => ({ ...p, ...ARQUIVO_FISICO_NOVO[p.id] })) }))
    // na gaveta, um grupo depois do outro: Rotinas, Comunicação, Escritório
    .sort((x, y) => ORDEM_DOS_GRUPOS.indexOf(x.grupo) - ORDEM_DOS_GRUPOS.indexOf(y.grupo));
}
/** as páginas da Área do Cliente que, na tela por setor, viraram abas da página de abertura (os links delas levam para lá) */
export const AREA_CLIENTE_NA_TELA_NOVA: readonly string[] = ['solicitacoes', 'documentos', 'comunicados'];
const ORDEM_DOS_GRUPOS: readonly Aplicacao['grupo'][] = ['Rotinas', 'Comunicação', 'Escritório'];

/**
 * Todas as telas da navegação, para o Uso do sistema (as nunca visitadas): app/página e a aba da janela da empresa no
 * Cadastro (cadastro/empresas/<aba>), com o rótulo "Fiscal › Painel". A mesma chave de uso.telaDoCaminho.
 */
export function telasDaNavegacao(): uso.TelaDaNavegacao[] {
  const telas: uso.TelaDaNavegacao[] = [];
  for (const a of APLICACOES) {
    if (a.id === 'desenvolvedor') continue;
    for (const p of a.paginas) {
      if (p.emDesenvolvimento) continue;
      if (a.id === 'cadastro' && p.id === 'empresas') {
        telas.push({ tela: 'cadastro/empresas', rotulo: 'Cadastro › Empresas', app: a.id });
        for (const aba of ABAS_DO_CADASTRO) telas.push({ tela: 'cadastro/empresas/' + aba.id, rotulo: 'Cadastro › Empresa › ' + aba.grupo + ' › ' + aba.rotulo, app: a.id });
      } else telas.push({ tela: a.id + '/' + p.id, rotulo: a.nome + ' › ' + p.rotulo, app: a.id });
    }
  }
  return telas;
}

export function aplicacao(id: string): Aplicacao | undefined {
  return APLICACOES.find(a => a.id === id);
}

export const caminhoDaPagina = (app: IdAplicacao, pagina: string) => BASE + '/' + app + '/' + pagina;

/** Onde a Tarefas abre (a pessoa escolhe na Minha página, a janela do avatar › Aparência e telas; neste navegador). */
export const CHAVE_INICIO = 'nads-tarefas-inicio';
export const INICIOS: readonly { valor: string; rotulo: string; caminho: string }[] = [
  // o Início voltou (06/11/2026, à tarde) e é de novo onde a Tarefas abre, o primeiro
  { valor: 'inicio', rotulo: 'Início', caminho: BASE + '/inicio' },
  { valor: 'empresas', rotulo: 'Minhas empresas', caminho: BASE + '/minhas-empresas/empresas' },
  { valor: 'drive', rotulo: 'Drive', caminho: BASE + '/drive/pastas' },
  { valor: 'gmail', rotulo: 'Gmail', caminho: BASE + '/contato/caixa' },
];
/** A competência em que as telas abrem (Minhas empresas, a página da empresa, o Contábil): a anterior (padrão) ou a atual. */
export const CHAVE_COMPETENCIA = 'nads-tarefas-competencia';
export function competenciaEscolhida(): 'anterior' | 'atual' {
  try { return localStorage.getItem(CHAVE_COMPETENCIA) === 'atual' ? 'atual' : 'anterior'; } catch { return 'anterior'; }
}
/** As competências do seletor das telas: as recentes (a primeira é a que abre); com "atual", o mês corrente em primeiro. */
export function competenciasDaTela(n: number): string[] {
  const base = t.competenciasRecentes(new Date(), n);
  if (competenciaEscolhida() !== 'atual') return base;
  const d = new Date();
  const atual = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  return [atual, ...base.filter(c => c !== atual)].slice(0, n);
}
/**
 * As competências do DP: as da tela e, à frente, o mês corrente e os dois seguintes (13/10/2026: "libere poder colocar
 * competências à frente", para lançar o que já se sabe e o 13º de novembro e dezembro; antes era só o mês corrente, do dia
 * 20 em diante). A que abre continua a de sempre (padrao).
 */
export function competenciasDoDp(n: number, hoje = new Date()): { lista: string[]; padrao: string } {
  const base = competenciasDaTela(n);
  const frente = [2, 1, 0].map(k => { const d = new Date(hoje.getFullYear(), hoje.getMonth() + k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); });
  const lista = [...frente.filter(c => !base.includes(c)), ...base];
  // a que abre (21/10/2026: "na competência do DP tinha que setar o mês"): a última escolhida em qualquer página do DP nesta
  // aba do navegador; sem ela, a em trabalho (a do mês anterior até o 5º dia útil, depois a do mês atual)
  const escolhida = competenciaDoDpGuardada();
  const padrao = escolhida && lista.includes(escolhida) ? escolhida : t.competenciaDeTrabalhoDoDp(hoje);
  return { lista: lista.includes(padrao) ? lista : [padrao, ...lista], padrao };
}
const CHAVE_COMPETENCIA_DO_DP = 'nads-dp-competencia';
/** a competência escolhida no DP nesta aba (a mesma em todas as páginas do DP até trocar de novo) */
export function competenciaDoDpGuardada(): string {
  try { return sessionStorage.getItem(CHAVE_COMPETENCIA_DO_DP) || ''; } catch { return ''; }
}
export function guardarCompetenciaDoDp(c: string): void {
  try { if (/^\d{4}-\d{2}$/.test(c)) sessionStorage.setItem(CHAVE_COMPETENCIA_DO_DP, c); } catch { /* sem armazenamento: vale só a da página */ }
}
export function inicioEscolhido(): string {
  try { const v = localStorage.getItem(CHAVE_INICIO); return INICIOS.some(i => i.valor === v) ? v as string : 'inicio'; } catch { return 'inicio'; }
}
/** As telas em que a Tarefas pode abrir, para esta pessoa. */
export const iniciosDe = (op: Operador | null) => INICIOS.filter(i => i.valor !== 'empresas' || (!!op && !semMinhasEmpresas(op)));
export function caminhoDoInicio(op: Operador): string {
  const i = iniciosDe(op).find(x => x.valor === inicioEscolhido()) || INICIOS[0];
  // o Gmail tem dono (departamento): sem acesso, abre em Minhas empresas
  if (i.valor === 'gmail' && !op.admin && op.departamento !== 'contabil' && op.departamento !== 'fiscal') return INICIOS[0].caminho;
  return i.caminho;
}
/** A página de uma empresa (as tarefas dela): /tarefas/minhas-empresas/empresa/<código>?competencia=aaaa-mm */
export const caminhoDaEmpresa = (rotaEmpresa: string, competencia: string) => BASE + '/minhas-empresas/empresa/' + rotaEmpresa + '?competencia=' + competencia;
/** Uma página da empresa aberta: /tarefas/minhas-empresas/empresa/<código>/<página> (tarefas, visao, drive, as ferramentas do Fiscal). */
export const caminhoDaPaginaDaEmpresa = (rotaEmpresa: string, pagina: string) => BASE + '/minhas-empresas/empresa/' + rotaEmpresa + '/' + pagina;

/** Os setores em que dá para abrir uma empresa (27/10/2026: "variando de cada setor (tirando dp)"). */
export type SetorDaEmpresa = 'contabil' | 'fiscal';
export const SETORES_DA_EMPRESA: readonly { valor: SetorDaEmpresa; rotulo: string }[] = [
  { valor: 'contabil', rotulo: 'Contábil' },
  { valor: 'fiscal', rotulo: 'Fiscal' },
];
/** Os setores que a pessoa abre (27/10/2026: "e só o setor que ele participa"): o dela; o admin, os dois; o DP, nenhum. */
export function setoresDe(op: Operador): typeof SETORES_DA_EMPRESA[number][] {
  return SETORES_DA_EMPRESA.filter(s => op.admin || op.departamento === s.valor);
}
/**
 * As páginas da empresa aberta, na barra lateral (27/10/2026: "vai abrir a parte de tarefas, visão geral, dentre outras
 * informações na barra lateral como a pagina do drive dela"): as Tarefas do mês, a Visão geral, a pasta no Drive e, no
 * Fiscal, as ferramentas que trabalham com uma empresa (já com ela escolhida).
 */
// a empresa abre na Visão geral, o painel dela (27/10/2026: "abrir o contabil com a empresa selecionada e o dashboard dela
// aparecer")
export function paginasDaEmpresa(dep: string): Pagina[] {
  return [
    { id: 'visao', rotulo: 'Visão geral', icone: 'barChart', titulo: 'Visão geral' },
    { id: 'tarefas', rotulo: 'Tarefas', icone: 'checklist', titulo: 'Tarefas' },
    // sem título: o Drive encosta nas bordas, com o nome da pasta no alto (como na aplicação Drive)
    { id: 'drive', rotulo: 'Drive', icone: 'pasta', titulo: '' },
    ...(dep === 'fiscal' ? [
      { id: 'sieg', rotulo: 'SIEG', icone: 'download', titulo: 'SIEG' },
      { id: 'rateio-frete', rotulo: 'Rateio de frete', icone: 'caminhao', titulo: 'Rateio de frete' },
      { id: 'simples', rotulo: 'Simples Nacional', icone: 'recibo', titulo: 'Calculadora do Simples Nacional' },
      { id: 'fator-r', rotulo: 'Projeção do Fator R', icone: 'barChart', titulo: 'Projeção do Fator R' },
      { id: 'antecipacao-es', rotulo: 'Antecipação ICMS-ES', icone: 'fileSearch', titulo: 'Antecipação de ICMS — ES' },
    ] satisfies Pagina[] : []),
    // o balancete e o razão do mês pelo robô do Alterdata (04/11/2026: "quero criar um robo que puxa balancete e planilha
    // de conta e upa no nads"; o lugar: a página da empresa)
    ...(dep === 'contabil' ? [
      { id: 'alterdata', rotulo: 'Alterdata', icone: 'fileDown', titulo: 'Balancete e razão do Alterdata' },
    ] satisfies Pagina[] : []),
    // o balancete e o razão do SCI lidos do banco Firebird direto (02/12/2026, Vitor: "ler o SCI direto do banco"): só no
    // modo desenvolvedor, para testar com uma empresa de verdade antes de liberar (como o Lançatudo)
    ...(dep === 'contabil' && modoDesenvolvedor() ? [
      // a Correção geral (07/12/2026: "uma aba de correção geral da empresa")
      { id: 'correcao', rotulo: 'Correção geral', icone: 'alert', titulo: 'Correção geral' },
      { id: 'sci', rotulo: 'SCI (banco)', icone: 'fileSearch', titulo: 'Balancete e razão do SCI (banco)' },
    ] satisfies Pagina[] : []),
  ];
}
/** As abas da janela de uma empresa no Cadastro. */
// em grupos (13/10/2026: "reveja a estrutura inteira do cadastro"): a janela abre na Empresa (o resumo do que falta)
// por setor, no estilo das configurações do Notion (14/10/2026: "contas padrão e bancárias irão ficar em contábil")
export const ABAS_DO_CADASTRO: readonly { id: string; rotulo: string; icone: NomeIcone; grupo: string }[] = [
  { id: 'empresa', rotulo: 'Dados da empresa', icone: 'briefcase', grupo: 'Empresa' },
  // as Particularidades (26/11/2026: "Crie um botao chamado particularidades que vai ter esses dois menus dentro de um so"): os
  // Parâmetros do Contábil e os do Fiscal numa aba só; na versão final desde o mesmo dia ("pode colocar na final essa alteracao")
  { id: 'particularidades', rotulo: 'Particularidades', icone: 'settings', grupo: 'Empresa' },
  // o Contato e a Área do Cliente em abas à parte (26/11/2026: "Contato e area do cliente em menu separado")
  { id: 'contato', rotulo: 'Contato', icone: 'envelope', grupo: 'Empresa' },
  { id: 'area-cliente', rotulo: 'Área do Cliente', icone: 'usuario', grupo: 'Empresa' },
  // o que a empresa tem de diferente da rotina (plano do Acessórias, ficha E08; novidade em teste)
  { id: 'obrigacoes', rotulo: 'Obrigações', icone: 'checklist', grupo: 'Empresa' },
  { id: 'contabil', rotulo: 'Parâmetros', icone: 'settings', grupo: 'Contábil' },
  { id: 'bancos', rotulo: 'Contas bancárias', icone: 'landmark', grupo: 'Contábil' },
  { id: 'plano', rotulo: 'Plano de contas', icone: 'list', grupo: 'Contábil' },
  { id: 'contas-padrao', rotulo: 'Contas padrão', icone: 'hash', grupo: 'Contábil' },
  { id: 'fiscal', rotulo: 'Parâmetros', icone: 'scale', grupo: 'Fiscal' },
  // o Fiscal da empresa (Heverton, 20/10/2026: "Cadastro = Fiscal (inserir)"): os documentos e as planilhas no Drive, os
  // parcelamentos (os do Entregas) e o código de acesso do Simples (no cofre)
  { id: 'fiscal-docs', rotulo: 'Documentos e planilhas', icone: 'pasta', grupo: 'Fiscal' },
  { id: 'parcelamentos', rotulo: 'Parcelamentos', icone: 'dinheiro', grupo: 'Fiscal' },
  { id: 'simples', rotulo: 'Código do Simples', icone: 'lock', grupo: 'Fiscal' },
  { id: 'senhas', rotulo: 'Senhas', icone: 'lock', grupo: 'Acessos' },
  { id: 'historico', rotulo: 'Histórico', icone: 'clock', grupo: 'Registro' },
];

/** A lista do Cadastro (sem empresa) ou a janela de uma empresa, numa aba. */
export const caminhoDoCadastro = (rotaEmpresa: string | null, aba = 'empresa') =>
  BASE + '/cadastro/empresas' + (rotaEmpresa ? '/' + rotaEmpresa + '/' + aba : '');
export const caminhoDoExecutor = (rotaEmpresa: string, competencia: string) => BASE + '/executar/' + rotaEmpresa + '/' + competencia;

