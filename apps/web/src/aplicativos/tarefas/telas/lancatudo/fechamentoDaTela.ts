// O resumo do fechamento do mês na tela (18/12/2026): quando a empresa aberta grava o resumo dos bancos e como a lista de
// empresas mostra o que falta. As regras são do core (lancatudo/regras/fechamento.ts); aqui só o que é da tela.
import { lancatudo as lt } from '@nads/core';

/**
 * O que gravar no resumo do mês (null = nada). Grava quando algum banco mudou, quando sobra o resumo de um banco que não vale
 * mais (PD-4) ou quando falta o de um banco (inclusive o de 0 linhas: "sem extrato" também é o que falta). Espera o razão do
 * servidor (resolvido) para não gravar os números sem ele e logo depois com ele. PD-1: cada tela grava no máximo uma vez
 * por assinatura (duas telas com números diferentes não regravam uma por cima da outra sem parar).
 */
export function gravacaoDoResumo(x: {
  pronto: boolean;
  resolvido: boolean;
  competencia: string;
  codigo: number;
  guardados: Readonly<Record<string, lt.ResumoDoFechamento>> | undefined;
  novos: Readonly<Record<string, lt.ResumoDoFechamento>>;
  valem: readonly string[];
  ultima: string;
}): { porBanco: Record<string, lt.ResumoDoFechamento>; assinatura: string } | null {
  if (!x.pronto || !x.resolvido) return null;
  const guardados = x.guardados || {};
  const sobra = Object.keys(guardados).some(id => !x.valem.includes(id));
  const mudou = Object.entries(x.novos).some(([id, r]) => !lt.resumosIguais(guardados[id], r));
  if (!sobra && !mudou) return null;
  const semHora = Object.fromEntries(Object.entries(x.novos).map(([id, { em: _em, ...r }]) => [id, r]));
  const assinatura = [x.competencia, x.codigo, JSON.stringify(semHora), x.valem.join('|')].join('|');
  if (assinatura === x.ultima) return null;
  return { porBanco: { ...x.novos }, assinatura };
}

export type FiltroDoFechamento = 'todas' | 'falta' | 'exportar' | 'prontas';

/** O que a coluna "O que falta" diz quando não falta nada (ou quando ninguém abriu o mês). */
export function rotuloDoFechamento(f: Pick<lt.FechamentoDaEmpresa, 'situacao' | 'faltas'>): string {
  const faltas = lt.textoDasFaltas(f.faltas);
  if (f.situacao === 'no-sci') return 'no SCI';
  if (f.situacao === 'nao-aberta') return 'não aberta' + (faltas ? ' · ' + faltas : '');
  if (f.situacao === 'falta') return faltas;
  // 18/12/2026: só o banco não aberto ou o resumo antigo; não é trabalho de exportação
  if (f.situacao === 'abrir') return 'abrir o mês';
  return f.situacao === 'exportar' ? 'exportar' : '—';
}

/** O texto do title: todas as faltas e o que não se sabe. */
export function tituloDoFechamento(f: Pick<lt.FechamentoDaEmpresa, 'situacao' | 'faltas' | 'desconhecidos'> & { exportadoEm?: string | null }): string {
  const partes = [...f.faltas.map(x => 'Falta: ' + x.texto), ...f.desconhecidos];
  // 18/12/2026: o mês sem nada a exportar (tudo ignorado ou no razão) e nunca exportado não diz "exportado"
  if (!partes.length && f.situacao === 'exportada') return f.exportadoEm ? 'Mês fechado: tudo conciliado e exportado' : 'Mês fechado: tudo conciliado, nada a exportar';
  if (!partes.length) return f.situacao === 'exportar' ? 'Tudo conciliado; falta exportar' : '';
  return partes.join('\n');
}

/** A empresa passa no filtro? As "no SCI" e as "abrir o mês" só aparecem em Todas. */
export function passaNoFiltro(f: FiltroDoFechamento, s: lt.SituacaoDoFechamento): boolean {
  if (f === 'todas') return true;
  if (f === 'falta') return s === 'falta';
  if (f === 'exportar') return s === 'exportar';
  return s === 'exportada';
}

/** Quantas empresas em cada filtro (sem as "no SCI" e as "abrir o mês"). */
export function contagemDoFechamento(situacoes: readonly lt.SituacaoDoFechamento[]): { falta: number; exportar: number; prontas: number } {
  const r = { falta: 0, exportar: 0, prontas: 0 };
  for (const s of situacoes) {
    if (s === 'falta') r.falta++;
    else if (s === 'exportar') r.exportar++;
    else if (s === 'exportada') r.prontas++;
  }
  return r;
}
