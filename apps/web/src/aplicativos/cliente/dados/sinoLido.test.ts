// O "lido" do sino que não volta a cada visita (plano do Acessórias, 17/11/2026, ficha aviso-de-resposta, parte A).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avisoLido, pedeAcao, guardarLidas, lidasDoSino, MAXIMO_DE_EMPRESAS, MAXIMO_DE_LIDAS, soAsQueAindaExistem } from './sinoLido';

function armazenamentoDeMentira() {
  const dados = new Map<string, string>();
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => { dados.set(k, v); },
    removeItem: (k: string) => { dados.delete(k); },
    clear: () => dados.clear(),
  };
}

beforeEach(() => { vi.stubGlobal('localStorage', armazenamentoDeMentira()); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('o lido do sino', () => {
  it('guarda e lê por empresa', () => {
    guardarLidas('a', ['c-1-2', 'g-9']);
    guardarLidas('b', ['docs-3']);
    expect(lidasDoSino('a')).toEqual(new Set(['c-1-2', 'g-9']));
    expect(lidasDoSino('b')).toEqual(new Set(['docs-3']));
    expect(lidasDoSino('c')).toEqual(new Set());
  });
  it('no máximo 200 avisos por empresa (ficam os últimos)', () => {
    const ids = Array.from({ length: 250 }, (_, i) => 'x-' + i);
    guardarLidas('a', ids);
    const lidas = lidasDoSino('a');
    expect(lidas.size).toBe(MAXIMO_DE_LIDAS);
    expect(lidas.has('x-249')).toBe(true);
    expect(lidas.has('x-0')).toBe(false);
  });
  it('no máximo 30 empresas (a mais antiga sai)', () => {
    for (let i = 0; i < 35; i++) guardarLidas('t' + i, ['x']);
    expect(lidasDoSino('t34').size).toBe(1);
    expect(lidasDoSino('t0').size).toBe(0);
    expect(lidasDoSino('t' + (35 - MAXIMO_DE_EMPRESAS)).size).toBe(1);
  });
  it('localStorage que joga erro: lê vazio e não quebra', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('bloqueado'); },
      setItem: () => { throw new Error('bloqueado'); },
    });
    expect(() => guardarLidas('a', ['x'])).not.toThrow();
    expect(lidasDoSino('a')).toEqual(new Set());
  });
  it('guardado torto não quebra', () => {
    localStorage.setItem('nads-area-cliente|sino', '{"nao":"lista"}');
    expect(lidasDoSino('a')).toEqual(new Set());
    localStorage.setItem('nads-area-cliente|sino', '[["a",["ok",3]],"lixo"]');
    expect(lidasDoSino('a')).toEqual(new Set(['ok']));
  });
  it('só as que ainda existem no sino', () => {
    expect(soAsQueAindaExistem(new Set(['c-1-2', 'velho']), [{ id: 'c-1-2' }, { id: 'g-3' }])).toEqual(['c-1-2']);
  });
});

describe('o aviso que pede ação só fica lido ao concluir', () => {
  const recibo = (id: string, recebidoEm: string, recusa?: { motivo: string; em: string }) => ({ id, tipo: 'extrato' as const, recebidoEm, ...(recusa ? { recusa } : {}) });
  const recusado = recibo('e1', '2026-12-01T10:00:00Z', { motivo: 'outro mês', em: '2026-12-02T10:00:00Z' });
  it('separa os que pedem ação dos demais', () => {
    expect(['ent-1', 'p-extrato', 'rec-e1', 't-x-1'].every(pedeAcao)).toBe(true);
    expect(['g-1', 'docs-1', 'c-1-2', 'com-1', 'cnd-1', 'cert-1'].some(pedeAcao)).toBe(false);
  });
  it('o que falta mandar e o pedido do escritório não ficam lidos; a entrega, só depois de guardada', () => {
    const lidas = new Set(['p-a', 't-b', 'g-1']);
    expect(avisoLido('p-a', lidas, [])).toBe(false);
    expect(avisoLido('t-b', lidas, [])).toBe(false);
    expect(avisoLido('ent-1', lidas, [])).toBe(false);
    expect(avisoLido('ent-1', new Set(['ent-1']), [])).toBe(true);
    expect(avisoLido('g-1', lidas, [])).toBe(true);
  });
  it('o aviso dos documentos novos fica lido quando todos já foram vistos, mesmo com o id mudado', () => {
    const vistos = new Set(['docs-a.b.c', 'dv-a', 'dv-b', 'dv-c']);
    expect(avisoLido('docs-b.c', vistos, [])).toBe(true);
    expect(avisoLido('docs-b.d', vistos, [])).toBe(false);
    expect(avisoLido('docs-a.b.c', vistos, [])).toBe(true);
  });
  it('o recusado fica lido quando o documento é mandado de novo', () => {
    expect(avisoLido('rec-e1', new Set(['rec-e1']), [recusado])).toBe(false);
    expect(avisoLido('rec-e1', new Set(), [recusado, recibo('e0', '2026-11-30T10:00:00Z')])).toBe(false);
    expect(avisoLido('rec-e1', new Set(), [recusado, recibo('e2', '2026-12-03T10:00:00Z')])).toBe(true);
  });
});
