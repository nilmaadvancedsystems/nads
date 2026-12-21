// "Concluir conciliação": cruza o cartão com as notas, confere os totais e abre a etapa seguinte (os Totais). Usado pela etapa
// Contas contábeis e, com as contas no Cadastro da empresa (21/12/2026: sem a etapa Contas), pelo Continuar das Notas fiscais.
// Origem: conciliadorZINHO.html finishBtn (~L1595-1630); a barra "Conciliando…" do original era só animação e não entrou.
import { useRef, useState } from 'react';
import { conciliarTudo, useSessao, type ContasTela } from './sessao';

/** As contas que a conciliação precisa: vendas, taxas e o caixa. */
export const contasCompletas = (c: ContasTela) => !!(c.vendas.trim() && c.taxas.trim() && c.caixaPadrao !== null && (c.caixaPadrao || c.caixa.trim()));

export function useConcluirConciliacao() {
  const s = useSessao();
  const [conciliando, setConciliando] = useState(false);
  const emCurso = useRef(false);
  const pode = contasCompletas(s.estado.contas) && !conciliando;

  function concluir() {
    if (!contasCompletas(s.estado.contas) || emCurso.current) return;
    emCurso.current = true;
    setConciliando(true);
    const andamento = s.acompanhar('Conciliando as vendas', 'Cruzando o cartão com as notas', 60);
    // a conta vem depois de o botão aparecer trabalhando (cruzando, o navegador não desenha nada)
    setTimeout(() => {
      const resultado = conciliarTudo(s.estado);
      s.mudar(e => ({ ...e, resultado }));
      const casadas = resultado.ordem.reduce((t, id) => t + (resultado.conciliacao.porBandeira[id]?.casadas || 0), 0);
      andamento.terminar('Vendas conciliadas', casadas.toLocaleString('pt-BR') + ' com nota');
      emCurso.current = false;
      setConciliando(false);
      s.proxima();
    }, 50);
  }
  return { pode, conciliando, concluir };
}
