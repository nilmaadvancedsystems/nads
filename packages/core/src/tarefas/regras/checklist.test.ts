import { describe, expect, it } from 'vitest';
import { juntar, progresso, separar } from './checklist';

describe('o checklist nos Detalhes da tarefa', () => {
  it('sem itens, a descrição fica como está', () => {
    expect(separar('Conferir as notas\n\ne o razão')).toEqual({ texto: 'Conferir as notas\n\ne o razão', itens: [] });
    expect(juntar('qualquer coisa\n', [])).toBe('qualquer coisa\n');
  });
  it('separa o texto dos itens e junta de volta igual', () => {
    const itens = [{ feito: false, texto: 'Puxar o razão' }, { feito: true, texto: 'Conferir o INSS' }];
    const descricao = juntar('Fechamento de 11/2026', itens);
    expect(descricao).toBe('Fechamento de 11/2026\n\n- [ ] Puxar o razão\n- [x] Conferir o INSS');
    expect(separar(descricao)).toEqual({ texto: 'Fechamento de 11/2026', itens });
  });
  it('o texto com a quebra no fim (quem está digitando) volta igual', () => {
    for (const texto of ['', 'abc', 'abc\n', 'abc\n\n', '\n', 'a\n\nb']) {
      const itens = [{ feito: false, texto: 'x' }];
      expect(separar(juntar(texto, itens))).toEqual({ texto, itens });
    }
  });
  it('lê os jeitos de escrever à mão, o item vazio e o x maiúsculo', () => {
    expect(separar('[ ] um\n* [X] dois\n- [ ]\n  - [x]   três  ').itens).toEqual([
      { feito: false, texto: 'um' }, { feito: true, texto: 'dois' }, { feito: false, texto: '' }, { feito: true, texto: '  três' },
    ]);
  });
  it('o item não quebra linha e o progresso conta os feitos', () => {
    expect(juntar('', [{ feito: false, texto: 'a\nb' }])).toBe('- [ ] a b');
    expect(progresso([{ feito: true, texto: 'a' }, { feito: false, texto: 'b' }])).toEqual({ feitos: 1, total: 2 });
  });
});
