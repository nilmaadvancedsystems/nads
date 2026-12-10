import { describe, expect, it } from 'vitest';
import { contaDoItem, itemComObservacao, itemDaConta, juntar, MAIOR_ITEM, progresso, separar } from './checklist';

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

describe('o item de conta do balancete separado (04/12/2026)', () => {
  it('separa o código, a conta, o saldo, o D/C e a observação, e volta para o mesmo texto', () => {
    const t = itemDaConta({ codigo: '10101', nome: 'Caixa', valor: 155264.37, dc: 'D' }, 'Observar se tem pagamentos de banco no caixa');
    const c = contaDoItem(t);
    expect(c).toEqual({ codigo: '10101', nome: 'Caixa', saldo: '155.264,37', dc: 'D', observacao: 'Observar se tem pagamentos de banco no caixa' });
    expect(itemComObservacao(c!, c!.observacao)).toBe(t);
    expect(itemComObservacao(c!, 'outra')).toBe('Revisar 10101 Caixa (155.264,37 D): outra');
    expect(itemComObservacao(c!, '')).toBe('Revisar 10101 Caixa (155.264,37 D)');
  });
  it('conta com parênteses e dois-pontos no nome, saldo zero e sem observação', () => {
    expect(contaDoItem('Revisar 21303 Rescisões a pagar (0,00)')).toEqual({ codigo: '21303', nome: 'Rescisões a pagar', saldo: '0,00', dc: '', observacao: '' });
    expect(contaDoItem('Revisar 16602 (-)Depreciaçao Acumulada (30.000,00 C): parada')?.nome).toBe('(-)Depreciaçao Acumulada');
    expect(contaDoItem('Revisar 21663 CONGREGAÇÃO CRISTÃ NO BRASIL (130,00 D): Ja pode zerar: veio o recibo')?.observacao).toBe('Ja pode zerar: veio o recibo');
  });
  it('item comum não é de conta', () => {
    expect(contaDoItem('ligar para o cliente')).toBeNull();
    expect(contaDoItem('Revisar o balancete')).toBeNull();
  });
});

describe('o responsável de cada item na tarefa em conjunto (10/12/2026)', () => {
  it('grava no fim da linha e volta igual, também no item de conta', () => {
    const itens = [{ feito: false, texto: 'Puxar o razão', quem: 'abc123' }, { feito: true, texto: 'Conferir', quem: undefined }];
    const d = juntar('', itens);
    expect(d).toBe('- [ ] Puxar o razão @{abc123}\n- [x] Conferir');
    expect(separar(d).itens).toEqual([{ feito: false, texto: 'Puxar o razão', quem: 'abc123' }, { feito: true, texto: 'Conferir' }]);
    const conta = separar(juntar('', [{ feito: false, texto: 'Revisar 10101 Caixa (1,00 D): ver', quem: 'u-9' }])).itens[0];
    expect(contaDoItem(conta.texto)?.codigo).toBe('10101');
    expect(conta.quem).toBe('u-9');
  });
});
