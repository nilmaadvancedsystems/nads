import { describe, expect, it } from 'vitest';
import { nomeDoRelatorio } from './useExtratosPgdas';

describe('o nome do arquivo do relatório do PGDAS-D', () => {
  it('leva o período e a empresa, sem barra e sem os caracteres que o Windows recusa', () => {
    expect(nomeDoRelatorio({ periodo: '09/2026', empresa: 'EMPRESA FICTICIA DE SERVICOS LTDA' })).toBe('Resumo do Simples 09-2026 - EMPRESA FICTICIA DE SERVICOS LTDA.pdf');
    expect(nomeDoRelatorio({ periodo: '10/2026', empresa: 'A/B: "Teste"  *Ltda*' })).toBe('Resumo do Simples 10-2026 - A B Teste Ltda.pdf');
  });
});
