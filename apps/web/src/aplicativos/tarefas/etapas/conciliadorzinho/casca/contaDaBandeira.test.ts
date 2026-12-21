import { describe, expect, it } from 'vitest';
import { contaDaBandeira } from './contaDaBandeira';

describe('a conta da bandeira pelo nome no plano (21/12/2026)', () => {
  const plano = [
    { codigo: '11301', nome: 'CIELO S.A.' },
    { codigo: '33505', nome: 'Taxas de cartão Cielo' },
    { codigo: '11302', nome: 'Getnet a receber' },
    { codigo: '11303', nome: 'GETNET antecipação' },
    { codigo: '11304', nome: 'Redecard' },
    { codigo: '11305', nome: 'PagSeguro' },
  ];
  it('casa pelo nome, sem a de taxa nem a de antecipação', () => {
    expect(contaDaBandeira('cielo', plano)?.codigo).toBe('11301');
    expect(contaDaBandeira('getnet', plano)?.codigo).toBe('11302');
    expect(contaDaBandeira('rede', plano)?.codigo).toBe('11304');
    expect(contaDaBandeira('pagbank', plano)?.codigo).toBe('11305');
    expect(contaDaBandeira('stone', plano)).toBeNull();
  });
  it('a do Ativo, quando a mesma bandeira está no Ativo e no Passivo (a Getnet da 429)', () => {
    expect(contaDaBandeira('getnet', [{ codigo: '32247', nome: 'Getnet Adm. Cartões', ativo: false }, { codigo: '90658', nome: 'Getnet Adm. Cartões', ativo: true }])?.codigo).toBe('90658');
  });
  it('duas iguais e nenhuma "a receber": nenhuma', () => {
    expect(contaDaBandeira('cielo', [{ codigo: '1', nome: 'Cielo' }, { codigo: '2', nome: 'Cielo 2' }])).toBeNull();
  });
});
