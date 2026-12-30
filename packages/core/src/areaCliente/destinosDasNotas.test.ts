import { describe, expect, it } from 'vitest';
import type { NotaDoSieg } from '../tarefas/sieg';
import { arquivoDaRelacao } from './chegada';
import { comOsItens, destinosDoPedido, divideANota, ehDestinoDasNotas, entradasDoMes, erroDaDestinacao, faltaDestinar, itensDaEntrada, itensLivres, juntarDestinos, lerEntradasDoEspelho, linhasDeDestino, nomeDoDestinoDasNotas, notaDestinada, pedidosDeDestino, valorDosItens, type Destinacao, type NotaDeEntrada } from './destinosDasNotas';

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
    expect(itensDaEntrada(xml)).toEqual({ chave: chave(1), itens: [{ nome: 'ARROZ & CIA', valor: 47.5 }] });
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
    expect(erroDaDestinacao(nota, [], { destino: 'consumo', valor: 0, itens: [] })).toBe('Informe o valor.');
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
