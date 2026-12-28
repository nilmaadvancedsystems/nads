// Leitura dos arquivos: extrato de cada bandeira e planilha de vendas (notas fiscais).
// Origem: conciliadorZINHO.html parseCardStatementFile (~L870), parseSalesFile (~L923),
// validExt (~L1159), BRAND_EXTS (~L1220) e as extensões do wireStep2 (~L1386).
import * as XLSX from 'xlsx';
import { chaveDaData, lerDataFlexivel, lerNumeroFlexivel, limparHistorico, notaDoHistorico } from '../regras/formatos';
import { contarMeses } from '../regras/meses';
import type { Mes, MesContagem, Transacao, Venda } from '../tipos';

export const EXTENSOES_EXTRATO: readonly string[] = ['.csv', '.xls', '.xlsx', '.xlsm'];
export const EXTENSOES_VENDAS: readonly string[] = ['.xls', '.xlsx'];

/** O nome termina com uma das extensões (sem diferenciar maiúsculas). */
export function extensaoValida(nome: string, exts: readonly string[]): boolean {
  const n = nome.toLowerCase();
  return exts.some(e => n.endsWith(e));
}

// só a primeira aba, só os valores: sem o texto formatado, o HTML e as fórmulas, que ninguém usa aqui, a planilha grande abre
// em um quarto do tempo (10/12/2026, #T59NLK)
const SO_OS_VALORES = { dense: true, sheets: 0, cellText: false, cellHTML: false, cellFormula: false } as const;

/** Primeira aba como linhas com os valores crus (Date, número, texto ou null). null = não deu para ler. */
function linhasCruas(buf: ArrayBuffer): unknown[][] | null {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true, raw: true, ...SO_OS_VALORES }); }
  catch { return null; }
  const aba = wb && wb.SheetNames && wb.SheetNames[0];
  if (!aba) return null;
  try { return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba], { header: 1, raw: true, defval: null, blankrows: false }); }
  catch { return null; }
}

const arred = (n: number) => Math.round(n * 100) / 100;

/**
 * O relatório de vendas da Rede como ele sai do portal (16/12/2026, o Vitor: "faz ele ler esse tipo de arquivo"): as colunas
 * pelo nome na primeira linha, a data da venda, o valor atualizado e o total das taxas descontadas. Só entra a venda que valeu
 * (aprovada ou Pix pago); negada, expirada e desfeita ficam de fora. Os nomes são comparados pelo começo, sem os acentos do fim,
 * porque o CSV sem BOM os traz trocados. null = o arquivo não é esse relatório.
 */
function colunasDaRede(cabecalho: unknown[]): { data: number; bruto: number; taxa: number; status: number } | null {
  const nomes = cabecalho.map(v => String(v ?? '').replace(/^\uFEFF|^ï»¿/, '').trim().toLowerCase());
  const col = (inicio: string) => nomes.findIndex(n => n.startsWith(inicio));
  const c = { data: col('data da venda'), bruto: col('valor da venda atualizado'), taxa: col('valor total das taxas descontadas'), status: col('status da venda') };
  return Object.values(c).every(i => i >= 0) ? c : null;
}

const VENDA_QUE_VALE = /^(aprovada|pago|paga)$/i;

/** As linhas do extrato já como [data, bruto, taxa]: as do relatório da Rede, ou as três primeiras colunas. */
function dataBrutoTaxa(rows: unknown[][]): unknown[][] {
  const rede = colunasDaRede(rows[0] || []);
  if (!rede) return rows;
  return rows.slice(1)
    .filter(r => VENDA_QUE_VALE.test(String(r?.[rede.status] ?? '').trim()) && (lerNumeroFlexivel(r[rede.bruto]) ?? 0) !== 0)
    // o Pix sem tarifa vem com a taxa em branco
    .map(r => [r[rede.data], r[rede.bruto], lerNumeroFlexivel(r[rede.taxa]) ?? 0]);
}

/**
 * Extrato da bandeira: coluna A = Data, B = Valor Bruto, C = Valor da Taxa (sem cabeçalho fixo:
 * linha que não tem data e os dois números é ignorada), ou o relatório de vendas da Rede. Devolve os lançamentos por data e o mês
 * com mais lançamentos (empate: o que aparece primeiro). null = arquivo ilegível ou sem lançamento.
 */
export function lerExtrato(buf: ArrayBuffer): { transacoes: Transacao[]; mes: Mes } | null {
  const rows = linhasCruas(buf);
  if (!rows) return null;
  const tx: Transacao[] = [];
  for (const r of dataBrutoTaxa(rows)) {
    const row = r || [];
    const d = lerDataFlexivel(row[0]);
    const bruto = lerNumeroFlexivel(row[1]);
    // a venda com a taxa em branco entra com taxa zero: sumia do extrato sem aviso (28/12/2026)
    const taxa = String(row[2] ?? '').trim() === '' ? 0 : lerNumeroFlexivel(row[2]);
    if (d && bruto != null && taxa != null) tx.push({ data: d, chaveData: chaveDaData(d), bruto: arred(bruto), taxa: arred(taxa) });
  }
  return montarExtrato(tx);
}

/** Os lançamentos lidos, por data, com o mês que tem mais deles. null = nenhum. */
export function montarExtrato(tx: Transacao[]): { transacoes: Transacao[]; mes: Mes } | null {
  if (!tx.length) return null;
  tx.sort((a, b) => a.data.getTime() - b.data.getTime());
  const conta: Record<string, number> = {};
  for (const t of tx) {
    const k = (t.data.getMonth() + 1) + '/' + t.data.getFullYear();
    conta[k] = (conta[k] || 0) + 1;
  }
  let melhor = '', qtdMelhor = 0;
  for (const k of Object.keys(conta)) if (conta[k] > qtdMelhor) { qtdMelhor = conta[k]; melhor = k; }
  const p = melhor.split('/');
  return { transacoes: tx, mes: { mes: parseInt(p[0], 10), ano: parseInt(p[1], 10) } };
}

/**
 * Planilha de vendas: C = Data, E = Contrapartida, G = Valor Bruto, H = código do Histórico,
 * I = Histórico ('...NF-CPF/CNPJ-NOME'). Linha sem data ou sem valor é ignorada (o cabeçalho cai aí).
 * null = arquivo ilegível ou sem nenhuma venda.
 */
export function lerVendas(buf: ArrayBuffer): { vendas: Venda[]; meses: MesContagem[] } | null {
  const rows = linhasCruas(buf);
  if (!rows) return null;
  const vendas: Venda[] = [];
  for (const r of rows) {
    const row = r || [];
    const d = lerDataFlexivel(row[2]);
    const bruto = lerNumeroFlexivel(row[6]);
    if (d && bruto != null) {
      const historico = limparHistorico(row[8]);
      vendas.push({
        data: d, chaveData: chaveDaData(d), bruto: arred(bruto),
        historico, nf: notaDoHistorico(historico),
        contrapartida: String(row[4] == null ? '' : row[4]).trim(),
        codigoHistorico: String(row[7] == null ? '' : row[7]).trim(),
      });
    }
  }
  if (!vendas.length) return null;
  return { vendas, meses: contarMeses(vendas) };
}
