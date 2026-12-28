import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { lerExtrato } from './leitura';

function xlsx(aoa: unknown[][]): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Plan1');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
}
const texto = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const lidas = (buf: ArrayBuffer) => lerExtrato(buf)?.transacoes.map(t => [t.chaveData, t.bruto, t.taxa]);

describe('extrato com a taxa em branco', () => {
  it('a venda entra com taxa zero; cabeçalho e linha de total continuam de fora', () => {
    expect(lidas(xlsx([
      ['Data', 'Valor Bruto', 'Valor da Taxa'],
      ['01/07/2026', 100, 2.5],
      ['02/07/2026', 50, null],
      ['03/07/2026', 10, '   '],
      ['Total', 160, null],
      [null, 160, 2.5],
    ]))).toEqual([['01/07/2026', 100, 2.5], ['02/07/2026', 50, 0], ['03/07/2026', 10, 0]]);
  });
  it('no CSV, o campo vazio no fim da linha também', () => {
    expect(lidas(texto('Data;Valor;Taxa\n01/07/2026;100,00;\n'))).toEqual([['01/07/2026', 100, 0]]);
  });
  it('taxa com texto que não é número continua fora, e linha sem valor também', () => {
    expect(lidas(xlsx([['01/07/2026', 100, 'isento'], ['02/07/2026', null, null], ['03/07/2026', 30, 1]]))).toEqual([['03/07/2026', 30, 1]]);
  });
});
