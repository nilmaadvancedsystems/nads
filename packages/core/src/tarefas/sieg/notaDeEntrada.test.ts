import { describe, expect, it } from 'vitest';
import { painelDoSieg, resumoDasEmitidas, type NotaDoSieg, type NotasSieg } from './index';

const eu = { doc: '11111111000111', nome: 'COMERCIO INVENTADO' };
const nota = (numero: string, valor: number, outra: { doc: string; nome: string }, mais: Partial<NotaDoSieg> = {}): NotaDoSieg =>
  ({ tipo: 'NF-e', chave: numero.padStart(44, '0'), numero, serie: '1', data: '05/11/2026', emitente: eu, destinatario: outra, valor, ...mais });
const notas = {
  codigo: '1', competencia: '2026-11', em: '', recebidas: [],
  emitidas: [
    nota('1', 1000, { doc: '222', nome: 'COMPRADOR' }),
    nota('2', 50000, { doc: '333', nome: 'PRODUTOR' }, { entrada: true }),
  ],
} as unknown as NotasSieg;

describe('a nota de entrada que o próprio cliente emite não é venda', () => {
  it('fica fora do resumo das emitidas', () => {
    const r = resumoDasEmitidas(notas);
    expect([r.quantidade, r.valor]).toEqual([1, 1000]);
    expect(r.porCliente.map(c => c.nome)).toEqual(['COMPRADOR']);
  });
  it('no painel vai para Entradas, com o nome de quem vendeu', () => {
    const { abas } = painelDoSieg(notas);
    expect([abas.saidas.quantidade, abas.saidas.valor]).toEqual([1, 1000]);
    expect([abas.entradas.quantidade, abas.entradas.valor, abas.entradas.linhas[0]?.nome]).toEqual([1, 50000, 'PRODUTOR']);
  });
});
