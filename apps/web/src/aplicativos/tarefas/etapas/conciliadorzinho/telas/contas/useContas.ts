// ViewModel da etapa Contas contábeis: conta de vendas, de taxas e "O caixa é 10101?".
// "Concluir conciliação" faz a conciliação e a conferência dos totais e abre a etapa Totais.
// Origem: conciliadorZINHO.html accountsValid/checkStep3Ready/finishBtn (~L1595-1630).
// A barra "Conciliando…" do original era só animação e não entrou.
import { useRef, useState } from 'react';
import { useSessao, conciliarTudo, type ContasTela } from '../../casca/sessao';

export function useContas() {
  const s = useSessao();
  const c = s.estado.contas;
  const mudar = (p: Partial<ContasTela>) => s.mudar(e => ({ ...e, contas: { ...e.contas, ...p } }));
  const valido = !!(c.vendas.trim() && c.taxas.trim() && c.caixaPadrao !== null && (c.caixaPadrao || c.caixa.trim()));

  const [conciliando, setConciliando] = useState(false);
  const emCurso = useRef(false);

  function concluir() {
    if (!valido || emCurso.current) return;
    emCurso.current = true;
    setConciliando(true);
    const andamento = s.acompanhar('Conciliando as vendas', 'Cruzando o cartão com as notas', 60);
    // a conta vem depois de o botão aparecer trabalhando (cruzando, o navegador não desenha nada)
    setTimeout(() => {
      const resultado = conciliarTudo(s.estado);
      s.mudar(e => ({ ...e, resultado }));
      const casadas = resultado.ordem.reduce((t, id) => t + (resultado.conciliacao.porBandeira[id]?.casadas || 0), 0);
      andamento.terminar('Vendas conciliadas', casadas.toLocaleString('pt-BR') + ' com nota');
      s.proxima();
    }, 50);
  }

  return {
    ...c,
    setVendas: (v: string) => mudar({ vendas: v }),
    setTaxas: (v: string) => mudar({ taxas: v }),
    setCaixaPadrao: (sim: boolean) => mudar(sim ? { caixaPadrao: true, caixa: '10101' } : { caixaPadrao: false }),
    setCaixa: (v: string) => mudar({ caixa: v }),
    valido: valido && !conciliando, conciliando, concluir, voltar: s.anterior,
  };
}
