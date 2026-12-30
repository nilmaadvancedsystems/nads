// @vitest-environment jsdom
// O Baixar da conversa (30/12/2026): a guia leva para Minhas guias, e entre dois arquivos de mesmo nome vai o da resposta.
import { areaCliente as ac } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DaCasca } from './useAreaCliente';
import { useChamados } from './useChamados';

const { toast, modal, baixarDocumento } = vi.hoisted(() => ({ toast: vi.fn(), modal: vi.fn(), baixarDocumento: vi.fn() }));
vi.mock('@nads/ui', async original => ({ ...(await original<object>()), useRetorno: () => ({ toast, modal, aviso: () => {} }) }));
vi.mock('../dados/repo', () => ({ repoAreaCliente: { baixarDocumento } }));
vi.mock('../dados/baixar', () => ({ baixarArquivo: () => {} }));
vi.mock('./useDp', () => ({ useDp: () => ({}) }));

beforeEach(() => { toast.mockReset(); modal.mockReset(); baixarDocumento.mockReset().mockResolvedValue({ nome: 'x', arquivo: new Blob() }); });
afterEach(() => { cleanup(); });

const EM = '2026-12-10T14:00:00.000Z';
const documento = (id: string, nome: string, area: string, enviadoEm: string) => ({ id, nome, area, enviadoEm, descricao: '', competencia: '', novo: false, formato: 'pdf' });
async function baixar(nome: string, documentos: object[]) {
  const irPara = vi.fn();
  const chamado = { id: 'c1', tipo: 'documento', titulo: 'Pedido', situacao: 'respondido', mensagens: [{ de: 'cliente', autor: '', texto: 'Pedido', em: '2026-12-09T14:00:00.000Z' }, { de: 'escritorio', autor: 'Ana', texto: ac.linhaDoAnexo(nome), em: EM }] };
  const casca = { token: 'link-de-teste', irPara, area: { chamados: [chamado], documentos, atendimentosDoWhatsapp: [], resumo: { empresas: [{ codigo: 9101, nome: 'ALFA TESTE LTDA', cnpj: '' }] } } } as unknown as DaCasca;
  const { result } = renderHook(() => useChamados(casca), { wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter> });
  const anexo = result.current.atual!.conversa.flatMap(d => d.grupos).flatMap(g => g.falas).find(f => f.anexo)!.anexo!;
  await act(async () => { anexo.baixar(); });
  return irPara;
}

// em Todas: a guia de uma resposta antiga (já paga, ou vencida em mês passado) não aparece em "A pagar"
it('a guia não está em Documentos: o aviso leva para Minhas guias', async () => {
  modal.mockResolvedValue(true);
  expect(await baixar('DAS.pdf', [])).toHaveBeenCalledWith('inicio', { todas: true });
  expect(modal.mock.calls[0][0].texto).toMatch(/Minhas guias/);
  expect(baixarDocumento).not.toHaveBeenCalled();
});

it('fechar o aviso não sai da conversa', async () => {
  modal.mockResolvedValue(false);
  expect(await baixar('DAS.pdf', [])).not.toHaveBeenCalled();
});

it('um DAS.pdf antigo não baixa no lugar da guia da resposta sem perguntar', async () => {
  const antigo = [documento('esc-9101-fiscal-das-pdf-a', 'DAS.pdf', 'fiscal', '2026-02-05T12:00:00.000Z')];
  modal.mockResolvedValue('guias');
  expect(await baixar('DAS.pdf', antigo)).toHaveBeenCalledWith('inicio', { todas: true });
  expect(baixarDocumento).not.toHaveBeenCalled();
  modal.mockResolvedValue('este');
  cleanup();
  await baixar('DAS.pdf', antigo);
  expect(baixarDocumento).toHaveBeenCalledWith('link-de-teste', 'esc-9101-fiscal-das-pdf-a');
});

it('dois com o mesmo nome: baixa o que chegou com a resposta', async () => {
  await baixar('Relatorio.pdf', [documento('esc-9101-contabil-relatorio-pdf-a', 'Relatorio.pdf', 'contabil', '2026-03-05T12:00:00.000Z'), documento('esc-9101-fiscal-relatorio-pdf-b', 'Relatorio.pdf', 'fiscal', '2026-12-10T13:59:00.000Z')]);
  expect(baixarDocumento).toHaveBeenCalledWith('link-de-teste', 'esc-9101-fiscal-relatorio-pdf-b');
  expect(modal).not.toHaveBeenCalled();
});
