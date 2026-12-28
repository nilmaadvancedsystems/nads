// A DANFE pelo relatório do dia da Área do Cliente (12/11/2026).
import { describe, expect, it } from 'vitest';
import { chaveDeNota, chaveDoPedidoDeDanfe, idDaDanfe, partesDaChave, pedidoDeDanfe } from './pedidoDeDanfe';

// UF 31, out/2026, CNPJ 11.222.333/0001-81, modelo 55, série 001, número 000001842
const CHAVE = '31' + '2610' + '11222333000181' + '55' + '001' + '000001842' + '1' + '12345678' + '9';

describe('o pedido da DANFE', () => {
  it('a chave de NF-e ou NFC-e: 44 números, modelo 55 ou 65', () => {
    expect(CHAVE).toHaveLength(44);
    expect(chaveDeNota(CHAVE.replace(/(\d{4})/g, '$1 '))).toBe(CHAVE);
    expect(chaveDeNota(CHAVE.slice(0, 20) + '57' + CHAVE.slice(22))).toBe('');
    expect(chaveDeNota('123')).toBe('');
  });

  it('o site manda um pedido de documento marcado, e o robô acha a chave nele', () => {
    const p = pedidoDeDanfe(CHAVE);
    expect(p).toEqual({ tipo: 'documento', titulo: 'DANFE', texto: 'danfe:' + CHAVE });
    expect(chaveDoPedidoDeDanfe(p)).toBe(CHAVE);
    // o chamado comum não é pedido de DANFE
    expect(chaveDoPedidoDeDanfe({ tipo: 'documento', titulo: 'Certidão', texto: 'danfe:' + CHAVE })).toBe('');
    expect(chaveDoPedidoDeDanfe({ tipo: 'duvida', titulo: 'DANFE', texto: 'danfe:' + CHAVE })).toBe('');
    expect(chaveDoPedidoDeDanfe({ tipo: 'documento', titulo: 'DANFE', texto: 'me manda a danfe' })).toBe('');
    expect(pedidoDeDanfe('abc')).toBeNull();
  });

  it('o CNPJ do emitente, o mês, o modelo e o número pela chave; o id no espelho', () => {
    expect(partesDaChave(CHAVE)).toEqual({ cnpj: '11222333000181', competencia: '2026-10', modelo: '55', numero: '1842' });
    expect(idDaDanfe(CHAVE)).toBe('danfe-' + CHAVE);
  });
});

describe('a DANFSe da nota de serviço (30/11/2026)', () => {
  it('a chave da NFS-e: a empresa, o mês e o número (sem zeros à esquerda)', async () => {
    const { chaveDaNfse, nfseDaChave, chaveDoDocumentoFiscal } = await import('./pedidoDeDanfe');
    expect(chaveDaNfse(481, '2026-10', '000087')).toBe('NFSE-481-2026-10-87');
    expect(chaveDaNfse(481, '2026-13', '87')).toBe('');
    expect(chaveDaNfse(null, '2026-10', '87')).toBe('');
    expect(nfseDaChave('NFSE-481-2026-10-87')).toEqual({ codigo: 481, competencia: '2026-10', numero: '87' });
    expect(nfseDaChave('NFSE-481-2026-10-')).toBeNull();
    expect(chaveDoDocumentoFiscal('NFSE-481-2026-10-87')).toBe('NFSE-481-2026-10-87');
    expect(chaveDoDocumentoFiscal('qualquer coisa')).toBe('');
  });
  it('o pedido leva a chave da NFS-e e o robô lê de volta', () => {
    const p = pedidoDeDanfe('NFSE-481-2026-10-87');
    expect(p?.texto).toBe('danfe:NFSE-481-2026-10-87');
    expect(chaveDoPedidoDeDanfe(p)).toBe('NFSE-481-2026-10-87');
    expect(idDaDanfe('NFSE-481-2026-10-87')).toBe('danfe-NFSE-481-2026-10-87');
  });
});

it('a chave com letras no CNPJ', () => {
  const CHAVE_COM_LETRAS = '31261212ABC34501DE35550010000001231123456782';
  expect(chaveDeNota(CHAVE_COM_LETRAS)).toBe(CHAVE_COM_LETRAS);
  expect(partesDaChave(CHAVE_COM_LETRAS).cnpj).toBe('12ABC34501DE35');
});
