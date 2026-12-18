import { describe, expect, it } from 'vitest';
import { apagarPendente, destinoDoPendente, guardarPendente, lerPendente, tratarPendente, type Guardador, type Trava } from './importacaoPendente';

// TELA-2 (18/12/2026): o pedido ao robô sobrevive à troca de seção e de mês; dados inventados
const guardadorDeMentira = (): Guardador & { dados: Map<string, string> } => {
  const dados = new Map<string, string>();
  return { dados, getItem: k => dados.get(k) ?? null, setItem: (k, v) => { dados.set(k, v); }, removeItem: k => { dados.delete(k); } };
};

describe('o pedido ao robô guardado (TELA-2)', () => {
  it('guarda, lê de outra montagem e apaga', () => {
    const g = guardadorDeMentira();
    guardarPendente('lugar-a', { id: 'p1', linhas: 3, chaves: ['k1', 'k2'] }, g);
    expect(lerPendente('lugar-a', g)).toEqual({ id: 'p1', linhas: 3, chaves: ['k1', 'k2'] });
    expect(lerPendente('lugar-b', g)).toBeNull();
    apagarPendente('lugar-a', g);
    expect(lerPendente('lugar-a', g)).toBeNull();
  });
  it('sem armazenamento, fica na memória', () => {
    guardarPendente('lugar-m', { id: 'p2', linhas: 1 }, null);
    expect(lerPendente('lugar-m', null)).toEqual({ id: 'p2', linhas: 1 });
    apagarPendente('lugar-m', null);
    expect(lerPendente('lugar-m', null)).toBeNull();
  });
  it('registra só quando o robô importou o mesmo pedido', () => {
    const p = { id: 'p1', linhas: 2 };
    expect(destinoDoPendente(p, { id: 'p1', status: 'pronto', mesmoQue: '' })).toBe('registrar');
    expect(destinoDoPendente(p, { id: 'p1', status: 'pronto', mesmoQue: 'lote antigo' })).toBe('apagar');
    expect(destinoDoPendente(p, { id: 'p1', status: 'erro', mesmoQue: '' })).toBe('apagar');
    expect(destinoDoPendente(p, { id: 'p1', status: 'cancelado', mesmoQue: '' })).toBe('apagar');
    expect(destinoDoPendente(p, { id: 'p1', status: 'trabalhando', mesmoQue: '' })).toBe('esperar');
    expect(destinoDoPendente(p, { id: 'outro', status: 'pronto', mesmoQue: '' })).toBe('esperar');
    expect(destinoDoPendente(null, { id: 'p1', status: 'pronto', mesmoQue: '' })).toBe('esperar');
    expect(destinoDoPendente(p, null)).toBe('esperar');
  });

  it('duas abas no mesmo lugar registram uma vez só, pela trava (18/12/2026)', () => {
    const g = guardadorDeMentira();
    guardarPendente('lugar-trava', { id: 'p9', linhas: 2 }, g);
    // a trava de mentira enfileira como o navigator.locks: uma aba de cada vez
    const fila: (() => void)[] = [];
    const trava: Trava = (_nome, fn) => { fila.push(fn); };
    let registros = 0;
    const aba = () => tratarPendente('lugar-trava', p => {
      if (!p) return;
      registros++;
      apagarPendente('lugar-trava', g);
    }, trava, g);
    aba(); aba();
    fila.forEach(fn => fn());
    expect(registros).toBe(1);
    // sem a trava, faz direto
    guardarPendente('lugar-trava', { id: 'p10', linhas: 1 }, g);
    let lido = '';
    tratarPendente('lugar-trava', p => { lido = p?.id || ''; }, null, g);
    expect(lido).toBe('p10');
    apagarPendente('lugar-trava', g);
  });
});
