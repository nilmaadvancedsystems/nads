import { creditor as cr } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { comOsMeses, type Estado } from './sessao';

const titulo = (id: number, nf: string, nossoNumero: string, liquidacao: string, valor: number) => ({ id, sacado: 'CLIENTE', nossoNumero, nf, valor, mora: 0, desconto: 0, outros: 0, liquidacao, cobrado: null });
const vazios = { valor: null, mora: null, desconto: null, outros: null, cobrado: null };
const rel = (...titulos: cr.Titulo[]): cr.RelatorioBanco => ({ grupos: [{ id: 1, titulos, impresso: vazios, registros: null }], totalGeral: vazios, registrosGeral: null, ignorados: 0, avisos: [] });

describe('o mesmo título anexado em dois meses (28/12/2026)', () => {
  it('entra uma vez só; as parcelas com outro Nosso Número ficam', () => {
    const e = { competencia: '2026-01,2026-02', alcancada: 0 } as Estado;
    const a = rel(titulo(1, '101', '1', '20/01/2026', 100), titulo(2, '102', '2', '02/02/2026', 200));
    const b = rel(titulo(1, '102', '2', '02/02/2026', 200), titulo(2, '102', '3', '02/02/2026', 200), titulo(3, '103', '4', '12/02/2026', 50));
    const r = comOsMeses(e, { '2026-01': { relatorio: a, origem: 'a' }, '2026-02': { relatorio: b, origem: 'b' } }).relatorio!;
    const ts = r.grupos.flatMap(g => g.titulos);
    expect(ts.map(t => t.nossoNumero).sort()).toEqual(['1', '2', '3', '4']);
    // na ordem dos meses, mesmo com o segundo relatório maior
    expect(ts[0].nossoNumero).toBe('1');
    expect(new Set(ts.map(t => t.id)).size).toBe(4);
  });
});
