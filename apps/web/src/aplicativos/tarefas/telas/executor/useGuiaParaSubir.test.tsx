// @vitest-environment jsdom
// Subir a guia na etapa (30/12/2026): o DAE que ficou ao lado de outro na Área do Cliente avisa quem mandou. Dados inventados.
import type { entregas as e } from '@nads/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useGuiaParaSubir } from './useGuiaParaSubir';

const { enviar } = vi.hoisted(() => ({ enviar: vi.fn() }));
vi.mock('../../dados/repo', () => ({ useDriveDoEntregas: () => ({ enviar }) }));

it('o aviso da guia que ficou ao lado de outra aparece na linha do arquivo', async () => {
  let mudar: (a: e.AndamentoDoEnvio) => void = () => {};
  enviar.mockImplementation((_a: unknown, _d: unknown, aoMudar: typeof mudar) => { mudar = aoMudar; return () => {}; });
  const { result } = renderHook(() => useGuiaParaSubir('DAE', '9101', '2026-12', 0));
  const arquivo = Object.assign(new File(['x'], 'DAE.pdf'), { arrayBuffer: async () => new ArrayBuffer(1) });
  act(() => result.current.soltar([arquivo]));
  await waitFor(() => expect(enviar).toHaveBeenCalled());
  act(() => mudar({ status: 'pronto', pasta: '2026-12/ALFA', avisoDaGuia: 'ficou ao lado da de R$ 100,00' }));
  expect(result.current.lista[0]).toMatchObject({ pronto: true, conferir: 'Esta guia ficou ao lado da de R$ 100,00.' });
});
