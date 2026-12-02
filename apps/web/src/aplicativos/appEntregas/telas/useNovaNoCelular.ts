// ViewModel da Nova entrega no app (02/12/2026: "quero que trabalhe mais em todo o app"). Por baixo é a Nova entrega inteira
// do nads (useNovaEntrega: Preparar rota ou Pelo link, a região, o cliente — a busca, o novo, o avulso, o banco —, a
// competência, o vencimento preenchido pela regra da guia, os documentos com valor, repetir, o funcionário e o "Outro",
// Puxar guias da pasta, repetir o mês passado, o aviso de valor diferente, o honorário e o Pix, o PDF da guia no link e o
// rascunho guardado no aparelho). O que o app põe: o mês com ‹ ›, o vencimento no calendário do Android (AAAA-MM-DD ↔
// dd/mm/aaaa) e os documentos em pílulas (um toque põe; o valor ganha o foco).
import { entregas } from '@nads/core';
import { useNovaEntrega } from '../../tarefas/telas/entregas/useNovaEntrega';
import { vibrar } from '../dados/aparelho';

function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function useNovaNoCelular() {
  const n = useNovaEntrega();
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(n.vencimento.trim());
  return {
    ...n,
    mes: entregas.rotuloDaCompetencia(n.competencia),
    mesAnterior: () => { vibrar('leve'); n.setCompetencia(somarMes(n.competencia, -1)); },
    mesSeguinte: () => { vibrar('leve'); n.setCompetencia(somarMes(n.competencia, 1)); },
    /** o vencimento para o calendário do Android ('' = sem data) */
    vencimentoIso: m ? m[3] + '-' + m[2] + '-' + m[1] : '',
    mudarVencimentoIso: (iso: string) => {
      const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
      n.setVencimento(p ? p[3] + '/' + p[2] + '/' + p[1] : '');
    },
    pegarDocumento: (chave: string) => { vibrar('leve'); n.escolherDocumento(chave); },
    gravar: () => { vibrar('leve'); void n.gravar(); },
  };
}
