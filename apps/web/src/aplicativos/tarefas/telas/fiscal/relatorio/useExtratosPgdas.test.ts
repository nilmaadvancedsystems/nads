import { describe, expect, it } from 'vitest';
import { chaveDoEnvio, idsQueForamAoCliente, nomeDoRelatorio, separarExtratos } from './useExtratosPgdas';

describe('os extratos que já foram ao cliente', () => {
  it('marca só o que chegou ao cliente; o erro e o que foi ao escritório ainda podem ir', () => {
    const ids = new Map([[chaveDoEnvio({ codigo: 10, periodo: '09/2026' }), ['a']], ['20_2026-09', ['b']], ['30_2026-09', ['c']]]);
    expect(idsQueForamAoCliente([
      { chave: '10_2026-09', status: 'enviado', teste: false },
      { chave: '20_2026-09', status: 'enviado', teste: true },
      { chave: '30_2026-09', status: 'erro', teste: false },
      { chave: '40_2026-09', status: 'enviado', teste: false },
    ], ids)).toEqual(['a']);
  });
});

describe('dois extratos do mesmo cliente e mês', () => {
  const x = (id: string, apuracao: string, mais: { codigo?: number; periodo?: string; pdf?: Uint8Array | null } = {}) => ({ id, codigo: 10, periodo: '09/2026', apuracao, pdf: new Uint8Array(1) as Uint8Array | null, ...mais });
  const ver = (lista: ReturnType<typeof x>[], enviados: string[] = []) => {
    const r = separarExtratos(lista, new Set(enviados));
    return { vao: r.paraEnviar.map(e => e.id), repetidos: [...r.repetidos], conflito: [...r.emConflito] };
  };

  it('a mesma apuração vai uma vez só, e o repetido não é oferecido depois do envio', () => {
    expect(ver([x('a', '1'), x('b', '1'), x('c', '9', { periodo: '10/2026' }), x('d', '8', { codigo: 20 })])).toEqual({ vao: ['a', 'c', 'd'], repetidos: ['b'], conflito: [] });
    expect(ver([x('a', '1'), x('b', '1')], ['a'])).toEqual({ vao: [], repetidos: ['b'], conflito: [] });
  });
  it('apurações diferentes: nenhum dos dois vai; tirando um, o outro vai', () => {
    expect(ver([x('a', '1'), x('b', '2')])).toEqual({ vao: [], repetidos: [], conflito: ['a', 'b'] });
    expect(ver([x('b', '2')]).vao).toEqual(['b']);
    // a retificadora que não fechou na conferência também segura o original
    expect(ver([x('a', '1'), x('b', '2', { pdf: null })]).vao).toEqual([]);
    // sem o número da apuração, não dá para saber
    expect(ver([x('a', ''), x('b', '')]).conflito).toEqual(['a', 'b']);
  });
  it('a retificadora que chega depois do original enviado ainda vai', () => {
    expect(ver([x('a', '1'), x('b', '2')], ['a'])).toEqual({ vao: ['b'], repetidos: [], conflito: [] });
  });
  it('sem o PDF ou sem o cliente no Cadastro, não vai', () => {
    expect(ver([x('a', '1', { pdf: null }), x('b', '2', { codigo: 0 })])).toEqual({ vao: [], repetidos: [], conflito: [] });
  });
});

describe('o nome do arquivo do relatório do PGDAS-D', () => {
  it('leva o período e a empresa, sem barra e sem os caracteres que o Windows recusa', () => {
    expect(nomeDoRelatorio({ periodo: '09/2026', empresa: 'EMPRESA FICTICIA DE SERVICOS LTDA' })).toBe('Resumo do Simples 09-2026 - EMPRESA FICTICIA DE SERVICOS LTDA.pdf');
    expect(nomeDoRelatorio({ periodo: '10/2026', empresa: 'A/B: "Teste"  *Ltda*' })).toBe('Resumo do Simples 10-2026 - A B Teste Ltda.pdf');
  });
});
