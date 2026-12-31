// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { entregas as e } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let paginas = 2;
vi.mock('../../../cliente/dados/paginasDoPdf', () => ({
  desenharPaginas: async (_: Blob, { maximo }: { maximo: number }, cada: (c: { toDataURL: () => string }) => void) => { for (let i = 0; i < Math.min(paginas, maximo); i++) cada({ toDataURL: () => 'pagina' + i }); },
}));
const { textoDosBytes, tipoDaPrevia, useArquivoDoDrive } = await import('./useArquivoDoDrive');
const item = (n: string, s = 1000, i = n): e.ItemDoDrive => ({ i, n, p: 'pasta', t: 'f', s });
const abrir = (ler: () => Promise<Uint8Array>, link = vi.fn(async () => 'https://exemplo/arquivo')) => ({ ...renderHook(() => useArquivoDoDrive({ ler, link })), link });
beforeEach(() => { paginas = 2; URL.createObjectURL = () => 'blob:1'; URL.revokeObjectURL = () => {}; });
afterEach(cleanup);

it('o tipo pelo nome; o do Google vem em PDF; o resto só baixa', () => {
  expect(['a.PDF', 'b.jpg', 'c.xml', 'd.docx', 'sem'].map(n => tipoDaPrevia({ n, t: 'f' }))).toEqual(['application/pdf', 'image/jpeg', 'text/plain', '', '']);
  expect(tipoDaPrevia({ n: 'Contrato', t: 'g' })).toBe('application/pdf');
});
it('o texto antigo do Windows não vira símbolo', () => {
  expect(textoDosBytes(new Uint8Array([0x43, 0xc7]))).toBe('CÇ');
  expect(textoDosBytes(new TextEncoder().encode('CÇ'))).toBe('CÇ');
});
it('o PDF abre em páginas; com mais de 10, no leitor, que mostra todas', async () => {
  const { result } = abrir(async () => new Uint8Array([1]));
  await act(() => result.current.ver(item('a.pdf')));
  expect(result.current.aberto?.arquivo).toMatchObject({ url: 'blob:1', paginas: ['pagina0', 'pagina1'] });
  paginas = 40;
  await act(() => result.current.ver(item('b.pdf')));
  expect(result.current.aberto?.arquivo.paginas).toBeUndefined();
});
it('maior que 4 MB vai pelo link, na mesma janela', async () => {
  const ler = vi.fn(async () => new Uint8Array());
  const { result, link } = abrir(ler);
  await act(() => result.current.ver(item('a.pdf', 5 * 1024 * 1024)));
  expect(ler).not.toHaveBeenCalled(); expect(link).toHaveBeenCalledOnce();
  expect(result.current.aberto?.arquivo.url).toBe('https://exemplo/arquivo');
});
it('o robô diz que é grande: tenta o link; outro erro chega a quem chamou', async () => {
  const grande = abrir(async () => { throw new Error('arquivo grande demais pra ler pelo app'); });
  await act(() => grande.result.current.ver(item('a.pdf')));
  expect(grande.result.current.aberto?.arquivo.url).toBe('https://exemplo/arquivo');
  const fora = abrir(async () => { throw new Error('o robô não respondeu a tempo'); });
  await expect(fora.result.current.ver(item('a.pdf'))).rejects.toThrow('não respondeu');
  expect(fora.link).not.toHaveBeenCalled();
});
it('clicou em outro antes de chegar: abre só o último', async () => {
  let soltarPrimeiro = (_: Uint8Array) => {};
  const ler = vi.fn().mockImplementationOnce(() => new Promise<Uint8Array>(ok => { soltarPrimeiro = ok; })).mockResolvedValue(new TextEncoder().encode('segundo'));
  const { result } = abrir(ler);
  await act(async () => { const primeiro = result.current.ver(item('1.xml')); await result.current.ver(item('2.xml')); soltarPrimeiro(new TextEncoder().encode('primeiro')); await primeiro; });
  expect(result.current.aberto?.arquivo).toMatchObject({ nome: '2.xml', texto: 'segundo' });
});
