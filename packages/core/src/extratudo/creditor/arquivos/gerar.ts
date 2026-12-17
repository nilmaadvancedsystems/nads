// O arquivo de importação do Alterdata, no padrão do escritório (Vitor, 14/10/2026: "padronize todas as aplicações que
// exportam para importar no Alterdata" no layout do Conciliadorzinho e do Cheque especial): Excel 97-2003 (.xls, BIFF8),
// sem cabeçalho, as 4 primeiras linhas vazias e 10 colunas:
//
//   (vazia) · Débito · Crédito · Data · Valor · Cód. histórico · Complemento (o texto) · (vazia) · (vazia) · Nota
//
// A data vai como data de verdade, mostrada DD/MM/AAAA; o valor com 2 casas; contas, código do histórico e nota numéricos.
// É o arquivo do Creditor, dos lançamentos sugeridos dos bancos, dos Honorários, do INSS, do pró-labore e do Cartões.
import * as XLSX from 'xlsx';
import type { Lancamento } from '../tipos';

/** O que o arquivo precisa de cada lançamento (o automatico não vai mais: o padrão não tem essa coluna). */
export type LinhaDeImportacao = Pick<Lancamento, 'automatico' | 'data' | 'debito' | 'credito' | 'codHistorico' | 'historico' | 'valor' | 'documento'>;

/** As linhas vazias antes dos lançamentos (o padrão do Alterdata do escritório; sem cabeçalho). */
export const LINHAS_EM_BRANCO = 4;

function serialExcel(dataBr: string): number | string {
  const m = dataBr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return dataBr;
  return Date.UTC(+m[3], +m[2] - 1, +m[1]) / 86400000 + 25569;
}

// Acima de 15 dígitos vai como texto: o número do Excel perde precisão (documento de 20 dígitos virava ...567000), como
// no do SCI (17/12/2026).
const numeroOuTexto = (s: string): number | string => (/^\d{1,15}$/.test(s) ? Number(s) : s);

export function livroDeImportacao(lancamentos: readonly LinhaDeImportacao[]): XLSX.WorkBook {
  const aoa: (string | number)[][] = [];
  for (let b = 0; b < LINHAS_EM_BRANCO; b++) aoa.push(['', '', '', '', '', '', '', '', '', '']);
  for (const l of lancamentos) {
    aoa.push(['', numeroOuTexto(l.debito), numeroOuTexto(l.credito), serialExcel(l.data), l.valor, numeroOuTexto(l.codHistorico), l.historico, '', '', numeroOuTexto(l.documento)]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = LINHAS_EM_BRANCO; r < aoa.length; r++) {
    const d = ws[XLSX.utils.encode_cell({ r, c: 3 })];
    if (d && typeof d.v === 'number') d.z = 'dd/mm/yyyy';
    const v = ws[XLSX.utils.encode_cell({ r, c: 4 })];
    if (v) v.z = '#,##0.00';
  }
  ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 60 }, { wch: 6 }, { wch: 6 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Importacao');
  return wb;
}

/** Bytes do .xls (Excel 97-2003). */
export function planilhaDeImportacao(lancamentos: readonly LinhaDeImportacao[]): Uint8Array {
  return new Uint8Array(XLSX.write(livroDeImportacao(lancamentos), { bookType: 'biff8', type: 'array' }) as ArrayBuffer);
}

export const TIPO_XLS = 'application/vnd.ms-excel';

export function nomeDoArquivo(codigoEmpresa: string | null): string {
  return 'creditor_importacao' + (codigoEmpresa ? '_' + codigoEmpresa : '') + '.xls';
}
