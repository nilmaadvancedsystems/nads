// A célula de hora no csv: sai a hora, não uma data de 1900 (dados inventados).
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { converterPlanilha } from './planilha';

function paraCsv(celulas: [number, string][], tipo: 'xlsx' | 'biff8' | 'ods' = 'xlsx'): string[] {
  const aba = XLSX.utils.aoa_to_sheet(celulas.map(([v]) => [v]));
  celulas.forEach(([, z], i) => { aba['A' + (i + 1)].z = z; });
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, aba, 'A');
  const bytes = new Uint8Array(XLSX.write(livro, { bookType: tipo, type: 'array' }) as ArrayBuffer);
  const nome = tipo === 'biff8' ? 'a.xls' : 'a.' + tipo;
  return new TextDecoder().decode(converterPlanilha(bytes, nome, 'csv').bytes).replace('\uFEFF', '').trim().split(/\r?\n/);
}

const OITO_E_MEIA = 8.5 / 24;

describe('a hora no csv', () => {
  it.each(['xlsx', 'biff8', 'ods'] as const)('a entrada e o total de horas saem como no Excel (%s)', tipo => {
    expect(paraCsv([[OITO_E_MEIA, 'h:mm'], [176.5 / 24, '[h]:mm']], tipo)).toEqual(['8:30', '176:30']);
  });

  it('os outros formatos só de hora', () => {
    expect(paraCsv([
      [OITO_E_MEIA, 'hh:mm:ss'], [20.5 / 24, 'h:mm AM/PM'], [OITO_E_MEIA, 'h:mm;@'], [OITO_E_MEIA, '[$-416]hh:mm'],
      [1.5 / 24, '[mm]:ss'], [OITO_E_MEIA, 'h"h de dia"'],
    ])).toEqual(['08:30:00', '8:30 PM', '8:30', '08:30', '90:00', '8h de dia']);
  });

  it('a data continua em dd/mm/aaaa, com a hora quando tem', () => {
    expect(paraCsv([[46315, 'mmm/yy'], [46315, 'dd/mm'], [46315, 'mmm'], [46315, '[$-416]d "de" mmmm'], [46315.5, 'm/d/yy h:mm']]))
      .toEqual(['20/10/2026', '20/10/2026', '20/10/2026', '20/10/2026', '20/10/2026 12:00']);
  });

  it('a hora negativa não some', () => {
    expect(paraCsv([[-0.5, 'h:mm']])[0]).not.toBe('');
  });
});
