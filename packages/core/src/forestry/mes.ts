// O mês das compras Forestry pronto para a tela: cada nota do Alterdata com a conta (a escolhida ou a sugerida), o porquê de
// conferir e a situação; e as compras da planilha que não estão no Fiscal do mês.
import { cruzar, idDaNota, mesmaEmpresa, numerosDaNota, somaDe, type ComoAchou } from './cruzar';
import { categoriasDaNota, criarMemoria, type Memoria, type Sugestao } from './destino';
import type { BaseDoAlterdata, DecisaoDaNota, LinhaDoAegro, NotaDoAlterdata } from './tipos';

/** As empresas em que a Integração Online do Fiscal lança a nota sozinha: importar a planilha lançaria em dobro. */
const INTEGRACAO_ONLINE: readonly number[] = [411, 417, 441, 446, 468, 506, 577];
export const entraPelaIntegracao = (n: Pick<NotaDoAlterdata, 'e' | 't'>) => INTEGRACAO_ONLINE.includes(n.e) || (n.e === 572 && n.t === 'NF');
/** Daqui para cima, a nota é sempre conferida uma a uma. */
export const VALOR_A_CONFERIR = 10000;

/** lancada = já está no Contábil; saiu = já foi numa planilha de importação; conferida = o Fernando deu o ok; segura = dá para
 *  conferir em lote; revisar = tem motivo para olhar */
export type SituacaoDaCompra = 'lancada' | 'saiu' | 'conferida' | 'segura' | 'revisar';

export interface CompraForestry {
  id: string;
  nota: NotaDoAlterdata;
  documento: string;
  fornecedor: string;
  debito: string;
  credito: string;
  /** a conta foi trocada à mão */ alterada: boolean;
  sugestao: Sugestao;
  como: ComoAchou;
  linhas: LinhaDoAegro[];
  categorias: { nome: string; valor: number }[];
  motivos: string[];
  integracao: boolean;
  situacao: SituacaoDaCompra;
  decisao: DecisaoDaNota;
}

const reais = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface MesForestry { compras: CompraForestry[]; soNaPlanilha: { linha: LinhaDoAegro; situacao: string }[]; memoria: Memoria }

export function montarMes(x: {
  notas: readonly NotaDoAlterdata[]; anteriores: readonly NotaDoAlterdata[]; base: BaseDoAlterdata;
  planilha: readonly LinhaDoAegro[]; decisoes: Readonly<Record<string, DecisaoDaNota>>;
}): MesForestry {
  const memoria = criarMemoria(x.base, x.anteriores, x.planilha);
  const cruzadas = cruzar(x.notas, x.planilha);
  const razao = new Map(x.base.nomes);
  const usadas = new Set<string>();
  const compras = x.notas.map((n): CompraForestry => {
    const id = idDaNota(n);
    const { como, linhas } = cruzadas.get(id) || { como: 'fora' as const, linhas: [] };
    for (const l of linhas) usadas.add(l.id);
    const categorias = categoriasDaNota(linhas);
    const sugestao = memoria.sugerir(n, categorias[0]?.nome || '');
    const forn = memoria.contaDoFornecedor(n.e, n.f);
    const decisao = x.decisoes[id] || {};
    const debito = decisao.d ?? (n.d || sugestao.conta);
    const credito = decisao.c ?? (n.c || forn.conta);
    const alterada = decisao.d !== undefined && decisao.d !== sugestao.conta;
    const motivos: string[] = [];
    if (!debito) motivos.push('Sem conta de débito');
    else if (decisao.d !== undefined) { if (!decisao.ok) motivos.push('Conta escolhida, falta conferir'); }
    else if (sugestao.certeza === 'conferir') motivos.push('Conta em dúvida');
    if (!credito) motivos.push('Fornecedor sem conta no Alterdata');
    else if (forn.duvida && decisao.c === undefined) motivos.push('Fornecedor com mais de uma conta');
    if (linhas.length) {
      if (!linhas.some(l => mesmaEmpresa(n, l))) motivos.push('Na planilha, a empresa é ' + [...new Set(linhas.map(l => l.empresa || 'sem empresa'))].join(', '));
      const somas = [somaDe(linhas, 'conta'), somaDe(linhas, 'extrato')];
      if (!somas.some(s => Math.abs(s - n.v) < 0.05)) { const s = somas[0] || somas[1]; motivos.push('Na planilha, o valor é ' + reais(s) + (n.t === 'SERV' && s < n.v ? ' (pode ser retenção)' : '')); }
      if (categorias.length > 1 && categorias[0].valor < 0.9 * categorias.reduce((s, c) => s + c.valor, 0)) motivos.push('Mais de uma categoria na planilha');
      if (linhas.some(l => l.categorias.some(c => c.nome.startsWith('4.4'))) && sugestao.certeza !== 'alta') motivos.push('Imobilizado ou obra');
      if (linhas.some(l => l.categorias.some(c => c.nome.startsWith('4.2.11')))) motivos.push('Despesa pessoal de sócio');
    }
    if (n.v >= VALOR_A_CONFERIR) motivos.push('Valor alto');
    if (/(?:^|\+)[12](?:922|949|915|916|554)(?:\+|$)/.test(n.cf)) motivos.push('O CFOP ' + n.cf + ' não é compra comum');
    const situacao: SituacaoDaCompra = n.d ? 'lancada' : decisao.saiu ? 'saiu' : decisao.ok && debito && credito ? 'conferida' : motivos.length ? 'revisar' : 'segura';
    const numeros = numerosDaNota(n.n);
    return {
      id, nota: n, documento: numeros.find(d => linhas.some(l => l.nota === d)) || numeros[0], fornecedor: linhas[0]?.fornecedor || razao.get(n.f) || (n.f === 'PF' ? 'Pessoa física' : n.f),
      debito, credito, alterada, sugestao, como, linhas, categorias, motivos, integracao: entraPelaIntegracao(n), situacao, decisao,
    };
  });
  // as linhas do mês que não são de nenhuma nota dele: de outro mês já escriturado, sem número ou fora do Fiscal
  const outras = cruzar(x.anteriores, x.planilha.filter(l => !usadas.has(l.id)));
  const mesDaLinha = new Map<string, string>();
  for (const n of x.anteriores) { const c = outras.get(idDaNota(n)); if (c?.como === 'numero') for (const l of c.linhas) mesDaLinha.set(l.id, n.en.slice(5, 7) + '/' + n.en.slice(0, 4)); }
  const soNaPlanilha = x.planilha.filter(l => l.base === 'conta' && !usadas.has(l.id)).map(linha => ({
    linha,
    situacao: linha.empresa.startsWith('Zelo') ? 'A Zelo não está no Alterdata' : mesDaLinha.has(linha.id) ? 'Escriturada em ' + mesDaLinha.get(linha.id) : linha.nota ? 'Não está no Fiscal' : 'Sem número de nota',
  }));
  return { compras, soNaPlanilha, memoria };
}

/** As notas que vão na planilha de importação da empresa: conferidas, fora da integração do Fiscal e ainda não enviadas. */
export const paraImportar = (cs: readonly CompraForestry[], empresa: number) => cs.filter(c => c.nota.e === empresa && c.situacao === 'conferida' && !c.integracao);

/** Os lançamentos no padrão de 10 colunas do Alterdata (planilhaDeImportacao). */
export const lancamentosDe = (cs: readonly CompraForestry[]) => cs.map(c => ({
  automatico: '', data: c.nota.en.split('-').reverse().join('/'), debito: c.debito, credito: c.credito, codHistorico: '', valor: c.nota.v, documento: c.documento,
  historico: (c.nota.t === 'NF' ? 'Compra NF ' : 'Serviço NFS ') + c.documento + ' ' + c.fornecedor.slice(0, 60),
}));
