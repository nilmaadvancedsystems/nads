// ViewModel da etapa Contas contábeis: conta de vendas, de taxas e "O caixa é 10101?".
// "Concluir conciliação" faz a conciliação e a conferência dos totais e abre a etapa Totais.
// Origem: conciliadorZINHO.html accountsValid/checkStep3Ready/finishBtn (~L1595-1630).
// A barra "Conciliando…" do original era só animação e não entrou.
import { CONTAS_DE_TESTE } from '../../casca/dadosDeTeste';
import { useSessao, type ContasTela } from '../../casca/sessao';
import { contasCompletas, useConcluirConciliacao } from '../../casca/useConcluirConciliacao';
import { useTesteDaTela, useTudoDeTeste } from '../../casca/useTesteDaTela';

export function useContas() {
  const s = useSessao();
  const c = s.estado.contas;
  const mudar = (p: Partial<ContasTela>) => s.mudar(e => ({ ...e, contas: { ...e.contas, ...p } }));
  const valido = contasCompletas(c);

  // o ⚡ do modo desenvolvedor (21/12/2026): as contas de teste, ou tudo até os Totais
  const tudo = useTudoDeTeste('totais');
  useTesteDaTela([{ id: 'contas', rotulo: 'Contas de teste (40101, 33505 e o Caixa 10101)', fazer: () => mudar(CONTAS_DE_TESTE) }, tudo]);

  const { conciliando, concluir } = useConcluirConciliacao();

  return {
    ...c,
    setVendas: (v: string) => mudar({ vendas: v }),
    setTaxas: (v: string) => mudar({ taxas: v }),
    setCaixaPadrao: (sim: boolean) => mudar(sim ? { caixaPadrao: true, caixa: '10101' } : { caixaPadrao: false }),
    setCaixa: (v: string) => mudar({ caixa: v }),
    valido: valido && !conciliando, conciliando, concluir, voltar: s.anterior,
  };
}
