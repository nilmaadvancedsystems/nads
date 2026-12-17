// A pasta de saída (17/12/2026): escolhida uma vez, os arquivos vão direto para ela; sem pasta, sem permissão, sem suporte
// ou com erro, o download de sempre (com o motivo quando havia pasta).
import { describe, expect, it, vi } from 'vitest';
import { criarPastaDeSaida, type ArmazemDePastas, type EstadoDaPermissao, type PastaDoComputador } from './pastaDeSaida';

function pastaFalsa(nome: string, o: { permissao?: EstadoDaPermissao; pedido?: EstadoDaPermissao; erro?: string } = {}) {
  const arquivos = new Map<string, Blob>();
  const requestPermission = vi.fn(async () => o.pedido ?? 'granted');
  const pasta: PastaDoComputador = {
    kind: 'directory',
    name: nome,
    queryPermission: async () => o.permissao ?? 'granted',
    requestPermission,
    getFileHandle: async (arquivo: string) => {
      if (o.erro) throw new Error(o.erro);
      return { createWritable: async () => ({ write: async (b: Blob) => { arquivos.set(arquivo, b); }, close: async () => undefined }) };
    },
  };
  return { pasta, arquivos, requestPermission };
}

function armazemFalso(inicial?: PastaDoComputador): ArmazemDePastas & { guardado: Map<string, PastaDoComputador> } {
  const guardado = new Map<string, PastaDoComputador>(inicial ? [['infinitus', inicial]] : []);
  return {
    guardado,
    ler: async c => guardado.get(c) ?? null,
    gravar: async (c, p) => { guardado.set(c, p); },
    apagar: async c => { guardado.delete(c); },
  };
}

const bytes = new Uint8Array([1, 2, 3]);
const XLS = 'application/vnd.ms-excel';

describe('a pasta de saída', () => {
  it('escolhida: grava na pasta (sem download), guarda no armazém e devolve onde gravou', async () => {
    const { pasta, arquivos } = pastaFalsa('Extratos');
    const armazem = armazemFalso();
    const baixar = vi.fn();
    const escolher = vi.fn(async () => pasta);
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher, armazem });
    expect(s.suportado).toBe(true);
    expect(await s.escolher()).toBe(pasta);
    expect(escolher).toHaveBeenCalledWith({ id: 'nads-infinitus', mode: 'readwrite' });
    expect(armazem.guardado.get('infinitus')).toBe(pasta);

    await expect(s.salvar('100 Sicoob 2026-11.xls', bytes, XLS)).resolves.toEqual({ onde: 'pasta', caminho: 'Extratos/100 Sicoob 2026-11.xls' });
    expect(baixar).not.toHaveBeenCalled();
    const b = arquivos.get('100 Sicoob 2026-11.xls');
    expect(b?.type).toBe(XLS);
    expect(new Uint8Array(await b!.arrayBuffer())).toEqual(bytes);
  });

  it('a pasta guardada de outra vez (outra aba, outro dia) vale sem escolher de novo; o mesmo nome substitui', async () => {
    const { pasta, arquivos } = pastaFalsa('Extratos');
    const baixar = vi.fn();
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem: armazemFalso(pasta) });
    await s.salvar('a.xls', bytes, XLS);
    await s.salvar('a.xls', new Uint8Array([9]), XLS);
    expect(arquivos.size).toBe(1);
    expect(new Uint8Array(await arquivos.get('a.xls')!.arrayBuffer())).toEqual(new Uint8Array([9]));
    expect(baixar).not.toHaveBeenCalled();
  });

  it('sem pasta: o download de sempre, sem motivo', async () => {
    const baixar = vi.fn();
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem: armazemFalso() });
    await expect(s.salvar('a.xls', bytes, XLS)).resolves.toEqual({ onde: 'download' });
    expect(baixar).toHaveBeenCalledWith(bytes, 'a.xls', XLS);
  });

  it('sem suporte do navegador (não é Chrome/Edge): baixa e não deixa escolher', async () => {
    const baixar = vi.fn();
    const { pasta } = pastaFalsa('Extratos');
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: null, armazem: armazemFalso(pasta) });
    expect(s.suportado).toBe(false);
    await expect(s.salvar('a.xls', bytes, XLS)).resolves.toEqual({ onde: 'download' });
    expect(baixar).toHaveBeenCalledOnce();
    await expect(s.escolher()).rejects.toThrow(/Chrome ou o Edge/);
  });

  it('a permissão expirou: pede de novo no clique; se a pessoa nega, baixa e diz por quê', async () => {
    const baixar = vi.fn();
    const { pasta, requestPermission, arquivos } = pastaFalsa('Extratos', { permissao: 'prompt', pedido: 'denied' });
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem: armazemFalso(pasta) });
    const r = await s.salvar('a.xls', bytes, XLS);
    expect(requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
    expect(r.onde).toBe('download');
    expect(r.onde === 'download' && r.motivo).toMatch(/permissão.*Extratos/);
    expect(baixar).toHaveBeenCalledOnce();
    expect(arquivos.size).toBe(0);
  });

  it('a permissão pedida de novo e concedida: grava', async () => {
    const baixar = vi.fn();
    const { pasta, arquivos } = pastaFalsa('Extratos', { permissao: 'prompt', pedido: 'granted' });
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem: armazemFalso(pasta) });
    expect((await s.salvar('a.xls', bytes, XLS)).onde).toBe('pasta');
    expect(arquivos.has('a.xls')).toBe(true);
    expect(baixar).not.toHaveBeenCalled();
  });

  it('erro ao gravar (a pasta sumiu): baixa e diz por quê', async () => {
    const baixar = vi.fn();
    const { pasta } = pastaFalsa('Extratos', { erro: 'A pasta não existe mais' });
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem: armazemFalso(pasta) });
    const r = await s.salvar('a.xls', bytes, XLS);
    expect(r).toEqual({ onde: 'download', motivo: expect.stringContaining('A pasta não existe mais') });
    expect(baixar).toHaveBeenCalledOnce();
  });

  it('cancelou o seletor: fica como estava', async () => {
    const armazem = armazemFalso();
    const cancelou = Object.assign(new Error('cancelou'), { name: 'AbortError' });
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar: vi.fn(), escolher: vi.fn(async () => { throw cancelou; }), armazem });
    await expect(s.escolher()).resolves.toBeNull();
    expect(armazem.guardado.size).toBe(0);
    expect(await s.pasta()).toBeNull();
  });

  it('esquecer: tira do armazém e volta ao download', async () => {
    const baixar = vi.fn();
    const { pasta } = pastaFalsa('Extratos');
    const armazem = armazemFalso(pasta);
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem });
    expect((await s.pasta())?.name).toBe('Extratos');
    await s.esquecer();
    expect(armazem.guardado.size).toBe(0);
    expect(await s.pasta()).toBeNull();
    await expect(s.salvar('a.xls', bytes, XLS)).resolves.toEqual({ onde: 'download' });
    expect(baixar).toHaveBeenCalledOnce();
  });

  it('o armazém com problema (IndexedDB bloqueado): segue sem pasta, no download', async () => {
    const baixar = vi.fn();
    const armazem: ArmazemDePastas = { ler: async () => { throw new Error('bloqueado'); }, gravar: async () => undefined, apagar: async () => undefined };
    const s = criarPastaDeSaida({ chave: 'infinitus', baixar, escolher: vi.fn(), armazem });
    await expect(s.salvar('a.xls', bytes, XLS)).resolves.toEqual({ onde: 'download' });
  });
});
