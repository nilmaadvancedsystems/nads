import { describe, expect, it } from 'vitest';
import { linhasDaAntecipacao, multaPorNota, origemPelaChave, painelDoSieg, receitasDoMes, resumoDasEmitidas, segregacaoDasSaidas, type NotaDoSieg, type NotasSieg } from '.';

const eu = { doc: '11222333000181', nome: 'EU' }, outro = { doc: '44555666000172', nome: 'OUTRO' };
const nota = (chave: string, valor: number, extra: Partial<NotaDoSieg> = {}): NotaDoSieg => ({
  tipo: 'NF-e', chave, numero: chave, serie: '1', data: '03/12/2026', emitente: eu, destinatario: outro, valor,
  itens: [{ ncm: '1', cfop: '6102', cst: '000', cest: '', valor }], ...extra });
const deFora = { emitente: outro, destinatario: eu };
const x: NotasSieg = {
  codigo: '1', competencia: '2026-12', em: '', pasta: '', arquivos: 0, novos: 0,
  emitidas: [nota('A', 1000), nota('B', 500), nota('M1', 10.1, { multaJuros: 'debito', origem: ['A'] }), nota('M2', 5.2, { multaJuros: 'debito', origem: ['A'] }),
    nota('M3', 99, { multaJuros: 'debito', origem: ['B'], cancelada: true }), nota('M4', 7, { multaJuros: 'debito', origem: ['A', 'B'] }), nota('M5', 8, { multaJuros: 'credito', origem: ['C'] })],
  recebidas: [nota('C', 200, deFora), nota('M6', 9, { ...deFora, multaJuros: 'debito', origem: ['C'] })],
};

describe('as notas de multa e juros', () => {
  it('saem das saídas e das entradas para a aba delas', () => {
    const { abas, total } = painelDoSieg(x);
    expect([abas.saidas.quantidade, abas.saidas.valor, abas.entradas.quantidade, abas.entradas.valor]).toEqual([2, 1500, 1, 200]);
    expect([abas.multaJuros.quantidade, abas.multaJuros.canceladas, abas.multaJuros.valor]).toEqual([5, 1, 39.3]);
    expect(total).toBe(8);
    const recebida = abas.multaJuros.linhas.find(l => l.chave === 'M6')!;
    expect([recebida.emitida, recebida.nome, recebida.origem]).toEqual([false, 'OUTRO', ['C']]);
  });
  it('sem separar, ficam onde estavam', () => {
    const { abas } = painelDoSieg(x, false);
    expect([abas.saidas.linhas.length, abas.entradas.linhas.length, abas.multaJuros.linhas.length]).toEqual([7, 2, 0]);
  });
  it('a multa aparece na nota de origem: soma as de débito, sem a cancelada, a de duas origens nem a de crédito repetida', () => {
    expect([...multaPorNota(x)].sort()).toEqual([['A', 15.3], ['C', 9]]);
    const linha = (c: string) => painelDoSieg(x).abas.saidas.linhas.find(l => l.chave === c)!.multa;
    expect([linha('A'), linha('B')]).toEqual([15.3, 0]);
  });
  it('só com a de crédito, vale a de crédito', () => {
    expect(multaPorNota({ emitidas: [nota('M5', 8, { multaJuros: 'credito', origem: ['C'] })], recebidas: [] }).get('C')).toBe(8);
  });
  it('não é venda nem compra', () => {
    expect(resumoDasEmitidas(x).valor).toBe(1500);
    expect(segregacaoDasSaidas(x).total).toBe(1500);
    expect(receitasDoMes(x).mercadorias).toBe(1500);
    expect(linhasDaAntecipacao([x]).map(l => l.chave)).toEqual(['C']);
  });
  it('lê o número e o mês da nota de origem na chave', () => {
    expect(origemPelaChave('31260811222333000181550010000008711000000010')).toBe('871 de 08/2026');
    expect(origemPelaChave('T1')).toBe('T1');
  });
});
