// O relatório de uma página do extrato do PGDAS-D, para o cliente (15/12/2026). Esta parte monta OS DADOS que o PDF
// mostra, a partir do extrato já lido (extratoPgdas.ts); o desenho fica em apps/web (partes/relatorioPgdasPdf.ts).
// Puro: sem PDF, sem banco, sem data do relógio. Os valores que valem são os do extrato; o que não vem dele (a regra
// do IBS/CBS do ano e o texto da base legal) entra pelo parâmetro `regra`, e enquanto o Fiscal não a validar o relatório
// sai marcado como RASCUNHO (nunca vai ao cliente como definitivo).
import { documentoComPontuacao, ehCnpj, limparDocumento } from '../../formatos/documento';
import { anexoDaAtividade, type AtividadeDoExtrato, type ExtratoPgdas } from './extratoPgdas';
import type { Anexo } from './simples';

/**
 * A regra do IBS/CBS que o relatório mostra. Não é inferida: quem valida é o Fiscal (a Reforma Tributária muda por ano).
 * A coluna "Destaque de IBS/CBS na NF" saiu em 28/12/2026 (pedido do dono). `baseLegal` são as linhas do rodapé sobre a Reforma.
 */
export interface RegraIbsCbs {
  ano: number;
  validada: boolean;
  baseLegal: string[];
}

/**
 * A regra de 2026. Validada pelo dono em 18/12/2026 ("libera o extrato do PGDAS envio para clientes para enviar mesmo fora de
 * teste"; escolheu "validar como está"): o art. 348 vai ao cliente como está aqui.
 */
export const REGRA_IBS_CBS_2026: RegraIbsCbs = {
  ano: 2026,
  validada: true,
  baseLegal: [
    'Emenda Constitucional nº 132/2023 (Reforma Tributária).',
    'Lei Complementar nº 214/2025, art. 348: transição e dispensa de recolhimento e destaque de IBS e CBS para optantes pelo Simples Nacional em 2026.',
  ],
};

/** Os limites das 6 faixas do Simples Nacional (iguais nos cinco anexos): até 180 mil, 360 mil, 720 mil, 1,8 mi, 3,6 mi, 4,8 mi. */
export const LIMITES_DAS_FAIXAS = [180000, 360000, 720000, 1800000, 3600000, 4800000] as const;

export interface LinhaDeAliquota {
  /** "Serviços (Anexo III) · ISS retido" */
  atividade: string;
  receita: number;
  /** % do DAS sobre a receita da atividade (o total de tributos do extrato ÷ a receita) */
  aliquotaEfetiva: number;
}

/** Os tributos que o relatório mostra numa parte só deles (18/12/2026: "separe o ISS e ICMS e PIS e COFINS"). */
export const TRIBUTOS_SEPARADOS = ['ISS', 'ICMS', 'PIS', 'COFINS'] as const;
export interface TributoSeparado {
  tributo: (typeof TRIBUTOS_SEPARADOS)[number];
  /** o valor dele no DAS do mês (a soma das atividades), em reais */
  valor: number;
  /** valor ÷ a receita do mês (de todas as atividades), em % */
  percentualDaReceita: number;
}

export interface RelatorioPgdas {
  /** true = a regra do IBS/CBS ainda não foi validada (ou é de um ano anterior ao do PA): o PDF leva a faixa de RASCUNHO */
  rascunho: boolean;
  empresa: { nome: string; cnpj: string; municipio: string; uf: string; regime: string };
  /** 'mm/aaaa' */
  periodo: string;
  atividades: string[];
  faturamento: {
    rbt12: number;
    /** o RBT12 ÷ os meses (12; menos no começo da atividade) */
    media: number;
    mesesNaMedia: number;
    /** 1 a 6 */
    faixa: number;
    faixaTexto: string;
    limite: number;
    /** 0 a 100 */
    percentualDoLimite: number;
    sublimite: number;
  };
  /** o mês do PA e os 11 antes dele (mercado interno + externo), do mais antigo ao mais recente (18/12/2026) */
  meses: { rotulo: string; valor: number }[];
  /** a soma de `meses` (não é o RBT12: este entra o mês do PA e sai o 12º mês anterior) */
  totalDosMeses: number;
  aliquotas: LinhaDeAliquota[];
  /** ISS, ICMS, PIS e COFINS do mês, cada um à parte (antes eram a "parcela equivalente" ao IBS e à CBS na tabela) */
  tributosSeparados: TributoSeparado[];
  /**
   * A CBS e o IBS com a alíquota (18/12/2026, o Fiscal: "onde aparece o IBS e CBS com as alíquotas?"): a parte do DAS do mês
   * que equivale a cada um, como no "Simulador Simples - IBS e CBS" do escritório — CBS = PIS + COFINS, IBS = ICMS + ISS —, em
   * reais e em % da receita do mês (a alíquota a informar na nota). A planilha aplica ainda o fator da transição de cada ano
   * (2027 a 2033); até 2026 vale o equivalente inteiro.
   */
  ibsCbs: { cbs: { valor: number; aliquota: number }; ibs: { valor: number; aliquota: number } };
  das: { valor: number; vencimento: string; numero: string } | null;
  rodape: string[];
}

const rotuloDoMes = (competencia: string) => competencia.slice(5) + '/' + competencia.slice(0, 4);
const reais = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const centavos = (v: number) => Math.round(v * 100) / 100;
const pct = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 1000000) / 10000 : 0);

/** 11.222.333/0001-81 a partir de 14 dígitos; o que não tiver 14 dígitos vai como veio */
export function cnpjFormatado(digitos: string): string {
  const d = limparDocumento(digitos);
  return ehCnpj(d) ? documentoComPontuacao(d) : digitos;
}

/** 1 a 6, pelo RBT12 (acima de 4,8 milhões fica na 6ª) */
export function faixaDoRbt12(rbt12: number): number {
  const i = LIMITES_DAS_FAIXAS.findIndex(l => rbt12 <= l);
  return i < 0 ? 6 : i + 1;
}

function textoDaFaixa(faixa: number): string {
  const de = faixa === 1 ? 0 : LIMITES_DAS_FAIXAS[faixa - 2];
  const ate = LIMITES_DAS_FAIXAS[faixa - 1];
  return faixa === 1 ? faixa + 'ª faixa: até ' + reais(ate) : faixa + 'ª faixa: de ' + reais(de + 0.01) + ' a ' + reais(ate);
}

const NOME_DO_ANEXO: Record<Anexo, string> = { I: 'Revenda de mercadorias', II: 'Venda de produtos industrializados', III: 'Serviços', IV: 'Serviços', V: 'Serviços' };

/** "Serviços (Anexo III) · ISS retido": o nome curto da atividade, com o anexo e o que muda o DAS */
export function rotuloDaAtividade(a: AtividadeDoExtrato, e: Pick<ExtratoPgdas, 'fatorR' | 'anexoDoFatorR'>): string {
  const anexo = anexoDaAtividade(a.descricao, e.fatorR, e.anexoDoFatorR);
  const base = anexo ? NOME_DO_ANEXO[anexo] + ' (Anexo ' + anexo + ')' : a.descricao.length > 70 ? a.descricao.slice(0, 67) + '…' : a.descricao;
  const marcas = [a.comRetencaoDeIss ? 'ISS retido' : '', a.comStOuMonofasico ? 'ST ou monofásico' : '', a.exportacao ? 'exportação' : ''].filter(Boolean);
  return marcas.length ? base + ' · ' + marcas.join(', ') : base;
}

/**
 * Os dados do relatório. Não confere o extrato: quem chama roda conferirExtrato antes e trava o envio se houver erro.
 * A lista de meses é o mês do PA (a receita do período, RPA) e os 11 anteriores (pedido do dono em 18/12/2026); se o
 * extrato listar menos (começo de atividade), vai o que tem. A média e a faixa continuam pelo RBT12 (os 12 antes do PA).
 */
export function relatorioDoExtrato(e: ExtratoPgdas, regra: RegraIbsCbs): RelatorioPgdas {
  const anteriores = e.meses.filter(m => m.competencia < e.periodo).slice(-12);
  const meses = [
    ...anteriores.slice(-11).map(m => ({ rotulo: rotuloDoMes(m.competencia), valor: centavos(m.interno + m.externo) })),
    { rotulo: rotuloDoMes(e.periodo), valor: centavos(e.receitaDoPeriodo.interno + e.receitaDoPeriodo.externo) },
  ];
  const base = e.rbt12Proporcional?.total ?? e.rbt12.total;
  const mesesNaMedia = Math.max(1, Math.min(12, anteriores.length));
  const faixa = faixaDoRbt12(base);
  const estab = e.estabelecimentos[0];
  const rotulos = e.atividades.map(a => rotuloDaAtividade(a, e));
  return {
    // o PA de um ano depois do da regra (30/12/2026): a Reforma muda por ano, e a regra de 2026 não vale para 2027
    rascunho: !regra.validada || Number(e.periodo.slice(0, 4)) > regra.ano,
    empresa: { nome: e.nome, cnpj: estab ? cnpjFormatado(estab.cnpj) : e.cnpjBasico, municipio: estab?.municipio ?? '', uf: estab?.uf ?? '', regime: 'Simples Nacional' },
    periodo: rotuloDoMes(e.periodo),
    atividades: [...new Set(rotulos)],
    faturamento: {
      rbt12: e.rbt12.total,
      media: centavos(e.rbt12.total / mesesNaMedia),
      mesesNaMedia,
      faixa,
      faixaTexto: textoDaFaixa(faixa),
      limite: e.limite || 4800000,
      percentualDoLimite: Math.min(100, pct(e.rbt12.total, e.limite || 4800000)),
      sublimite: estab?.sublimite ?? 3600000,
    },
    meses,
    totalDosMeses: centavos(meses.reduce((t, m) => t + m.valor, 0)),
    aliquotas: e.atividades.map((a, i) => ({
      atividade: rotulos[i],
      receita: a.receita,
      aliquotaEfetiva: pct(a.tributos.total, a.receita),
    })),
    ibsCbs: (() => {
      const receita = e.atividades.reduce((t, a) => t + a.receita, 0);
      const soma = (ts: readonly ('PIS' | 'COFINS' | 'ICMS' | 'ISS')[]) => centavos(e.atividades.reduce((t, a) => t + ts.reduce((s, x) => s + a.tributos[x], 0), 0));
      const cbs = soma(['PIS', 'COFINS']);
      const ibs = soma(['ICMS', 'ISS']);
      return { cbs: { valor: cbs, aliquota: pct(cbs, receita) }, ibs: { valor: ibs, aliquota: pct(ibs, receita) } };
    })(),
    tributosSeparados: TRIBUTOS_SEPARADOS.map(tributo => {
      const valor = centavos(e.atividades.reduce((t, a) => t + a.tributos[tributo], 0));
      return { tributo, valor, percentualDaReceita: pct(valor, e.atividades.reduce((t, a) => t + a.receita, 0)) };
    }),
    das: e.das ? { valor: e.das.total, vencimento: e.das.vencimento, numero: e.das.numero } : null,
    rodape: [
      'Fontes: Extrato do PGDAS-D, apuração nº ' + e.apuracao + (e.das ? '; DAS nº ' + e.das.numero : '') + '.',
      'Lei Complementar nº 123/2006, art. 18 e Anexos do Simples Nacional aplicáveis às atividades acima.',
      ...regra.baseLegal,
    ],
  };
}
