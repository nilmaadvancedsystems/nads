import { describe, expect, it } from 'vitest';
import { casarComprovantes, lerComprovante, type ComprovanteDoLancatudo } from './regras/comprovantes';
import { configVazia } from './regras/mudancas';
import { montarRegistro } from './regras/registro';

// Os bugs do casamento do comprovante com a linha do extrato (17/12/2026).
const comp = (id: string, data: string, valor: number, extra: Partial<ComprovanteDoLancatudo> = {}): ComprovanteDoLancatudo =>
  ({ id, nome: id + '.pdf', data, valor, favorecido: '', documento: '', tipo: 'pix', em: '', por: '', ...extra });
const ids = (m: Map<string, ComprovanteDoLancatudo>) => Object.fromEntries([...m].map(([k, c]) => [k, c.id]));

describe('casamento: os bugs de 17/12/2026', () => {
  it('B4: dois Pix de mesmo valor e dia, cada um na linha que tem o nome do favorecido', () => {
    const linhas = [
      { chave: 'joao', data: '2026-09-05', valor: -10000, historico: 'PIX EMIT JOAO SILVA' },
      { chave: 'maria', data: '2026-09-05', valor: -10000, historico: 'PIX EMIT MARIA SOUZA' },
    ];
    const m = casarComprovantes(linhas, [
      comp('MARIA', '2026-09-05', 10000, { favorecido: 'MARIA SOUZA' }),
      comp('JOAO', '2026-09-05', 10000, { favorecido: 'JOAO SILVA' }),
    ]);
    expect(ids(m)).toEqual({ joao: 'JOAO', maria: 'MARIA' });
  });

  it('B4: o CPF/CNPJ do comprovante no histórico também desempata', () => {
    const linhas = [
      { chave: 'x', data: '2026-09-05', valor: -10000, historico: 'PIX EMIT 11222333000144' },
      { chave: 'y', data: '2026-09-05', valor: -10000, historico: 'PIX EMIT 55666777000188' },
    ];
    const m = casarComprovantes(linhas, [
      comp('Y', '2026-09-05', 10000, { documento: '55666777000188' }),
      comp('X', '2026-09-05', 10000, { documento: '11222333000144' }),
    ]);
    expect(ids(m)).toEqual({ x: 'X', y: 'Y' });
  });

  it('B2: o boleto pago casa com a saída, não com a entrada de mesmo valor', () => {
    const linhas = [
      { chave: 'entrada', data: '2026-09-05', valor: 125000 },
      { chave: 'saida', data: '2026-09-06', valor: -125000 },
    ];
    expect(ids(casarComprovantes(linhas, [comp('bol', '2026-09-05', 125000, { tipo: 'boleto' })]))).toEqual({ saida: 'bol' });
    expect(ids(casarComprovantes(linhas, [comp('darf', '2026-09-05', 125000, { tipo: 'guia' })]))).toEqual({ saida: 'darf' });
  });

  it('B2: o comprovante que não diz o sentido continua casando com os dois lados', () => {
    expect(ids(casarComprovantes([{ chave: 'entrada', data: '2026-09-05', valor: 125000 }], [comp('pix', '2026-09-05', 125000)]))).toEqual({ entrada: 'pix' });
    expect(ids(casarComprovantes([{ chave: 'saida', data: '2026-09-05', valor: -125000 }], [comp('pix', '2026-09-05', 125000)]))).toEqual({ saida: 'pix' });
  });

  it('B1: o comprovante sem data não rouba a linha do que tem data', () => {
    const linhas = [{ chave: 'a', data: '2026-09-05', valor: -5000 }];
    const m = casarComprovantes(linhas, [comp('semData', '', 5000), comp('comData', '2026-09-05', 5000)]);
    expect(ids(m)).toEqual({ a: 'comData' });
  });

  it('B1: o sem data fica com o que sobrar', () => {
    const linhas = [{ chave: 'a', data: '2026-09-05', valor: -5000 }, { chave: 'b', data: '2026-09-25', valor: -5000 }];
    const m = casarComprovantes(linhas, [comp('semData', '', 5000), comp('comData', '2026-09-05', 5000)]);
    expect(ids(m)).toEqual({ a: 'comData', b: 'semData' });
  });

  it('B3: casa o máximo possível, não só o par mais perto primeiro', () => {
    const linhas = [{ chave: 'd4', data: '2026-09-04', valor: -5000 }, { chave: 'd7', data: '2026-09-07', valor: -5000 }];
    const m = casarComprovantes(linhas, [comp('A', '2026-09-05', 5000), comp('B', '2026-09-02', 5000)]);
    expect(ids(m)).toEqual({ d4: 'B', d7: 'A' });
  });

  it('B3: a janela de 3 dias continua valendo', () => {
    const linhas = [{ chave: 'd9', data: '2026-09-09', valor: -5000 }];
    expect(casarComprovantes(linhas, [comp('B', '2026-09-02', 5000)]).size).toBe(0);
  });

  // a revisão da correção (17/12/2026)
  it('B4 pela tela: montarRegistro põe cada comprovante na linha com o nome dele', () => {
    const dados = {
      extrato: [
        { data: '2026-09-05', valor: -10000, historico: 'PIX EMIT JOAO SILVA' },
        { data: '2026-09-05', valor: -10000, historico: 'PIX EMIT MARIA SOUZA' },
      ],
      razaoDoMes: [], modelos: [], razaoInvertido: false,
    };
    const ls = montarRegistro({
      dados, banco: 'sicoob', contaDoBanco: '10503', config: configVazia(), decisoes: {}, plano: null,
      comprovantes: [comp('MARIA', '2026-09-05', 10000, { favorecido: 'MARIA SOUZA' }), comp('JOAO', '2026-09-05', 10000, { favorecido: 'JOAO SILVA' })],
    });
    expect(ls.map(l => l.comprovante?.id)).toEqual(['JOAO', 'MARIA']);
  });

  it('B2: o "das" de "Informações das partes" não faz do Pix uma guia', () => {
    const lido = lerComprovante(['Comprovante de transferência Pix', 'Valor R$ 100,00', 'Data 05/09/2026', 'De: JOAO SILVA', 'Informações das partes'].join('\n'))!;
    expect(lido.tipo).toBe('pix');
    expect(lerComprovante(['DAS - Documento de Arrecadação do Simples Nacional', 'Valor total R$ 100,00', 'Pago em 05/09/2026'].join('\n'))!.tipo).toBe('guia');
    expect(lerComprovante(['Comprovante de pagamento DAS', 'Valor R$ 100,00', 'Pago em 05/09/2026'].join('\n'))!.tipo).toBe('guia');
  });

  it('B2: o boleto (ou a guia) lido errado ainda casa com a entrada quando não há saída', () => {
    // a liquidação de título recebido vem como "boleto" sem o recebido; e há comprovantes gravados com o tipo errado
    const linhas = [{ chave: 'entrada', data: '2026-09-05', valor: 10000 }];
    expect(ids(casarComprovantes(linhas, [comp('bol', '2026-09-05', 10000, { tipo: 'boleto' })]))).toEqual({ entrada: 'bol' });
    expect(ids(casarComprovantes(linhas, [comp('guia', '2026-09-05', 10000, { tipo: 'guia' })]))).toEqual({ entrada: 'guia' });
  });

  it('desempenho: 300 Pix de mesmo valor no mês casam rápido', () => {
    const linhas = Array.from({ length: 300 }, (_, i) => ({ chave: 'l' + i, data: '2026-09-' + String(1 + (i % 28)).padStart(2, '0'), valor: -1000 }));
    // as mesmas datas das linhas, embaralhadas (7 e 300 primos entre si): dá para casar todos
    const cs = Array.from({ length: 300 }, (_, i) => comp('c' + i, linhas[(i * 7) % 300].data, 1000));
    const t = performance.now();
    const m = casarComprovantes(linhas, cs);
    expect(m.size).toBe(300);
    // folgado (17/12/2026): com a máquina carregada, 250 ms falhava; 2 s ainda pega a volta do algoritmo lento (ordem de grandeza)
    expect(performance.now() - t).toBeLessThan(2000);
  });
});
