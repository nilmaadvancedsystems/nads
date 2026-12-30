// A relação de documentos que cada empresa manda por mês (29/12/2026: "na empresa, vai existir uma configuracao de relacao de
// documentos"). Por padrão tudo marcado, pelo segmento: entradas, saídas, o extrato e os comprovantes de cada banco, a distribuição
// de lucro (um formulário) e, no serviço, as NFS-e emitidas. O cadastro guarda só o que foi desmarcado. Só a regra (sem tela e sem
// banco): a Área do Cliente mostra, o nads confere.
//
// O envio é o de sempre (a caixa da Área do Cliente): o nome do arquivo começa com "Relação 11-2026 <item> - ", e é por ele que o
// item sai de "falta". Nada muda nas regras do banco.
import type { SegmentoFiscal } from '../empresas/cadastro/tipos';
import type { ReciboDeEnvio, TipoDeEnvio } from './envios';

export interface ItemDaRelacao {
  /** 'entradas', 'saidas', 'extrato-<banco>', 'comprovantes-<banco>', 'distribuicao', 'nfse' */
  id: string;
  rotulo: string;
  /** 'distribuicao' abre o formulário; o resto pede o arquivo */
  tipo: 'arquivo' | 'distribuicao';
  envio: TipoDeEnvio;
  /** o bloco que abre e fecha onde o item fica (29/12/2026: "esse dos bancos deixa separado em dropdown, com os icones"; "deixa
   *  notas tb em um dropdown"): as notas juntas e cada banco no seu, com a marca para o logo */
  grupo?: { id: string; nome: string; marca?: string };
  /** o nome dentro do bloco: 'Entrada', 'Extrato' */
  curto?: string;
  /** o cliente só manda para a contabilidade depois de enviar este (30/12/2026) */
  obrigatorio?: boolean;
}

/** O que o escritório pede de cada documento (30/12/2026: "Sem click (branco) / 1x Click (opcional) / 2x Click (obrigatorio...)"). */
export type PedidoNaRelacao = 'nao' | 'opcional' | 'obrigatorio';
export const pedidoDoItem = (i: { marcado: boolean; obrigatorio?: boolean }): PedidoNaRelacao => (!i.marcado ? 'nao' : i.obrigatorio ? 'obrigatorio' : 'opcional');
/** O próximo clique: branco, opcional, obrigatório e branco de novo. */
export const proximoPedido = (p: PedidoNaRelacao): PedidoNaRelacao => (p === 'nao' ? 'opcional' : p === 'opcional' ? 'obrigatorio' : 'nao');

export interface BancoDaRelacao { id: string; nome: string; marca?: string; conta?: string; tipo?: string; desde?: string; ate?: string }
export interface EmpresaDaRelacao { segmentos: readonly SegmentoFiscal[]; prestaServico?: boolean; bancos: readonly BancoDaRelacao[]; /** os documentos a mais que esta empresa manda (EXTRAS_DA_RELACAO e os próprios dela) */ extras?: readonly string[]; /** os ids obrigatórios */ obrigatorios?: readonly string[]; /** os nomes trocados pelo escritório */ nomes?: readonly NomeNaRelacao[] }
/** O nome que o escritório deu a um documento da lista desta empresa (30/12/2026: "deixa ela configuravel"). */
export interface NomeNaRelacao { id: string; nome: string }

/** As contas que valem no mês: sem as de aplicação e poupança (essas têm relatório próprio). */
export function bancosDaRelacao(bancos: readonly BancoDaRelacao[], competencia: string): { id: string; nome: string; marca: string }[] {
  const doMes = bancos.filter(b => b.tipo !== 'aplicacao' && b.tipo !== 'poupanca' && (!b.desde || b.desde <= competencia) && (!b.ate || b.ate >= competencia));
  // duas contas no mesmo banco: o número da conta separa
  return doMes.map(b => ({ id: b.id, marca: b.marca || b.id, nome: b.conta && doMes.filter(x => x.nome === b.nome).length > 1 ? b.nome + ' ' + b.conta : b.nome }));
}

/** A relação inteira da empresa no mês, na ordem em que o dono ditou. Sem segmento informado vale a de comércio. */
export function relacaoPadrao(e: EmpresaDaRelacao, competencia: string): ItemDaRelacao[] {
  const arquivo = (id: string, rotulo: string, envio: TipoDeEnvio, curto: string, grupo: ItemDaRelacao['grupo']): ItemDaRelacao => ({ id, rotulo, tipo: 'arquivo', envio, curto, grupo });
  const notas = { id: 'notas', nome: 'Notas fiscais' };
  const doBanco = (sufixo: string, nome: string, grupo: ItemDaRelacao['grupo']) => [
    arquivo('extrato' + sufixo, 'Extrato ' + nome, 'extrato', 'Extrato', grupo),
    arquivo('comprovantes' + sufixo, 'Comprovantes ' + nome, 'comprovante', 'Comprovantes', grupo),
  ];
  const bancos = bancosDaRelacao(e.bancos, competencia);
  return [
    arquivo('entradas', 'Notas de entrada', 'nota', 'Entrada', notas),
    arquivo('saidas', 'Notas de saída', 'nota', 'Saída', notas),
    ...(e.segmentos.includes('servico') || e.prestaServico ? [arquivo('nfse', 'NFS-e emitidas', 'nota', 'NFS-e emitidas', notas)] : []),
    ...(bancos.length
      ? bancos.flatMap(b => doBanco('-' + b.id, b.nome, { id: 'banco-' + b.id, nome: b.nome, marca: b.marca }))
      : doBanco('', 'do banco', { id: 'banco', nome: 'Banco' })),
    { id: 'distribuicao', rotulo: 'Distribuição de lucro', tipo: 'distribuicao', envio: 'outro' },
  ];
}

/** Os documentos que só algumas empresas mandam (30/12/2026: "as configs das empresas da gestao de documentos"): fora do padrão,
 *  marcados empresa a empresa. O id não leva hífen, que no nome do arquivo separa o banco. */
export const EXTRAS_DA_RELACAO: readonly ItemDaRelacao[] = ([
  ['cupons', 'Cupons fiscais', 'nota', 'notas'],
  ['faturamento', 'Relatório de faturamento', 'outro', 'notas'],
  ['cte', 'CT-e', 'nota', 'notas'],
  ['tomados', 'Serviços tomados', 'nota', 'notas'],
  ['cartao', 'Fatura do cartão de crédito', 'outro', 'despesas'],
  ['energia', 'Energia elétrica', 'outro', 'despesas'],
  ['agua', 'Água', 'outro', 'despesas'],
  ['telefone', 'Telefone e internet', 'outro', 'despesas'],
  ['aluguel', 'Aluguel', 'outro', 'despesas'],
  ['despesas', 'Demais despesas', 'outro', 'despesas'],
] as const).map(([id, rotulo, envio, grupo]) => ({ id, rotulo, tipo: 'arquivo', envio, curto: rotulo, grupo: { id: grupo, nome: grupo === 'notas' ? 'Notas fiscais' : 'Contas e despesas' } }));

// ---------- o documento próprio da empresa ----------
// 30/12/2026: "to achando falta de personalizacao nessa tela de Gestão de documentos, deixa ela configuravel". O escritório escreve
// o nome, e ele é o próprio id ('proprio-Contrato de frete'): assim quem lê o arquivo sabe o que é sem abrir o cadastro.

const PROPRIO = 'proprio-';
export const MAX_NOME_NA_RELACAO = 40;
/** O nome como dá para guardar: sem o que não cabe em nome de arquivo e sem o " - ", que no arquivo separa o documento. */
export const nomeLimpoNaRelacao = (nome: string): string =>
  nome.normalize('NFC').replace(/[^\p{L}\p{N} .,&()-]+/gu, ' ').replace(/(^|\s)-+|-+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME_NA_RELACAO).replace(/[\s-]+$/, '');
export const ehProprioDaRelacao = (id: string): boolean => id.startsWith(PROPRIO) && id.length > PROPRIO.length && nomeLimpoNaRelacao(id.slice(PROPRIO.length)) === id.slice(PROPRIO.length);
/** O documento com o nome escrito pelo escritório; null se não sobrou nome. */
export function documentoProprio(nome: string): ItemDaRelacao | null {
  const limpo = nomeLimpoNaRelacao(nome);
  return limpo ? { id: PROPRIO + limpo, rotulo: limpo, tipo: 'arquivo', envio: 'outro', curto: limpo, grupo: { id: 'outros', nome: 'Outros documentos' } } : null;
}

export const ehExtraDaRelacao = (id: string): boolean => EXTRAS_DA_RELACAO.some(i => i.id === id) || ehProprioDaRelacao(id);
/** O nome de quem é de banco vem do banco: esse não se troca. */
export const podeRenomearNaRelacao = (i: Pick<ItemDaRelacao, 'grupo'>): boolean => !i.grupo?.id.startsWith('banco');

/** Tudo o que dá para pedir à empresa no mês, com o que está marcado: é o que as telas de configurar mostram. */
export function opcoesDaRelacao(e: EmpresaDaRelacao, desmarcados: readonly string[], competencia: string): (ItemDaRelacao & { marcado: boolean })[] {
  const extras = EXTRAS_DA_RELACAO.map(i => ({ ...i, marcado: (e.extras || []).includes(i.id) }));
  const proprios = [...new Set(e.extras || [])].filter(ehProprioDaRelacao).map(id => ({ ...documentoProprio(id.slice(PROPRIO.length))!, marcado: true }));
  const padrao = relacaoPadrao(e, competencia).map(i => ({ ...i, marcado: !desmarcados.includes(i.id) }));
  const notas = (i: ItemDaRelacao) => i.grupo?.id === 'notas';
  return [...padrao.filter(notas), ...extras.filter(notas), ...padrao.filter(i => !notas(i)), ...extras.filter(i => !notas(i)), ...proprios].map(i => {
    const nome = podeRenomearNaRelacao(i) && e.nomes?.find(n => n.id === i.id)?.nome;
    const o = i.marcado && e.obrigatorios?.includes(i.id) ? { ...i, obrigatorio: true } : i;
    return nome ? { ...o, rotulo: nome, ...(i.curto ? { curto: nome } : {}) } : o;
  });
}

// ---------- várias empresas de uma vez ----------
// 30/12/2026: "faz tbm uma aba que facilita, que ajuda na configuracao em bloco". Os bancos mudam de empresa para empresa: em bloco,
// "Extrato" quer dizer o de todos os bancos dela.

/** Os documentos que a configuração em bloco oferece: os do padrão, os a mais e os próprios que já existem em alguma empresa. */
export function documentosEmBloco(proprios: readonly string[] = []): ItemDaRelacao[] {
  const doPadrao = relacaoPadrao({ segmentos: ['servico'], bancos: [] }, '2026-12').map(i => (i.grupo?.id === 'banco' ? { ...i, rotulo: i.curto!, grupo: { id: 'banco', nome: 'Bancos' } } : i));
  return opcoesEmOrdem(doPadrao, [...new Set(proprios)].filter(ehProprioDaRelacao).map(id => documentoProprio(id.slice(PROPRIO.length))!));
}
const opcoesEmOrdem = (padrao: ItemDaRelacao[], proprios: ItemDaRelacao[]) => {
  const notas = (i: ItemDaRelacao) => i.grupo?.id === 'notas';
  return [...padrao.filter(notas), ...EXTRAS_DA_RELACAO.filter(notas), ...padrao.filter(i => !notas(i)), ...EXTRAS_DA_RELACAO.filter(i => !notas(i)), ...proprios];
};
/** O item desta empresa é este documento do bloco? ('extrato-sicoob' é "Extrato") */
const ehODocumento = (id: string, documento: string) => id === documento || ((documento === 'extrato' || documento === 'comprovantes') && id.startsWith(documento + '-'));

/** O que a empresa já pede, na língua do bloco: para começar a configuração igual à de uma empresa. */
export function escolhasDaEmpresa(opcoes: readonly { id: string; marcado: boolean; obrigatorio?: boolean }[], documentos: readonly { id: string }[]): Record<string, PedidoNaRelacao> {
  return Object.fromEntries(documentos.map(d => {
    const pedidos = opcoes.filter(o => o.marcado && ehODocumento(o.id, d.id));
    return [d.id, !pedidos.length ? 'nao' : pedidos.every(o => o.obrigatorio) ? 'obrigatorio' : 'opcional'];
  }));
}

/** Como a empresa está hoje num documento do bloco; 'varia' = cada banco de um jeito; null = não existe nela (NFS-e no comércio). */
export function pedidoDaEmpresa(opcoes: readonly { id: string; marcado: boolean; obrigatorio?: boolean }[], documento: string): PedidoNaRelacao | 'varia' | null {
  const pedidos = [...new Set(opcoes.filter(o => ehODocumento(o.id, documento)).map(pedidoDoItem))];
  return pedidos.length > 1 ? 'varia' : pedidos[0] ?? (ehExtraDaRelacao(documento) ? 'nao' : null);
}

/** Os desmarcados, os a mais e os obrigatórios da empresa depois das escolhas (o que não está nelas, fica como está). */
export function aplicarEscolhas(opcoes: readonly { id: string }[], antes: { desmarcados: readonly string[]; extras: readonly string[]; obrigatorios?: readonly string[] }, escolhas: Readonly<Record<string, PedidoNaRelacao>>): { desmarcados: string[]; extras: string[]; obrigatorios: string[] } {
  let desmarcados = [...antes.desmarcados], extras = [...antes.extras], obrigatorios = [...(antes.obrigatorios ?? [])];
  for (const [documento, pedido] of Object.entries(escolhas)) {
    const pedir = pedido !== 'nao';
    const ids = ehExtraDaRelacao(documento) ? [documento] : opcoes.filter(o => ehODocumento(o.id, documento)).map(o => o.id);
    obrigatorios = [...obrigatorios.filter(x => !ids.includes(x)), ...(pedido === 'obrigatorio' ? ids : [])];
    if (ehExtraDaRelacao(documento)) {
      if (extras.includes(documento) !== pedir) extras = pedir ? [...extras, documento] : extras.filter(x => x !== documento);
      continue;
    }
    for (const o of opcoes) if (ehODocumento(o.id, documento) && desmarcados.includes(o.id) === pedir) desmarcados = pedir ? desmarcados.filter(x => x !== o.id) : [...desmarcados, o.id];
  }
  return { desmarcados, extras, obrigatorios };
}

/** O que a empresa precisa mandar: a relação sem o que foi desmarcado no cadastro, com os documentos a mais dela. */
export function relacaoDaEmpresa(e: EmpresaDaRelacao, desmarcados: readonly string[], competencia: string): ItemDaRelacao[] {
  return opcoesDaRelacao(e, desmarcados, competencia).filter(i => i.marcado).map(({ marcado: _, ...i }) => i);
}

/** As situações especiais, que o cliente manda só quando acontecem (29/12/2026: "situacoes especiais, adiciona isso la na area do
 *  cliente e deixe como opcional"). Valem para todas as empresas e ficam fora da relação: não contam no andamento nem em "falta". */
export const ESPECIAIS_DA_RELACAO: readonly ItemDaRelacao[] = ([
  ['veiculos', 'Compra ou venda de veículo'],
  ['maquinas', 'Compra ou venda de máquinas'],
  ['emprestimos', 'Empréstimos e financiamentos'],
  ['conta-nova', 'Abertura de conta bancária'],
  ['endereco', 'Alteração de endereço'],
  ['atividade', 'Alteração de atividade'],
  ['socios', 'Entrada ou saída de sócio'],
] as const).map(([id, rotulo]) => ({ id, rotulo, tipo: 'arquivo', envio: 'outro', grupo: { id: 'especiais', nome: 'Situações especiais' } }));

/** '2026-11' → '11-2026' (o mês que o robô já lê do nome do arquivo). */
const mesNoNome = (competencia: string) => competencia.slice(5, 7) + '-' + competencia.slice(0, 4);

export const prefixoDaRelacao = (itemId: string, competencia: string): string => 'Relação ' + mesNoNome(competencia) + ' ' + itemId + ' - ';

/** O nome como o cliente mandou, sem o "Relação 11-2026 <item> - " da frente. */
export const nomeSemPrefixoDaRelacao = (nome: string): string => nome.replace(/^Relação \d{2}-\d{4} .+? - (?=.)/, '');

/** A data da distribuição como se lê: no nome do arquivo ela vai com traço ('24-11-2026 - R$ 15.000,00'). */
const comBarras = (nome: string) => nome.replace(/^(\d{2})-(\d{2})-(\d{4})(?= - R\$)/, '$1/$2/$3');

/** O nome na lista do cliente: sem o prefixo; a distribuição de lucro e a situação especial levam o nome do item. */
export function nomeNaListaDaRelacao(nome: string): string {
  const especial = ESPECIAIS_DA_RELACAO.find(i => i.id === /^Relação \d{2}-\d{4} (.+?) - (?=.)/.exec(nome)?.[1]);
  return (especial ? especial.rotulo + ', ' : '') + nomeSemOItem(nome);
}
function nomeSemOItem(nome: string): string {
  const curto = nomeSemPrefixoDaRelacao(nome);
  // o pacote do envio em massa: '10.000 arquivos' ou, em partes, 'Arquivos em lote 03/12' (as partes se juntam na lista)
  const pacote = PACOTE.exec(curto);
  if (pacote) return pacote[3] ? 'Arquivos em lote ' + pacote[2] + '/' + pacote[3] + '.zip' : Number(pacote[1]).toLocaleString('pt-BR') + ' arquivos.zip';
  return /^Relação \d{2}-\d{4} distribuicao - /.test(nome) ? 'Distribuição de lucro, ' + comBarras(curto) : curto;
}

/** Os arquivos que o cliente mandou para o item, o mais novo primeiro. */
export function enviosDoItem(envios: readonly ReciboDeEnvio[], itemId: string, competencia: string): ReciboDeEnvio[] {
  const prefixo = prefixoDaRelacao(itemId, competencia);
  return envios.filter(e => e.nome.startsWith(prefixo)).sort((a, b) => b.recebidoEm.localeCompare(a.recebidoEm));
}

export type SituacaoNaRelacao = 'falta' | 'recusado' | 'enviado' | 'conferido';

/** `marcado`: o escritório conferiu na mão (o documento pode ter chegado por fora). A aprovação do arquivo também confere. */
export function situacaoDoItem(envios: readonly ReciboDeEnvio[], itemId: string, competencia: string, marcado = false): SituacaoNaRelacao {
  const doItem = enviosDoItem(envios, itemId, competencia);
  if (marcado || doItem.some(e => e.aprovado && !e.recusa)) return 'conferido';
  if (doItem.some(e => !e.recusa)) return 'enviado';
  return doItem.length ? 'recusado' : 'falta';
}

/** Quanto do mês já foi e o que ainda falta (o recusado volta a faltar). `conferidos`: os '2026-11:entradas' marcados pelo escritório. */
export function andamentoDaRelacao(itens: readonly ItemDaRelacao[], envios: readonly ReciboDeEnvio[], competencia: string, conferidos: readonly string[] = []): { total: number; feitos: number; faltam: ItemDaRelacao[] } {
  const faltam = itens.filter(i => ['falta', 'recusado'].includes(situacaoDoItem(envios, i.id, competencia, conferidos.includes(competencia + ':' + i.id))));
  return { total: itens.length, feitos: itens.length - faltam.length, faltam };
}

/** O envio da relação aceita só estes (29/12/2026: "só pdf, xml, zip..."). */
export const EXTENSOES_DA_RELACAO = ['pdf', 'xml', 'zip'];
export const ACEITAR_NA_RELACAO = EXTENSOES_DA_RELACAO.map(e => '.' + e).join(',');
export const foraDaRelacao = (nome: string): string =>
  EXTENSOES_DA_RELACAO.includes((/\.([a-z0-9]+)$/i.exec(nome)?.[1] || '').toLowerCase()) ? '' : nome + ': só aceitamos PDF, XML e ZIP.';

// ---------- muitos arquivos de uma vez ----------
// 29/12/2026: "se o cliente tiver 10k de xmls? o programa tem que suportar isso"; "saidas acontece muito isso e servicos
// emitidos". Até SOLTOS_NA_RELACAO cada arquivo vai solto, com o nome dele; acima disso (ou com um arquivo que passa do limite)
// a tela junta tudo em pacotes .zip que cabem no envio, e a lista mostra o pacote como uma linha só.

export const SOLTOS_NA_RELACAO = 10;
/** quantas linhas de arquivo cada documento mostra ("deixa no maximo 10 itens") */
export const LINHAS_DE_ARQUIVO = 10;

/** '10000 arquivos (03 de 12).zip'; com um pacote só, '10000 arquivos.zip'. */
export const nomeDoPacote = (total: number, parte: number, partes: number): string =>
  total + ' arquivos' + (partes > 1 ? ' (' + String(parte).padStart(String(partes).length, '0') + ' de ' + partes + ')' : '') + '.zip';
const PACOTE = /^(\d+) arquivos(?: \((\d+) de (\d+)\))?\.zip$/;

export interface LinhaDeArquivos {
  /** os envios da linha: um arquivo, ou todos os pacotes do mesmo envio em massa */
  ids: string[];
  /** o que a lista mostra: o nome do arquivo, ou '10.000 arquivos' */
  nome: string;
  /** o nome de arquivo para o ícone */
  arquivo: string;
  quantos: number;
  /** o banco da distribuição de lucro, para o logo (29/12/2026: "icone do banco"); com bancos diferentes, não vem */
  banco?: string;
  /** o escritório já aprovou: não sai mais */
  fixo: boolean;
}

/** Os arquivos de um documento, do mais novo para o mais velho, com os pacotes do mesmo envio numa linha só. */
export function arquivosDoItem(envios: readonly ReciboDeEnvio[], itemId: string, competencia: string): { linhas: LinhaDeArquivos[]; total: number } {
  const linhas: LinhaDeArquivos[] = [];
  const dosPacotes = new Map<string, LinhaDeArquivos>();
  for (const e of enviosDoItem(envios, itemId, competencia)) {
    const curto = nomeSemPrefixoDaRelacao(e.nome);
    const m = PACOTE.exec(curto);
    if (!m) {
      // a distribuição: '24/11/2026 - R$ 15.000,00', com o banco à parte (a tela mostra o logo dele)
      const d = itemId === 'distribuicao' ? /^(.+? - R\$ [\d.]+,\d{2})(?: - (.+))?$/.exec(curto.replace(/\.pdf$/, '')) : null;
      linhas.push({ ids: [e.id], arquivo: curto, quantos: 1, fixo: !!e.aprovado, ...(d?.[2] ? { banco: d[2] } : {}),
        nome: d ? comBarras(d[1]) : itemId === 'distribuicao' ? curto.replace(/\.pdf$/, '') : curto });
      continue;
    }
    const chave = m[1] + '/' + (m[3] || '1');
    const linha = dosPacotes.get(chave);
    if (linha) { linha.ids.push(e.id); linha.fixo = linha.fixo || !!e.aprovado; continue; }
    const nova: LinhaDeArquivos = { ids: [e.id], nome: Number(m[1]).toLocaleString('pt-BR') + ' arquivos', arquivo: curto, quantos: Number(m[1]), fixo: !!e.aprovado };
    dosPacotes.set(chave, nova);
    linhas.push(nova);
  }
  return { linhas, total: linhas.reduce((s, l) => s + l.quantos, 0) };
}

// ---------- a distribuição de lucro ----------

export interface LinhaDaDistribuicao { /** aaaa-mm-dd */ data: string; valor: number; banco: string }

/** O que falta no formulário; '' quando está bom. */
export function erroDaDistribuicao(linhas: readonly LinhaDaDistribuicao[], naoTeve: boolean, competencia: string): string {
  if (naoTeve) return '';
  if (!linhas.length) return 'Informe a distribuição ou marque que não teve.';
  for (const l of linhas) {
    if (!l.data) return 'Informe a data.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.data) || !l.data.startsWith(competencia)) return 'A data precisa ser do mês ' + competencia.slice(5, 7) + '/' + competencia.slice(0, 4) + '.';
    if (!(l.valor > 0)) return 'Informe o valor.';
    if (!l.banco.trim()) return 'Informe o banco.';
  }
  return '';
}

const reais = (v: number) => v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const dia = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);

/** O nome do arquivo da resposta, a data e o valor (o que o escritório lê sem abrir; 29/12/2026: "DD/MM/YYYY - R$ XXX,XX"), e as linhas de dentro dele. */
export function arquivoDaDistribuicao(linhas: readonly LinhaDaDistribuicao[], naoTeve: boolean, competencia: string): { nome: string; linhas: string[] } {
  const total = linhas.reduce((s, l) => s + Math.round(l.valor * 100), 0) / 100;
  const bancos = new Set(linhas.map(l => l.banco.replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 40))), [banco] = bancos;
  const resumo = naoTeve ? 'não teve' : (linhas.length > 1 ? linhas.length + ' lançamentos' : dia(linhas[0].data).replace(/\//g, '-')) + ' - R$ ' + reais(total) + (bancos.size === 1 && banco ? ' - ' + banco : '');
  return {
    nome: prefixoDaRelacao('distribuicao', competencia) + resumo + '.pdf',
    linhas: ['Distribuicao de lucro de ' + mesNoNome(competencia).replace('-', '/'), '', ...(naoTeve ? ['Nao teve distribuicao no mes.'] : linhas.map(l => dia(l.data) + '   R$ ' + reais(l.valor) + '   ' + l.banco.trim()))],
  };
}

/** Um lançamento como a equipe lê: a data (DD/MM/AAAA), o valor já escrito ("1.000,00") e o banco. */
export interface LancamentoLido { data: string; valor: string; banco: string }

/**
 * A resposta da distribuição em dados, para a tela da equipe não ter de abrir o arquivo (30/12/2026: "ta buscando oq no drive?
 * sendo que isso da distribuicao joga no banco?"; "isso nao e um pdf"). `gravados`: os lançamentos que o robô guardou na
 * chegada. Sem eles, o nome do arquivo já diz tudo quando é um lançamento só; de vários diz só o total (`lancamentos` vazio).
 * null: o arquivo não é da distribuição.
 */
export function distribuicaoDoArquivo(nome: string, gravados: readonly LancamentoLido[] = []): { naoTeve: boolean; resumo: string; banco: string; total: string; lancamentos: LancamentoLido[] } | null {
  const m = /^Relação \d{2}-\d{4} distribuicao - (.+?)(?:\.pdf)?$/i.exec(nome);
  if (!m) return null;
  if (m[1] === 'não teve') return { naoTeve: true, resumo: 'Não teve no mês', banco: '', total: '', lancamentos: [] };
  const d = /^(.+?) - R\$ ([\d.]+,\d{2})(?: - (.+))?$/.exec(comBarras(m[1]));
  if (!d) return null;
  const [, data, total, banco = ''] = d;
  const um = /^\d{2}\/\d{2}\/\d{4}$/.test(data);
  return { naoTeve: false, resumo: data + ' - R$ ' + total, banco, total, lancamentos: gravados.length ? [...gravados] : um ? [{ data, valor: total, banco }] : [] };
}

/** Os lançamentos de dentro do arquivo que `pdfDaDistribuicao` fez (o robô lê na chegada e guarda no banco). `bruto`: os bytes em Latin-1. */
export function lancamentosDoPdf(bruto: string): LancamentoLido[] {
  return [...bruto.matchAll(/\((\d{2}\/\d{2}\/\d{4}) {3}R\$ ([\d.]+,\d{2}) {3}((?:\\.|[^\\)])*)\) Tj/g)].map(m => ({ data: m[1], valor: m[2], banco: m[3].replace(/\\(.)/g, '$1') }));
}

/** O PDF de uma página com a resposta da distribuição (sem biblioteca: só texto, em Latin-1 para os acentos). */
export function pdfDaDistribuicao(linhas: readonly string[]): Uint8Array {
  const limpa = (t: string) => t.replace(/[^\x20-\x7e\xa0-\xff]/g, ' ').replace(/[\\()]/g, '\\$&');
  const texto = linhas.map((l, i) => 'BT /F1 14 Tf 60 ' + (780 - i * 22) + ' Td (' + limpa(l) + ') Tj ET').join('\n');
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + texto.length + ' >>\nstream\n' + texto + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes: number[] = [];
  objetos.forEach((o, i) => { posicoes.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xref = pdf.length;
  pdf += 'xref\n0 ' + (objetos.length + 1) + '\n0000000000 65535 f \n' + posicoes.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += 'trailer\n<< /Size ' + (objetos.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return Uint8Array.from(pdf, c => c.charCodeAt(0));
}
