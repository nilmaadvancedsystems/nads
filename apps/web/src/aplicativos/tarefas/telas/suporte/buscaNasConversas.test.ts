import { describe, expect, it } from 'vitest';
import { buscarEmTodas, MAXIMO_ACHADOS, normalizarComMapa, termoDaBusca, trechoDoTermo, type ConversaParaBuscar } from './buscaNasConversas';

const conv = (id: string, empresa: string, mensagens: ConversaParaBuscar['mensagens']): ConversaParaBuscar => ({ id, empresa, foto: '', mensagens });

describe('normalizarComMapa', () => {
  it('tira acento e maiúscula e guarda a posição de cada letra', () => {
    const { n, mapa } = normalizarComMapa('Informação');
    expect(n).toBe('informacao');
    expect(mapa).toHaveLength(n.length + 1);
    expect(mapa[mapa.length - 1]).toBe('Informação'.length);
  });
});

describe('termoDaBusca', () => {
  it('só vale com 3 letras ou mais', () => {
    expect(termoDaBusca('ab')).toBe('');
    expect(termoDaBusca('  ab ')).toBe('');
    expect(termoDaBusca(' DAS ')).toBe('das');
    expect(termoDaBusca('Guia  Do')).toBe('guia do');
  });
});

describe('trechoDoTermo', () => {
  it('destaca o termo com o texto de verdade (acento e maiúscula)', () => {
    expect(trechoDoTermo('Segue a GUIA do Simples', 'guia')).toEqual({ antes: 'Segue a ', achado: 'GUIA', depois: ' do Simples' });
    expect(trechoDoTermo('Preciso da informação hoje', 'informacao')).toMatchObject({ achado: 'informação' });
  });
  it('corta e põe reticências nos textos longos', () => {
    const t = 'a'.repeat(100) + ' alvo ' + 'b'.repeat(200);
    const r = trechoDoTermo(t, 'alvo')!;
    expect(r.antes.startsWith('…')).toBe(true);
    expect(r.depois.endsWith('…')).toBe(true);
    expect(r.achado).toBe('alvo');
    expect(r.depois.length).toBeLessThan(100);
  });
  it('null quando não tem', () => {
    expect(trechoDoTermo('nada aqui', 'das')).toBeNull();
    expect(trechoDoTermo('x', '')).toBeNull();
  });
});

describe('buscarEmTodas', () => {
  const A = conv('a', 'Padaria', [
    { em: '2026-12-10T10:00:00Z', wid: 'w1', texto: 'Mando o DAS amanhã' },
    { em: '2026-12-12T10:00:00Z', wid: 'w2', texto: 'Esse das foi apagado', apagada: true },
    { em: '2026-12-15T10:00:00Z', texto: 'Oi' },
  ]);
  const B = conv('b', 'Oficina', [{ em: '2026-12-14T10:00:00Z', wid: 'w9', texto: 'Cadê o das de novembro?' }]);

  it('acha em todas as conversas, as mais novas primeiro, sem as apagadas', () => {
    const r = buscarEmTodas([A, B], 'DAS');
    expect(r.map(x => x.conversa)).toEqual(['b', 'a']);
    expect(r[1].ancora).toBe('2026-12-10T10:00:00Z|w1');
    expect(r[0].achado).toBe('das');
  });
  it('com menos de 3 letras não busca', () => {
    expect(buscarEmTodas([A, B], 'da')).toEqual([]);
  });
  it('ignora acento e maiúscula nos dois lados', () => {
    expect(buscarEmTodas([conv('c', 'X', [{ em: '2026-12-01T00:00:00Z', texto: 'Está AMANHÃ' }])], 'amanha')).toHaveLength(1);
  });
  it('limita em 50', () => {
    const muitas = conv('m', 'M', Array.from({ length: 80 }, (_, i) => ({ em: new Date(2026, 0, 1, 0, i).toISOString(), texto: 'guia ' + i })));
    const r = buscarEmTodas([muitas], 'guia');
    expect(r).toHaveLength(MAXIMO_ACHADOS);
    expect(r[0].depois).toContain('79');
  });
});
