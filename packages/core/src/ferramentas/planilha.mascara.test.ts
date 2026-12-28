// CPF e CNPJ em formato personalizado do Excel (28/12/2026): o texto fixo da máscara não troca de pontuação no csv.
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { converterPlanilha } from './planilha';

function paraCsv(celulas: [number, string][]): string[] {
  const aba = XLSX.utils.aoa_to_sheet(celulas.map(([v]) => [v]));
  celulas.forEach(([, z], i) => { aba['A' + (i + 1)].z = z; });
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, aba, 'A');
  const bytes = new Uint8Array(XLSX.write(livro, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer);
  return new TextDecoder().decode(converterPlanilha(bytes, 'a.xlsx', 'csv').bytes).replace('\uFEFF', '').trim().split(/\r?\n/);
}

describe('a máscara de CPF e CNPJ no csv', () => {
  it('sai como o Excel mostra, com aspas ou barra invertida', () => {
    expect(paraCsv([
      [12345678909, '000"."000"."000"-"00'],
      [12345678000195, '00"."000"."000"/"0000"-"00'],
      [1234567890, '000\\.000\\.000\\-00'],
      [1234567000189, '00\\.000\\.000\\/0000\\-00'],
    ])).toEqual(['123.456.789-09', '12.345.678/0001-95', '012.345.678-90', '01.234.567/0001-89']);
  });

  it('o número com separador de verdade continua em português', () => {
    expect(paraCsv([[1234.5, '#,##0.00'], [1234.5, '"R$ "#,##0.00']])).toEqual(['1.234,50', 'R$ 1.234,50']);
  });
});
