// @vitest-environment jsdom
// O regime do painel do Fiscal é o da competência aberta, não o de hoje: em janeiro ainda se trabalha dezembro.
import { tarefas as t } from '@nads/core';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePainelDoFiscal } from './usePainelDoFiscal';

// uma nota inventada com CSOSN: certa no Simples, errada no Presumido
const { xml } = vi.hoisted(() => {
  const nota = {
    tipo: 'NF-e', chave: 'k1', numero: '1', serie: '1', data: '05/12/2026', valor: 10,
    emitente: { doc: '11111111000111', nome: 'EMPRESA' }, destinatario: { doc: '22222222000122', nome: 'CLIENTE' },
    itens: [{ ncm: '1', cfop: '5102', cst: '0102', cest: '', valor: 10 }],
  };
  return { xml: { codigo: '999999', competencia: '2026-12', em: '', pasta: '', arquivos: 1, novos: 0, emitidas: [nota], recebidas: [] } };
});
vi.mock('@nads/ui', () => ({ baixarBytes: vi.fn(), useRetorno: () => ({ toast: () => {} }) }));
vi.mock('../../etapas/conferencia/importadosNaEtapa', () => ({ useNotasDaConferencia: () => null }));
vi.mock('../../dados/siegZip', () => ({ zipNoFormato: vi.fn() }));
vi.mock('../../dados/repo', () => ({
  useRegimesDoEntregas: () => {}, useExecucoes: () => ({ execucoes: [] }), useExecucoesDoPeriodo: () => ({ porMes: [] }),
  useSieg: () => ({ contagem: () => null, notas: () => ({ dados: xml }), pedido: () => null }),
}));

afterEach(() => { cleanup(); t.usarRegimesDoCadastro(() => ''); });

it('o regime e os erros de tributação seguem a competência, inclusive ao trocar de mês', () => {
  // Simples até 12/2026, Presumido desde 01/2027 (o que vale quando ninguém diz a competência)
  t.usarRegimesDoCadastro((_codigo, competencia) => (competencia && competencia < '2027-01' ? 'Simples' : 'Presumido'));
  // os mesmos meses e notas nas duas: só a competência muda
  const meses = ['2026-12'];
  const { result, rerender } = renderHook(({ c }) => usePainelDoFiscal('Empresa Inventada', '999999', c, meses), { initialProps: { c: '2026-12' } });
  expect(result.current.regime).toBe('Simples');
  expect(result.current.errosTributacao).toEqual([]);
  rerender({ c: '2027-01' });
  expect(result.current.regime).toBe('Presumido');
  expect(result.current.errosTributacao.map(e => e.problema)).toEqual(['CSOSN numa empresa fora do Simples: é CST']);
});
