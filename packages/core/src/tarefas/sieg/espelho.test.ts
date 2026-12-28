import { describe, expect, it } from 'vitest';
import { comoVerANota, espelhoDaNota, type NotaDoSieg } from '.';

describe('o espelho da nota', () => {
  it('a chave em blocos, o que ela diz e os totais dos itens', () => {
    const n: NotaDoSieg = { tipo: 'NF-e', chave: '31261011222333000181550010000005021000000019', numero: '502', serie: '1', data: '08/09/2026', emitente: { doc: '11222333000181', nome: 'X' }, destinatario: { doc: '', nome: 'Y' }, valor: 1510,
      frete: 500, itens: [{ ncm: '1', cfop: '2102', cst: '00', cest: '', valor: 600, icms: 72 }, { ncm: '2', cfop: '2403', cst: '10', cest: '', valor: 400, ipi: 10, st: 30.5 }] };
    const e = espelhoDaNota(n);
    expect(e.titulo).toBe('NF-e 502 · série 1 · 08/09/2026');
    expect(e.chave.split(' ')).toHaveLength(11);
    expect(e.daChave).toEqual({ uf: '31', anoMes: '10/2026', modelo: '55' });
    expect(e.totais).toEqual({ produtos: 1000, icms: 72, st: 30.5, ipi: 10, frete: 500, desconto: 0, total: 1510 });
    expect(espelhoDaNota({ ...n, itens: undefined, chave: '1' }).semItens).toBe(true);
  });
});

describe('como a nota abre no "Ver" (11/11/2026: todas as DANFEs iguais)', () => {
  const CHAVE = '31261011222333000181550010000005021000000019';
  it('a NF-e e a NFC-e com a chave abrem na DANFE idêntica à original', () => {
    expect(comoVerANota({ tipo: 'NF-e', chave: CHAVE })).toBe('danfe');
    expect(comoVerANota({ tipo: 'NFC-e', chave: CHAVE.replace('55', '65') })).toBe('danfe');
    expect(comoVerANota({ tipo: 'NF-e', chave: CHAVE.replace(/(\d{4})/g, '$1 ') })).toBe('danfe');
  });
  it('o CT-e, a NFS-e e a nota sem a chave ficam no espelho', () => {
    expect(comoVerANota({ tipo: 'CT-e', chave: CHAVE })).toBe('espelho');
    expect(comoVerANota({ tipo: 'NFS-e', chave: '' })).toBe('servico');
    expect(comoVerANota({ tipo: 'NF-e', chave: '' })).toBe('espelho');
    expect(comoVerANota({ tipo: 'NF-e', chave: '123' })).toBe('espelho');
  });
  it('nos exemplos (a chave inventada) a NF-e abre na DANFE; o CT-e continua no espelho', () => {
    expect(comoVerANota({ tipo: 'NF-e', chave: 'T1' }, true)).toBe('danfe');
    expect(comoVerANota({ tipo: 'CT-e', chave: 'T3' }, true)).toBe('espelho');
  });
});

describe('o espelho com a chave com letras', () => {
  const CHAVE_COM_LETRAS = '31261212ABC34501DE35550010000001231123456782';
  it('mantém as letras e abre a DANFE', () => {
    const n: NotaDoSieg = { tipo: 'NF-e', chave: CHAVE_COM_LETRAS, numero: '123', serie: '1', data: '01/12/2026', emitente: { doc: '12ABC34501DE35', nome: 'X' }, destinatario: { doc: '', nome: '' }, valor: 1 };
    expect(espelhoDaNota(n).chave.replaceAll(' ', '')).toBe(CHAVE_COM_LETRAS);
    expect(espelhoDaNota(n).daChave).toEqual({ uf: '31', anoMes: '12/2026', modelo: '55' });
    expect(comoVerANota(n)).toBe('danfe');
  });
});
