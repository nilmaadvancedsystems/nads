import { describe, expect, it } from 'vitest';
import { itemDaConta, juntar, MAIOR_ITEM, progresso, separar } from './checklist';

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
      { feito: false, texto: 'um' }, { feito: true, texto: 'dois' }, { feito: false, texto: '' }, { feito: true, texto: '  três  ' },
    ]);
  });
  it('o espaço no fim do item (quem está digitando "Conferir ") volta igual', () => {
    for (const texto of ['Conferir ', 'Conferir  o ', ' ']) {
      const itens = [{ feito: false, texto }];
      expect(separar(juntar('Detalhes', itens)).itens).toEqual(itens);
    }
  });
  it('o item não quebra linha e o progresso conta os feitos', () => {
    expect(juntar('', [{ feito: false, texto: 'a\nb' }])).toBe('- [ ] a b');
    expect(progresso([{ feito: true, texto: 'a' }, { feito: false, texto: 'b' }])).toEqual({ feitos: 1, total: 2 });
  });
  it('a conta do balancete vira o item para revisar, com o saldo e a observação', () => {
    const conta = { codigo: '21303', nome: 'Rescisões a pagar', valor: 483.29, dc: 'D' as const };
    expect(itemDaConta(conta, ' não zera,\n conferir o TRCT ')).toBe('Revisar 21303 Rescisões a pagar (483,29 D): não zera, conferir o TRCT');
    expect(itemDaConta({ ...conta, valor: 12345.6, dc: 'C' })).toBe('Revisar 21303 Rescisões a pagar (12.345,60 C)');
    expect(itemDaConta({ ...conta, valor: 0 })).toBe('Revisar 21303 Rescisões a pagar (0,00)');
    expect(itemDaConta(conta, 'x'.repeat(400)).length).toBe(MAIOR_ITEM);
    // o item volta igual pelo texto da descrição
    const texto = itemDaConta(conta, 'conferir');
    expect(separar(juntar('', [{ feito: false, texto }])).itens[0].texto).toBe(texto);
  });
});
