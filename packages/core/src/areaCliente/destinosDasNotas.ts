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

/** 'naoRecebida' não é destino da mercadoria: é o que não chegou (30/12/2026: "coloca algo de nao recebi tambem"). Desconta do saldo e fecha a
 *  nota como os outros, mas soma à parte, e a equipe lê "Não recebida", para o Fiscal não lançar como entrada. */
export type DestinoDaNota = 'revenda' | 'consumo' | 'servico' | 'industrializacao' | 'naoRecebida';
export const DESTINOS_DA_NOTA: readonly { id: DestinoDaNota; rotulo: string }[] = [
  { id: 'revenda', rotulo: 'Revenda' },
  { id: 'consumo', rotulo: 'Consumo' },
  { id: 'servico', rotulo: 'Serviço' },
  { id: 'industrializacao', rotulo: 'Industrialização' },
];
export const NAO_RECEBIDA = 'naoRecebida';
/** como a equipe lê (areaClienteRecebidos.destinos) */
export const ROTULO_NAO_RECEBIDA = 'Não recebida';
/** O que o cliente escolhe em cada parte da nota: os destinos e o "Não recebi". */
export const OPCOES_DA_NOTA: readonly { id: DestinoDaNota; rotulo: string }[] = [...DESTINOS_DA_NOTA, { id: NAO_RECEBIDA, rotulo: 'Não recebi' }];
export const rotuloDoDestino = (d: string): string => OPCOES_DA_NOTA.find(x => x.id === d)?.rotulo ?? '';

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
/** O valor do que a pessoa escolheu, sempre calculado (31/12/2026: ela só mexe na quantidade): tudo o que sobrou leva o que falta da nota (o frete e o arredondamento vão junto); só uma parte, a soma
 *  dos itens, cada um pela quantidade. */
export function valorDosItens(nota: NotaDeEntrada, partes: readonly Destinacao[], itens: readonly number[], quantidades: Record<string, number> = {}): number {
  const falta = faltaDestinar(nota, partes), livres = itensLivres(nota, partes);
  const levaTudo = (i: number) => itens.includes(i) && (quantidades[i] === undefined || milesimos(quantidades[i]) >= milesimos(quantidadeLivre(nota, partes, i) ?? 0));
  if (livres.every(levaTudo)) return falta;
  return Math.min(falta, itens.reduce((s, i) => s + centavos(valorDoItem(nota, partes, i, quantidades[i])), 0) / 100);
}
/** O que o item custa na quantidade dada (sem ela, no que ainda resta dele). Quando o que resta soma mais que o que falta da nota (desconto no
 *  total, ou um valor escrito à mão antes de 31/12/2026), cada um entra na proporção: sem isso, os primeiros levariam tudo e sobraria item sem valor. */
export function valorDoItem(nota: Pick<NotaDeEntrada, 'itens'> & { valor?: number }, partes: readonly Destinacao[], i: number, escolhida?: number): number {
  const { valor: cheio = 0, quantidade = 0 } = nota.itens[i] ?? {};
  const resta = nota.valor ? itensLivres(nota, partes).reduce((s, k) => {
    const { valor: v, quantidade: q } = nota.itens[k];
    return s + centavos(v) * (q ? (quantidadeLivre(nota, partes, k) ?? q) / q : 1);
  }, 0) : 0;
  const falta = nota.valor ? centavos(faltaDestinar({ valor: nota.valor }, partes)) : 0;
  const valor = resta > falta ? cheio * falta / resta : cheio;
  const q = escolhida ?? quantidadeLivre(nota, partes, i);
  return centavos(quantidade && q ? valor * Math.min(1, q / quantidade) : escolhida === undefined ? valor : 0) / 100;
}
/** Dá para separar o que resta da nota em mais de um destino: há mais de um item, ou um só com quantidade. Sem os itens, ela vai inteira
 *  (31/12/2026: "editar apenas as quantidades"). */
export function podeDividir(nota: NotaDeEntrada, partes: readonly Destinacao[] = []): boolean {
  const livres = itensQueFaltam(nota, partes);
  return faltaDestinar(nota, partes) > 0 && (livres.length > 1 || (livres.length === 1 && !!nota.itens[livres[0].i].quantidade));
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
  if (!(centavos(nova.valor) > 0)) return nova.itens.length ? 'O que você marcou não tem valor na nota. Mande junto com outro item.' : nota.itens.length ? 'Marque o que vai para este destino.' : 'Informe o valor.';
  const falta = faltaDestinar(nota, partes);
  if (centavos(nova.valor) > centavos(falta)) return 'O valor passa do que falta desta nota, R$ ' + falta.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + '.';
  const sobra = nova.itens.length && centavos(nova.valor) === centavos(falta) ? itensQueFaltam(nota, [...partes, { ...nova, destino: nova.destino as DestinoDaNota, itens: [...nova.itens] }])[0] : undefined;
  if (sobra) return 'Ainda sobra ' + (sobra.quantidade ? sobra.quantidade + ' de ' : '') + nota.itens[sobra.i].nome + ', que não tem valor na nota. Mande junto.';
  if (!divideANota(nota, partes, nova.valor)) return '';
  if (!nota.itens.length) return 'Os itens desta nota ainda estão chegando. Por enquanto, dê um destino só para o valor todo.';
  if (!nova.itens.length || (nota.itens.length > 1 && !partes.length && nova.itens.length === nota.itens.length && !quantidadesParciais(nota, nova.itens, nova.quantidades))) return 'Com mais de um destino, marque quais itens vão para este.';
  return '';
}

// ---------- o saldo e o fechamento (30/12/2026: "meio que descontando no saldo que tem da nota... e entregando um total no final e
// fechando no final, para nao faltar info") ----------

/** O menos e o mais: de uma em uma, parando no número inteiro (2,5 → 2 → 1 → 0) e sem passar do que resta. */
export const passoDaQuantidade = (atual: number, livre: number, sentido: 1 | -1): number => {
  const q = milesimos(atual) / 1000;
  return sentido > 0 ? Math.min(livre, Math.floor(q) + 1) : Math.max(0, Math.ceil(q) - 1);
};

/** Quanto do item vai nesta parte; null quando não dá para dizer: a nota não traz a quantidade, ou o item foi dividido só pelo valor, antes de
 *  a quantidade existir (cada parte diria o item inteiro). */
export function quantidadeDaParte(nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[], p: Destinacao, i: number): number | null {
  const total = nota.itens[i]?.quantidade;
  if (!total) return null;
  return p.quantidades?.[i] ?? (partes.some(o => o !== p && o.itens.includes(i)) ? null : total);
}

/** Uma parte por destino, na ordem em que apareceram e o não recebido por último: a mesma destinação em duas vezes vira uma só, com o valor e as quantidades somados. */
export function porDestino(nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[]): Destinacao[] {
  const destinos = [...new Set(partes.map(p => p.destino))].sort((a, b) => Number(a === NAO_RECEBIDA) - Number(b === NAO_RECEBIDA));
  return destinos.map(destino => {
    const dele = partes.filter(p => p.destino === destino);
    if (dele.length === 1) return dele[0];
    const itens = [...new Set(dele.flatMap(p => p.itens))].sort((a, b) => a - b);
    const quantidades = quantidadesParciais(nota, itens, Object.fromEntries(itens.map(i =>
      [i, dele.filter(p => p.itens.includes(i)).reduce((s, p) => s + milesimos(p.quantidades?.[i] ?? nota.itens[i]?.quantidade ?? 0), 0) / 1000])));
    return { destino, valor: dele.reduce((s, p) => s + centavos(p.valor), 0) / 100, itens, ...(quantidades ? { quantidades } : {}) };
  });
}

/** '28 un', '24 un, 2,5 kg'; '' quando falta a quantidade de algum ou são unidades demais para somar. */
function somaDasQuantidades(xs: readonly { item: ItemDaEntrada | undefined; quantidade: number | null | undefined }[]): string {
  const porUnidade = new Map<string, number>();
  for (const { item, quantidade } of xs) {
    if (quantidade === null || quantidade === undefined || !item?.quantidade) return '';
    const u = (item.unidade ?? '').toLowerCase();
    porUnidade.set(u, (porUnidade.get(u) ?? 0) + milesimos(quantidade));
  }
  return porUnidade.size > 2 ? '' : [...porUnidade].filter(([, q]) => q > 0).map(([u, q]) => ((q / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' ' + u).trim()).join(', ');
}
/** A quantidade da nota inteira. */
export const quantidadeDaNota = (nota: Pick<NotaDeEntrada, 'itens'>): string => somaDasQuantidades(nota.itens.map(item => ({ item, quantidade: item.quantidade })));
/** A quantidade de um destino, somada; a parte sem itens é a nota inteira. */
export const quantidadeDoDestino = (nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[], p: Destinacao): string =>
  (p.itens.length ? somaDasQuantidades(p.itens.map(i => ({ item: nota.itens[i], quantidade: quantidadeDaParte(nota, partes, p, i) }))) : quantidadeDaNota(nota));

/** Os itens que ainda não têm destino, com quanto falta de cada um ('' quando a nota não diz). */
export function itensQueFaltam(nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[] = []): { i: number; quantidade: string }[] {
  if (partes.some(p => !p.itens.length)) return [];
  return itensLivres(nota, partes).map(i => ({ i, quantidade: quantidadeDoItem(nota.itens[i], quantidadeLivre(nota, partes, i) ?? 0) }));
}

export interface SaldoDaNota { /** quanto já tem destino e quanto falta, em reais */ foi: number; falta: number; /** o mesmo em quantidade, '' quando a nota não diz */ quantidadeQueFoi: string; quantidadeQueFalta: string; itens: { i: number; quantidade: string }[]; fechada: boolean }
/** O fechamento da nota: o que já tem destino, o que falta e se fechou. O que foi salvo antes de a quantidade existir fecha pelo valor. */
export function saldoDaNota(nota: NotaDeEntrada, partes: readonly Destinacao[] = []): SaldoDaNota {
  const falta = faltaDestinar(nota, partes), itens = itensQueFaltam(nota, partes);
  const livre = (i: number) => (itens.some(x => x.i === i) ? quantidadeLivre(nota, partes, i) : 0);
  return {
    foi: (centavos(nota.valor) - centavos(falta)) / 100, falta, itens,
    quantidadeQueFoi: somaDasQuantidades(nota.itens.map((item, i) => ({ item, quantidade: item.quantidade ? (milesimos(item.quantidade) - milesimos(livre(i) ?? 0)) / 1000 : null }))),
    quantidadeQueFalta: itens.length ? somaDasQuantidades(itens.map(({ i }) => ({ item: nota.itens[i], quantidade: livre(i) }))) : '',
    fechada: notaDestinada(nota, partes) && (!itens.length || !partes.some(p => p.quantidades)),
  };
}

/** Para onde o resto pode ir num clique. Só o valor (ou só a quantidade) sobrando, soma num destino que a nota já tem. */
export const destinosDoResto = (nota: NotaDeEntrada, partes: readonly Destinacao[]): DestinoDaNota[] =>
  OPCOES_DA_NOTA.map(d => d.id).filter(d => (faltaDestinar(nota, partes) > 0 && itensQueFaltam(nota, partes).length > 0) || partes.some(p => p.destino === d));
/** A nota com tudo o que falta (os itens, a quantidade e o valor) neste destino. */
export function fecharComOResto(nota: NotaDeEntrada, partes: readonly Destinacao[], destino: DestinoDaNota): Destinacao[] {
  const itens = itensQueFaltam(nota, partes).map(x => x.i);
  const quantidades = quantidadesParciais(nota, itens, Object.fromEntries(itens.map(i => [i, quantidadeLivre(nota, partes, i) ?? 0])));
  return porDestino(nota, [...partes, { destino, valor: faltaDestinar(nota, partes), itens, ...(quantidades ? { quantidades } : {}) }]);
}

export interface ResumoDoMes { destinos: { destino: DestinoDaNota; notas: number; valor: number }[]; /** o que não chegou, à parte dos destinos */ naoRecebidas: { notas: number; valor: number }; total: number; semDestino: number; /** as chaves das notas que ainda não fecharam */ abertas: string[]; /** das abertas, as que já têm destino e ainda sobra */ comSaldo: { notas: string[]; valor: number } }
/** O fim da lista: o mês por destino e o que ainda não fechou. */
export function resumoDoMes({ notas, destinos }: EntradasDoMes): ResumoDoMes {
  const partesDe = (n: NotaDeEntrada) => destinos[n.chave] ?? [];
  const soma = (xs: number[]) => xs.reduce((s, v) => s + centavos(v), 0) / 100;
  const em = (id: DestinoDaNota) => {
    const com = notas.map(n => partesDe(n).filter(p => p.destino === id)).filter(ps => ps.length);
    return { notas: com.length, valor: soma(com.flat().map(p => p.valor)) };
  };
  const abertas = notas.filter(n => !saldoDaNota(n, partesDe(n)).fechada), comSaldo = abertas.filter(n => partesDe(n).length);
  return {
    destinos: DESTINOS_DA_NOTA.map(({ id }) => ({ destino: id, ...em(id) })).filter(d => d.notas), naoRecebidas: em(NAO_RECEBIDA),
    total: soma(notas.map(n => n.valor)), semDestino: soma(notas.map(n => faltaDestinar(n, partesDe(n)))),
    abertas: abertas.map(n => n.chave), comSaldo: { notas: comSaldo.map(n => n.chave), valor: soma(comSaldo.map(n => faltaDestinar(n, partesDe(n)))) },
  };
}

// ---------- o pedido que a tela manda ----------

export const TITULO_DO_PEDIDO_DE_DESTINO = 'DESTINO DAS NOTAS';
/** o texto de um chamado tem até 4.000 letras na regra do banco */
const MAIOR_TEXTO = 3900;
const SIGLA: Record<DestinoDaNota, string> = { revenda: 'R', consumo: 'C', servico: 'S', industrializacao: 'I', naoRecebida: 'N' };
const DA_SIGLA = Object.fromEntries(Object.entries(SIGLA).map(([d, s]) => [s, d])) as Record<string, DestinoDaNota>;

/** [0,1,2,5] → '0-2.5' */
function emFaixas(itens: readonly number[]): string {
  const xs = [...new Set(itens)].sort((a, b) => a - b), partes: string[] = [];
  for (let i = 0, j: number; i < xs.length; i = j + 1) {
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

/** 'Arroz (6 de 10 un)'; o item inteiro vai com a quantidade toda, 'Arroz (10 un)'; o dividido só pelo valor, sem quantidade. */
export function itemDaParte(nota: Pick<NotaDeEntrada, 'itens'>, partes: readonly Destinacao[], p: Destinacao, i: number, nome = nota.itens[i]?.nome ?? ''): string {
  const item = nota.itens[i], q = p.quantidades?.[i];
  const texto = quantidadeDaParte(nota, partes, p, i) === null ? '' : q ? q.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' de ' + quantidadeDoItem(item) : quantidadeDoItem(item);
  return nome + (texto ? ' (' + texto + ')' : '');
}

/** As linhas da equipe, na ordem das notas. Os itens vão pelo nome e pela quantidade; quando são todos os da nota, inteiros, "Todos os itens". */
export function linhasDeDestino(e: EntradasDoMes): LinhaDeDestino[] {
  return e.notas.flatMap(n => (e.destinos[n.chave] ?? []).map((p, _, partes) => ({
    fornecedor: n.fornecedor, numero: n.numero, data: n.data, destino: p.destino === NAO_RECEBIDA ? ROTULO_NAO_RECEBIDA : rotuloDoDestino(p.destino), valor: p.valor,
    itens: !p.itens.length ? '' : p.itens.length === n.itens.length && !p.quantidades ? 'Todos os itens' : p.itens.slice(0, 12).map(i => itemDaParte(n, partes, p, i)).join(', ') + (p.itens.length > 12 ? ' e mais ' + (p.itens.length - 12) : ''),
  })));
}

/** As notas do mês com os produtos que o robô já leu (as notas vêm do resumo do SIEG, sem o nome dos produtos). */
export const comOsItens = (notas: readonly NotaDeEntrada[], lidos: ReadonlyMap<string, readonly ItemDaEntrada[]>): NotaDeEntrada[] =>
  notas.map(n => (lidos.has(n.chave) ? { ...n, itens: [...lidos.get(n.chave)!] } : n));
