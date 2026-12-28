// O Início como painel da empresa (28/12/2026: "colocando no inicio sei la um dashboard"): só números que levam à tela certa, sem
// repetir a lista de Guias nem a de Documentos. Regras puras, testadas em painelDoInicio.test.ts.
import { areaCliente as ac, formatos } from '@nads/core';
import type { ItemDaBiblioteca } from './biblioteca';

/** Um quadro pequeno: os fatos lado a lado e o mais recente no pé. */
export interface QuadroDoInicio { fatos: { rotulo: string; valor: string; tom?: 'atencao' }[]; pe: { rotulo: string; valor: string } }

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

/** A logo do órgão de cada imposto do quadro (a coluna traz só o nome). */
const tipoDoImposto = (nome: string): ac.TipoDeGuia =>
  /^DAS/.test(nome) ? 'DAS' : /^DAE/.test(nome) ? 'DAE' : /^FGTS/.test(nome) ? 'FGTS' : /^DAM/.test(nome) ? 'DAM' : /^(DARF|INSS|DCTF)/.test(nome) ? 'DARF' : 'outra';

/** Os maiores impostos do ano, cada um com a logo; o resto junto em "Outros". */
export function impostosDoInicio(colunas: readonly string[], totais: readonly number[], quantos = 5): { nome: string; valor: number; tipo: ac.TipoDeGuia }[] {
  const todos = colunas.map((nome, i) => ({ nome, valor: totais[i] ?? 0, tipo: tipoDoImposto(nome) })).filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor);
  return todos.length > quantos ? [...todos.slice(0, quantos - 1), { nome: 'Outros', valor: todos.slice(quantos - 1).reduce((s, x) => s + x.valor, 0), tipo: 'outra' }] : todos;
}

/** As solicitações: quantas esperam a pessoa, quantas estão com o escritório, e a mais importante no pé. */
export function situacaoDosPedidos(chamados: readonly Pick<ac.ChamadoDoCliente, 'situacao' | 'titulo'>[], noWhatsapp: number): QuadroDoInicio {
  const respondidas = chamados.filter(c => c.situacao === 'respondido'), abertas = chamados.filter(c => c.situacao === 'aberto' || c.situacao === 'em andamento');
  const pe = respondidas[0] ? { rotulo: 'O escritório respondeu', valor: respondidas[0].titulo } : abertas[0] ? { rotulo: 'Com o escritório', valor: abertas[0].titulo } : { rotulo: 'Agora', valor: 'Nenhuma aberta' };
  return {
    fatos: [
      { rotulo: 'Respondidas', valor: String(respondidas.length), ...(respondidas.length ? { tom: 'atencao' as const } : {}) },
      { rotulo: 'Em andamento', valor: String(abertas.length + noWhatsapp) },
      { rotulo: 'Concluídas', valor: String(chamados.filter(c => c.situacao === 'concluido').length) },
    ], pe,
  };
}

/** Os documentos (sem as guias): os novos, os guardados e o mais recente que o escritório mandou. */
export function situacaoDosDocumentos(itens: readonly ItemDaBiblioteca[]): QuadroDoInicio {
  const docs = itens.filter(i => i.pasta !== 'guias' && i.pasta !== 'enviados' && i.abre);
  const novos = docs.filter(i => i.novo), ultimo = [...docs].sort((a, b) => b.data.localeCompare(a.data))[0], mes = ultimo?.data.slice(0, 7);
  return {
    fatos: [
      { rotulo: 'Novos', valor: String(novos.length), ...(novos.length ? { tom: 'atencao' as const } : {}) },
      { rotulo: 'Guardados', valor: String(docs.length) },
      ...(ultimo ? [{ rotulo: 'Em ' + formatos.rot(mes).toLowerCase().replace(/ de \d{4}$/, ''), valor: String(docs.filter(d => d.data.startsWith(mes)).length) }] : []),
    ],
    pe: { rotulo: 'Mais recente', valor: ultimo?.nome ?? 'Nenhum ainda' },
  };
}
