// @nads/core — Model do nads. TypeScript puro: sem React, sem tela, sem banco.
// Uma pasta por aplicativo (conferencia/, …) e o que é de todos (formatos/, empresas/, usuarios/).
export * as formatos from './formatos';
export * as escutasDoBanco from './escutas';
export * as empresas from './empresas';
export * as usuarios from './usuarios';
export * as entregas from './entregas';
export * as conferencia from './conferencia';
export * as chequeEspecial from './extratudo/cheque-especial';
export * as conciliadorzinho from './conciliadorzinho';
export * as creditor from './extratudo/creditor';
export * as cartoes from './extratudo/cartoes';
export * as extrator from './extratudo/extrator';
export * as clientes from './extratudo/clientes';
export * as conversor from './extratudo/conversor';
export * as tarefas from './tarefas';
export * as demo from './demo';
export * as cofre from './cofre';
export * as mandei from './mandei';
export * as areaCliente from './areaCliente';
export * as nfse from './nfse';
export * as lcdpr from './lcdpr';
export * as lancatudo from './lancatudo';
export * as financeiro from './financeiro';
export * as suporte from './suporte';
export * as uso from './uso';
export * as ferramentas from './ferramentas';
export * as importacao from './importacao';
export * as robos from './robos';
export * as releitura from './releitura';
export * as carteira from './carteira';
export * as cartasFiscal from './cartasFiscal';
export * as administrativo from './administrativo';
export * as arquivoFisico from './arquivoFisico';
// nads → SCI (23/11/2026, docs/sci): a planilha de importação do Contábil novo, sem banco
export * as sci from './sci';
// a Reforma Tributária (22/11/2026): as tabelas oficiais (o JSON fica fora: '@nads/core/reforma-tabelas') e o simulador do Simples
export * as reforma from './reforma';
// o Ponto do escritório (07/12/2026): as contas do Expert Ponto no nads
export * as ponto from './ponto';
// a planilha da DEFIS a partir do balancete e do razão do Alterdata (07/12/2026)
export * as defis from './defis';
// as compras das empresas Forestry: a planilha do Aegro com as notas do backup do Alterdata (08/12/2026)
export * as forestry from './forestry';
// as Anotações (21/12/2026): o rascunho de cada pessoa, em blocos como no Notion
export * as anotacoes from './anotacoes';
