// @vitest-environment jsdom
// Responder o pedido (30/12/2026): o que já chegou ao cliente não vai de novo quando o passo seguinte falha.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { FonteDoSetor } from './fonte';
import { usePedidoAberto } from './usePedidoAberto';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@nads/ui', async original => ({ ...(await original<object>()), useRetorno: () => ({ toast, modal: vi.fn(), aviso: () => {} }) }));
beforeEach(() => { toast.mockReset(); });
afterEach(() => { cleanup(); });

const AGORA = new Date('2026-12-10T14:00:00.000Z');
function abrir(comoGuia = '', mais: { avisoDaGuia?: string } = {}) {
  const chamado = { id: 'c1', tipo: 'documento', titulo: 'Relatório', situacao: 'em andamento', empresa: 'ALFA TESTE LTDA', codigos: [9101], passos: {}, criadoEm: '2026-12-09T14:00:00.000Z', atualizadoEm: '2026-12-09T14:00:00.000Z',
    mensagens: [{ de: 'cliente', autor: '', texto: 'Relatório', em: '2026-12-09T14:00:00.000Z' }] };
  const acoes = {
    enviarArquivo: vi.fn(async (f: File) => ({ nomeFinal: f.name, pasta: '', comoGuia, ...mais })),
    responder: vi.fn(async () => {}), mudarSituacao: vi.fn(async () => {}),
  };
  const fonte = { chamados: [chamado], andamentoDoEnvio: { fase: 'parado' }, limparEnvio: () => {}, folhaDe: () => null, ...acoes } as unknown as FonteDoSetor;
  const { result } = renderHook(() => usePedidoAberto(fonte, 'fiscal', false, AGORA));
  act(() => result.current.abrir('c1'));
  act(() => { result.current.setResposta('Segue.'); result.current.escolherAnexo(new File(['a'], 'Relatorio.pdf')); });
  return { result, ...acoes };
}
const avisos = () => toast.mock.calls.map(c => String(c[0]));

it('a conclusão falha depois da resposta: avisa que a resposta foi, limpa a caixa e deixa o pedido aberto', async () => {
  const { result, responder, mudarSituacao } = abrir();
  mudarSituacao.mockRejectedValueOnce(new Error('recusado'));
  await act(async () => { await result.current.responder(true); });
  expect(responder).toHaveBeenCalledTimes(1);
  expect(avisos()).toEqual(['A resposta foi enviada, mas não deu para concluir: recusado']);
  expect(result.current.resposta).toBe('');
  expect(result.current.anexo).toBeNull();
  expect(result.current.podeResponder).toBe(false);
  expect(result.current.aberto?.id).toBe('c1');
});

it('a resposta falha depois do arquivo subir: a nova tentativa não manda o arquivo de novo', async () => {
  const { result, enviarArquivo, responder } = abrir();
  responder.mockRejectedValueOnce(new Error('recusado'));
  await act(async () => { await result.current.responder(); });
  expect(result.current.resposta).toBe('Segue.');
  await act(async () => { await result.current.responder(); });
  expect(enviarArquivo).toHaveBeenCalledTimes(1);
  expect(responder).toHaveBeenCalledTimes(2);
  expect(responder.mock.calls[1]).toEqual(responder.mock.calls[0]);
});

it('outra área depois da falha: o arquivo sobe para ela', async () => {
  const { result, enviarArquivo, responder } = abrir();
  responder.mockRejectedValueOnce(new Error('recusado'));
  await act(async () => { await result.current.responder(); });
  act(() => result.current.setArea('contabil'));
  await act(async () => { await result.current.responder(); });
  expect(enviarArquivo).toHaveBeenCalledTimes(2);
});

it('a guia que ficou ao lado de outra: o aviso vai para quem respondeu', async () => {
  const { result } = abrir('DAE', { avisoDaGuia: 'ficou ao lado da de R$ 100,00' });
  await act(async () => { await result.current.responder(); });
  expect(avisos()[0]).toMatch(/Minhas guias\. Confira: ela ficou ao lado da de R\$ 100,00\.$/);
});

it('o aviso diz onde o arquivo aparece: a guia em Minhas guias, o resto em até 30 min', async () => {
  const guia = abrir('DAS');
  await act(async () => { await guia.result.current.responder(true); });
  expect(avisos()[0]).toMatch(/^Respondido e concluído\..*Minhas guias/);
  expect(guia.result.current.aberto).toBeNull();
  const doc = abrir();
  await act(async () => { await doc.result.current.responder(); });
  expect(avisos()[1]).toMatch(/^Resposta enviada ao cliente\..*30 min/);
});
