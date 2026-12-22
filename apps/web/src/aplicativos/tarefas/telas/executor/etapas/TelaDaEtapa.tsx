// A tela própria de cada etapa (Vitor, 06/10/2026: as ferramentas que abriam em iframe viram telas da Tarefa).
// O id vem da rotina (packages/core: Etapa.tela); cada tela é ViewModel + View na pasta dela. As ferramentas que eram
// aplicativos à parte (Vitor, 06/11/2026) moram em tarefas/etapas e abrem por aqui, cada uma na etapa dela.
// Cada tela é um pedaço do site (comum/pedaco.tsx): abrir uma tarefa baixa só a etapa aberta; as outras vêm depois, em segundo
// plano (preCarregarEtapas, no Executor).
import type { tarefas } from '@nads/core';
import { NaEspera, pedaco, preCarregar } from '../../../../../comum/pedaco';

const TELAS = {
  Adiantamento: () => import('./adiantamento/Adiantamento'),
  RelatorioBancario: () => import('./bancos/RelatorioBancario'),
  ChequeEspecial: () => import('./cheque/ChequeEspecial'),
  Bens: () => import('./bens/Bens'),
  Clientes: () => import('./clientes/Clientes'),
  Emprestimos: () => import('./emprestimos/Emprestimos'),
  Fornecedores: () => import('./fornecedores/Fornecedores'),
  Salarios: () => import('./salarios/Salarios'),
  ProLabore: () => import('./prolabore/ProLabore'),
  Honorarios: () => import('./honorarios/Honorarios'),
  Simples: () => import('./simples/Simples'),
  Resultado: () => import('./resultado/Resultado'),
  AdiantamentoSalarial: () => import('./adiantamentosalarial/AdiantamentoSalarial'),
  LcdprDaEtapa: () => import('./lcdpr/LcdprDaEtapa'),
  ImportacaoDaEtapa: () => import('./importacao/ImportacaoDaEtapa'),
  ConciliacaoCaixa: () => import('./caixabancos/ConciliacaoCaixa'),
  ConferenciaFiscal: () => import('./conferencia/ConferenciaFiscal'),
  CreditorDaEtapa: () => import('./creditor/CreditorDaEtapa'),
  CartoesDaEtapa: () => import('./cartoes/CartoesDaEtapa'),
  VendasNoCartao: () => import('./vendas/VendasNoCartao'),
};
const Adiantamento = pedaco(TELAS.Adiantamento, 'Adiantamento');
const RelatorioBancario = pedaco(TELAS.RelatorioBancario, 'RelatorioBancario');
const ChequeEspecial = pedaco(TELAS.ChequeEspecial, 'ChequeEspecial');
const Bens = pedaco(TELAS.Bens, 'Bens');
const Clientes = pedaco(TELAS.Clientes, 'Clientes');
const Emprestimos = pedaco(TELAS.Emprestimos, 'Emprestimos');
const Fornecedores = pedaco(TELAS.Fornecedores, 'Fornecedores');
const Salarios = pedaco(TELAS.Salarios, 'Salarios');
const ProLabore = pedaco(TELAS.ProLabore, 'ProLabore');
const Honorarios = pedaco(TELAS.Honorarios, 'Honorarios');
const Simples = pedaco(TELAS.Simples, 'Simples');
const Resultado = pedaco(TELAS.Resultado, 'Resultado');
const AdiantamentoSalarial = pedaco(TELAS.AdiantamentoSalarial, 'AdiantamentoSalarial');
const LcdprDaEtapa = pedaco(TELAS.LcdprDaEtapa, 'LcdprDaEtapa');
const ImportacaoDaEtapa = pedaco(TELAS.ImportacaoDaEtapa, 'ImportacaoDaEtapa');
const ConciliacaoCaixa = pedaco(TELAS.ConciliacaoCaixa, 'ConciliacaoCaixa');
const ConferenciaFiscal = pedaco(TELAS.ConferenciaFiscal, 'ConferenciaFiscal');
const CreditorDaEtapa = pedaco(TELAS.CreditorDaEtapa, 'CreditorDaEtapa');
const CartoesDaEtapa = pedaco(TELAS.CartoesDaEtapa, 'CartoesDaEtapa');
const VendasNoCartao = pedaco(TELAS.VendasNoCartao, 'VendasNoCartao');

/** As outras etapas em segundo plano, para quem segue a rotina: trocar de etapa não espera nem recarrega a página depois de uma
 *  publicação (a recarga poderia cortar a gravação da etapa recém-concluída). */
export const preCarregarEtapas = () => preCarregar(Object.values(TELAS));

/** A chave é a etapa: ao trocar, a tela de antes sai na hora (com as abas e o ⚡ dela); sem a chave, o Suspense a deixaria
 *  escondida e ainda ligada até a nova chegar. */
export function TelaDaEtapa({ id }: { id: tarefas.TelaDaEtapa }) {
  return <NaEspera key={id}><Tela id={id} /></NaEspera>;
}

function Tela({ id }: { id: tarefas.TelaDaEtapa }) {
  switch (id) {
    case 'importacao': return <ImportacaoDaEtapa />;
    case 'importacao-fiscal': return <ImportacaoDaEtapa fiscal />;
    case 'conferencia-fiscal': return <ConferenciaFiscal />;
    case 'creditor': return <CreditorDaEtapa />;
    case 'cartoes': return <CartoesDaEtapa />;
    case 'vendas-cartao': return <VendasNoCartao />;
    case 'bancos': return <RelatorioBancario />;
    case 'cheque-especial': return <ChequeEspecial />;
    case 'clientes': return <Clientes />;
    case 'fornecedores': return <Fornecedores />;
    case 'adiantamento-fornecedores': return <Adiantamento />;
    case 'adiantamento-clientes': return <Adiantamento lado="clientes" />;
    case 'bens': return <Bens />;
    case 'emprestimos': return <Emprestimos />;
    case 'salarios': return <Salarios />;
    case 'pro-labore': return <ProLabore />;
    case 'honorarios': return <Honorarios />;
    case 'simples': return <Simples />;
    case 'resultado': return <Resultado />;
    case 'conciliacao-caixa': return <ConciliacaoCaixa />;
    case 'adiantamento-salarial': return <AdiantamentoSalarial />;
    case 'lcdpr': return <LcdprDaEtapa />;
  }
}
