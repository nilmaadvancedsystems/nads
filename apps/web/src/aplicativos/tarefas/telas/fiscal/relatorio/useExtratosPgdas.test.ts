import { describe, expect, it } from 'vitest';
import { chaveDoEnvio, idsQueForamAoCliente, nomeDoRelatorio } from './useExtratosPgdas';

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

describe('o nome do arquivo do relatório do PGDAS-D', () => {
  it('leva o período e a empresa, sem barra e sem os caracteres que o Windows recusa', () => {
    expect(nomeDoRelatorio({ periodo: '09/2026', empresa: 'EMPRESA FICTICIA DE SERVICOS LTDA' })).toBe('Resumo do Simples 09-2026 - EMPRESA FICTICIA DE SERVICOS LTDA.pdf');
    expect(nomeDoRelatorio({ periodo: '10/2026', empresa: 'A/B: "Teste"  *Ltda*' })).toBe('Resumo do Simples 10-2026 - A B Teste Ltda.pdf');
  });
});
