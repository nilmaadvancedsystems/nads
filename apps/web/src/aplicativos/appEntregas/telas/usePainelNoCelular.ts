// ViewModel do Painel no app (02/12/2026: o Painel do nads dentro do app parecia o site espremido). Por baixo é o Painel inteiro
// do nads (usePainelDeEntregas: a competência, a situação, o colaborador do Fiscal, a busca, a lista que abre a página do
// cliente ou a entrega, "Sem entrega há tempo", as entregas por dia, o ranking e a meta, o anel de quem já recebeu e os
// lugares das entregas). O que o app põe: o mês com ‹ ›, o tom dos selos no desenho do app, o dia escolhido no gráfico e o
// mapa de cada lugar no app de mapas. Exportar PDF (a impressão) e a planilha (baixar arquivo) só no navegador: o app não
// imprime nem guarda arquivo do mesmo jeito.
import { entregas } from '@nads/core';
import { usePainelDeEntregas } from '../../tarefas/telas/entregas/usePainelDeEntregas';
import { abrirFora, ehApp, vibrar } from '../dados/aparelho';

const TOM: Record<string, string> = { ok: 'ok', warn: 'atencao', danger: 'perigo' };

function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function usePainelNoCelular() {
  const p = usePainelDeEntregas();
  const maior = Math.max(1, ...p.porDia.map(d => d.total));
  const escolhido = p.porDia.find(d => d.chave === p.diaEscolhido);
  return {
    ...p,
    setCategoria: (c: typeof p.categoria) => { vibrar('leve'); p.setCategoria(c); },
    mes: entregas.rotuloDaCompetencia(p.competencia),
    anterior: () => { vibrar('leve'); p.setCompetencia(somarMes(p.competencia, -1)); },
    proximo: () => { vibrar('leve'); p.setCompetencia(somarMes(p.competencia, 1)); },
    exportarPdf: ehApp() ? null : p.exportarPdf,
    exportarPlanilha: ehApp() ? null : p.exportarPlanilha,
    linhas: p.linhas.map(x => ({ ...x, tomDoApp: TOM[x.tom] || '', abrir: () => p.abrir(x.l) })),
    barras: p.porDia.map(d => ({ ...d, altura: Math.max(4, Math.round((d.total / maior) * 100)), ativa: d.chave === p.diaEscolhido, escolher: () => { vibrar('leve'); p.escolherDia(d.chave); } })),
    textoDoDia: escolhido ? escolhido.leitura : p.porDia.length ? 'Toque num dia para ver quantas entregas' : '',
    fracaoDoMes: p.numeros.total ? p.numeros.entregue / p.numeros.total : 0,
    pontos: p.pontos.map(x => ({ ...x, abrirMapa: () => { vibrar('leve'); abrirFora(x.link); } })),
  };
}
