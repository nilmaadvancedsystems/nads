// O Início como painel da empresa (28/12/2026: "colocando no inicio sei la um dashboard"): só números que levam à tela certa, sem
// repetir a lista de Guias nem a de Documentos. Regras puras, testadas em painelDoInicio.test.ts.
import { areaCliente as ac, formatos } from '@nads/core';
import type { ItemDaBiblioteca } from './biblioteca';

export interface QuadroDoInicio { valor: string; sub: string; tom?: 'atencao' }

const quantos = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);

/** Um ponto da curva: x e y de 0 a 100 (y = 0 no alto). */
export interface PontoDaCurva { mes: string; rotulo: string; dica: string; valor: string; x: number; y: number }

/** Os meses fechados com nota (até 12) numa curva. Com menos de 3 não há o que comparar: sem gráfico. A escala não começa do zero
 *  (é uma linha, não barras): sobra um respiro embaixo, para a subida e a queda aparecerem. */
export function curvaDoInicio(meses: readonly Pick<ac.MesDoFaturamento, 'competencia' | 'total'>[], mesDeHoje: string): PontoDaCurva[] {
  const ms = meses.filter(m => m.competencia < mesDeHoje && m.total != null).sort((a, b) => a.competencia.localeCompare(b.competencia)).slice(-12);
  if (ms.length < 3) return [];
  const vs = ms.map(m => m.total ?? 0), maior = Math.max(...vs), menor = Math.min(...vs), vao = maior - menor || maior || 1;
  return ms.map((m, i) => ({
    mes: m.competencia, rotulo: formatos.mesCurto(m.competencia).split('/')[0], dica: formatos.capital(formatos.rot(m.competencia).toLowerCase()), valor: formatos.reais(vs[i]),
    x: Math.round((i / (ms.length - 1)) * 1000) / 10, y: Math.round((10 + ((maior - vs[i]) / vao) * 52) * 10) / 10,
  }));
}

/** A curva suave que passa por todos os pontos sem inventar pico (cúbica monotônica, Fritsch-Carlson), como caminho de SVG. */
export function caminhoSuave(p: readonly { x: number; y: number }[]): string {
  const n = p.length;
  if (n < 2) return '';
  const d = Array.from({ length: n - 1 }, (_, i) => (p[i + 1].y - p[i].y) / (p[i + 1].x - p[i].x));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  const r = (v: number) => Math.round(v * 100) / 100;
  return 'M' + p[0].x + ',' + p[0].y + p.slice(1).map((b, i) => {
    const a = p[i], t = (b.x - a.x) / 3;
    return 'C' + r(a.x + t) + ',' + r(a.y + m[i] * t) + ' ' + r(b.x - t) + ',' + r(b.y - m[i + 1] * t) + ' ' + b.x + ',' + b.y;
  }).join('');
}

/** O valor em reais em duas partes: os centavos vão menores. */
export function partesDoValor(n: number): { inteiro: string; centavos: string } {
  const t = formatos.reais(n), v = t.lastIndexOf(',');
  return v < 0 ? { inteiro: t, centavos: '' } : { inteiro: t.slice(0, v), centavos: t.slice(v) };
}

/** Os maiores impostos do ano, com a barra pela parte do maior; o resto junto em "Outros". */
export function impostosDoInicio(colunas: readonly string[], totais: readonly number[], quantos = 4): { nome: string; valor: string; largura: number }[] {
  const todos = colunas.map((nome, i) => ({ nome, v: totais[i] ?? 0 })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const mostra = todos.length > quantos ? [...todos.slice(0, quantos - 1), { nome: 'Outros', v: todos.slice(quantos - 1).reduce((s, x) => s + x.v, 0) }] : todos;
  const maior = Math.max(1, ...mostra.map(x => x.v));
  return mostra.map(x => ({ nome: x.nome, valor: formatos.reais(x.v), largura: Math.max(2, Math.round((x.v / maior) * 100)) }));
}

/** As solicitações: a resposta que espera a pessoa vem primeiro. */
export function quadroDasSolicitacoes(situacoes: readonly ac.SituacaoDoChamado[], noWhatsapp: number): QuadroDoInicio {
  const respondidas = situacoes.filter(s => s === 'respondido').length;
  const abertas = situacoes.filter(s => s === 'aberto' || s === 'em andamento').length + noWhatsapp;
  if (respondidas) return { valor: quantos(respondidas, 'resposta', 'respostas'), sub: abertas ? abertas + ' em andamento' : 'O escritório respondeu', tom: 'atencao' };
  return abertas ? { valor: abertas + ' em andamento', sub: 'Com o escritório' } : { valor: 'Nenhuma aberta', sub: 'Precisa de algo? Peça aqui' };
}

/** Os documentos (sem as guias): quantos novos e o mais recente que o escritório mandou. */
export function quadroDosDocumentos(itens: readonly ItemDaBiblioteca[]): QuadroDoInicio {
  const docs = itens.filter(i => i.pasta !== 'guias' && i.pasta !== 'enviados' && i.abre);
  if (!docs.length) return { valor: 'Nenhum ainda', sub: 'O que o escritório enviar fica guardado' };
  const novos = docs.filter(i => i.novo);
  const ultimo = [...(novos.length ? novos : docs)].sort((a, b) => b.data.localeCompare(a.data))[0];
  return { valor: novos.length ? quantos(novos.length, 'novo', 'novos') : quantos(docs.length, 'documento', 'documentos'), sub: ultimo.nome, ...(novos.length ? { tom: 'atencao' as const } : {}) };
}
