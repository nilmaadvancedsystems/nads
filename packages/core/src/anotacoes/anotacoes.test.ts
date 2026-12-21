import { describe, expect, it } from 'vitest';
import { atalhoDigitado, backspaceNoComeco, buscarPaginas, contarTarefas, enter, lerPagina, nomeDaPagina, novoBloco, numeroDoItem, ordenarPaginas, paraOBanco, type Bloco, type PaginaDeRascunho } from '.';

const b = (id: string, tipo: Bloco['tipo'], texto: string, feito?: boolean): Bloco => (tipo === 'tarefa' ? { id, tipo, texto, feito: !!feito } : { id, tipo, texto });
const pag = (id: string, titulo: string, blocos: Bloco[], atualizadoEm = '2026-12-21T10:00:00Z'): PaginaDeRascunho => ({ id, titulo, blocos, criadoEm: '2026-12-20T10:00:00Z', atualizadoEm });

describe('Anotações: atalhos de digitação', () => {
  it('"# ", "- ", "1. ", "[] ", "> " viram o tipo, sem a marca', () => {
    const t = b('a', 'texto', '');
    expect(atalhoDigitado(t, '# Plano')).toEqual({ id: 'a', tipo: 'titulo1', texto: 'Plano' });
    expect(atalhoDigitado(t, '## ')?.tipo).toBe('titulo2');
    expect(atalhoDigitado(t, '### x')?.tipo).toBe('titulo3');
    expect(atalhoDigitado(t, '- item')).toEqual({ id: 'a', tipo: 'lista', texto: 'item' });
    expect(atalhoDigitado(t, '1. ')?.tipo).toBe('numerada');
    expect(atalhoDigitado(t, '[] ligar')).toEqual({ id: 'a', tipo: 'tarefa', texto: 'ligar', feito: false });
    expect(atalhoDigitado(t, '> ')?.tipo).toBe('citacao');
    expect(atalhoDigitado(t, '---')).toEqual({ id: 'a', tipo: 'divisor', texto: '' });
  });
  it('sem marca, ou fora do bloco de texto, não muda nada', () => {
    expect(atalhoDigitado(b('a', 'texto', ''), 'oi #')).toBeNull();
    expect(atalhoDigitado(b('a', 'texto', ''), '#sem espaço')).toBeNull();
    expect(atalhoDigitado(b('a', 'titulo1', ''), '- x')).toBeNull();
  });
});

describe('Anotações: Enter', () => {
  it('parte o texto no cursor; o pedaço de baixo vira texto e fica com o cursor', () => {
    const r = enter([b('a', 'titulo1', 'Plano de hoje')], 0, 5);
    expect(r.blocos.map(x => [x.tipo, x.texto])).toEqual([['titulo1', 'Plano'], ['texto', ' de hoje']]);
    expect(r.foco).toBe(r.blocos[1].id);
  });
  it('lista e tarefa continuam; a tarefa nova vem desmarcada', () => {
    expect(enter([b('a', 'lista', 'um')], 0, 2).blocos[1].tipo).toBe('lista');
    const r = enter([b('a', 'tarefa', 'feita', true)], 0, 5);
    expect(r.blocos[1]).toMatchObject({ tipo: 'tarefa', texto: '', feito: false });
  });
  it('Enter num item vazio tira a lista', () => {
    const r = enter([b('a', 'lista', 'um'), b('b', 'lista', '')], 1, 0);
    expect(r.blocos.map(x => x.tipo)).toEqual(['lista', 'texto']);
    expect(r.foco).toBe('b');
  });
  it('Enter no começo empurra o bloco inteiro para baixo', () => {
    const r = enter([b('a', 'titulo2', 'Pendências')], 0, 0);
    expect(r.blocos.map(x => [x.tipo, x.texto])).toEqual([['texto', ''], ['titulo2', 'Pendências']]);
    expect(r.foco).toBe('a');
  });
  it('no divisor, abre um texto embaixo', () => {
    const r = enter([b('d', 'divisor', '')], 0, 0);
    expect(r.blocos.map(x => x.tipo)).toEqual(['divisor', 'texto']);
  });
});

describe('Anotações: Backspace no começo', () => {
  it('um bloco com tipo volta a texto', () => {
    const r = backspaceNoComeco([b('a', 'lista', 'x')], 0);
    expect(r?.blocos[0]).toEqual({ id: 'a', tipo: 'texto', texto: 'x' });
  });
  it('um texto se junta ao de cima, com o cursor no encontro', () => {
    const r = backspaceNoComeco([b('a', 'lista', 'abc'), b('b', 'texto', 'def')], 1);
    expect(r?.blocos).toEqual([{ id: 'a', tipo: 'lista', texto: 'abcdef' }]);
    expect(r).toMatchObject({ foco: 'a', posicao: 3 });
  });
  it('o divisor de cima sai; no primeiro bloco de texto, nada', () => {
    expect(backspaceNoComeco([b('d', 'divisor', ''), b('b', 'texto', 'x')], 1)?.blocos.map(x => x.id)).toEqual(['b']);
    expect(backspaceNoComeco([b('a', 'texto', 'x')], 0)).toBeNull();
  });
});

describe('Anotações: lista de páginas', () => {
  it('o nome: o título, ou o começo do primeiro texto, ou Sem título', () => {
    expect(nomeDaPagina(pag('1', ' Reunião ', []))).toBe('Reunião');
    expect(nomeDaPagina(pag('1', '', [b('a', 'texto', ''), b('b', 'lista', 'Ligar para a FITO')]))).toBe('Ligar para a FITO');
    expect(nomeDaPagina(pag('1', '', [b('a', 'texto', '  ')]))).toBe('Sem título');
  });
  it('a mexida por último primeiro; a busca acha no texto, sem acento', () => {
    const l = [pag('v', 'Velha', [], '2026-12-01T00:00:00Z'), pag('n', 'Nova', [b('a', 'texto', 'Extrato do Sicoob')], '2026-12-21T00:00:00Z')];
    expect(ordenarPaginas(l).map(p => p.id)).toEqual(['n', 'v']);
    expect(buscarPaginas(l, 'sícoob').map(p => p.id)).toEqual(['n']);
    expect(buscarPaginas(l, '  ').length).toBe(2);
  });
  it('a numerada conta os itens seguidos; as tarefas feitas', () => {
    const l = [b('a', 'numerada', ''), b('b', 'numerada', ''), b('c', 'texto', ''), b('d', 'numerada', '')];
    expect([0, 1, 3].map(i => numeroDoItem(l, i))).toEqual([1, 2, 1]);
    expect(contarTarefas([b('a', 'tarefa', '', true), b('b', 'tarefa', ''), b('c', 'texto', '')])).toEqual({ feitas: 1, total: 2 });
  });
});

describe('Anotações: banco', () => {
  it('lê o que veio, com tipo desconhecido virando texto, e sem blocos fica um vazio', () => {
    const p = lerPagina('x', { titulo: 'T', blocos: [{ id: 'a', tipo: 'tarefa', texto: 'y', feito: true }, { id: 'b', tipo: 'tabela', texto: 'z' }, 'lixo'], criadoEm: 'c' });
    expect(p.blocos).toEqual([{ id: 'a', tipo: 'tarefa', texto: 'y', feito: true }, { id: 'b', tipo: 'texto', texto: 'z' }]);
    expect(p.atualizadoEm).toBe('c');
    expect(lerPagina('x', {}).blocos).toHaveLength(1);
  });
  it('grava só os campos da regra (feito só na tarefa)', () => {
    const t = { ...novoBloco('texto', 'oi'), feito: true };
    const s = paraOBanco(pag('1', 'T', [t, b('d', 'divisor', 'sobrou')]));
    expect(Object.keys(s).sort()).toEqual(['atualizadoEm', 'blocos', 'criadoEm', 'titulo']);
    expect(s.blocos[0]).not.toHaveProperty('feito');
    expect(s.blocos[1].texto).toBe('');
  });
});
