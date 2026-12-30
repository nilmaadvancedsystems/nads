import type { defis } from '@nads/core';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { desenharResumoDoAno } from './resumoDoAnoPdf';

// dados INVENTADOS (o repositório é público)
const doze = (v: number) => Array<number>(12).fill(v);
const base: defis.NumerosDoCliente = {
  ano: 2026, empresa: 'EMPRESA FICTICIA LTDA', cnpj: '11.222.333/0001-81', receitas: 120000, despesas: 60000, despesasPorMes: doze(5000),
  grupos: [{ nome: 'Pessoal', total: 40000 }, { nome: 'Impostos', total: 20000 }],
  atividades: [{ nome: 'Comércio e indústria', faturamento: 120000, percentual: 0.08, irpj: 0, lucro: 9600 }],
  lucro: 9600, lucroPorMes: doze(800), socios: [{ nome: 'Ana Exemplo', parte: 1, total: 9600, meses: doze(800) }],
};
const paginas = async (r: defis.NumerosDoCliente) => (await PDFDocument.load(await desenharResumoDoAno(r))).getPageCount();

describe('o PDF do cliente, na DEFIS (30/12/2026)', () => {
  it('sai em duas páginas', async () => { expect(await paginas(base)).toBe(2); });

  it('aguenta o ano vazio, seis sócios de nome comprido, valor negativo e letra que a fonte não tem', async () => {
    expect(await paginas({ ...base, cnpj: '', receitas: 0, despesas: 0, despesasPorMes: doze(0), grupos: [], atividades: [], socios: [] })).toBe(2);
    const socio = { nome: 'Maria Aparecida Exemplo da Silva ✨', parte: 1 / 6, total: -12345678.9, meses: doze(-1028806.58) };
    expect(await paginas({ ...base, empresa: 'EMPRESA → ' + 'DE NOME COMPRIDO '.repeat(12), despesasPorMes: [-10, ...doze(1).slice(1)], socios: Array(6).fill(socio) })).toBe(2);
  });
});
