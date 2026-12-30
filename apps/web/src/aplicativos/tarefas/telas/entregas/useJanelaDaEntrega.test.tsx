// @vitest-environment jsdom
// Quem não é Diretor põe na rota (30/12/2026) e tira só o que ele mesmo pôs, enquanto não foi entregue.
import { entregas } from '@nads/core';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useJanelaDaEntrega } from './useJanelasDoCliente';

const m = vi.hoisted(() => ({
  repo: {
    quem: () => ({ email: 'bia@exemplo.com', nome: 'Bia', papeis: ['fiscal'] }), clientes: () => ({ lista: [] }),
    comprovante: async () => ({ assinatura: '', foto: '' }), guiasAnexadas: async () => [], registrarAuditoria: () => undefined,
  },
}));
vi.mock('../../dados/repo', () => ({ useEntregasDeDocumentos: () => m.repo }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso: () => undefined, modal: async () => false }) }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Bia', nivel: 'junior', departamento: 'fiscal', admin: false } }) }));
vi.mock('./contextoDasJanelas', () => ({ useJanelasDasEntregas: () => ({ abrir: () => undefined, fechar: () => undefined }) }));

it.each([
  ['a que ela pôs, na rota', 'pendente', 'bia@exemplo.com', true],
  ['a de outra pessoa', 'pendente', 'ana@exemplo.com', false],
  ['a já entregue', 'confirmada', 'bia@exemplo.com', false],
])('%s', async (_nome, status, entregadoPor, pode) => {
  const e = entregas.entregaDoDocumento('e1', { status, entregadoPor, competencia: '2026-12', itens: [] });
  const h = renderHook(() => useJanelaDaEntrega(e, 'ALFA', null, null));
  await act(async () => {});
  expect(h.result.current.podeExcluir).toBe(pode);
  expect(h.result.current.podeEnviarComprovante).toBe(false);
});
