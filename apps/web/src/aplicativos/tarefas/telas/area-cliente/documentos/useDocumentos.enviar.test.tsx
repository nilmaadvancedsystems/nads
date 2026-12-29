// @vitest-environment jsdom
// Enviar ao cliente: a empresa adivinhada pelo arquivo não fica para o arquivo seguinte (28/12/2026).
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDocumentos } from './useDocumentos';

const { repo, gmail, drive, daPessoa, envio } = vi.hoisted(() => ({
  repo: { exemplos: true, recebidos: () => ({ carregada: true, erro: '', lista: [] }), links: () => ({ lista: [{ codigo: 1 }, { codigo: 2 }] }) },
  gmail: { documentos: (() => { const m = new Map<number, string>(); return () => m; })() },
  drive: { meusEnvios: () => ({ lista: [] }) },
  daPessoa: { carregada: true, filtra: false, pode: () => true, empresas: [{ codigo: 1, nome: 'ALFA TESTE LTDA' }, { codigo: 2, nome: 'BETA EXEMPLO LTDA' }] },
  envio: { ocupado: false, andamento: { fase: 'parado' }, limpar: () => {}, enviar: async (f: File) => ({ nomeFinal: f.name }) },
}));
vi.mock('../../../dados/repo', () => ({ useAreaCliente: () => repo, useDriveDoEntregas: () => drive, useGmailDoEntregas: () => gmail }));
vi.mock('../base/useEmpresasDaPessoa', () => ({ useEmpresasDaPessoa: () => daPessoa }));
vi.mock('../base/useEnviarAoCliente', () => ({ useEnviarAoCliente: () => envio }));
vi.mock('../base/useCadastroDaRelacao', () => ({ useCadastroDaRelacao: () => ({ banco: () => '', conferido: () => false }) }));
vi.mock('./usePreviaDoRecebido', () => ({ usePreviaDoRecebido: () => ({ previa: null, ver: () => {}, fechar: () => {} }) }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast: () => {} }) }));
vi.mock('react-router', () => { const p = new URLSearchParams(); return { useSearchParams: () => [p, () => {}] }; });

afterEach(() => { cleanup(); });

const alfa = () => new File(['a'], '1 - alvara.txt');
const beta = () => new File(['bb'], '2 - alvara beta.txt');
function abrir() {
  const t = renderHook(() => useDocumentos());
  act(() => t.result.current.enviar.abrir());
  const escolher = async (f: File, codigo?: number) => {
    await act(async () => { t.result.current.enviar.escolher([f]); });
    if (codigo) await waitFor(() => expect(t.result.current.enviar.empresa?.codigo).toBe(codigo));
  };
  return { ...t, escolher };
}

it('tirar o arquivo limpa a empresa adivinhada e o novo define', async () => {
  const { result, escolher } = abrir();
  await escolher(alfa(), 1);
  act(() => result.current.enviar.tirar('1 - alvara.txt'));
  expect(result.current.enviar.empresa).toBeNull();
  expect(result.current.enviar.adivinhado).toBe('');
  await escolher(beta(), 2);
});

it('"Enviar outro" também', async () => {
  const { result, escolher } = abrir();
  await escolher(alfa(), 1);
  await act(async () => { await result.current.enviar.confirmar(); });
  act(() => result.current.enviar.outro());
  expect(result.current.enviar.empresa).toBeNull();
  await escolher(beta(), 2);
});

it('a empresa escolhida à mão fica', async () => {
  const { result, escolher } = abrir();
  act(() => result.current.enviar.setEmpresa({ codigo: 2, nome: 'BETA EXEMPLO LTDA' }));
  await escolher(alfa(), 2);
  act(() => result.current.enviar.tirar('1 - alvara.txt'));
  act(() => result.current.enviar.outro());
  expect(result.current.enviar.empresa?.codigo).toBe(2);
});
