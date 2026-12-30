// Os recebimentos em csv: a data e o valor em português, sem o SheetJS adivinhar como no Excel americano (dados inventados).
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { lerArquivoDeRecebimentos } from './planilha';

const ler = (texto: string) => lerArquivoDeRecebimentos(new TextEncoder().encode(texto).buffer as ArrayBuffer);

const ESPERADO = [
  { codigo: 462, nome: 'JOÃO FICTÍCIO', data: '2027-01-05', valor: 350 },
  { codigo: 77, nome: 'CLIENTE INVENTADO', data: '2027-01-12', valor: 1200 },
  { codigo: 8, nome: 'OUTRO INVENTADO', data: '2027-01-20', valor: 1518.5 },
];
const COM_PONTO_E_VIRGULA = '(00462);JOÃO FICTÍCIO;05/01/2027;350,00\r\n77;CLIENTE INVENTADO;12/01/2027;1.200,00\r\n(00008);OUTRO INVENTADO;20/01/2027;R$ 1.518,50\r\n';
const COM_VIRGULA = '(00462),JOÃO FICTÍCIO,05/01/2027,"350,00"\n77,CLIENTE INVENTADO,12/01/2027,"1.200,00"\n(00008),OUTRO INVENTADO,20/01/2027,"1.518,50"\n';

describe('os recebimentos em csv', () => {
  it.each([
    ['com ;', COM_PONTO_E_VIRGULA],
    ['com ,', COM_VIRGULA],
    ['com ; e BOM', '\uFEFF' + COM_PONTO_E_VIRGULA],
    ['com , e BOM', '\uFEFF' + COM_VIRGULA],
    ['com tabulação', COM_PONTO_E_VIRGULA.replace(/;/g, '\t')],
  ])('%s: a data e o valor saem como no arquivo', (_, texto) => {
    expect(ler(texto)).toEqual({ recebimentos: ESPERADO, avisos: [] });
  });

  it('em windows-1252 e em UTF-16', () => {
    const ansi = Uint8Array.from(COM_PONTO_E_VIRGULA, c => c.charCodeAt(0));
    expect(lerArquivoDeRecebimentos(ansi.buffer as ArrayBuffer).recebimentos).toEqual(ESPERADO);
    const utf16 = Uint16Array.from('\uFEFF' + COM_PONTO_E_VIRGULA, c => c.charCodeAt(0));
    expect(lerArquivoDeRecebimentos(utf16.buffer as ArrayBuffer).recebimentos).toEqual(ESPERADO);
  });

  it('o relatório do banco no jeito americano continua igual', () => {
    const r = ler('(00462),CLIENTE A,10/20/26,"1,200"\n(00007),CLIENTE B,03/04/26,"1,200.50"\n="00009",CLIENTE C,20/10/2026 10:30,670.00\n');
    expect(r.avisos).toEqual([]);
    expect(r.recebimentos.map(x => [x.codigo, x.data, x.valor])).toEqual([[462, '2026-10-20', 1200], [7, '2026-03-04', 1200.5], [9, '2026-10-20', 670]]);
  });

  it('o valor negativo, com sinal ou entre parênteses, não vira nota', () => {
    const r = ler('(00462);CLIENTE A;05/01/2027;(350,00)\n(00462);CLIENTE A;05/01/2027;-350,00\n');
    expect(r.recebimentos).toEqual([]);
    expect(r.avisos).toEqual(['Linha 1: ignorada, sem valor.', 'Linha 2: ignorada, sem valor.']);
  });

  it.each(['xlsx', 'biff8', 'ods', 'html'] as const)('o %s continua pelo caminho de antes', bookType => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[462, 'CLIENTE A', 46315, 670]]), 'A');
    const buf = XLSX.write(wb, { type: 'array', bookType }) as ArrayBuffer;
    expect(lerArquivoDeRecebimentos(buf)).toEqual({ recebimentos: [{ codigo: 462, nome: 'CLIENTE A', data: '2026-10-20', valor: 670 }], avisos: [] });
  });
});
