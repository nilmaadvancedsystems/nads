import { describe, expect, it } from 'vitest';
import type { ContratoDeHonorario } from './honorarios';
import { acharContratoDoBoleto } from './loteDeBoletos';

const contrato = (codigo: string, nome: string, cnpj: string): ContratoDeHonorario =>
  ({ id: 'c' + codigo, clienteId: '', codigo, nome, cnpj, valor: 500, ativo: true, criadoEm: '', criadoPor: '' });
const jose = contrato('10', 'JOSE DA SILVA', '11111111111');

describe('acharContratoDoBoleto: o nome de um dentro do nome de outro (28/12/2026)', () => {
  it('o CPF de outra pessoa no boleto não deixa o nome solto escolher', () => {
    expect(acharContratoDoBoleto('Pagador MARIA JOSE DA SILVA CPF: 222.222.222-22', '00020_1_16-11-2026.PDF', [jose])).toBeNull();
    expect(acharContratoDoBoleto('MARIA JOSE DA SILVA CPF: 222.222.222-22', 'x.pdf', [{ ...jose, cnpj: '' }])).toEqual({ contratoId: 'c10', achadoPor: 'nome' });
  });
  it('com o sacado impresso, só o nome inteiro dele', () => {
    expect(acharContratoDoBoleto('Pagador MARIA JOSE DA SILVA CPF: 222.222.222-22', 'x.pdf', [{ ...jose, cnpj: '' }])).toBeNull();
    expect(acharContratoDoBoleto('Pagador MARIA JOSE DA SILVA Nosso Número 1', 'x.pdf', [jose])).toBeNull();
    expect(acharContratoDoBoleto('Pagador JOSE DA SILVA Nosso Número 1', 'x.pdf', [jose])).toEqual({ contratoId: 'c10', achadoPor: 'nome' });
  });
  it('o código de outro cliente no nome do arquivo vale antes do nome solto', () => {
    expect(acharContratoDoBoleto('MARIA JOSE DA SILVA', '00020_1_16-11-2026.PDF', [jose])).toBeNull();
    expect(acharContratoDoBoleto('JOSE DA SILVA', '00010_1_16-11-2026.PDF', [jose])).toEqual({ contratoId: 'c10', achadoPor: 'nome' });
  });
  it('o LTDA a mais no sacado não atrapalha', () => {
    expect(acharContratoDoBoleto('Pagador PADARIA INVENTADA LTDA CNPJ/CPF: 11.222.333/0001-81 Nosso Número 1', 'x.pdf', [contrato('11', 'Padaria Inventada', '')])).toEqual({ contratoId: 'c11', achadoPor: 'nome' });
  });
});
