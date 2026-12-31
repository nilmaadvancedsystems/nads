import { describe, expect, it } from 'vitest';
import type { NotaDoSieg } from '../tarefas/sieg';
import { arquivoDaRelacao } from './chegada';
import { comOsItens, destinosDoPedido, divideANota, ehDestinoDasNotas, entradasDoMes, erroDaDestinacao, faltaDestinar, itensDaEntrada, itensLivres, juntarDestinos, lerEntradasDoEspelho, linhasDeDestino, nomeDoDestinoDasNotas, notaDestinada, quantidadeDoItem, quantidadeLivre, quantidadesParciais, valorDoItem, pedidosDeDestino, valorDosItens, destinosDoResto, fecharComOResto, passoDaQuantidade, podeDividir, porDestino, quantidadeDaNota, quantidadeDoDestino, resumoDoMes, saldoDaNota, type Destinacao, type NotaDeEntrada } from './destinosDasNotas';

const chave = (n: number) => '3126110000000000019155001' + String(n).padStart(9, '0') + '1000000010';
const sieg = (n: number, mais: Partial<NotaDoSieg> = {}) => ({ tipo: 'NF-e', chave: chave(n), numero: String(n), serie: '1', data: '10/11/2026', emitente: { doc: '00000000000191', nome: 'FORNECEDOR ' + n }, destinatario: { doc: '', nome: '' }, valor: 100, ...mais }) as NotaDoSieg;
const nota: NotaDeEntrada = { chave: chave(1), data: '10/11/2026', numero: '1', fornecedor: 'FORNECEDOR 1', valor: 110, itens: [{ nome: 'ARROZ', valor: 60 }, { nome: 'SABAO', valor: 30 }, { nome: 'PAPEL', valor: 10 }] };
const parte = (destino: Destinacao['destino'], valor: number, itens: number[] = []): Destinacao => ({ destino, valor, itens });

describe('as notas de entrada do mês', () => {
  it('só NF-e recebida, sem cancelada nem repetida, da mais nova para a mais velha', () => {
    const l = entradasDoMes({ competencia: '2026-11', recebidas: [sieg(1), sieg(1), sieg(2, { cancelada: true }), sieg(3, { tipo: 'CT-e' }), sieg(4, { data: '28/11/2026' }), sieg(5, { valor: 0 })] });
    expect(l.map(n => n.numero)).toEqual(['4', '1']);
    expect(entradasDoMes(null)).toEqual([]);
  });
  it('os produtos saem do XML com o que custaram de verdade', () => {
    const xml = '<NFe><infNFe Id="NFe' + chave(1) + '"><det nItem="1"><prod><xProd>ARROZ &amp; CIA</xProd><vProd>50.00</vProd><vDesc>5.00</vDesc></prod><imposto><IPI><IPITrib><vIPI>2.50</vIPI></IPITrib></IPI></imposto></det></infNFe></NFe>';
    expect(itensDaEntrada(xml)).toEqual({ chave: chave(1), itens: [{ nome: 'ARROZ & CIA', valor: 47.5, quantidade: 0 }] });
    expect(itensDaEntrada('<x/>')).toBeNull();
    expect(comOsItens([{ ...nota, itens: [] }], new Map([[nota.chave, nota.itens]]))).toEqual([nota]);
  });
});

describe('a destinação', () => {
  it('a nota inteira para um destino não pede os itens', () => {
    expect(erroDaDestinacao(nota, [], { destino: 'revenda', valor: 110, itens: [] })).toBe('');
    expect(notaDestinada(nota, [parte('revenda', 110)])).toBe(true);
  });
  it('com mais de um destino, os itens são obrigatórios', () => {
    expect(erroDaDestinacao(nota, [], { destino: 'revenda', valor: 60, itens: [] })).toMatch(/marque quais itens/);
    expect(erroDaDestinacao(nota, [], { destino: 'revenda', valor: 60, itens: [0, 1, 2] })).toMatch(/marque quais itens/);
    expect(erroDaDestinacao(nota, [], { destino: 'revenda', valor: 60, itens: [0] })).toBe('');
    const partes = [parte('revenda', 60, [0])];
    expect(divideANota(nota, partes, 50)).toBe(true);
    expect(erroDaDestinacao(nota, partes, { destino: 'consumo', valor: 50, itens: [] })).toMatch(/marque quais itens/);
    expect(erroDaDestinacao(nota, partes, { destino: 'consumo', valor: 50, itens: [1, 2] })).toBe('');
  });
  it('a nota de um item só também se divide, com o mesmo item nos dois', () => {
    const um = { ...nota, itens: [{ nome: 'CIMENTO', valor: 110 }] };
    expect(erroDaDestinacao(um, [], { destino: 'revenda', valor: 80, itens: [0] })).toBe('');
    expect(erroDaDestinacao(um, [parte('revenda', 80, [0])], { destino: 'consumo', valor: 30, itens: [0] })).toBe('');
  });
  it('o resto dos erros', () => {
    expect(erroDaDestinacao(nota, [], { destino: '', valor: 110, itens: [] })).toBe('Escolha o destino.');
    expect(erroDaDestinacao(nota, [], { destino: 'consumo', valor: 0, itens: [] })).toBe('Marque o que vai para este destino.');
    expect(erroDaDestinacao({ ...nota, itens: [] }, [], { destino: 'consumo', valor: 0, itens: [] })).toBe('Informe o valor.');
    expect(erroDaDestinacao(nota, [parte('revenda', 60, [0])], { destino: 'consumo', valor: 50.01, itens: [1] })).toMatch(/passa do que falta/);
    expect(erroDaDestinacao({ ...nota, itens: [] }, [], { destino: 'consumo', valor: 50, itens: [] })).toMatch(/ainda estão chegando/);
  });
  it('o valor vem pronto: a soma dos itens, e os últimos levam o que falta (o frete vai junto)', () => {
    expect(valorDosItens(nota, [], [0, 1, 2])).toBe(110);
    expect(valorDosItens(nota, [], [0])).toBe(60);
    const partes = [parte('revenda', 60, [0])];
    expect(itensLivres(nota, partes)).toEqual([1, 2]);
    expect(valorDosItens(nota, partes, [1, 2])).toBe(50);
    expect(valorDosItens(nota, partes, [1])).toBe(30);
    expect(faltaDestinar(nota, partes)).toBe(50);
  });
});

describe('a quantidade de cada item', () => {
  const comQtd: NotaDeEntrada = { ...nota, itens: [{ nome: 'ARROZ', valor: 60, quantidade: 10, unidade: 'UN' }, { nome: 'QUEIJO', valor: 40, quantidade: 2.5, unidade: 'KG' }] };
  const seis: Destinacao = { ...parte('revenda', 36, [0]), quantidades: { 0: 6 } };
  it('sai do XML com a unidade', () => {
    const xml = '<NFe><infNFe Id="NFe' + chave(1) + '"><det nItem="1"><prod><xProd>QUEIJO</xProd><uCom>KG</uCom><qCom>2.5000</qCom><vProd>40.00</vProd></prod></det></infNFe></NFe>';
    expect(itensDaEntrada(xml)!.itens).toEqual([{ nome: 'QUEIJO', valor: 40, quantidade: 2.5, unidade: 'KG' }]);
    expect([quantidadeDoItem(comQtd.itens[0]), quantidadeDoItem(comQtd.itens[1]), quantidadeDoItem(nota.itens[0])]).toEqual(['10 un', '2,5 kg', '']);
  });
  it('o item se divide pela quantidade, e o resto continua livre', () => {
    expect(valorDosItens(comQtd, [], [0], { 0: 6 })).toBe(36);
    expect(valorDoItem({ itens: [{ nome: 'UM SO', valor: 15.99, quantidade: 1 }] }, [], 0, 1)).toBe(15.99);
    expect([valorDoItem(comQtd, [], 0), valorDoItem(comQtd, [seis], 0), valorDoItem(comQtd, [], 0, 3)]).toEqual([60, 24, 18]);
    expect(quantidadeLivre(comQtd, [seis], 0)).toBe(4);
    expect(itensLivres(comQtd, [seis])).toEqual([0, 1]);
    expect(valorDosItens(comQtd, [seis], [0], { 0: 4 })).toBe(24);
    expect(valorDosItens(comQtd, [seis], [0, 1], { 0: 4, 1: 2.5 })).toBe(74); // o que falta, com o frete
    expect(itensLivres(comQtd, [seis, { ...parte('consumo', 24, [0]), quantidades: { 0: 4 } }])).toEqual([1]);
    expect(quantidadesParciais(comQtd, [0, 1], { 0: 6, 1: 2.5 })).toEqual({ 0: 6 });
  });
  it('não deixa passar do que resta nem ficar sem número; parte de cada item vale como separar', () => {
    expect(erroDaDestinacao(comQtd, [seis], { destino: 'consumo', valor: 30, itens: [0], quantidades: { 0: 5 } })).toBe('De ARROZ só restam 4 un.');
    expect(erroDaDestinacao(comQtd, [], { destino: 'consumo', valor: 30, itens: [0], quantidades: { 0: 0 } })).toBe('Informe a quantidade de ARROZ.');
    expect(erroDaDestinacao(comQtd, [], { destino: 'consumo', valor: 50, itens: [0, 1], quantidades: { 0: 5, 1: 1.25 } })).toBe('');
  });
  it('vai no pedido, volta igual e a equipe lê', () => {
    const mudou = { [chave(1)]: [seis, { ...parte('consumo', 74, [0, 1]), quantidades: { 0: 4 } }] };
    const [p] = pedidosDeDestino(9999, '2026-11', mudou);
    expect(p.texto).toContain('R:3600:0:0x6000;C:7400:0-1:0x4000');
    expect(destinosDoPedido(p)!.mudou).toEqual(mudou);
    const juntos = juntarDestinos([comQtd], {}, mudou);
    expect(juntos).toEqual(mudou);
    expect(linhasDeDestino({ notas: [comQtd], destinos: juntos }).map(l => l.itens)).toEqual(['ARROZ (6 de 10 un)', 'ARROZ (4 de 10 un), QUEIJO (2,5 kg)']);
    expect(lerEntradasDoEspelho(JSON.parse(JSON.stringify({ notas: [comQtd], destinos: juntos })))).toEqual({ notas: [comQtd], destinos: juntos });
    expect(juntarDestinos([comQtd], {}, { [chave(1)]: [seis, { ...parte('consumo', 30, [0]), quantidades: { 0: 5 } }] })).toEqual({});
  });
});

describe('o saldo e o fechamento', () => {
  const comQtd: NotaDeEntrada = { ...nota, itens: [{ nome: 'ARROZ', valor: 60, quantidade: 10, unidade: 'UN' }, { nome: 'QUEIJO', valor: 40, quantidade: 2.5, unidade: 'KG' }] };
  const seis: Destinacao = { ...parte('revenda', 36, [0]), quantidades: { 0: 6 } };
  it('o menos e o mais param no inteiro e no que resta', () => {
    expect([passoDaQuantidade(2.5, 2.5, -1), passoDaQuantidade(2, 2.5, 1), passoDaQuantidade(0, 2.5, 1), passoDaQuantidade(1, 1, 1), passoDaQuantidade(1, 1, -1), passoDaQuantidade(0, 9, -1)]).toEqual([2, 2.5, 1, 1, 0, 0]);
  });
  it('desconta o que já foi e diz o que falta, na quantidade e no valor', () => {
    expect(quantidadeDaNota(comQtd)).toBe('10 un, 2,5 kg');
    expect(saldoDaNota(comQtd, [seis])).toEqual({ foi: 36, falta: 74, quantidadeQueFoi: '6 un', quantidadeQueFalta: '4 un, 2,5 kg', itens: [{ i: 0, quantidade: '4 un' }, { i: 1, quantidade: '2,5 kg' }], fechada: false });
    expect(saldoDaNota(comQtd, []).fechada).toBe(false);
  });
  it('o resto fecha a nota num clique, em outro destino ou somado no mesmo', () => {
    expect(destinosDoResto(comQtd, [seis])).toEqual(['revenda', 'consumo', 'servico', 'industrializacao', 'naoRecebida']);
    const outro = fecharComOResto(comQtd, [seis], 'consumo');
    expect(outro).toEqual([seis, { ...parte('consumo', 74, [0, 1]), quantidades: { 0: 4 } }]);
    expect(saldoDaNota(comQtd, outro)).toMatchObject({ falta: 0, itens: [], fechada: true });
    expect(outro.map(p => quantidadeDoDestino(comQtd, outro, p))).toEqual(['6 un', '4 un, 2,5 kg']);
    expect(juntarDestinos([comQtd], {}, { [chave(1)]: outro })).toEqual({ [chave(1)]: outro });
    expect(fecharComOResto(comQtd, [seis], 'revenda')).toEqual([parte('revenda', 110, [0, 1])]);
  });
  it('o valor todo com quantidade sobrando não passa: a nota ficaria sem a informação', () => {
    expect(erroDaDestinacao(comQtd, [], { destino: 'revenda', valor: 110, itens: [0, 1], quantidades: { 0: 6, 1: 2.5 } })).toBe('Ainda sobra 4 un de ARROZ, que não tem valor na nota. Mande junto.');
    expect(erroDaDestinacao(comQtd, [], { destino: 'revenda', valor: 110, itens: [0, 1], quantidades: { 0: 10, 1: 2.5 } })).toBe('');
    const salva = [{ ...parte('revenda', 110, [0, 1]), quantidades: { 0: 6 } }];   // salva antes desta conferência
    expect(saldoDaNota(comQtd, salva)).toMatchObject({ falta: 0, quantidadeQueFalta: '4 un', fechada: false });
    expect(destinosDoResto(comQtd, salva)).toEqual(['revenda']);
    expect(fecharComOResto(comQtd, salva, 'revenda')).toEqual([parte('revenda', 110, [0, 1])]);
  });
  it('só o valor sobrando soma num destino que a nota já tem', () => {
    const so = [parte('revenda', 60, [0]), parte('consumo', 40, [1])];
    expect(saldoDaNota(comQtd, so)).toMatchObject({ falta: 10, itens: [], fechada: false });
    expect(destinosDoResto(comQtd, so)).toEqual(['revenda', 'consumo']);
    expect(fecharComOResto(comQtd, so, 'consumo')[1]).toEqual(parte('consumo', 50, [1]));
  });
  it('produtos que somam mais que a nota entram na proporção dela, e a conta fecha', () => {
    const comDesconto = { ...comQtd, valor: 50 };
    expect(valorDosItens(comDesconto, [], [0])).toBe(30);
    expect(valorDosItens(comDesconto, [parte('revenda', 30, [0])], [1])).toBe(20);
  });
  it('só divide o que dá para separar: mais de um item, ou um com quantidade; sem os itens, a nota vai inteira', () => {
    const um = (quantidade?: number) => ({ ...nota, itens: [{ nome: 'CIMENTO', valor: 110, ...(quantidade ? { quantidade } : {}) }] });
    expect([nota, comQtd, um(24), um(), { ...nota, itens: [] }].map(n => podeDividir(n))).toEqual([true, true, true, false, false]);
    expect(podeDividir(nota, [parte('revenda', 90, [0, 1])])).toBe(false);   // resta um só, sem quantidade
    expect(podeDividir(nota, [parte('revenda', 60, [0])])).toBe(true);
  });
  it('o valor escrito à mão antes de 31/12/2026: o que resta entra na proporção do que falta, e a conta fecha', () => {
    const antes = [parte('revenda', 100, [0])];   // o arroz custa 60: sobram R$ 10 para R$ 40 de itens
    expect([valorDoItem(nota, antes, 1), valorDoItem(nota, antes, 2)]).toEqual([7.5, 2.5]);
    const d = { destino: 'consumo' as const, valor: valorDosItens(nota, antes, [1]), itens: [1] };
    expect(d.valor).toBe(7.5);
    expect(erroDaDestinacao(nota, antes, d)).toBe('');
    expect(valorDosItens(nota, [...antes, d], [2])).toBe(2.5);
  });
  it('o valor parcial numa nota sem os itens continua lá e fecha com o resto', () => {
    const semItens = { ...nota, itens: [] }, antes = [parte('revenda', 60)];
    expect(saldoDaNota(semItens, antes)).toMatchObject({ foi: 60, falta: 50, fechada: false });
    expect(destinosDoResto(semItens, antes)).toEqual(['revenda']);
    expect(fecharComOResto(semItens, antes, 'revenda')).toEqual([parte('revenda', 110)]);
  });
  it('o brinde não fica para trás nem vai sozinho', () => {
    const comBrinde = { ...nota, valor: 60, itens: [{ nome: 'ARROZ', valor: 60 }, { nome: 'BRINDE', valor: 0 }] };
    expect(erroDaDestinacao(comBrinde, [], { destino: 'revenda', valor: 60, itens: [0] })).toBe('Ainda sobra BRINDE, que não tem valor na nota. Mande junto.');
    expect(erroDaDestinacao(comBrinde, [], { destino: 'consumo', valor: 0, itens: [1] })).toMatch(/não tem valor na nota/);
  });
  it('o que foi salvo antes de a quantidade existir continua fechado, sem repetir a quantidade do item', () => {
    const um = { ...comQtd, itens: [{ nome: 'CIMENTO', valor: 110, quantidade: 24, unidade: 'UN' }] };
    const antigas = [parte('revenda', 80, [0]), parte('consumo', 30, [0])];
    expect(saldoDaNota(um, antigas).fechada).toBe(true);
    expect(antigas.map(p => quantidadeDoDestino(um, antigas, p))).toEqual(['', '']);
    expect(linhasDeDestino({ notas: [um], destinos: { [chave(1)]: antigas } }).map(l => l.itens)).toEqual(['Todos os itens', 'Todos os itens']);
    expect(saldoDaNota(comQtd, [parte('revenda', 110)])).toMatchObject({ fechada: true, quantidadeQueFalta: '' });
    expect(saldoDaNota(nota, [parte('revenda', 60, [0])])).toMatchObject({ falta: 50, quantidadeQueFalta: '', itens: [{ i: 1, quantidade: '' }, { i: 2, quantidade: '' }] });
    const duas = [parte('revenda', 60, [0]), parte('revenda', 30, [1]), parte('consumo', 20, [2])];
    expect(porDestino(nota, duas)).toEqual([parte('revenda', 90, [0, 1]), parte('consumo', 20, [2])]);
  });
  it('o que não chegou desconta do saldo, fecha a nota e soma à parte; a equipe lê "Não recebida"', () => {
    const faltou = fecharComOResto(comQtd, [seis], 'naoRecebida');
    expect(faltou[1]).toEqual({ ...parte('naoRecebida', 74, [0, 1]), quantidades: { 0: 4 } });
    expect(saldoDaNota(comQtd, faltou).fechada).toBe(true);
    expect(porDestino(comQtd, [...faltou].reverse()).map(p => p.destino)).toEqual(['revenda', 'naoRecebida']);
    const mudou = { [chave(1)]: faltou }, [p] = pedidosDeDestino(9999, '2026-11', mudou);
    expect(p.texto).toContain('R:3600:0:0x6000;N:7400:0-1:0x4000');
    const destinos = juntarDestinos([comQtd], {}, destinosDoPedido(p)!.mudou);
    expect(destinos).toEqual(mudou);
    expect(lerEntradasDoEspelho(JSON.parse(JSON.stringify({ notas: [comQtd], destinos })))!.destinos).toEqual(mudou);
    expect(linhasDeDestino({ notas: [comQtd], destinos }).map(l => [l.destino, l.valor, l.itens])).toEqual([['Revenda', 36, 'ARROZ (6 de 10 un)'], ['Não recebida', 74, 'ARROZ (4 de 10 un), QUEIJO (2,5 kg)']]);
    expect(resumoDoMes({ notas: [comQtd], destinos })).toEqual({ destinos: [{ destino: 'revenda', notas: 1, valor: 36 }], naoRecebidas: { notas: 1, valor: 74 }, total: 110, semDestino: 0, abertas: [], comSaldo: { notas: [], valor: 0 } });
    expect(erroDaDestinacao(nota, [], { destino: 'naoRecebida', valor: 110, itens: [] })).toBe('');   // a nota inteira
  });
  it('o mês: o total por destino, o que está sem destino e as notas que não fecharam', () => {
    const outra = { ...nota, chave: chave(2), valor: 100 }, vazia = { ...nota, chave: chave(3), valor: 50 };
    expect(resumoDoMes({ notas: [comQtd, outra, vazia], destinos: { [chave(1)]: [seis], [chave(2)]: [parte('consumo', 60, [0]), parte('revenda', 40, [1, 2])] } })).toEqual({
      destinos: [{ destino: 'revenda', notas: 2, valor: 76 }, { destino: 'consumo', notas: 1, valor: 60 }], naoRecebidas: { notas: 0, valor: 0 }, total: 260, semDestino: 124, abertas: [chave(1), chave(3)],
      comSaldo: { notas: [chave(1)], valor: 74 },   // a que nem começou não é saldo
    });
  });
});

describe('o pedido', () => {
  it('vai e volta igual, com os itens em faixas', () => {
    const mudou = { [chave(1)]: [parte('revenda', 60.35, [0, 1, 2, 5]), parte('industrializacao', 49.65, [3])], [chave(2)]: [] };
    const [p, ...resto] = pedidosDeDestino(9999, '2026-11', mudou);
    expect(resto).toEqual([]);
    expect(p.texto).toContain('R:6035:0-2.5;I:4965:3');
    expect(destinosDoPedido(p)).toEqual({ codigo: 9999, competencia: '2026-11', mudou });
  });
  it('muitas notas viram mais de um pedido, cada um dentro do limite da caixa', () => {
    const mudou = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [chave(i + 1), [parte('consumo', 100)]]));
    const ps = pedidosDeDestino(9999, '2026-11', mudou);
    expect(ps.length).toBeGreaterThan(1);
    expect(ps.every(p => p.texto.length <= 4000)).toBe(true);
    expect(Object.assign({}, ...ps.map(p => destinosDoPedido(p)!.mudou))).toEqual(mudou);
  });
  it('outro pedido não é de destino, e o torto não passa', () => {
    expect(destinosDoPedido({ tipo: 'documento', titulo: 'Outro', texto: 'destinos:1:2026-11' })).toBeNull();
    expect(destinosDoPedido({ tipo: 'documento', titulo: 'DESTINO DAS NOTAS', texto: 'destinos:x:2026-11' })).toBeNull();
    expect(pedidosDeDestino(0, '2026-11', { [chave(1)]: [] })).toEqual([]);
  });
});

describe('o que o robô junta e a equipe lê', () => {
  it('troca a nota inteira, tira a vazia e recusa o que não fecha', () => {
    const antes = { [chave(1)]: [parte('revenda', 110)] };
    expect(juntarDestinos([nota], antes, { [chave(1)]: [parte('consumo', 60, [0]), parte('revenda', 50, [1, 2])] })[chave(1)]).toHaveLength(2);
    expect(juntarDestinos([nota], antes, { [chave(1)]: [] })).toEqual({});
    expect(juntarDestinos([nota], antes, { [chave(1)]: [parte('consumo', 111)] })).toEqual(antes);
    expect(juntarDestinos([nota], antes, { [chave(1)]: [parte('consumo', 60), parte('revenda', 50, [1])] })).toEqual(antes);
    expect(juntarDestinos([nota], antes, { [chave(9)]: [parte('consumo', 1)] })).toEqual(antes);
  });
  it('as linhas da equipe dizem os itens pelo nome', () => {
    const l = linhasDeDestino({ notas: [nota], destinos: { [chave(1)]: [parte('consumo', 40, [1, 2]), parte('revenda', 70, [0])] } });
    expect(l.map(x => [x.destino, x.valor, x.itens])).toEqual([['Consumo', 40, 'SABAO, PAPEL'], ['Revenda', 70, 'ARROZ']]);
  });
  it('o espelho volta igual, e o torto fica de fora', () => {
    const e = { notas: [nota], destinos: { [chave(1)]: [parte('servico', 110)] } };
    expect(lerEntradasDoEspelho(JSON.parse(JSON.stringify({ ...e, codigo: 9999 })))).toEqual(e);
    expect(lerEntradasDoEspelho({ notas: [{ chave: 'x' }], destinos: { a: 1 } })).toEqual({ notas: [], destinos: {} });
    expect(lerEntradasDoEspelho(null)).toBeNull();
  });
  it('o nome conta como o documento Entradas do mês', () => {
    const n = nomeDoDestinoDasNotas('2026-11');
    expect(ehDestinoDasNotas(n)).toBe(true);
    expect(arquivoDaRelacao(n)).toMatchObject({ item: 'entradas', competencia: '2026-11' });
  });
});
