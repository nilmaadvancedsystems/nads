// O Início como painel da empresa (28/12/2026: "colocando no inicio sei la um dashboard"): só números que levam à tela certa, sem
// repetir a lista de Guias nem a de Documentos. Regras puras, testadas em painelDoInicio.test.ts.
import { areaCliente as ac, formatos } from '@nads/core';
import type { ItemDaBiblioteca } from './biblioteca';

/** Um quadro pequeno: os fatos lado a lado e o mais recente no pé. */
/** O quadro pequeno: um número, o que ele conta e uma linha embaixo. */
export interface QuadroDoInicio { valor: string; unidade: string; sub: string; tom?: 'atencao' }

/** Um ponto da curva: x e y de 0 a 100 (y = 0 no alto). */
export interface PontoDaCurva { mes: string; rotulo: string; dica: string; valor: string; x: number; y: number }

/** Os meses fechados com nota (até 12) numa curva. Com menos de 3 não há o que comparar: sem gráfico. A escala não começa do zero
 *  (é uma linha, não barras): sobra um respiro embaixo, para a subida e a queda aparecerem. */
export function curvaDoInicio(meses: readonly Pick<ac.MesDoFaturamento, 'competencia' | 'total'>[], mesDeHoje: string): PontoDaCurva[] {
  const ms = meses.filter(m => m.competencia < mesDeHoje && m.total != null).sort((a, b) => a.competencia.localeCompare(b.competencia)).slice(-12);
  if (ms.length < 3) return [];
  const vs = ms.map(m => m.total ?? 0), maior = Math.max(...vs), menor = Math.min(...vs), vao = maior - menor || maior || 1;
  return ms.map((m, i) => ({
    mes: m.competencia, rotulo: formatos.mesCurto(m.competencia).split('/')[0], dica: m.competencia.slice(5, 7) + '/' + m.competencia.slice(0, 4), valor: formatos.reais(vs[i]),
    x: Math.round((i / (ms.length - 1)) * 1000) / 10, y: Math.round((10 + ((maior - vs[i]) / vao) * 52) * 10) / 10,
  }));
}

/** Os meses que dá para escolher no Início (29/12/2026: "selecao de mes aqui"): os fechados com nota ou com guia, o mais novo primeiro. */
export function mesesDoInicio(faturados: readonly Pick<ac.MesDoFaturamento, 'competencia' | 'total'>[], comGuia: readonly Pick<ac.MesDoQuadro, 'competencia' | 'total'>[], mesDeHoje: string): string[] {
  return [...new Set([...faturados.filter(m => m.total != null), ...comGuia.filter(m => m.total > 0)].map(m => m.competencia))]
    .filter(c => c < mesDeHoje).sort().reverse().slice(0, 12);
}


/** A data da guia escrita, "Vence 01/01/2027 · em 3 dias" (DD/MM/AAAA, pedido dele) (29/12/2026: "Tem outr maneira mais bonita de apresentar essa data?"; era a
 *  caixinha com o dia e o mês), e o tom: vencida, perto (até 7 dias) ou nenhum. */
export function prazoDaGuia(vence: number, hoje: Date): { texto: string; tom: '' | 'perto' | 'vencida' } {
  if (!Number.isFinite(vence)) return { texto: 'Sem data', tom: '' };
  const zero = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const v = new Date(vence), dias = Math.round((zero(v) - zero(hoje)) / 864e5);
  const data = String(v.getDate()).padStart(2, '0') + '/' + String(v.getMonth() + 1).padStart(2, '0') + '/' + v.getFullYear();
  const falta = dias < -1 ? 'há ' + -dias + ' dias' : dias === -1 ? 'ontem' : dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : 'em ' + dias + ' dias';
  return { texto: (dias < 0 ? 'Venceu ' : 'Vence ') + data + ' · ' + falta, tom: dias < 0 ? 'vencida' : dias <= 7 ? 'perto' : '' };
}

/** Vence hoje ou amanhã: vai para o quadro de destaque, acima do total (29/12/2026: "O que for vencer amanha ou hoje"). */
export function urgencia(vence: number, hoje: Date): '' | 'hoje' | 'amanhã' {
  if (!Number.isFinite(vence)) return '';
  const zero = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((zero(new Date(vence)) - zero(hoje)) / 864e5);
  return dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : '';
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

/** As solicitações: as respondidas (é a vez da pessoa) ou, sem nenhuma, as que estão com o escritório; embaixo, a mais importante. */
export function situacaoDosPedidos(chamados: readonly Pick<ac.ChamadoDoCliente, 'situacao' | 'titulo'>[], noWhatsapp: number): QuadroDoInicio {
  const respondidas = chamados.filter(c => c.situacao === 'respondido'), abertas = chamados.filter(c => c.situacao === 'aberto' || c.situacao === 'em andamento');
  if (respondidas[0]) return { valor: String(respondidas.length), unidade: respondidas.length === 1 ? 'respondida' : 'respondidas', sub: respondidas[0].titulo, tom: 'atencao' };
  const n = abertas.length + noWhatsapp;
  return n ? { valor: String(n), unidade: 'em andamento', sub: abertas[0]?.titulo ?? 'Pelo WhatsApp' } : { valor: 'Nenhuma', unidade: 'aberta', sub: '' };
}

/** Os documentos (sem as guias): os novos ou, sem nenhum, os do último mês; embaixo, o mais recente que o escritório mandou. */
export function situacaoDosDocumentos(itens: readonly ItemDaBiblioteca[]): QuadroDoInicio {
  const docs = itens.filter(i => i.pasta !== 'guias' && i.pasta !== 'enviados' && i.abre).sort((a, b) => b.data.localeCompare(a.data));
  const novos = docs.filter(i => i.novo), ultimo = docs[0];
  if (!ultimo) return { valor: 'Nenhum', unidade: 'ainda', sub: '' };
  if (novos[0]) return { valor: String(novos.length), unidade: novos.length === 1 ? 'novo' : 'novos', sub: novos[0].nome, tom: 'atencao' };
  const mes = ultimo.data.slice(0, 7);
  return { valor: String(docs.filter(d => d.data.startsWith(mes)).length), unidade: 'em ' + formatos.rot(mes).toLowerCase().replace(/ de \d{4}$/, ''), sub: ultimo.nome };
}
