// Como o que o cliente faz na Área do Cliente chega para quem é da contabilidade (29/12/2026: "A interface e do nads, apenas
// faca de como as informacoes chegam para o usuario da contabilidade"). A Área manda tudo pelos dois caminhos de sempre (a
// caixa dos arquivos e a dos pedidos), e o que diz o que é vai no NOME do arquivo e no TEXTO do pedido. Aqui fica a leitura de
// volta: o mês, o documento e o banco de cada arquivo da relação; os campos do pedido do RH; as guias do recálculo; e o ponto
// em que o cliente vê o pedido. Só a regra (sem tela e sem banco).
import { passosDoTipo, type SituacaoDoChamado } from './chamados';
import { ESPECIAIS_DA_RELACAO, EXTRAS_DA_RELACAO, ehProprioDaRelacao, nomeNaListaDaRelacao, nomeSemPrefixoDaRelacao, prefixoDaRelacao, type ItemDaRelacao } from './relacaoDeDocumentos';

// ---------- o arquivo da relação de documentos ----------

export interface ArquivoDaRelacao {
  /** '2026-11' */
  competencia: string;
  /** 'entradas', 'extrato-sicoob', 'distribuicao' */
  item: string;
  /** o documento sem o banco: 'Notas de entrada', 'Extrato', 'Distribuição de lucro' */
  documento: string;
  /** o id do banco no cadastro ('' nos documentos que não são de banco) */
  banco: string;
  /** o nome como o cliente mandou (o pacote e a distribuição já legíveis) */
  arquivo: string;
  /** o envio em massa: quantos arquivos ao todo e qual parte é esta */
  pacote: { total: number; parte: number; partes: number } | null;
  /** a resposta da distribuição de lucro: '24/11/2026 - R$ 15.000,00 - Sicoob', ou que não teve */
  distribuicao: { naoTeve: boolean; resumo: string } | null;
  /** veio pela etapa "Situações especiais" (veículo, empréstimo, sócio…): opcional, fora da relação da empresa */
  especial: boolean;
}

const DOCUMENTO: Record<string, string> = {
  entradas: 'Notas de entrada', saidas: 'Notas de saída', nfse: 'NFS-e emitidas', extrato: 'Extrato', comprovantes: 'Comprovantes', distribuicao: 'Distribuição de lucro',
  ...Object.fromEntries(EXTRAS_DA_RELACAO.map(i => [i.id, i.rotulo])),
};
const DA_RELACAO = /^Relação (\d{2})-(\d{4}) (.+?) - (.+)$/;
const PACOTE = /^(\d+) arquivos(?: \((\d+) de (\d+)\))?\.zip$/;

/** O arquivo que veio pelo "Enviar documentos" (o nome começa com "Relação 11-2026 <item> - "); null nos outros. */
export function arquivoDaRelacao(nome: string): ArquivoDaRelacao | null {
  const m = DA_RELACAO.exec(nome);
  if (!m) return null;
  const [, mes, ano, item, resto] = m;
  const pacote = PACOTE.exec(resto);
  const doPacote = pacote ? { total: Number(pacote[1]), parte: Number(pacote[2] || 1), partes: Number(pacote[3] || 1) } : null;
  // a situação especial (o id pode ter hífen, como 'conta-nova': não é banco)
  const especial = ESPECIAIS_DA_RELACAO.find(i => i.id === item);
  if (especial) return { competencia: ano + '-' + mes, item, documento: especial.rotulo, banco: '', arquivo: nomeSemPrefixoDaRelacao(nome), pacote: doPacote, distribuicao: null, especial: true };
  // o documento que o escritório criou: o nome dele vem no id
  if (ehProprioDaRelacao(item)) return { competencia: ano + '-' + mes, item, documento: item.slice('proprio-'.length), banco: '', arquivo: nomeNaListaDaRelacao(nome), pacote: doPacote, distribuicao: null, especial: false };
  const corte = item.indexOf('-');
  const base = corte < 0 ? item : item.slice(0, corte);
  if (!Object.hasOwn(DOCUMENTO, base)) return null;
  const semPdf = resto.replace(/\.pdf$/i, '');
  return {
    competencia: ano + '-' + mes, item, documento: DOCUMENTO[base], banco: corte < 0 ? '' : item.slice(corte + 1),
    arquivo: nomeNaListaDaRelacao(nome),
    pacote: doPacote, especial: false,
    distribuicao: base === 'distribuicao'
      ? { naoTeve: semPdf === 'não teve', resumo: semPdf === 'não teve' ? 'Não teve distribuição no mês' : semPdf.replace(/^(\d{2})-(\d{2})-(\d{4})(?= - R\$)/, '$1/$2/$3') }
      : null,
  };
}

const mmAaaa = (competencia: string) => competencia.slice(5, 7) + '/' + competencia.slice(0, 4);

/** "Extrato Sicoob de 11/2026": o que é o arquivo, para quem lê a lista. `banco` é o nome do banco no cadastro. */
export const tituloDoArquivoDaRelacao = (a: Pick<ArquivoDaRelacao, 'documento' | 'competencia'>, banco = ''): string =>
  a.documento + (banco ? ' ' + banco : '') + ' de ' + mmAaaa(a.competencia);

/** O detalhe embaixo do título: a resposta da distribuição, o tamanho do pacote ou o nome do arquivo. */
export function detalheDoArquivoDaRelacao(a: ArquivoDaRelacao): string {
  if (a.distribuicao) return a.distribuicao.resumo;
  if (a.pacote) return a.pacote.total.toLocaleString('pt-BR') + ' arquivos num pacote' + (a.pacote.partes > 1 ? ', parte ' + a.pacote.parte + ' de ' + a.pacote.partes : '');
  return a.arquivo;
}

export interface LoteDaRelacao {
  /** 'relacao:462:2026-11' */
  id: string;
  codigo: number;
  empresa: string;
  competencia: string;
  /** os arquivos do lote (um pacote em partes conta como um) */
  quantos: number;
  /** os documentos que chegaram, sem repetir: 'Notas de entrada', 'Extrato Sicoob' */
  documentos: string[];
  /** o mais antigo do lote (ISO): desde quando espera */
  desde: string;
  ids: string[];
}

/**
 * Os arquivos da relação juntos por empresa e mês (o cliente manda o mês inteiro de uma vez, e um envio em massa são dezenas
 * de pacotes): na fila do escritório vira uma linha só. `banco(codigo, id)` dá o nome do banco no cadastro.
 */
export function lotesDaRelacao<T extends { id: string; codigo: number; empresa: string; nome: string; recebidoEm: string }>(
  recebidos: readonly T[], banco: (codigo: number, id: string) => string = () => '',
): { lotes: LoteDaRelacao[]; soltos: T[] } {
  const lotes = new Map<string, LoteDaRelacao>();
  const linhas = new Map<string, Set<string>>();
  const soltos: T[] = [];
  for (const r of recebidos) {
    const a = arquivoDaRelacao(r.nome);
    if (!a) { soltos.push(r); continue; }
    const id = 'relacao:' + r.codigo + ':' + a.competencia;
    const l = lotes.get(id) ?? { id, codigo: r.codigo, empresa: r.empresa, competencia: a.competencia, quantos: 0, documentos: [], desde: r.recebidoEm, ids: [] };
    const documento = a.documento + (a.banco ? ' ' + (banco(r.codigo, a.banco) || a.banco) : '');
    if (!l.documentos.includes(documento)) l.documentos.push(documento);
    // as partes do mesmo pacote contam uma vez
    const doLote = linhas.get(id) ?? new Set<string>();
    doLote.add(a.pacote ? a.item + '/' + a.pacote.total + '/' + a.pacote.partes : r.id);
    linhas.set(id, doLote);
    l.quantos = doLote.size;
    if (r.recebidoEm < l.desde) l.desde = r.recebidoEm;
    l.ids.push(r.id);
    lotes.set(id, l);
  }
  return { lotes: [...lotes.values()], soltos };
}

/**
 * As situações especiais que o cliente mandou no mês (29/12/2026: "situacoes especiais... deixe como opcional"): só as que têm
 * arquivo, o mais novo primeiro. Quem não mandou não aparece nem conta como pendente.
 */
export function especiaisDoMes<T extends { nome: string; recebidoEm: string }>(envios: readonly T[], competencia: string): { item: ItemDaRelacao; arquivos: T[] }[] {
  return ESPECIAIS_DA_RELACAO.flatMap(item => {
    const prefixo = prefixoDaRelacao(item.id, competencia);
    const arquivos = envios.filter(e => e.nome.startsWith(prefixo)).sort((x, y) => y.recebidoEm.localeCompare(x.recebidoEm));
    return arquivos.length ? [{ item, arquivos }] : [];
  });
}

// ---------- o texto do pedido ----------

/**
 * O que o cliente mandou no mês por um documento que a relação da empresa não pede mais (o banco saiu do cadastro, o item foi
 * desmarcado): não some. Vira uma linha a mais na relação do mês, com o documento e o banco como vieram no nome.
 */
export function foraDaRelacaoDoMes<T extends { nome: string; recebidoEm: string }>(envios: readonly T[], itens: readonly { id: string }[], competencia: string): { item: { id: string; rotulo: string }; arquivos: T[] }[] {
  const pedidos = new Set(itens.map(i => i.id));
  const fora = new Map<string, { item: { id: string; rotulo: string }; arquivos: T[] }>();
  for (const e of envios) {
    const a = arquivoDaRelacao(e.nome);
    // a situação especial tem a linha dela (especiaisDoMes)
    if (!a || a.especial || a.competencia !== competencia || pedidos.has(a.item)) continue;
    const linha = fora.get(a.item) ?? { item: { id: a.item, rotulo: a.documento + (a.banco ? ' (' + a.banco + ')' : '') + ', fora da relação' }, arquivos: [] };
    linha.arquivos.push(e);
    fora.set(a.item, linha);
  }
  return [...fora.values()].map(l => ({ ...l, arquivos: l.arquivos.sort((x, y) => y.recebidoEm.localeCompare(x.recebidoEm)) }));
}


export interface PedidoLido {
  /** a primeira linha: 'Admissão: Maria (Vendedora)' */
  titulo: string;
  campos: { rotulo: string; valor: string }[];
  /** o que não é "Rótulo: valor" (a mensagem escrita à mão) */
  resto: string;
}

/** O pedido do RH em campos: a primeira linha é o título e, embaixo, cada linha "Rótulo: valor" (a Área monta assim). */
export function pedidoEmCampos(texto: string): PedidoLido {
  const [titulo = '', ...linhas] = String(texto || '').split('\n');
  const campos: PedidoLido['campos'] = [], resto: string[] = [];
  for (const l of linhas) {
    const i = l.indexOf(': ');
    // o rótulo é curto e sem ponto final: uma frase com dois-pontos no meio continua sendo texto
    if (i > 0 && i <= 40 && !/[.!?]/.test(l.slice(0, i)) && l.slice(i + 2).trim()) campos.push({ rotulo: l.slice(0, i).trim(), valor: l.slice(i + 2).trim() });
    else resto.push(l);
  }
  return { titulo: titulo.trim(), campos, resto: resto.join('\n').trim() };
}

export interface GuiaDoRecalculo { imposto: string; /** 'mm/aaaa' */ competencia: string; valor: string; /** 'dd/mm/aaaa' */ pagarEm: string }

/** O chamado é o "Recalcular" das guias vencidas (a Área abre como pedido de documento, com este título). */
export const ehRecalculo = (c: { tipo: string; titulo: string }): boolean => c.tipo === 'documento' && /^Recalcular guias?$/i.test(c.titulo.trim());

const LINHA_DO_RECALCULO = /^(.+), competência (\d{2}\/\d{4}), (.+), para pagar em (\d{2}\/\d{2}\/\d{4})$/;

/** As guias do pedido de recálculo, uma por linha do texto; a linha que não segue o formato fica de fora (o texto cru continua na tela). */
export function guiasDoRecalculo(texto: string): GuiaDoRecalculo[] {
  return String(texto || '').split('\n').flatMap(l => {
    const m = LINHA_DO_RECALCULO.exec(l.trim());
    return m ? [{ imposto: m[1], competencia: m[2], valor: m[3], pagarEm: m[4] }] : [];
  });
}

// ---------- o ponto em que o cliente vê o pedido do RH ----------

export const ETAPAS_NO_CLIENTE = ['Enviada', 'Vista pelo DP', 'Atendida'] as const;

/**
 * O que o cliente vê em RH › Solicitações (a mesma conta da tela dele, cliente/dados/pedidosDoRh.ts): atendida quando conclui;
 * enviada enquanto está aberta, sem passo marcado e sem resposta; no resto, "Vista pelo DP". null = não é pedido do RH.
 */
export function etapaNoCliente(c: { tipo: string; situacao: SituacaoDoChamado; passos: Readonly<Record<string, string>>; mensagens: readonly { de: string }[] }): 0 | 1 | 2 | null {
  const passos = passosDoTipo(c.tipo);
  if (!passos.length) return null;
  if (c.situacao === 'concluido') return 2;
  const temPasso = passos.some(p => !!c.passos[p]);
  return c.situacao === 'aberto' && !temPasso && !c.mensagens.some(m => m.de === 'escritorio') ? 0 : 1;
}

/**
 * Mudar a situação para "em andamento" (ou responder) também tira o pedido de "Enviada" na tela do cliente. Quem não é do DP
 * não pode fazer o cliente ler "Vista pelo DP" (29/12/2026: "se foi atendida ou vista pelo dp"): a tela avisa antes.
 */
export const deixariaVistaSemODp = (c: Parameters<typeof etapaNoCliente>[0], doDp: boolean): boolean => !doDp && etapaNoCliente(c) === 0;
