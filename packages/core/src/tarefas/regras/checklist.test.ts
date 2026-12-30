import { describe, expect, it } from 'vitest';
import { juntarDescricoes, quemObservou, quandoComentou, contaDoItem, itemComObservacao, itemDaConta, juntar, MAIOR_ITEM, progresso, separar, comAutor, comBalanceteNovo, comContasEmGrupo, comComentario, comComentarioTrocado, emOrdem, mudancasDoChecklist, observacoesDaConta, quemMarcou } from './checklist';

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

describe('a observação de cada pessoa na conta (11/12/2026)', () => {
  it('cada comentário é de alguém: adicionar, editar e excluir um não mexe nos outros', () => {
    let o = comComentario('Pedir aplicações', 'clara', 'Já pedi', '2026-12-11T11:20Z');
    o = comComentario(o, 'vitor', 'Muito alto');
    o = comComentario(o, 'clara', 'Chegou');
    expect(observacoesDaConta(o)).toEqual({ semAutor: 'Pedir aplicações', porPessoa: [{ uid: 'clara', texto: 'Já pedi', em: '2026-12-11T11:20Z' }, { uid: 'vitor', texto: 'Muito alto' }, { uid: 'clara', texto: 'Chegou' }] });
    expect(comComentarioTrocado(o, 0, 'Pedi hoje')).toBe('Pedir aplicações @obs{clara|2026-12-11T11:20Z} Pedi hoje @obs{vitor} Muito alto @obs{clara} Chegou');
    expect(comComentarioTrocado(o, 1, '')).toBe('Pedir aplicações @obs{clara|2026-12-11T11:20Z} Já pedi @obs{clara} Chegou');
    expect(observacoesDaConta(comAutor(o, 'vitor')).porPessoa.map(x => x.texto)).toEqual(['Pedir aplicações', 'Já pedi', 'Muito alto', 'Chegou']);
  });
  it('a de antes continua sem autor, e a marca escrita à mão não vira outra pessoa', () => {
    expect(observacoesDaConta('não zera')).toEqual({ semAutor: 'não zera', porPessoa: [] });
    expect(comComentario('', 'vitor', 'oi @obs{clara} tchau')).toBe('@obs{vitor} oi tchau');
  });
  it('vai e volta pela descrição, sem cortar a do outro e com o responsável da linha', () => {
    const o = comComentario(comComentario('', 'u1', 'a'.repeat(290)), 'u2', 'b'.repeat(290));
    const conta = contaDoItem('Revisar 10101 Caixa (1,00 D)')!;
    const item = separar(juntar('', [{ feito: false, texto: itemComObservacao(conta, o), quem: 'u9' }])).itens[0];
    expect(item.quem).toBe('u9');
    expect(observacoesDaConta(contaDoItem(item.texto)!.observacao).porPessoa.map(x => x.texto.length)).toEqual([290, 290]);
  });
});

describe('o balancete importado de novo (11/12/2026)', () => {
  it('tira o check e põe o saldo novo; o comentário, o responsável e os outros itens ficam', () => {
    const antes = juntar('Livre', [{ feito: true, texto: 'Revisar 10101 Caixa (1,00 D): @obs{u1} Muito alto', quem: 'u9' }, { feito: true, texto: 'Ligar' }, { feito: true, texto: 'Revisar 999 Sumiu (2,00 C)' }]);
    const r = separar(comBalanceteNovo(antes, [{ codigo: '10101', nome: 'Caixa', valor: 50, dc: 'D' }]));
    expect(r.texto).toBe('Livre');
    expect(r.itens).toMatchObject([{ feito: false, texto: 'Revisar 10101 Caixa (50,00 D): @obs{u1} Muito alto', quem: 'u9' }, { feito: true, texto: 'Ligar' }, { feito: false, texto: 'Revisar 999 Sumiu (2,00 C)' }]);
  });
});

describe('quem fez o quê no checklist (11/12/2026)', () => {
  const antes = '- [ ] Revisar 10101 Caixa (1,00 D): ver\n- [x] Revisar 11003 Banco (2,00 D)';
  it('uma linha por mudança, sem a marca de quem escreveu', () => {
    expect(mudancasDoChecklist(antes, '- [x] Revisar 10101 Caixa (1,00 D): ver @obs{u1} Muito alto\n- [x] Revisar 11003 Banco (2,00 D)'))
      .toEqual(['Marcou 10101 Caixa', 'Observou em 10101 Caixa: Muito alto']);
    expect(mudancasDoChecklist(antes, '- [ ] Revisar 10101 Caixa (1,00 D): ver\n- [ ] Ligar')).toEqual(['Incluiu Ligar', 'Tirou 11003 Banco']);
    expect(mudancasDoChecklist(antes, '- [ ] Revisar 10101 Caixa (1,00 D): @obs{u1} ver @obs{u1} subiu\n- [x] Revisar 11003 Banco (2,00 D)')).toEqual(['Observou em 10101 Caixa: subiu']);
    expect(mudancasDoChecklist(antes, antes)).toEqual([]);
  });
  it('quem marcou por último; desmarcou, some', () => {
    const h = [{ por: 'Clara', em: '1', texto: 'Marcou 10101 Caixa' }, { por: 'Clara', em: '2', texto: 'Marcou 11003 Banco' }, { por: 'Vitor', em: '3', texto: 'Desmarcou 11003 Banco' }];
    expect([...quemMarcou(h)]).toEqual([['10101 Caixa', { por: 'Clara', em: '1' }]]);
  });
});

describe('os feitos descem e somem em 24 horas (11/12/2026)', () => {
  it('pendentes em cima, feitos embaixo, e o marcado há mais de um dia fora da vista', () => {
    const agora = Date.parse('2026-12-11T12:00:00Z');
    const itens = [{ feito: true, texto: 'a' }, { feito: false, texto: 'b' }, { feito: true, texto: 'c' }, { feito: true, texto: 'd' }];
    const quando: Record<string, string> = { a: '2026-12-10T11:00:00Z', c: '2026-12-10T13:00:00Z', d: '' };
    const o = emOrdem(itens, x => quando[x.texto] ?? '', agora);
    expect(o.pendentes.map(x => x.i)).toEqual([1]);
    expect(o.feitos.map(x => x.i)).toEqual([2, 3]);
    expect(o.sumidos.map(x => x.i)).toEqual([0]);
  });
});

describe('quando o comentário sem a hora foi escrito', () => {
  const h = [
    { por: 'Clara', em: '2026-12-11T11:00Z', texto: 'Mudou a descrição' },
    { por: 'Vitor', em: '2026-12-11T12:00Z', texto: 'Observou em 80155 Serraria: Pedir' },
    { por: 'Vitor', em: '2026-12-11T13:00Z', texto: 'Mudou a descrição' },
  ];
  it('a linha do histórico; senão, a última mudança da descrição de quem escreveu', () => {
    expect(quandoComentou(h, { item: '80155 Serraria', texto: 'Pedir', autor: 'Vitor' })).toBe('2026-12-11T12:00Z');
    expect(quandoComentou(h, { item: '80155 Serraria', texto: 'Já pedi', autor: 'Clara' })).toBe('2026-12-11T11:00Z');
  });
  it('do criador que nunca mudou, a criação; de outra pessoa, não se sabe', () => {
    expect(quandoComentou([], { item: 'x', texto: 'y', autor: 'Vitor', criadaEm: '2026-12-01T10:00Z' })).toBe('2026-12-01T10:00Z');
    expect(quandoComentou(h, { item: 'x', texto: 'y', autor: 'Felipe' })).toBe('');
  });
});

describe('o grupo de contas no checklist (a sintética de título)', () => {
  const conta = (codigo: string, nome: string) => ({ conta: { codigo, nome, valor: 10, dc: 'D' as const }, grupo: '9000 CLIENTES' });
  it('o título vai numa linha antes do grupo e volta igual', () => {
    const itens = [{ feito: false, texto: 'Solto' }, { feito: true, texto: 'A', grupo: '9000 CLIENTES' }, { feito: false, texto: 'B', quem: 'u1', grupo: '9000 CLIENTES' }, { feito: false, texto: 'Fim' }];
    const d = juntar('Oi', itens);
    expect(d).toBe('Oi\n\n- [ ] Solto\n:: 9000 CLIENTES\n- [x] A\n- [ ] B @{u1}\n::\n- [ ] Fim');
    expect(separar(d)).toEqual({ texto: 'Oi', itens });
  });
  it('a conta que já estava vai para o grupo com o check e a observação', () => {
    const r = comContasEmGrupo([{ feito: true, texto: 'Revisar 1 Ana (10,00 D): ok' }, { feito: false, texto: 'Outro' }], [conta('1', 'Ana'), conta('2', 'Bia')]);
    expect(r).toEqual([{ feito: false, texto: 'Outro' }, { feito: true, texto: 'Revisar 1 Ana (10,00 D): ok', grupo: '9000 CLIENTES' }, { feito: false, texto: 'Revisar 2 Bia (10,00 D)', grupo: '9000 CLIENTES' }]);
  });
});

describe('quemObservou (de quem é o comentário, pelo histórico)', () => {
  const h = [
    { por: 'Vitor', texto: 'Observou em 10101 Caixa: Abaixar para ficar parecido' },
    { por: 'Clara', texto: 'Observou em 10101 Caixa: Já pedi' },
    { por: 'Clara', texto: 'Observou em 10101 Caixa: Abaixar para ficar parecido' },
    { por: 'Vitor', texto: 'Observou em 10101 Caixa: Abaixar para ficar parecido' },
  ];
  it('os nomes de quem escreveu esse texto nesse item, o mais recente primeiro', () => {
    expect(quemObservou(h, '10101 Caixa', 'Abaixar para ficar parecido')).toEqual(['Vitor', 'Clara']);
    expect(quemObservou(h, '10101 Caixa', 'Já pedi')).toEqual(['Clara']);
  });
  it('sem linha no histórico (ou de outro item), ninguém', () => {
    expect(quemObservou(h, '11002 Banco', 'Já pedi')).toEqual([]);
    expect(quemObservou([], '10101 Caixa', 'Já pedi')).toEqual([]);
  });
});

describe('o comentário escrito ao importar o balancete leva a marca de quem escreveu (17/12/2026)', () => {
  it('a marca não é cortada, mesmo com o item comprido, e a conta volta com o autor certo', () => {
    const longo = 'x'.repeat(MAIOR_ITEM);
    const obs = comComentario('', 'uidDoVitor', longo, '2026-12-17T12:00Z');
    const item = itemDaConta({ codigo: '10101', nome: 'Caixa', valor: 100, dc: 'D' }, obs);
    expect(item).toContain('@obs{uidDoVitor|2026-12-17T12:00Z}');
    const volta = observacoesDaConta(contaDoItem(item)!.observacao);
    expect(volta.semAutor).toBe('');
    expect(volta.porPessoa).toHaveLength(1);
    expect(volta.porPessoa[0].uid).toBe('uidDoVitor');
  });
  it('um comentário curto sai com a marca e a conta continua lendo o texto', () => {
    const item = itemDaConta({ codigo: '11002', nome: 'Banco', valor: 5, dc: 'C' }, comComentario('', 'u1', 'Perguntar o gerente', '2026-12-17T12:00Z'));
    const c = contaDoItem(item)!;
    expect(observacoesDaConta(c.observacao).porPessoa[0]).toMatchObject({ uid: 'u1', texto: 'Perguntar o gerente' });
  });
});

describe('juntarDescricoes: a descrição mudada por duas pessoas ao mesmo tempo', () => {
  const lista = (...l: string[]) => l.join('\n');
  const partida = lista('Fechar o mês', '', '- [ ] um', '- [ ] dois');

  it('o check de quem faz fica, com o item que quem criou incluiu', () => {
    const minha = lista('Fechar o mês', '', '- [ ] um', '- [ ] dois', '- [ ] tres'), banco = lista('Fechar o mês', '', '- [x] um', '- [ ] dois');
    const junta = juntarDescricoes(partida, minha, banco);
    expect(junta).toBe(lista('Fechar o mês', '', '- [x] um', '- [ ] dois', '- [ ] tres'));
    expect(mudancasDoChecklist(banco, junta)).toEqual(['Incluiu tres']);
  });
  it('só um lado mudou: a descrição dele, sem tirar nem pôr', () => {
    const outra = partida + '\n\n* [X] solto ';
    expect(juntarDescricoes(partida, outra, partida)).toBe(outra);
    expect(juntarDescricoes(partida, partida, outra)).toBe(outra);
  });
  it('marcar e desmarcar dos dois lados, o texto livre de quem mudou e o item tirado', () => {
    expect(juntarDescricoes(partida, partida.replace('[ ] dois', '[x] dois'), partida.replace('[ ] um', '[x] um').replace('mês', 'ano')))
      .toBe(lista('Fechar o ano', '', '- [x] um', '- [x] dois'));
    expect(juntarDescricoes(partida, partida.replace('mês', 'dia'), partida.replace('mês', 'ano'))).toContain('Fechar o dia');
    expect(juntarDescricoes(partida, lista('Fechar o mês', '', '- [ ] dois'), partida.replace('[ ] dois', '[x] dois'))).toBe(lista('Fechar o mês', '', '- [x] dois'));
    // tirado no banco não volta por causa de um check
    expect(juntarDescricoes(partida, partida.replace('[ ] um', '[x] um'), lista('Fechar o mês', '', '- [ ] dois'))).toBe(lista('Fechar o mês', '', '- [ ] dois'));
  });
  it('os de nome repetido casam pela ordem', () => {
    const p = lista('- [ ] ligar', '- [ ] ligar');
    expect(juntarDescricoes(p, lista('- [ ] ligar', '- [x] ligar'), lista('- [x] ligar', '- [ ] ligar'))).toBe(lista('- [x] ligar', '- [x] ligar'));
  });
  it('o item incluído fica no lugar dele, e a ordem que a pessoa mudou vale', () => {
    expect(juntarDescricoes(partida, lista('Fechar o mês', '', '- [ ] um', '- [ ] meio', '- [ ] dois'), partida.replace('[ ] dois', '[x] dois')))
      .toBe(lista('Fechar o mês', '', '- [ ] um', '- [ ] meio', '- [x] dois'));
    expect(juntarDescricoes(partida, lista('Fechar o mês', '', '- [ ] dois', '- [ ] um'), partida.replace('[ ] um', '[x] um')))
      .toBe(lista('Fechar o mês', '', '- [ ] dois', '- [x] um'));
  });
  it('na conta, os comentários dos dois ficam', () => {
    const conta = (feito: string, obs: string) => '- [' + feito + '] Revisar 10101 Caixa (10,00 D)' + (obs ? ': ' + obs : '');
    const antes = '@obs{u1|2026-12-01T10:00Z} olhar';
    expect(juntarDescricoes(conta(' ', antes), conta(' ', antes + ' @obs{u1|2026-12-02T10:00Z} de novo'), conta('x', antes + ' @obs{u2|2026-12-02T11:00Z} conferido')))
      .toBe(conta('x', antes + ' @obs{u1|2026-12-02T10:00Z} de novo @obs{u2|2026-12-02T11:00Z} conferido'));
  });
});
