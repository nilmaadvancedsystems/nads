// O botão Vitor da planilha de vendas (16/12/2026: "adiciona um botao de improtar aqui, vitor"): a planilha é o razão da conta
// contábil de vendas do Alterdata (C = Data, E = Contrapartida, G = Valor, H e I = Histórico), que o robô do PC dele puxa no
// período da Tarefa. A conta digitada fica lembrada por empresa neste navegador. Só para o dono do robô.
import { useState } from 'react';
import { roboDePcDoUsuario } from '../../../../dados/notasDoFiscal.firestore';
import { useRazaoDaContaPeloRobo } from '../../../extrator/telas/tarefa/useRazaoDaContaPeloRobo';
import { useSessao } from '../../casca/sessao';

const chaveDa = (codigo: number | null) => 'nads-conta-de-vendas|' + codigo;

export function useVendasPeloRobo(importar: (f: File) => unknown) {
  const s = useSessao();
  const codigo = s.empresa.codigo;
  const [conta, setConta] = useState(() => {
    try { return localStorage.getItem(chaveDa(codigo)) || s.estado.contas.vendas; } catch { return s.estado.contas.vendas; }
  });
  const r = useRazaoDaContaPeloRobo({ codigo, empresa: s.empresa.nome, conta, meses: s.meses, importar });
  return {
    mostrar: !!roboDePcDoUsuario() && !!codigo && s.meses.length > 0,
    conta,
    setConta(v: string) {
      setConta(v);
      try { localStorage.setItem(chaveDa(codigo), v.trim()); } catch { /* vale só agora */ }
    },
    podePedir: r.disponivel && !r.andando,
    pedir: () => { void r.pedir(); },
    robo: r,
  };
}
