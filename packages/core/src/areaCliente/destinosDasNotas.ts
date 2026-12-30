// As notas de entrada do SIEG no "Enviar documentos", com a destinação de cada uma (30/12/2026: "nessa parte das entradas, ja ter as
// notas do sieg aqui, e daqui eles ja montam os destinos: Revenda, Consumo, uso na prestação de serviço, Industrialização" e "coloca um
// botao de adicionar destinacao, ai ele coloca o valor e os itens daquela nota").
//
// O caminho: o robô (robo/area-cliente.js) leva as NF-e recebidas do mês (siegNotas) ao espelho, em resumo/entradas-{código}-{mês}; o
// cliente destina e a tela manda um pedido marcado pela caixa que ele já usa (areaClienteChamados, título "DESTINO DAS NOTAS"), sem
// regra nova no banco; o robô confere, junta e grava em areaClienteRecebidos (a equipe lê) e de volta no espelho. Só a lógica.
import { ehChave, limparChave } from '../formatos/documento';
import { danfeDoXml } from '../tarefas/sieg/danfe';
import type { NotasSieg } from '../tarefas/sieg';
import { prefixoDaRelacao } from './relacaoDeDocumentos';

export type DestinoDaNota = 'revenda' | 'consumo' | 'servico' | 'industrializacao';
export const DESTINOS_DA_NOTA: readonly { id: DestinoDaNota; rotulo: string }[] = [
  { id: 'revenda', rotulo: 'Revenda' },
  { id: 'consumo', rotulo: 'Consumo' },
  { id: 'servico', rotulo: 'Serviço' },
  { id: 'industrializacao', rotulo: 'Industrialização' },
];
export const rotuloDoDestino = (d: string): string => DESTINOS_DA_NOTA.find(x => x.id === d)?.rotulo ?? '';

/** `quantidade` 0 = a nota não diz; ausente = o produto foi lido antes de a quantidade existir (o robô lê de novo). */
export interface ItemDaEntrada { nome: string; valor: number; quantidade?: number; unidade?: string }
export interface NotaDeEntrada { chave: string; /** 'dd/mm/aaaa' */ data: string; numero: string; fornecedor: string; valor: number; /** vazio: os produtos ainda não foram lidos do XML */ itens: ItemDaEntrada[] }
/** Uma parte da nota: o destino, o valor e quais itens (a posição deles na nota; vazio = o cliente não separou por item). */
export interface Destinacao {
  destino: DestinoDaNota; valor: number; itens: number[];
  /** a posição do item → quantas unidades vão para este destino, só quando não é o item inteiro (30/12/2026: "colocar quantidade tbm") */
  quantidades?: Record<string, number>;
}
export type DestinosDoMes = Record<string, Destinacao[]>;
export interface EntradasDoMes { notas: NotaDeEntrada[]; destinos: DestinosDoMes }

const centavos = (n: number) => Math.round((Number(n) || 0) * 100);
const milesimos = (n: number) => Math.round((Number(n) || 0) * 1000);
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
export const MAIOR_LISTA_DE_ENTRADAS = 1500;
const MAX_ITENS = 400;

/** As NF-e que a empresa recebeu no mês, sem as canceladas, da mais nova para a mais velha. */
export function entradasDoMes(n: Pick<NotasSieg, 'competencia' | 'recebidas'> | null | undefined): NotaDeEntrada[] {
  if (!n || !COMPETENCIA.test(n.competencia) || !Array.isArray(n.recebidas)) return [];
  const vistas = new Set<string>();
  const dia = (d: string) => d.split('/').reverse().join('');
  return n.recebidas.flatMap((x): NotaDeEntrada[] => {
    const chave = limparChave(x.chave || '');
    if (x.tipo !== 'NF-e' || x.cancelada || x.multaJuros || !ehChave(chave) || vistas.has(chave) || !(centavos(x.valor) > 0)) return [];
    vistas.add(chave);
    return [{ chave, data: String(x.data || '').slice(0, 10), numero: String(x.numero || ''), fornecedor: String(x.emitente?.nome || '').trim().slice(0, 90) || 'Fornecedor sem nome', valor: centavos(x.valor) / 100, itens: [] }];
  }).sort((a, b) => dia(b.data).localeCompare(dia(a.data)) || a.fornecedor.localeCompare(b.fornecedor)).slice(0, MAIOR_LISTA_DE_ENTRADAS);
}

/** Os produtos da nota, com o que cada um custou de verdade (o produto, o IPI e o ST, menos o desconto). */
export function itensDaEntrada(xml: string): { chave: string; itens: ItemDaEntrada[] } | null {
  const d = danfeDoXml(xml);
  if (!d?.chave) return null;
  return { chave: d.chave, itens: d.itens.slice(0, MAX_ITENS).map(i => ({ nome: (i.descricao || 'Item ' + i.n).slice(0, 70), valor: centavos(i.valor - i.desconto + i.ipi + i.st) / 100,
    quantidade: milesimos(i.quantidade) / 1000, ...(i.unidade ? { unidade: i.unidade.slice(0, 6) } : {}) })) };
}

// ---------- a conta de cada nota ----------

/** Quanto da nota ainda está sem destino. */
export const faltaDestinar = (nota: Pick<NotaDeEntrada, 'valor'>, partes: readonly Destinacao[] = []): number =>
  Math.max(0, centavos(nota.valor) - partes.reduce((s, p) => s + centavos(p.valor), 0)) / 100;
export const notaDestinada = (nota: Pick<NotaDeEntrada, 'valor'>, partes: readonly Destinacao[] = []): boolean => partes.length > 0 && faltaDestinar(nota, partes) === 0;
/** Quantas unidades do item ainda não têm destino; null quando a nota não diz a quantidade. */
export function quantidadeLivre(nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[], i: number): number | null {
  const total = nota.itens[i]?.quantidade;
  if (!total) return null;
  const foi = partes.filter(p => p.itens.includes(i)).reduce((s, p) => s + milesimos(p.quantidades?.[i] ?? total), 0);
  return Math.max(0, milesimos(total) - foi) / 1000;
}
/** '10 un', '2,5 kg'; '' quando a nota não diz. */
export const quantidadeDoItem = (item: ItemDaEntrada | undefined, quantidade = item?.quantidade): string =>
  (item && quantidade ? (quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' ' + (item.unidade ?? '').toLowerCase()).trim() : '');
/** Os itens que ainda têm o que destinar. */
export const itensLivres = (nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[] = []): number[] => {
  const usados = new Set(partes.flatMap(p => p.itens));
  return nota.itens.map((_, i) => i).filter(i => !usados.has(i) || (quantidadeLivre(nota, partes, i) ?? 0) > 0);
};
/** As quantidades como ficam guardadas: só a dos itens marcados que não vão inteiros. */
export function quantidadesParciais(nota: Pick<NotaDeEntrada, 'itens'>, itens: readonly number[], quantidades: Record<string, number> = {}): Record<string, number> | undefined {
  const parciais = itens.flatMap(i => {
    const q = quantidades[i], total = nota.itens[i]?.quantidade;
    return q > 0 && total && milesimos(q) < milesimos(total) ? [[String(i), milesimos(q) / 1000] as const] : [];
  });
  return parciais.length ? Object.fromEntries(parciais) : undefined;
}
/** O valor que a tela já preenche: tudo o que sobrou leva o que falta da nota (o frete e o arredondamento vão junto); só uma parte, a soma
 *  dos itens, cada um pela quantidade. */
export function valorDosItens(nota: NotaDeEntrada, partes: readonly Destinacao[], itens: readonly number[], quantidades: Record<string, number> = {}): number {
  const falta = faltaDestinar(nota, partes), livres = itensLivres(nota, partes);
  const levaTudo = (i: number) => itens.includes(i) && (quantidades[i] === undefined || milesimos(quantidades[i]) >= milesimos(quantidadeLivre(nota, partes, i) ?? 0));
  if (livres.every(levaTudo)) return falta;
  return Math.min(falta, itens.reduce((s, i) => s + centavos(valorDoItem(nota, partes, i, quantidades[i])), 0) / 100);
}
/** O que o item custa na quantidade dada (sem ela, no que ainda resta dele). */
export function valorDoItem(nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[], i: number, escolhida?: number): number {
  const { valor = 0, quantidade = 0 } = nota.itens[i] ?? {};
  const q = escolhida ?? quantidadeLivre(nota, partes, i);
  return centavos(quantidade && q ? valor * Math.min(1, q / quantidade) : escolhida === undefined ? valor : 0) / 100;
}
/** A nota fica com mais de um destino: já tem outro, ou este não leva o valor todo. */
export const divideANota = (nota: Pick<NotaDeEntrada, 'valor'>, partes: readonly Destinacao[], valor: number): boolean => partes.length > 0 || centavos(valor) < centavos(nota.valor);
/** O que falta na destinação que a pessoa está escrevendo; '' quando está boa. Com mais de um destino, os itens são obrigatórios (30/12/2026:
 *  "se tiver mais que uma destinacao ele precisa especificar os itens"). */
export function erroDaDestinacao(nota: NotaDeEntrada, partes: readonly Destinacao[], nova: { destino: string; valor: number; itens: readonly number[]; quantidades?: Record<string, number> }): string {
  if (!rotuloDoDestino(nova.destino)) return 'Escolha o destino.';
  for (const i of nova.itens) {
    const q = nova.quantidades?.[i], livre = quantidadeLivre(nota, partes, i);
    if (q === undefined || livre === null) continue;
    if (!(q > 0)) return 'Informe a quantidade de ' + nota.itens[i].nome + '.';
    if (milesimos(q) > milesimos(livre)) return 'De ' + nota.itens[i].nome + ' só ' + (livre === 1 ? 'resta ' : 'restam ') + quantidadeDoItem(nota.itens[i], livre) + '.';
  }
  if (!(centavos(nova.valor) > 0)) return 'Informe o valor.';
  const falta = faltaDestinar(nota, partes);
  if (centavos(nova.valor) > centavos(falta)) return 'O valor passa do que falta desta nota, R$ ' + falta.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + '.';
  if (!divideANota(nota, partes, nova.valor)) return '';
  if (!nota.itens.length) return 'Os itens desta nota ainda estão chegando. Por enquanto, dê um destino só para o valor todo.';
  if (!nova.itens.length || (nota.itens.length > 1 && !partes.length && nova.itens.length === nota.itens.length && !quantidadesParciais(nota, nova.itens, nova.quantidades))) return 'Com mais de um destino, marque quais itens vão para este.';
  return '';
}

// ---------- o pedido que a tela manda ----------

export const TITULO_DO_PEDIDO_DE_DESTINO = 'DESTINO DAS NOTAS';
/** o texto de um chamado tem até 4.000 letras na regra do banco */
const MAIOR_TEXTO = 3900;
const SIGLA: Record<DestinoDaNota, string> = { revenda: 'R', consumo: 'C', servico: 'S', industrializacao: 'I' };
const DA_SIGLA = Object.fromEntries(Object.entries(SIGLA).map(([d, s]) => [s, d])) as Record<string, DestinoDaNota>;

/** [0,1,2,5] → '0-2.5' */
function emFaixas(itens: readonly number[]): string {
  const xs = [...new Set(itens)].sort((a, b) => a - b), partes: string[] = [];
  for (let i = 0, j = 0; i < xs.length; i = j + 1) {
    for (j = i; xs[j + 1] === xs[j] + 1; j++);
    partes.push(j > i ? xs[i] + '-' + xs[j] : String(xs[i]));
  }
  return partes.join('.');
}
function dasFaixas(t: string): number[] {
  return t ? t.split('.').flatMap(f => {
    const [de, ate = de] = f.split('-').map(Number);
    return Number.isInteger(de) && Number.isInteger(ate) && de >= 0 && ate >= de && ate < MAX_ITENS ? Array.from({ length: ate - de + 1 }, (_, i) => de + i) : [];
  }) : [];
}

/** { 0: 6, 5: 2.5 } → '0x6000.5x2500' (em milésimos) */
const emTexto = (q: Record<string, number>): string => Object.entries(q).map(([i, n]) => i + 'x' + milesimos(n)).join('.');
function doTexto(t: string): Pick<Destinacao, 'quantidades'> {
  const lidas = t.split('.').flatMap(x => { const m = /^(\d{1,3})x(\d{1,12})$/.exec(x); return m && Number(m[2]) > 0 ? [[m[1], Number(m[2]) / 1000] as const] : []; });
  return lidas.length ? { quantidades: Object.fromEntries(lidas) } : {};
}

/** Os pedidos do que mudou: cada linha é uma nota inteira ('<chave> R:80000:0-3;C:2000'); sem partes, a nota volta a ficar sem destino. */
export function pedidosDeDestino(codigo: number, competencia: string, mudou: DestinosDoMes): { tipo: 'documento'; titulo: string; texto: string }[] {
  if (!Number.isInteger(codigo) || codigo <= 0 || !COMPETENCIA.test(competencia)) return [];
  const cabeca = 'destinos:' + codigo + ':' + competencia;
  const textos: string[] = [];
  let atual = cabeca;
  for (const [chave, partes] of Object.entries(mudou)) {
    if (!ehChave(chave)) continue;
    const escrever = (comItens: boolean) => '\n' + chave + ' ' + partes.map(p => SIGLA[p.destino] + ':' + centavos(p.valor) + (comItens && p.itens.length ? ':' + emFaixas(p.itens) + (p.quantidades ? ':' + emTexto(p.quantidades) : '') : '')).join(';');
    let linha = escrever(true);
    if (linha.length > MAIOR_TEXTO - cabeca.length) linha = escrever(false);
    if (atual.length + linha.length > MAIOR_TEXTO) { textos.push(atual); atual = cabeca; }
    atual += linha;
  }
  if (atual !== cabeca) textos.push(atual);
  return textos.map(texto => ({ tipo: 'documento', titulo: TITULO_DO_PEDIDO_DE_DESTINO, texto }));
}

/** O pedido de destino que chegou na caixa; null quando é outro pedido. */
export function destinosDoPedido(p: { tipo?: unknown; titulo?: unknown; texto?: unknown } | null | undefined): { codigo: number; competencia: string; mudou: DestinosDoMes } | null {
  if (!p || p.tipo !== 'documento' || p.titulo !== TITULO_DO_PEDIDO_DE_DESTINO || typeof p.texto !== 'string') return null;
  const [cabeca, ...linhas] = p.texto.split('\n');
  const m = /^destinos:(\d{1,10}):(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(cabeca.trim());
  if (!m) return null;
  const mudou: DestinosDoMes = {};
  for (const l of linhas) {
    const [chave, resto = ''] = [l.slice(0, 44), l.slice(45).trim()];
    if (!ehChave(chave)) continue;
    mudou[chave] = resto.split(';').flatMap((x): Destinacao[] => {
      const [s, v, i = '', q = ''] = x.split(':');
      return DA_SIGLA[s] && /^\d{1,13}$/.test(v || '') && Number(v) > 0 ? [{ destino: DA_SIGLA[s], valor: Number(v) / 100, itens: dasFaixas(i), ...doTexto(q) }] : [];
    });
  }
  return { codigo: Number(m[1]), competencia: m[2], mudou };
}

/** O que o cliente já destinou com o que chegou agora: só nota do mês, item que existe e soma que não passa da nota. */
export function juntarDestinos(notas: readonly NotaDeEntrada[], antes: DestinosDoMes, mudou: DestinosDoMes): DestinosDoMes {
  const daNota = new Map(notas.map(n => [n.chave, n]));
  const juntos: DestinosDoMes = Object.fromEntries(Object.entries(antes).filter(([c]) => daNota.has(c)));
  for (const [chave, partes] of Object.entries(mudou)) {
    const nota = daNota.get(chave);
    if (!nota) continue;
    const limpas = partes.map(({ quantidades, ...p }): Destinacao => {
      const itens = p.itens.filter(i => i < nota.itens.length), q = quantidadesParciais(nota, itens, quantidades);
      return { ...p, itens, ...(q ? { quantidades: q } : {}) };
    });
    const passou = nota.itens.some((item, i) => !!item.quantidade && limpas.reduce((s, p) => s + milesimos(p.quantidades?.[i] ?? 0), 0) > milesimos(item.quantidade));
    if (!limpas.length) delete juntos[chave];
    else if (!passou && limpas.reduce((s, p) => s + centavos(p.valor), 0) <= centavos(nota.valor) && (limpas.every(p => p.itens.length) || !divideANota(nota, limpas.slice(1), limpas[0].valor))) juntos[chave] = limpas;
  }
  return juntos;
}

// ---------- no espelho e na tela da equipe ----------

export const nomeDoDestinoDasNotas = (competencia: string): string => prefixoDaRelacao('entradas', competencia) + 'Destino das notas';
export const ehDestinoDasNotas = (nome: string): boolean => /^Relação \d{2}-\d{4} entradas - Destino das notas$/.test(nome);

/** O que a tela do cliente lê do espelho (resumo/entradas-{código}-{mês}); o torto fica de fora. */
export function lerEntradasDoEspelho(x: unknown): EntradasDoMes | null {
  const o = x && typeof x === 'object' ? x as Record<string, unknown> : null;
  if (!o || !Array.isArray(o.notas)) return null;
  const notas = (o.notas as Record<string, unknown>[]).flatMap((n): NotaDeEntrada[] => (n && typeof n.chave === 'string' && ehChave(n.chave) && typeof n.valor === 'number' ? [{
    chave: n.chave, data: String(n.data ?? ''), numero: String(n.numero ?? ''), fornecedor: String(n.fornecedor ?? ''), valor: n.valor,
    itens: (Array.isArray(n.itens) ? n.itens as Record<string, unknown>[] : []).map(i => ({ nome: String(i?.nome ?? ''), valor: Number(i?.valor) || 0,
      ...(typeof i?.quantidade === 'number' ? { quantidade: i.quantidade } : {}), ...(i?.unidade ? { unidade: String(i.unidade) } : {}) })),
  }] : []));
  return { notas, destinos: juntarDestinos(notas, {}, lerDestinos(o.destinos)) };
}
function lerDestinos(x: unknown): DestinosDoMes {
  if (!x || typeof x !== 'object') return {};
  return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([c, partes]) => [c, (Array.isArray(partes) ? partes as Record<string, unknown>[] : [])
    .flatMap((p): Destinacao[] => (rotuloDoDestino(String(p?.destino)) && Number(p.valor) > 0
      ? [{ destino: p.destino as DestinoDaNota, valor: Number(p.valor), itens: (Array.isArray(p.itens) ? p.itens : []).filter((i): i is number => Number.isInteger(i) && (i as number) >= 0),
        ...(p.quantidades && typeof p.quantidades === 'object' ? { quantidades: Object.fromEntries(Object.entries(p.quantidades as Record<string, unknown>).map(([i, q]) => [i, Number(q) || 0])) } : {}) }] : []))]));
}

/** Uma destinação como a equipe lê (areaClienteRecebidos.destinos): sem abrir o PDF. */
export interface LinhaDeDestino { fornecedor: string; numero: string; data: string; destino: string; valor: number; itens: string }

/** A linha como veio do banco. */
export const lerLinhaDeDestino = (x: Record<string, unknown> | null): LinhaDeDestino => {
  const t = (v: unknown) => (typeof v === 'string' ? v : '');
  return { fornecedor: t(x?.fornecedor), numero: t(x?.numero), data: t(x?.data), destino: t(x?.destino), valor: Number(x?.valor) || 0, itens: t(x?.itens) };
};

/** 'Arroz (6 de 10 un)'; o item inteiro vai com a quantidade toda, 'Arroz (10 un)'. */
export function itemDaParte(nota: Pick<NotaDeEntrada, 'itens'>, p: Destinacao, i: number, nome = nota.itens[i]?.nome ?? ''): string {
  const item = nota.itens[i], q = p.quantidades?.[i];
  const texto = q ? q.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' de ' + quantidadeDoItem(item) : quantidadeDoItem(item);
  return nome + (texto ? ' (' + texto + ')' : '');
}

/** As linhas da equipe, na ordem das notas. Os itens vão pelo nome e pela quantidade; quando são todos os da nota, inteiros, "Todos os itens". */
export function linhasDeDestino(e: EntradasDoMes): LinhaDeDestino[] {
  return e.notas.flatMap(n => (e.destinos[n.chave] ?? []).map(p => ({
    fornecedor: n.fornecedor, numero: n.numero, data: n.data, destino: rotuloDoDestino(p.destino), valor: p.valor,
    itens: !p.itens.length ? '' : p.itens.length === n.itens.length && !p.quantidades ? 'Todos os itens' : p.itens.slice(0, 12).map(i => itemDaParte(n, p, i)).join(', ') + (p.itens.length > 12 ? ' e mais ' + (p.itens.length - 12) : ''),
  })));
}

/** As notas do mês com os produtos que o robô já leu (as notas vêm do resumo do SIEG, sem o nome dos produtos). */
export const comOsItens = (notas: readonly NotaDeEntrada[], lidos: ReadonlyMap<string, readonly ItemDaEntrada[]>): NotaDeEntrada[] =>
  notas.map(n => (lidos.has(n.chave) ? { ...n, itens: [...lidos.get(n.chave)!] } : n));
