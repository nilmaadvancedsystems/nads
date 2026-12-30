// A leitura do arquivo da planilha de recebimentos (xlsx, xls, csv, ods), no navegador: a primeira aba como linhas cruas
// (a data como número de série, o valor como número) para o lerPlanilhaDeRecebimentos. Nada sai da máquina.
import * as XLSX from 'xlsx';
import { textoDoCsv } from '../ferramentas/planilha';
import { lerPlanilhaDeRecebimentos, type Recebimento } from './recebimentos';

/** O texto do csv, ou null se o arquivo for outra coisa (xlsx, xls, ods, ou a página que alguns sistemas salvam como xls). */
function textoDoArquivo(bytes: Uint8Array): string | null {
  // o "Texto Unicode" do Excel é UTF-16
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  // zip (xlsx, ods) começa com PK; os binários (xls) têm bytes zero, que o texto não tem
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4) || bytes.includes(0)) return null;
  const texto = textoDoCsv(bytes);
  return /^\s*(?:<|\{\\rtf)/.test(texto) ? null : texto;
}

/** O separador, pela primeira linha com as 4 colunas; o ';' antes da ',', que também aparece no valor ("350,00"). */
function separadorDosRecebimentos(texto: string): string {
  for (const linha of texto.replace(/"[^"\r\n]*"/g, '').split(/\r?\n/)) {
    const sep = [';', '\t', ',', '|'].find(s => linha.split(s).length >= 4);
    if (sep) return sep;
  }
  return ',';
}

/** A célula do csv, que chega como texto, no jeito que o lerPlanilhaDeRecebimentos espera de cada coluna. */
function celulaDoCsv(v: unknown, coluna: number): unknown {
  const t = String(v ?? '').trim().replace(/^="(.*)"$/, '$1').trim();
  // o código sem parênteses vale, como o número do xlsx
  if (coluna === 0) return /^-?\d+$/.test(t) ? Number(t) : t;
  // a data com a hora
  if (coluna === 2) return t.replace(/[ T]+\d{1,2}:\d{2}.*$/, '');
  if (coluna === 3) {
    // "1,200" é mil e duzentos; entre parênteses é negativo (estorno), que não vira nota
    if (/^(?:R?\$)?\s*-?[1-9]\d{0,2}(?:,\d{3})+$/.test(t)) return t.replace(/,/g, '');
    return t.replace(/^\((.*)\)$/, '-$1');
  }
  return t;
}

export function lerArquivoDeRecebimentos(buf: ArrayBuffer): { recebimentos: Recebimento[]; avisos: string[] } {
  const bytes = new Uint8Array(buf);
  const texto = textoDoArquivo(bytes);
  // no csv o SheetJS lia como no Excel americano ("05/01/2027" virava 1º de maio e "350,00", 35000): tudo entra como texto
  const wb = texto == null ? XLSX.read(bytes, { type: 'array' }) : XLSX.read(texto, { type: 'string', FS: separadorDosRecebimentos(texto), raw: true });
  const aba = wb.Sheets[wb.SheetNames[0]];
  if (!aba) return { recebimentos: [], avisos: ['O arquivo não tem nenhuma aba.'] };
  const linhas = XLSX.utils.sheet_to_json<unknown[]>(aba, { header: 1, defval: '', raw: true, blankrows: false });
  return lerPlanilhaDeRecebimentos(texto == null ? linhas : linhas.map(l => l.map(celulaDoCsv)));
}
