import { describe, expect, it } from 'vitest';
import { blocosVisiveis, moverPara, numeroDoItem as numero, paraOBanco as banco, lerPagina as ler, pintar, recuar, atalhoDigitado, barraAntesDoCursor, blocoAbaixo, duplicarBloco, escolherNaBarra, filtrarItens, moverBloco, backspaceNoComeco, buscarPaginas, contarTarefas, duplicarPagina, textoDaPagina, enter, lerPagina, nomeDaPagina, novoBloco, numeroDoItem, ordenarPaginas, paraOBanco, type Bloco, type PaginaDeRascunho } from '.';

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
    expect(atalhoDigitado(t, '> ')?.tipo).toBe('alternar');
    expect(atalhoDigitado(t, '" ')?.tipo).toBe('citacao');
    expect(atalhoDigitado(t, '```')?.tipo).toBe('codigo');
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

describe('Anotações: o menu dos blocos e o "/"', () => {
  it('a busca do "/" acha pelo nome, pelos apelidos e sem acento', () => {
    expect(filtrarItens('').length).toBe(12);
    expect(filtrarItens('toggle').map(i => i.tipo)).toEqual(['alternar']);
    expect(filtrarItens('callout').map(i => i.tipo)).toEqual(['destaque']);
    expect(filtrarItens('tit').map(i => i.tipo)).toEqual(['titulo1', 'titulo2', 'titulo3']);
    expect(filtrarItens('h2').map(i => i.tipo)).toEqual(['titulo2']);
    expect(filtrarItens('todo').map(i => i.tipo)).toEqual(['tarefa']);
    expect(filtrarItens('citação').map(i => i.tipo)).toEqual(['citacao']);
    expect(filtrarItens('numer').map(i => i.tipo)).toEqual(['numerada']);
    expect(filtrarItens('xyz')).toEqual([]);
  });
  it('o "/" abre no começo ou depois de espaço; o espaço depois fecha', () => {
    expect(barraAntesDoCursor('/', 1)).toEqual({ inicio: 0, termo: '' });
    expect(barraAntesDoCursor('ligar /tar', 10)).toEqual({ inicio: 6, termo: 'tar' });
    expect(barraAntesDoCursor('a/b', 3)).toBeNull();
    expect(barraAntesDoCursor('/tar ', 5)).toBeNull();
    expect(barraAntesDoCursor('25/12', 5)).toBeNull();
  });
  it('escolher no "/": bloco vazio vira o tipo; com texto, o tipo vem num bloco abaixo', () => {
    const r = escolherNaBarra([b('a', 'texto', '/tar')], 0, { inicio: 0, termo: 'tar' }, 'tarefa');
    expect(r.blocos).toEqual([{ id: 'a', tipo: 'tarefa', texto: '', feito: false }]);
    expect(r.foco).toBe('a');
    const s = escolherNaBarra([b('a', 'texto', 'ligar /h1')], 0, { inicio: 6, termo: 'h1' }, 'titulo1');
    expect(s.blocos.map(x => [x.tipo, x.texto])).toEqual([['texto', 'ligar'], ['titulo1', '']]);
    expect(s.foco).toBe(s.blocos[1].id);
    const d = escolherNaBarra([b('a', 'texto', '/div')], 0, { inicio: 0, termo: 'div' }, 'divisor');
    expect(d.blocos.map(x => x.tipo)).toEqual(['divisor', 'texto']);
  });
  it('duplicar, mover e o bloco abaixo', () => {
    const l = [b('a', 'tarefa', 'x', true), b('b', 'texto', 'y')];
    const dup = duplicarBloco(l, 0);
    expect(dup.blocos.map(x => x.texto)).toEqual(['x', 'x', 'y']);
    expect(dup.blocos[1]).toMatchObject({ tipo: 'tarefa', feito: true });
    expect(dup.blocos[1].id).not.toBe('a');
    expect(moverBloco(l, 0, 1)?.map(x => x.id)).toEqual(['b', 'a']);
    expect(moverBloco(l, 0, -1)).toBeNull();
    expect(blocoAbaixo(l, 0).blocos.map(x => x.tipo)).toEqual(['tarefa', 'texto', 'texto']);
  });
});

const n = (id: string, tipo: Bloco['tipo'], nivel = 0, extra: Partial<Bloco> = {}): Bloco => ({ ...b(id, tipo, id), ...(nivel ? { nivel } : {}), ...extra });

describe('Anotações: recuo, abre e fecha, arrastar, cor, ícone', () => {
  it('Tab recua o bloco e o que está dentro; não pula dois níveis; Shift+Tab volta', () => {
    const l = [n('a', 'lista'), n('b', 'lista'), n('c', 'lista', 1)];
    expect(recuar(l, 0, 1)).toBeNull();
    const r = recuar(l, 1, 1)!;
    expect(r.map(x => x.nivel || 0)).toEqual([0, 1, 2]);
    expect(recuar(r, 2, 1)).toBeNull();
    expect(recuar(r, 1, -1)!.map(x => x.nivel || 0)).toEqual([0, 0, 1]);
    expect(recuar(l, 0, -1)).toBeNull();
  });
  it('o abre e fecha fechado esconde o que está dentro dele', () => {
    const l = [n('t', 'alternar', 0, { aberto: false }), n('x', 'texto', 1), n('y', 'texto', 2), n('z', 'texto')];
    expect(blocosVisiveis(l)).toEqual([0, 3]);
    expect(blocosVisiveis([{ ...l[0], aberto: true }, ...l.slice(1)])).toEqual([0, 1, 2, 3]);
  });
  it('Enter no abre e fecha aberto cria o bloco dentro; fechado, depois do que está escondido', () => {
    const ab = enter([n('t', 'alternar', 0, { aberto: true })], 0, 1);
    expect(ab.blocos[1]).toMatchObject({ tipo: 'texto', nivel: 1 });
    const fe = enter([n('t', 'alternar', 0, { aberto: false }), n('x', 'texto', 1), n('z', 'texto')], 0, 1);
    expect(fe.blocos.map(x => x.id).slice(0, 2)).toEqual(['t', 'x']);
    expect(fe.blocos[2]).toMatchObject({ tipo: 'alternar' });
    expect(fe.blocos[2].nivel).toBeUndefined();
  });
  it('Enter num item recuado vazio tira o recuo antes de tirar a lista; o Backspace tira o recuo do texto', () => {
    const r = enter([n('a', 'lista'), { ...n('b', 'lista', 1), texto: '' }], 1, 0);
    expect(r.blocos[1]).toMatchObject({ tipo: 'lista' });
    expect(r.blocos[1].nivel).toBeUndefined();
    const bs = backspaceNoComeco([n('a', 'texto'), n('b', 'texto', 1)], 1);
    expect(bs?.blocos[1].nivel).toBeUndefined();
  });
  it('a numerada conta só os do mesmo recuo', () => {
    const l = [n('a', 'numerada'), n('b', 'numerada', 1), n('c', 'numerada', 1), n('d', 'numerada')];
    expect([0, 1, 2, 3].map(i => numero(l, i))).toEqual([1, 1, 2, 2]);
  });
  it('arrastar leva o bloco com o que está dentro, no recuo do alvo', () => {
    const l = [n('a', 'texto'), n('b', 'alternar', 0, { aberto: true }), n('b1', 'texto', 1), n('c', 'texto', 1)];
    expect(moverPara(l, 'b', 'a', false)?.map(x => x.id)).toEqual(['b', 'b1', 'c', 'a']);
    const dentro = moverPara(l, 'a', 'c', true)!;
    expect(dentro.map(x => [x.id, x.nivel || 0])).toEqual([['b', 0], ['b1', 1], ['c', 1], ['a', 1]]);
    expect(moverPara(l, 'b', 'b1', true)).toBeNull();
    expect(moverPara(l, 'a', 'b', false)).toBeNull();
  });
  it('cor, ícone e os campos novos vão e voltam do banco', () => {
    const p = { id: 'p', icone: 'alfinete' as const, titulo: 'T', criadoEm: 'c', atualizadoEm: 'a',
      blocos: [pintar(n('a', 'texto', 2), 'fundo-azul'), n('t', 'alternar', 0, { aberto: false })] };
    const s = banco(p);
    expect(s.icone).toBe('alfinete');
    expect(s.blocos[0]).toEqual({ id: 'a', tipo: 'texto', texto: 'a', nivel: 2, cor: 'fundo-azul' });
    expect(s.blocos[1]).toMatchObject({ aberto: false });
    const volta = ler('p', s as unknown as Record<string, unknown>);
    expect(volta.icone).toBe('alfinete');
    expect(volta.blocos).toEqual(s.blocos);
    expect(ler('p', { blocos: [{ id: 'x', tipo: 'texto', texto: '', cor: 'neon', nivel: 99 }] }).blocos[0]).toEqual({ id: 'x', tipo: 'texto', texto: '', nivel: 6 });
    expect(pintar(s.blocos[0], null).cor).toBeUndefined();
    // o emoji de antes (ou um nome que não é da lista) vira sem ícone
    expect(ler('p', { icone: '📌', blocos: [] }).icone).toBeUndefined();
  });
  it('duplicar e copiar o texto da página (o botão direito da lista)', () => {
    const p = { id: 'p', titulo: 'Fechamento', criadoEm: 'c', atualizadoEm: 'a', blocos: [
      n('a', 'titulo2'), n('b', 'tarefa'), { ...n('c', 'tarefa'), feito: true }, n('d', 'numerada', 1), n('e', 'numerada', 1), n('f', 'divisor'),
    ] };
    const d = duplicarPagina(p, 'agora');
    expect(d.id).not.toBe('p');
    expect(d.titulo).toBe('Fechamento (cópia)');
    expect(d.blocos.map(b => b.texto)).toEqual(p.blocos.map(b => b.texto));
    expect(d.blocos.some(b => p.blocos.some(x => x.id === b.id))).toBe(false);
    expect(duplicarPagina({ ...p, titulo: '' }).titulo).toBe('');
    expect(textoDaPagina(p)).toBe(['# Fechamento', '', '### a', '- [ ] b', '- [x] c', '  1. d', '  2. e', '---', ''].join(String.fromCharCode(10)));
  });
});
