// @vitest-environment jsdom
// Só cabe uma ausência por pessoa: marcar a folga por cima das férias marcadas pergunta antes de tirá-las.
import { usuarios } from '@nads/core';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MeuStatus } from './StatusDaPessoa';
import { useStatus } from './useStatus';

const falso = vi.hoisted(() => {
  const status: Record<string, unknown> = {};
  return {
    status, retorno: { toast: vi.fn(), modal: vi.fn() },
    repo: { ouvirStatus: () => () => undefined, status: () => status, equipe: () => ({ lista: [] }), gravarStatus: vi.fn((_u: string, _d: unknown) => Promise.resolve()), meuUid: () => 'u1' },
  };
});
vi.mock('../../dados/repo', () => ({ useAcesso: () => falso.repo }));
vi.mock('@nads/ui', async original => ({ ...await original<typeof import('@nads/ui')>(), useRetorno: () => falso.retorno }));

const ferias: usuarios.Ausencia = { tipo: 'ferias', de: '2027-01-18', volta: '2027-02-02', cobre: '' };
const folga: usuarios.Ausencia = { tipo: 'folga', de: '2027-01-05', volta: '2027-01-06', cobre: '' };
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-04T18:00:00Z')); falso.status.u1 = { agora: null, ausencia: ferias }; });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

async function marcar(a: usuarios.Ausencia): Promise<boolean> {
  const { result } = renderHook(() => useStatus('u1'));
  let ok = false;
  await act(async () => { ok = await result.current.marcarAusencia(a); });
  return ok;
}

it('a folga em outros dias pergunta antes de tirar as férias; Cancelar não grava', async () => {
  falso.retorno.modal.mockResolvedValueOnce(false);
  expect(await marcar(folga)).toBe(false);
  expect(falso.retorno.modal.mock.calls[0][0].texto).toContain('As férias de 18/01 (volta 02/02) serão retiradas');
  expect(falso.repo.gravarStatus).not.toHaveBeenCalled();
  falso.retorno.modal.mockResolvedValueOnce(true);
  expect(await marcar(folga)).toBe(true);
  expect(falso.repo.gravarStatus).toHaveBeenCalledWith('u1', { agora: null, ausencia: folga });
});

it('corrigir o motivo no mesmo período, mudar as datas ou trocar a vencida não pergunta', async () => {
  expect(await marcar({ ...ferias, tipo: 'folga' })).toBe(true);
  expect(await marcar({ ...ferias, de: '2027-03-01', volta: '2027-03-15' })).toBe(true);
  falso.status.u1 = { agora: null, ausencia: { ...ferias, de: '2026-12-01', volta: '2026-12-15' } };
  expect(await marcar(folga)).toBe(true);
  expect(falso.retorno.modal).not.toHaveBeenCalled();
});

it('Folga com férias marcadas abre com o dia de hoje, não com as datas das férias', () => {
  function Tela() { return <MeuStatus vm={useStatus('u1')} nome="Pessoa Teste" foto={null} />; }
  render(<Tela />);
  const escolher = (opcao: string) => { fireEvent.click(document.querySelector('.status-escolha')!); fireEvent.click(screen.getByText(opcao)); };
  escolher('Um ou mais dias fora');
  expect((screen.getByLabelText('Primeiro dia fora') as HTMLInputElement).value).toBe('2027-01-04');
  expect(screen.queryByText('Tirar')).toBeNull();
  escolher('Você escolhe os dias e quem cobre');
  expect((screen.getByLabelText('Primeiro dia fora') as HTMLInputElement).value).toBe('2027-01-18');
  expect(screen.getByText('Tirar')).toBeTruthy();
});
