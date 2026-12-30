// @vitest-environment jsdom
// Enviar ao cliente, na Área por setor: dois PDFs com o mesmo nome são dois arquivos, e o que o Drive renomeou sai da lista.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FonteDoSetor } from './fonte';
import { useEnviarDoSetor } from './useEnviarDoSetor';

const { gmail } = vi.hoisted(() => ({ gmail: { documentos: (() => { const m = new Map<number, string>(); return () => m; })() } }));
vi.mock('../../../dados/repo', () => ({ useGmailDoEntregas: () => gmail }));
afterEach(() => { cleanup(); });

const ALFA = { codigo: 9101, nome: 'ALFA TESTE LTDA' }, BETA = { codigo: 9102, nome: 'BETA EXEMPLO LTDA' };
function abrir(enviarArquivo = vi.fn(async (f: File) => ({ nomeFinal: f.name, pasta: '', comoGuia: 'DAS', soNoDrive: '' }))) {
  const fonte = { teste: false, empresas: [ALFA, BETA], empresasDosImpostos: [ALFA, BETA], andamentoDoEnvio: { fase: 'parado' }, limparEnvio: () => {}, enviarArquivo } as unknown as FonteDoSetor;
  const t = renderHook(() => useEnviarDoSetor(fonte, 'fiscal', () => {}));
  act(() => t.result.current.abrir());
  return { ...t, enviarArquivo };
}
const um = () => new File(['a'], 'DAS.pdf'), outro = () => new File(['bb'], 'DAS.pdf');

it('impostos: trocar a empresa ou tirar um "DAS.pdf" não mexe no outro', async () => {
  const { result, enviarArquivo } = abrir();
  const a = um(), b = outro();
  await act(async () => { result.current.impostos.escolher([a, b]); });
  await waitFor(() => expect(result.current.impostos.lista.every(x => !x.lendo)).toBe(true));
  act(() => result.current.impostos.setEmpresa(a, ALFA));
  act(() => result.current.impostos.setEmpresa(b, BETA));
  expect(result.current.impostos.lista.map(x => x.empresa?.codigo)).toEqual([9101, 9102]);
  await act(async () => { await result.current.impostos.enviar(); });
  expect(enviarArquivo.mock.calls).toEqual([[a, ALFA, 'impostos'], [b, BETA, 'impostos']]);
  // o enviado fica com a empresa para onde foi
  act(() => result.current.impostos.setEmpresa(a, BETA));
  expect(result.current.impostos.lista[0].empresa?.codigo).toBe(9101);
  act(() => result.current.impostos.tirar(a));
  expect(result.current.impostos.lista.map(x => x.arquivo)).toEqual([b]);
});

it('impostos: a guia que ficou ao lado de outra pede para conferir', async () => {
  const conferir = { avisoDaGuia: 'ficou ao lado da de R$ 100,00' };
  const { result } = abrir(vi.fn(async (f: File): Promise<{ nomeFinal: string; pasta: string; comoGuia: string; soNoDrive: string }> => ({ nomeFinal: f.name, pasta: '', comoGuia: 'DAE', soNoDrive: '', ...conferir })));
  const a = um();
  await act(async () => { result.current.impostos.escolher([a]); });
  await waitFor(() => expect(result.current.impostos.lista.every(x => !x.lendo)).toBe(true));
  act(() => result.current.impostos.setEmpresa(a, ALFA));
  await act(async () => { await result.current.impostos.enviar(); });
  expect(result.current.impostos.lista[0]).toMatchObject({ enviado: true, aviso: '', conferir: 'Esta guia ficou ao lado da de R$ 100,00.' });
});

it('documentos: tirar um não tira o outro de mesmo nome', async () => {
  const { result } = abrir();
  const a = um(), b = outro();
  await act(async () => { result.current.escolher([a, b]); });
  await act(async () => { result.current.tirar(a); });
  expect(result.current.arquivos.map(x => x.arquivo)).toEqual([b]);
});

it('documentos: o que o Drive gravou com outro nome sai da lista; o que falhou fica', async () => {
  const enviar = vi.fn(async (f: File) => {
    if (f.name === 'falha.pdf') throw new Error('não foi');
    return { nomeFinal: f.name.replace('.pdf', ' (2).pdf'), pasta: '', comoGuia: '', soNoDrive: '' };
  });
  const { result } = abrir(enviar);
  act(() => result.current.setEmpresa(ALFA));
  await act(async () => { result.current.escolher([new File(['a'], 'Balancete.pdf')]); });
  await act(async () => { await result.current.confirmar(); });
  expect(result.current.arquivos).toEqual([]);
  expect(result.current.enviadosAgora).toEqual(['Balancete (2).pdf']);
  await act(async () => { result.current.escolher([new File(['a'], 'Razao.pdf'), new File(['b'], 'falha.pdf')]); });
  await act(async () => { await result.current.confirmar(); });
  expect(result.current.arquivos.map(x => x.nome)).toEqual(['falha.pdf']);
});
