// ViewModel da etapa LCDPR (16/10/2026, o executor da 62: "ele só precisa do lcdpr"): a ferramenta LCDPR que já existia
// na página da empresa (telas/empresa/lcdpr), dentro da etapa. Lançamentos é a principal; Categorias, Regras de NCM, Plano
// de contas, Tabelas de apoio e Configuração ficam nas abas de cima, como as telas das outras etapas. A aba aberta fica no
// "onde parou" da etapa. O LCDPR não trava o Próximo: a pessoa confere, baixa a planilha e segue.
// Mês a mês (11/11/2026): a etapa abre o mês da Tarefa; e dá para abrir vários meses juntos ("quero poder mexer em mais de
// um mes ao mesmo tempo"), pelo "Meses" (useMesesDoLcdpr, o mesmo do módulo LCDPR). A escolha fica no "onde parou".
import { PAGINAS_DO_LCDPR } from '../../../../casca/navegacao';
import { useGuardado } from '../../../../../../comum/guardado';
import { useMesesDoLcdpr } from '../../../empresa/lcdpr/useMesesDoLcdpr';
import { useAbasDaEtapa, useChaveDaEtapa, useEtapaAberta, useRequisitosDaEtapa } from '../contexto';

const PRINCIPAL = PAGINAS_DO_LCDPR[0].id;

export function useLcdprDaEtapa() {
  const etapa = useEtapaAberta();
  const chave = useChaveDaEtapa('lcdpr');
  const [guardada, setPagina] = useGuardado<string>(chave + '|tela', PRINCIPAL);
  const meses = useMesesDoLcdpr(chave, etapa.codigo, etapa.nome, etapa.competencia, etapa.meses.length ? etapa.meses : [etapa.competencia]);
  const pagina = PAGINAS_DO_LCDPR.find(p => p.id === guardada) || PAGINAS_DO_LCDPR[0];
  useAbasDaEtapa(PAGINAS_DO_LCDPR.map(p => ({ id: p.id, rotulo: p.rotulo, icone: p.icone, ativa: p.id === pagina.id })), setPagina);
  useRequisitosDaEtapa({ pronto: true, faltam: [] });
  return { pagina: pagina.id, titulo: pagina.titulo || 'LCDPR', meses };
}
