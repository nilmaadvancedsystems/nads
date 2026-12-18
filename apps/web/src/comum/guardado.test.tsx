// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { esquecerGuardado, ligarGuardadoRemoto, useEscopoDoGuardado, useGuardado, type EntradaGuardada } from './guardado';

describe('o onde parou das etapas', () => {
  beforeEach(() => localStorage.clear());

  it('saiu da etapa e voltou: a tela e o arquivo lido estão lá', () => {
    const chave = 'clientes|100|2026-01,2026-02';
    const a = renderHook(() => ({ tela: useGuardado(chave + '|tela', 'arquivos'), dinamico: useGuardado<{ nome: string } | null>(chave + '|dinamico', null) }));
    act(() => { a.result.current.dinamico[1]({ nome: 'dinamico.xls' }); a.result.current.tela[1]('clientes'); });
    expect(a.result.current.tela[0]).toBe('clientes');
    a.unmount();
    // voltou (a tela monta de novo)
    const b = renderHook(() => ({ tela: useGuardado(chave + '|tela', 'arquivos'), dinamico: useGuardado<{ nome: string } | null>(chave + '|dinamico', null) }));
    expect(b.result.current.tela[0]).toBe('clientes');
    expect(b.result.current.dinamico[0]).toEqual({ nome: 'dinamico.xls' });
  });

  it('outra empresa ou outro período: começa do zero; a de antes continua guardada', () => {
    const { result, rerender } = renderHook(({ k }) => useGuardado(k, 0), { initialProps: { k: 'x|1|2026-01' } });
    act(() => result.current[1](a => a + 2));
    expect(result.current[0]).toBe(2);
    rerender({ k: 'x|2|2026-01' });
    expect(result.current[0]).toBe(0);
    rerender({ k: 'x|1|2026-01' });
    expect(result.current[0]).toBe(2);
  });

  it('as escolhas do WhatsApp (zap-*) renovam ao ler: perto de vencer não somem; as outras chaves seguem vencendo (18/12/2026)', () => {
    const atras = (dias: number) => Date.now() - dias * 864e5;
    localStorage.setItem('nads-onde-parou-v1|zap-pix', JSON.stringify({ em: atras(55), v: { chave: 'x' } }));
    localStorage.setItem('nads-onde-parou-v1|outra|55', JSON.stringify({ em: atras(55), v: 1 }));
    const pix = renderHook(() => useGuardado<{ chave: string } | null>('zap-pix', null));
    expect(pix.result.current[0]).toEqual({ chave: 'x' });
    expect(JSON.parse(localStorage.getItem('nads-onde-parou-v1|zap-pix') || '{}').em).toBeGreaterThan(atras(1));
    const outra = renderHook(() => useGuardado('outra|55', 0));
    expect(outra.result.current[0]).toBe(1);
    expect(JSON.parse(localStorage.getItem('nads-onde-parou-v1|outra|55') || '{}').em).toBeLessThan(atras(50));
  });

  it('sem chave não guarda; esquecer tira', () => {
    const a = renderHook(() => useGuardado<string | null>(null, 'a'));
    act(() => a.result.current[1]('b'));
    expect(localStorage.length).toBe(0);
    const b = renderHook(() => useGuardado('creditor|58|2026-01', 1));
    act(() => b.result.current[1](5));
    esquecerGuardado('creditor|58|2026-01');
    b.unmount();
    expect(renderHook(() => useGuardado('creditor|58|2026-01', 1)).result.current[0]).toBe(1);
  });
});

describe('o que este navegador já tinha vai para o banco (a regra nadsGuardado)', () => {
  const por = (chave: string, em: number, v: unknown) => localStorage.setItem('nads-onde-parou-v1|' + chave, JSON.stringify({ em, v }));
  const abrir = async (noBanco: EntradaGuardada[]) => {
    const gravadas: EntradaGuardada[] = [];
    ligarGuardadoRemoto({ carregar: async () => noBanco, gravar: (_, e) => { gravadas.push(e); } });
    const h = renderHook(() => useEscopoDoGuardado('posto', [237, 'POSTO']));
    await act(async () => { await vi.waitFor(() => expect(localStorage.getItem('nads-guardado-no-banco|posto')).toBe('1')); });
    h.unmount();
    ligarGuardadoRemoto(null);
    return gravadas.map(e => e.chave).sort();
  };
  beforeEach(() => localStorage.clear());

  it('manda só o da empresa, e só o mais novo que o do banco; na segunda vez, nada', async () => {
    const agora = Date.now();
    por('contabil|POSTO', agora - 1000, { dinamico: 'novo' });
    por('folha|237', agora - 9000, 'velho');
    por('contabil|OUTRA', agora, 'x');
    const banco = [{ chave: 'contabil|POSTO', em: agora - 5000, v: { dinamico: 'velho' } }, { chave: 'folha|237', em: agora - 100, v: 'do banco' }];
    expect(await abrir(banco)).toEqual(['contabil|POSTO']);
    expect(JSON.parse(localStorage.getItem('nads-onde-parou-v1|folha|237')!).v).toBe('do banco');
    expect(await abrir([])).toEqual([]);
  });
});

it('o que terminou de entrar com a empresa numa aba escondida do nads vai ao banco na volta a ela (08/12/2026)', async () => {
  localStorage.clear();
  const gravadas: string[] = [];
  ligarGuardadoRemoto({ carregar: async () => [], gravar: (_, e) => { gravadas.push(e.chave); } });
  const escopo = () => renderHook(() => useEscopoDoGuardado('mel', [7301, 'MEL']));
  const primeira = escopo();
  await act(async () => { await Promise.resolve(); });
  primeira.unmount();
  const t = renderHook(() => [useGuardado('razao|7301', 0), useGuardado('razao|7302', 0)] as const);
  act(() => { t.result.current[0][1](1); t.result.current[1][1](1); });
  expect(gravadas).toEqual([]);
  const volta = escopo();
  await act(async () => { await new Promise(ok => setTimeout(ok, 0)); });
  volta.unmount();
  expect(gravadas).toEqual(['razao|7301']);
  ligarGuardadoRemoto(null);
});
