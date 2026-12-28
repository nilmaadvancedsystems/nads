// A conferência do INSS a recolher (Vitor, 05/10/2026: "quando o INSS não bate direito"): o razão da conta (XLS da
// conciliação do Alterdata) contra as guias pagas (o PDF dos comprovantes de arrecadação da Receita). Mês a mês:
// - a provisão de cada grupo (segurados, contribuinte individual, patronal + GILRAT, terceiros) × os códigos da guia;
// - o que está na guia e o sistema não provisiona (Adicional GILRAT 1141, aquisição de produção rural 1656/1646-03/
//   1213-06, outros códigos) vira "verba não provisionada", com o nome;
// - cada guia paga no período precisa da baixa no razão (o pagamento com o mesmo valor);
// - o saldo que devia sobrar (as guias pagas depois do período) × o saldo do razão: o que não se explica vem de antes.
// O resultado vem com o lançamento sugerido de cada diferença. Tudo no navegador; nada é gravado.
import { brl } from '../../formatos';
import { guiasDoMes } from './guiasDoMes';
import { naOrdemDasDatas, type LancamentoDoRazao, type RazaoDaConta } from './razao';
import { preencherHistorico, type ModelosDoHistorico } from './historicosDoContabil';

// ─── As guias (o PDF dos comprovantes de arrecadação) ──────────────────────────────────────────────────────────────

export interface ItemDaGuia {
  codigo: string;
  /** a variação do código ("01", "04", "21" = 13º, "03"/"06" = produção rural) */
  variacao: string;
  descricao: string;
  principal: number;
  total: number;
}

export interface GuiaDoInss {
  /** o período de apuração, 'aaaa-mm' */
  competencia: string;
  numero: string;
  /** AAAA-MM-DD */
  vencimento: string;
  /** AAAA-MM-DD da arrecadação ('' = o comprovante não trouxe) */
  pagaEm: string;
  /** o banco em que foi paga, como o comprovante traz ("756 - BANCO COOPERATIVO SICOOB S/A"; '' = não trouxe) */
  banco: string;
  itens: ItemDaGuia[];
  principal: number;
  total: number;
  /** o total do documento (o DARF inteiro, com o IRRF e a retenção que vêm junto; Vitor, 15/10/2026: "coloque o total da guia") */
  documento?: number;
}

/** Um pedaço de texto do PDF (o leitor de PDF do Extrator devolve assim). */
export interface PedacoDoPdf { texto: string; x: number; y: number }

const centavos = (n: number) => Math.round(n * 100) / 100;
const valorBr = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
const iso = (d: string) => d.slice(6, 10) + '-' + d.slice(3, 5) + '-' + d.slice(0, 2);

/** Os pedaços de cada página → as linhas de texto (de cima para baixo, da esquerda para a direita). */
export function linhasDasPaginas(paginas: readonly (readonly PedacoDoPdf[])[]): string[][] {
  return paginas.map(itens => {
    const porY = new Map<number, PedacoDoPdf[]>();
    for (const i of itens) {
      const y = Math.round(i.y);
      porY.set(y, [...(porY.get(y) || []), i]);
    }
    return [...porY.keys()].sort((a, b) => b - a)
      .map(y => porY.get(y)!.sort((a, b) => a.x - b.x).map(i => i.texto).join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  });
}

const RE_CABECALHO = /^(\d{2}\/\d{2}\/\d{4}) (\d{2}\/\d{2}\/\d{4}) (\d{10,})$/;
const RE_ITEM = /^(\d{4}) (.+?) ([\d.]+,\d{2}) (?:-|[\d.]+,\d{2}) (?:-|[\d.]+,\d{2}) ([\d.]+,\d{2})$/;
const RE_VARIACAO = /^(\d{2}) - (.+)$/;

/**
 * As linhas do PDF → as guias do INSS (só os DARFs com código previdenciário; PIS, COFINS, IRPJ… ficam de fora). Uma
 * guia que passa de uma página (o mesmo número de documento) vira uma só.
 */
export function guiasDasLinhas(paginas: readonly (readonly string[])[]): GuiaDoInss[] {
  const porNumero = new Map<string, GuiaDoInss>();
  for (const linhas of paginas) {
    let guia: GuiaDoInss | null = null;
    let ultimo: ItemDaGuia | null = null;
    let esperandoData = false;
    for (const l of linhas) {
      const cab = l.match(RE_CABECALHO);
      if (cab) {
        guia = porNumero.get(cab[3]) || { competencia: iso(cab[1]).slice(0, 7), vencimento: iso(cab[2]), numero: cab[3], pagaEm: '', banco: '', itens: [], principal: 0, total: 0 };
        porNumero.set(cab[3], guia);
        continue;
      }
      if (!guia) continue;
      const it = l.match(RE_ITEM);
      if (it) {
        ultimo = { codigo: it[1], variacao: '', descricao: it[2], principal: valorBr(it[3]), total: valorBr(it[4]) };
        guia.itens.push(ultimo);
        continue;
      }
      const v = l.match(RE_VARIACAO);
      if (v && ultimo && !ultimo.variacao) { ultimo.variacao = v[1]; ultimo.descricao = v[2]; continue; }
      if (/Data de Arrecada/i.test(l)) { esperandoData = true; continue; }
      const data = l.match(/(\d{2}\/\d{2}\/\d{4})$/);
      if (esperandoData && data) {
        guia.pagaEm = iso(data[1]);
        // o banco vem na mesma linha, antes da data (Vitor, 15/10/2026: "em qual banco foi paga aquela guia")
        guia.banco = guia.banco || l.slice(0, l.length - data[1].length).trim();
        esperandoData = false;
      }
    }
  }
  return [...porNumero.values()]
    .filter(g => g.itens.some(i => grupoDoItem(i) !== 'outros'))
    // o DARF da DCTFWeb junta o IRRF (0561) e a retenção de PIS/COFINS/CSLL (5952) com o INSS: só o previdenciário entra
    // (Vitor, 15/10/2026: na 58, os R$ 12,37 do 5952 todo mês não deixavam a baixa casar com o pagamento do razão)
    .map(g => ({ ...g, documento: centavos(g.itens.reduce((s, i) => s + i.total, 0)), itens: g.itens.filter(ehPrevidenciario) }))
    .map(g => ({ ...g, principal: centavos(g.itens.reduce((s, i) => s + i.principal, 0)), total: centavos(g.itens.reduce((s, i) => s + i.total, 0)) }))
    .sort((a, b) => a.competencia.localeCompare(b.competencia) || a.vencimento.localeCompare(b.vencimento));
}

// ─── Os grupos: o que o sistema provisiona e o que não ─────────────────────────────────────────────────────────────

export type GrupoDoInss = 'segurados' | 'individuais' | 'patronal' | 'terceiros' | 'adicional-gilrat' | 'producao-rural' | 'outros';

export const NOME_DO_GRUPO: Record<GrupoDoInss, string> = {
  segurados: 'Segurados (descontado dos empregados)',
  individuais: 'Contribuinte individual (pró-labore)',
  patronal: 'Patronal + GILRAT',
  terceiros: 'Terceiros (Sal. Educação, Incra, Senai, Sesi, Sebrae…)',
  'adicional-gilrat': 'Adicional GILRAT (aposentadoria especial)',
  'producao-rural': 'Aquisição de produção rural de PF',
  outros: 'Outros códigos',
};

/** Os grupos que o razão do Alterdata provisiona (cada um com o seu histórico). */
const PROVISIONADOS: readonly GrupoDoInss[] = ['segurados', 'individuais', 'patronal', 'terceiros'];
const TERCEIROS = new Set(['1170', '1176', '1181', '1184', '1191', '1196', '1200']);

export function grupoDoItem(i: Pick<ItemDaGuia, 'codigo' | 'variacao'>): GrupoDoInss {
  if (i.codigo === '1082') return 'segurados';
  if (i.codigo === '1099') return 'individuais';
  if (i.codigo === '1138') return 'patronal';
  if (i.codigo === '1646') return i.variacao === '03' ? 'producao-rural' : 'patronal';
  if (i.codigo === '1141') return 'adicional-gilrat';
  if (i.codigo === '1656') return 'producao-rural';
  if (i.codigo === '1213') return i.variacao === '06' ? 'producao-rural' : 'terceiros';
  if (TERCEIROS.has(i.codigo)) return 'terceiros';
  return 'outros';
}

/** O código da guia é do INSS? Os conhecidos, ou outro com "previdenciária"/"CP" na descrição; IRRF, PIS, COFINS e CSLL não. */
export function ehPrevidenciario(i: Pick<ItemDaGuia, 'codigo' | 'variacao' | 'descricao'>): boolean {
  return grupoDoItem(i) !== 'outros' || /previd|^cp /i.test(i.descricao);
}

/** O histórico do Alterdata → o grupo da provisão ("Pelo valor de INSS empresa a recolher <02/2026>" → patronal). */
export function grupoDoHistorico(h: string): GrupoDoInss | null {
  const s = h.toLowerCase();
  if (/terceiros/.test(s)) return 'terceiros';
  if (/empresa|patronal/.test(s)) return 'patronal';
  if (/pr[óo]\s*-?\s*labore|retirada|contribuinte individual|aut[ôo]nomo/.test(s)) return 'individuais';
  if (/descontad|segurad/.test(s)) return 'segurados';
  return null;
}

/** "<02/2026>" no histórico → '2026-02'; sem isso, o mês do lançamento. */
export function competenciaDoLancamento(l: Pick<LancamentoDoRazao, 'historico' | 'data'>): string {
  const m = l.historico.match(/<(\d{2})\/(\d{4})>/);
  return m ? m[2] + '-' + m[1] : l.data.slice(0, 7);
}

/**
 * A dedução da provisão no próprio mês, não o pagamento (01/12/2026, a 581: "Pelo valor de salário família a deduzir no valor do
 * INSS a recolher"): o salário-família (e o salário-maternidade) abatem o INSS da guia; contavam como pagamento e a provisão do
 * mês ficava bruta (a diferença de −67,54 em todo mês, com a guia batendo com o líquido).
 */
function ehDeducao(l: Pick<LancamentoDoRazao, 'valor' | 'historico'>): boolean {
  return l.valor < 0 && /sal[aá]rio[- ]?(fam[ií]lia|maternidade)|\ba deduzir\b/i.test(l.historico);
}

/** Débito com cara de pagamento da guia ("Pagamento de INSS ref 02/2026 conforme DARF."). */
function ehPagamento(l: LancamentoDoRazao): boolean {
  return l.valor < 0 && !ehDeducao(l) && (/pag|darf|recolhiment|guia|quita/i.test(l.historico) || !grupoDoHistorico(l.historico));
}

// ─── A conferência ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface GrupoConferido { grupo: GrupoDoInss; nome: string; razao: number; guia: number; diferenca: number }

export interface SugestaoDoInss {
  /** 'aaaa-mm' de onde ela vem */
  mes: string;
  /** a data do lançamento ('aaaa-mm-dd'): a provisão no último dia do mês; a baixa no dia em que a guia foi paga */
  data: string;
  tipo: 'provisao' | 'baixa';
  debito: string;
  credito: string;
  valor: number;
  historico: string;
  /** por quê, em uma linha */
  motivo: string;
}

export interface MesDoInss {
  mes: string;
  /** o razão não alcança o mês (começa depois): o mês não é conferido */
  foraDoRazao: boolean;
  /** a guia do mês; com mais de um DARF de códigos diferentes, a soma deles (28/12/2026) */
  guia: GuiaDoInss | null;
  /** todos os DARFs do mês (cada um com a sua baixa); vazio sem guia */
  partes: GuiaDoInss[];
  /** guia repetida ou que não dá para somar ('' = nada a avisar) */
  avisoDasGuias: string;
  provisao: number;
  /** a guia (principal) − a provisão do razão */
  diferenca: number;
  grupos: GrupoConferido[];
  /** os códigos da guia que o sistema não provisionou (Adicional GILRAT, produção rural, outros) */
  naoProvisionadas: { grupo: GrupoDoInss; nome: string; itens: ItemDaGuia[]; valor: number }[];
  /** diferenças de centavos entre os grupos (até R$ 0,05 cada) */
  arredondamento: number;
  /**
   * provisão no razão sem o comprovante (a guia paga) do mês (01/12/2026, Vitor, na 581: "o 08 que está em aberto"; "quando não tem
   * o comprovante, pode colocar em aberto direto"): o último mês do período também
   */
  emAberto: boolean;
  /** o razão tem o pagamento com o "ref" deste mês (sem o comprovante): não fica no saldo esperado */
  pagoPeloRef: boolean;
}

export interface BaixaDoInss {
  guia: GuiaDoInss;
  lancamento: LancamentoDoRazao | null;
  /** a baixa foi achada pelo "ref MM/AAAA" ou pela data, com outro valor (o lançamento com várias contrapartidas) */
  outroValor?: boolean;
}

/** O mês de referência no histórico do pagamento ("Pagamento de INSS ref 01/2026 conforme DARF." → '2026-01'). */
export function referenciaDoPagamento(historico: string): string | null {
  const m = historico.match(/\bref(?:erente)?\.?\s*(?:a\s+)?(\d{2})\/(\d{4})\b/i);
  return m ? m[2] + '-' + m[1] : null;
}

/** até quantos dias da arrecadação o pagamento sem o mesmo valor e sem o "ref" ainda é a baixa da guia */
const DIAS_DA_BAIXA = 5;
/** o pagamento do mesmo valor da guia (sem o "ref") vale até um pouco mais longe: o banco pode compensar dias depois */
const DIAS_DO_MESMO_VALOR = 15;

export interface ConferenciaDoInss {
  meses: MesDoInss[];
  /** as guias pagas dentro do período e a baixa delas no razão (null = falta) */
  baixas: BaixaDoInss[];
  /** pagamentos no razão sem guia com o mesmo valor */
  pagamentosSemGuia: LancamentoDoRazao[];
  sugestoes: SugestaoDoInss[];
  /** o saldo do razão no fim do período (credor positivo, como o Alterdata dá no passivo) */
  saldoDoRazao: number;
  /** o que devia sobrar: as guias do período pagas depois dele (ou sem pagamento) */
  saldoEsperado: number;
  /** o saldo do razão com todas as sugestões lançadas */
  saldoAjustado: number;
  /** esperado − ajustado: o que vem de antes do período (0 = fecha) */
  antesDoPeriodo: number;
}

const TOLERANCIA = 0.05;

function maisComum(xs: string[]): string {
  const c = new Map<string, number>();
  for (const x of xs.filter(Boolean)) c.set(x, (c.get(x) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

const conta = (l: LancamentoDoRazao) => (l.contrapartida + (l.nomeContrapartida ? ' ' + l.nomeContrapartida : '')).trim();
/** o último dia do mês ('aaaa-mm' → 'aaaa-mm-dd') */
const fimDoMes = (mes: string) => mes + '-' + String(new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).getDate()).padStart(2, '0');
const rotuloMes = (mes: string) => mes.slice(5, 7) + '/' + mes.slice(0, 4);

/**
 * O razão do INSS a recolher × as guias, nos meses do período. naoPagas: as competências que a pessoa marcou como não pagas
 * (Vitor, 10/11/2026): a guia não pede baixa e o valor continua a recolher no fechamento.
 */
/**
 * soExatas (Vitor, 19/11/2026: "Esses lancamentos sugeridos, so se forem verbas exatas que vc identificou, se nao for, nem sugira
 * nada"): só o que é verba identificada — a guia paga sem a baixa, o código da guia que o razão não provisionou e o grupo que está
 * na guia e não tem nada no razão. A diferença entre o razão e a guia num grupo provisionado e o arredondamento não viram sugestão.
 */
export function conferirInss(razaoDoArquivo: RazaoDaConta, guias: readonly GuiaDoInss[], meses: readonly string[], modelos?: ModelosDoHistorico, naoPagas: readonly string[] = [], opcoes: { soExatas?: boolean } = {}): ConferenciaDoInss {
  const razao = naOrdemDasDatas(razaoDoArquivo);
  const ls = razao.lancamentos;
  const pagamentos = ls.filter(ehPagamento);
  const provisoes = ls.filter(l => !ehPagamento(l));
  const inicioDoRazao = razao.inicio.slice(0, 7);
  // as contrapartidas que o razão já usa: a despesa de cada grupo e o banco do pagamento
  const contraDoGrupo = (g: GrupoDoInss) => maisComum(provisoes.filter(l => grupoDoHistorico(l.historico) === g).map(conta));
  const despesaPatronal = contraDoGrupo('patronal') || 'INSS - encargos da empresa (despesa)';
  const banco = maisComum(pagamentos.map(conta)) || 'Banco';
  const sugestoes: SugestaoDoInss[] = [];

  const mesesConferidos: MesDoInss[] = meses.map(mes => {
    // mais de um DARF no mês (28/12/2026): os de códigos diferentes somam
    const partes = guias.filter(g => g.competencia === mes);
    const { somam, emDuvida, aviso: avisoDasGuias } = guiasDoMes(mes, partes,
      g => g.itens.map(i => i.codigo + '-' + i.variacao),
      g => g.principal + '|' + g.itens.map(i => i.codigo + '-' + i.variacao + ':' + i.principal).sort().join(';'));
    const soma = (v: (g: GuiaDoInss) => number) => centavos(somam.reduce((s, g) => s + v(g), 0));
    const guia: GuiaDoInss | null = somam.length < 2 ? somam[0] || null : {
      ...somam[0], numero: somam.map(g => g.numero).join(', '),
      pagaEm: somam.every(g => g.pagaEm) ? somam.map(g => g.pagaEm).sort().pop()! : '', banco: somam.find(g => g.banco)?.banco || '',
      itens: somam.flatMap(g => g.itens), principal: soma(g => g.principal), total: soma(g => g.total),
      // sem o total do documento em alguma (lida antes de 15/10/2026), fica sem o total
      documento: somam.every(g => g.documento != null) ? soma(g => g.documento!) : undefined,
    };
    const doMes = provisoes.filter(l => competenciaDoLancamento(l) === mes);
    const foraDoRazao = mes < inicioDoRazao;
    const provisao = centavos(doMes.reduce((s, l) => s + l.valor, 0));
    const grupos: GrupoConferido[] = PROVISIONADOS.map(g => {
      const r = centavos(doMes.filter(l => grupoDoHistorico(l.historico) === g).reduce((s, l) => s + l.valor, 0));
      const gu = centavos((guia?.itens || []).filter(i => grupoDoItem(i) === g).reduce((s, i) => s + i.principal, 0));
      return { grupo: g, nome: NOME_DO_GRUPO[g], razao: r, guia: gu, diferenca: centavos(gu - r) };
    }).filter(g => g.razao || g.guia);
    const naoProvisionadas = (['adicional-gilrat', 'producao-rural', 'outros'] as GrupoDoInss[]).map(g => {
      const itens = (guia?.itens || []).filter(i => grupoDoItem(i) === g);
      return { grupo: g, nome: NOME_DO_GRUPO[g], itens, valor: centavos(itens.reduce((s, i) => s + i.principal, 0)) };
    }).filter(v => v.itens.length);
    const arredondamento = centavos(grupos.filter(g => Math.abs(g.diferenca) <= TOLERANCIA).reduce((s, g) => s + g.diferenca, 0));
    const diferenca = guia ? centavos(guia.principal - provisao) : 0;

    if (guia && !foraDoRazao && !emDuvida) {
      const ref = rotuloMes(mes);
      for (const g of grupos.filter(x => Math.abs(x.diferenca) > TOLERANCIA && (!opcoes.soExatas || (!x.razao && x.guia > 0)))) {
        const despesa = contraDoGrupo(g.grupo) || despesaPatronal;
        const sobra = g.diferenca < 0;
        sugestoes.push({
          mes, data: fimDoMes(mes), tipo: 'provisao', debito: sobra ? 'INSS a recolher' : despesa, credito: sobra ? despesa : 'INSS a recolher', valor: Math.abs(g.diferenca),
          historico: preencherHistorico(sobra ? 'inss.provisao_a_maior' : 'inss.provisao_a_recolher', { grupo: g.nome, ref }, modelos),
          motivo: g.nome + ': razão ' + brl(g.razao) + ' × guia ' + brl(g.guia),
        });
      }
      for (const v of naoProvisionadas) {
        const rural = v.grupo === 'producao-rural';
        sugestoes.push({
          mes, data: fimDoMes(mes), tipo: 'provisao', debito: rural ? 'Fornecedor (produtor rural PF)' : despesaPatronal, credito: 'INSS a recolher', valor: v.valor,
          historico: rural ? preencherHistorico('inss.producao_rural', { ref }, modelos) : preencherHistorico('inss.provisao_a_recolher', { grupo: v.nome, ref }, modelos),
          motivo: v.nome + ' na guia (' + v.itens.map(i => i.codigo + (i.variacao ? '-' + i.variacao : '') + ' ' + brl(i.principal)).join(', ') + ') e não no razão',
        });
      }
      // o arredondamento só vira lançamento quando sobra algum centavo no mês
      if (Math.abs(arredondamento) >= 0.01 && !opcoes.soExatas) {
        sugestoes.push({
          mes, data: fimDoMes(mes), tipo: 'provisao', debito: arredondamento > 0 ? despesaPatronal : 'INSS a recolher', credito: arredondamento > 0 ? 'INSS a recolher' : despesaPatronal,
          valor: Math.abs(arredondamento), historico: preencherHistorico('inss.ajuste_centavos', { ref }, modelos), motivo: 'Arredondamento entre os grupos (centavos)',
        });
      }
    }
    const pagoPeloRef = pagamentos.some(l => referenciaDoPagamento(l.historico) === mes);
    const emAberto = !guia && !foraDoRazao && provisao > TOLERANCIA;
    return { mes, foraDoRazao, guia, partes, avisoDasGuias, provisao, diferenca, grupos, naoProvisionadas, arredondamento, emAberto, pagoPeloRef };
  });

  // as baixas: cada guia paga dentro do período (e dentro do que o razão alcança) tem que ter o pagamento no razão (o
  // mais perto da data, sem repetir; até 2 centavos de diferença, o arredondamento da guia). Sem o mesmo valor, vale o
  // pagamento com o "ref MM/AAAA" da guia, ou o mais perto da arrecadação (até 5 dias): o lançamento com várias
  // contrapartidas baixa o saldo da conta e a diferença da guia vai junto (Vitor, 26/10/2026: na 289, "tá tudo zerando")
  const primeiro = meses[0] + '-01';
  const desde = primeiro > razao.inicio ? primeiro : razao.inicio;
  const ultimo = meses[meses.length - 1] + '-31';
  const usados = new Set<LancamentoDoRazao>();
  const pagas = guias.filter(g => g.pagaEm && g.pagaEm >= desde && g.pagaEm <= ultimo && !naoPagas.includes(g.competencia));
  const dias = (l: LancamentoDoRazao, guia: GuiaDoInss) => Math.abs(Date.parse(l.data) - Date.parse(guia.pagaEm)) / 86400000;
  const doMesmoValor = (l: LancamentoDoRazao, guia: GuiaDoInss) => Math.abs(centavos(-l.valor - guia.total)) <= 0.02 || Math.abs(centavos(-l.valor - guia.principal)) <= 0.02;
  const achados = new Map<GuiaDoInss, LancamentoDoRazao>();
  // a ordem (01/12/2026, a 581: as guias de 05, 06 e 07 tinham o mesmo valor, e a de 06 pegava o "ref 07/2026" de 20/08, um mês
  // depois, deixando a de 07 em "Falta"): 1º o pagamento com o "ref" da guia; 2º o mesmo valor perto da data; 3º o mais perto da
  // data. O pagamento com o "ref" de uma competência nunca baixa a guia de outra
  const daRef = (x: LancamentoDoRazao) => referenciaDoPagamento(x.historico);
  const livresPara = (guia: GuiaDoInss) => pagamentos.filter(x => !usados.has(x) && (!daRef(x) || daRef(x) === guia.competencia));
  for (const guia of pagas) {
    const l = pagamentos.find(x => !usados.has(x) && daRef(x) === guia.competencia);
    if (l) { usados.add(l); achados.set(guia, l); }
  }
  for (const guia of pagas) {
    if (achados.has(guia)) continue;
    const l = livresPara(guia).filter(x => doMesmoValor(x, guia) && dias(x, guia) <= DIAS_DO_MESMO_VALOR).sort((a, b) => dias(a, guia) - dias(b, guia))[0];
    if (l) { usados.add(l); achados.set(guia, l); }
  }
  for (const guia of pagas) {
    if (achados.has(guia)) continue;
    const l = livresPara(guia).filter(x => dias(x, guia) <= DIAS_DA_BAIXA).sort((a, b) => dias(a, guia) - dias(b, guia))[0];
    if (l) { usados.add(l); achados.set(guia, l); }
  }
  // o principal de cada baixa sugerida (duas guias da mesma competência: cada uma abate o dela)
  const principalDaBaixa = new Map<SugestaoDoInss, number>();
  const baixas: BaixaDoInss[] = pagas.map(guia => {
    const lancamento = achados.get(guia) || null;
    if (lancamento) return { guia, lancamento, ...(doMesmoValor(lancamento, guia) ? {} : { outroValor: true }) };
    sugestoes.push({
      mes: guia.competencia, data: guia.pagaEm, tipo: 'baixa', debito: 'INSS a recolher', credito: banco, valor: guia.total,
      historico: preencherHistorico('inss.pagamento', { ref: rotuloMes(guia.competencia) }, modelos),
      motivo: 'Guia de ' + rotuloMes(guia.competencia) + ' paga em ' + guia.pagaEm.split('-').reverse().join('/') + ' sem a baixa no razão'
        + (guia.total > guia.principal ? ' (multa e juros de ' + brl(centavos(guia.total - guia.principal)) + ' vão para a despesa)' : ''),
    });
    principalDaBaixa.set(sugestoes[sugestoes.length - 1], guia.principal);
    return { guia, lancamento };
  });
  const pagamentosSemGuia = pagamentos.filter(l => !usados.has(l) && l.data >= primeiro && l.data <= ultimo);

  // o que fica a recolher no fim: as guias pagas depois do período (ou não pagas) e os meses em aberto (sem o comprovante), pela
  // provisão do razão; o em aberto que o razão já baixou pelo "ref" não fica
  const semGuiaNoSaldo = mesesConferidos.filter(m => m.emAberto && !m.pagoPeloRef);
  const saldoEsperado = centavos(guias.filter(g => g.competencia <= meses[meses.length - 1] && (!g.pagaEm || g.pagaEm > ultimo || naoPagas.includes(g.competencia))).reduce((s, g) => s + g.principal, 0)
    + semGuiaNoSaldo.reduce((s, m) => s + m.provisao, 0));
  // cada sugestão de provisão aumenta (ou diminui) o saldo credor; cada baixa diminui pelo principal da guia
  const ajuste = sugestoes.reduce((s, x) => {
    if (x.tipo === 'baixa') return s - (principalDaBaixa.get(x) ?? x.valor);
    return s + (x.credito === 'INSS a recolher' ? x.valor : -x.valor);
  }, 0);
  // o saldo do razão no fim do período (o razão pode ir além dele)
  const ateOFim = ls.filter(l => l.data <= ultimo);
  const saldoDoRazao = centavos(ateOFim.length ? ateOFim[ateOFim.length - 1].saldo : razao.saldoInicial);
  const saldoAjustado = centavos(saldoDoRazao + ajuste);
  return {
    meses: mesesConferidos, baixas, pagamentosSemGuia, sugestoes,
    saldoDoRazao, saldoEsperado, saldoAjustado, antesDoPeriodo: centavos(saldoEsperado - saldoAjustado),
  };
}

// ─── a competência trocada no histórico (09/12/2026, Vitor, na 287: "corrigindo da check no nads") ───────────────────

/** Um lançamento com a competência do histórico ("<09/2026>") de um mês, que a guia do mês seguinte pagou. */
export interface CompetenciaTrocada {
  lancamento: LancamentoDoRazao;
  /** a competência no histórico hoje e a certa ('aaaa-mm'): a do mês da data, a da guia que o pagou */
  de: string;
  para: string;
  /** o histórico com a competência certa (o resto do texto igual) */
  historicoNovo: string;
  /** o que vem depois da competência (o nome do funcionário), para achar o lançamento na consulta */
  nome: string;
}

const COMPETENCIA_NO_HISTORICO = /<(\d{2})\/(\d{4})>/;

/**
 * As férias de 09/2026 lançadas em 02/10 com "<09/2026>" que a guia de 10 pagou (a 287): a grade dá −14,56 em 09 e +14,56 em 10,
 * mas o saldo está certo. É a competência do histórico que está errada: os lançamentos de um mês que tem a competência de um mês
 * anterior, quando levá-los para o mês da data zera a diferença dos dois meses (e só assim). Os pagamentos não entram.
 */
export function competenciasTrocadasNoHistorico(razao: RazaoDaConta, guias: readonly GuiaDoInss[], meses: readonly string[], naoPagas: readonly string[] = []): CompetenciaTrocada[] {
  const c = conferirInss(razao, guias, meses, undefined, naoPagas, { soExatas: true });
  const diferenca = new Map(c.meses.filter(m => m.guia && !m.foraDoRazao && !m.avisoDasGuias).map(m => [m.mes, m.diferenca]));
  const grupos = new Map<string, CompetenciaTrocada[]>();
  for (const l of razao.lancamentos) {
    const m = COMPETENCIA_NO_HISTORICO.exec(l.historico);
    if (!m || ehPagamento(l)) continue;
    const de = m[2] + '-' + m[1], para = l.data.slice(0, 7);
    if (para <= de || !diferenca.has(de) || !diferenca.has(para)) continue;
    const item: CompetenciaTrocada = {
      lancamento: l, de, para, historicoNovo: l.historico.replace(COMPETENCIA_NO_HISTORICO, '<' + rotuloMes(para) + '>'),
      nome: l.historico.slice(m.index + m[0].length).trim(),
    };
    grupos.set(de + '|' + para, [...(grupos.get(de + '|' + para) || []), item]);
  }
  return [...grupos.values()].filter(g => {
    const soma = centavos(g.reduce((s, x) => s + x.lancamento.valor, 0));
    return Math.abs(centavos(diferenca.get(g[0].de)! + soma)) < 0.01 && Math.abs(centavos(diferenca.get(g[0].para)! - soma)) < 0.01;
  }).flat();
}

// ─── a exportação para o Alterdata (Vitor, 07/10/2026) ───────────────────────────────────────────────────────────────

/** A conta do INSS a recolher nas sugestões (o lado que não é a contrapartida). */
export const INSS_A_RECOLHER = 'INSS a recolher';

/** De que lado da sugestão fica a contrapartida (o outro é o INSS a recolher) e o que a conferência sugeriu para ela. */
export function contrapartidaDaSugestao(s: SugestaoDoInss): { lado: 'debito' | 'credito'; sugerida: string } {
  return s.debito === INSS_A_RECOLHER ? { lado: 'credito', sugerida: s.credito } : { lado: 'debito', sugerida: s.debito };
}

/** O código no começo da conta sugerida ("81002 INSS-Encargos da Empresa" → "81002"); sem código, ''. */
export function codigoDaConta(texto: string): string {
  return /^([0-9]{3,})(?![0-9])/.exec(texto.trim())?.[1] || '';
}

/** A chave de uma sugestão (para guardar a contrapartida escolhida, sem depender da ordem). */
export const chaveDaSugestao = (s: SugestaoDoInss) => s.mes + '|' + s.tipo + '|' + s.historico + '|' + s.valor;

/** Uma linha do arquivo de importação do Alterdata (o padrão de 10 colunas): a data DD/MM/AAAA e as contas em código. */
export interface LinhaDoAlterdata { data: string; debito: string; credito: string; historico: string; valor: number }

/** As sugestões → as linhas do Alterdata, com a conta do INSS a recolher e a contrapartida escolhida de cada uma. */
export function linhasDoAlterdata(sugestoes: readonly SugestaoDoInss[], contaInss: string, contrapartidas: Readonly<Record<string, string>>): LinhaDoAlterdata[] {
  return sugestoes.map(s => {
    const c = contrapartidaDaSugestao(s);
    const contra = contrapartidas[chaveDaSugestao(s)] || codigoDaConta(c.sugerida);
    const data = s.data.split('-').reverse().join('/');
    return { data, debito: c.lado === 'debito' ? contra : contaInss, credito: c.lado === 'credito' ? contra : contaInss, historico: s.historico, valor: s.valor };
  });
}
