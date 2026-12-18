// 17/12/2026: a lista do Drive em ordem natural e a gravação aos poucos dos comprovantes importados
import { describe, expect, it } from 'vitest';
import { foraDoMes, gravadorAosPoucos, porNomeNatural, porQueNaoLeu, rotuloDoMes } from './useComprovantesDoLancatudo';

// 17/12/2026: a janela do Drive mostrava "Agosto De 2026"
describe('rotuloDoMes', () => {
  it('só a primeira letra maiúscula, como o resto da tela', () => { expect(rotuloDoMes('2026-08')).toBe('Agosto de 2026'); });
});

describe('porNomeNatural', () => {
  it('ordena (1), (2), (10) e não (1), (10), (2)', () => {
    const nomes = ['Comprovante (10).pdf', 'Comprovante (2).pdf', 'Comprovante (1).pdf', 'Comprovante (11).pdf', 'Comprovante (3).pdf'];
    expect([...nomes].map(nome => ({ nome })).sort(porNomeNatural).map(a => a.nome))
      .toEqual(['Comprovante (1).pdf', 'Comprovante (2).pdf', 'Comprovante (3).pdf', 'Comprovante (10).pdf', 'Comprovante (11).pdf']);
  });
  it('ignora maiúsculas e acentos como o pt-BR', () => {
    expect([{ nome: 'pix b.pdf' }, { nome: 'Pix A.pdf' }].sort(porNomeNatural).map(a => a.nome)).toEqual(['Pix A.pdf', 'pix b.pdf']);
  });
});

describe('gravadorAosPoucos', () => {
  function montar(resposta = () => true) {
    let t = 0;
    const gravacoes: number[][] = [];
    const momentos: number[] = [];
    const esperas: number[] = [];
    const g = gravadorAosPoucos<number>(xs => { gravacoes.push(xs); momentos.push(t); return resposta(); }, 1000, () => t,
      async ms => { esperas.push(ms); t += ms; });
    return { g, gravacoes, momentos, esperas, andar: (ms: number) => { t += ms; } };
  }

  it('grava cada arquivo lido assim que dá (uma recarga no meio não perde os de antes)', async () => {
    const { g, gravacoes, andar } = montar();
    g.juntar([1]); andar(4000);
    g.juntar([2, 3]); andar(4000);
    expect(gravacoes).toEqual([[1], [2, 3]]);
    g.juntar([4]);
    await g.fim();
    expect(gravacoes).toEqual([[1], [2, 3], [4]]);
  });

  it('não grava mais de uma vez por segundo: junta os lidos rápidos e espera antes da última', async () => {
    const { g, gravacoes, momentos, esperas, andar } = montar();
    g.juntar([1]); andar(200);
    g.juntar([2]); andar(200);
    g.juntar([3]); andar(700);
    g.juntar([4]); andar(100);
    g.juntar([5]);
    await g.fim();
    expect(gravacoes).toEqual([[1], [2, 3, 4], [5]]);
    expect(esperas).toEqual([900]);
    for (let i = 1; i < momentos.length; i++) expect(momentos[i] - momentos[i - 1]).toBeGreaterThanOrEqual(1000);
  });

  it('sem nada na fila, o fim não grava', async () => {
    const { g, gravacoes } = montar();
    await g.fim();
    expect(gravacoes).toEqual([]);
  });

  it('se uma gravação não pôde (mudou o mês ou o banco), para: não grava mais nada', async () => {
    const { g, gravacoes, andar } = montar(() => false);
    g.juntar([1]); andar(2000);
    expect(g.parou).toBe(true);
    g.juntar([2]);
    await g.fim();
    expect(gravacoes).toEqual([[1]]);
  });
});

// 17/12/2026 (o laboratório, 363-S1): 36 comprovantes de janeiro e fevereiro entraram em março sem aviso
describe('foraDoMes', () => {
  const c = (nome: string, data: string) => ({ nome, data });
  it('avisa os de fora do mês, por arquivo, com as datas', () => {
    const r = foraDoMes([c('a.pdf', '2026-01-10'), c('a.pdf', '2026-02-20'), c('b.pdf', '2026-02-10'), c('c.pdf', '2026-03-10')], '2026-03');
    expect(r).toEqual([{ nome: 'a.pdf', quantos: 2, de: '2026-01-10', ate: '2026-02-20' }, { nome: 'b.pdf', quantos: 1, de: '2026-02-10', ate: '2026-02-10' }]);
  });
  it('a folga de 3 dias do casamento não gera aviso (31/01 pode casar com 02/02)', () => {
    expect(foraDoMes([c('a.pdf', '2026-02-26'), c('b.pdf', '2026-04-03')], '2026-03')).toEqual([]);
    expect(foraDoMes([c('a.pdf', '2026-02-25'), c('b.pdf', '2026-04-04')], '2026-03').map(g => g.nome)).toEqual(['a.pdf', 'b.pdf']);
  });
  it('sem data lida, nada a dizer', () => { expect(foraDoMes([c('a.pdf', '')], '2026-03')).toEqual([]); });
});

describe('porQueNaoLeu', () => {
  it('Pix rejeitado tem mensagem própria', () => {
    expect(porQueNaoLeu('COMPROVANTE PIX REJEITADO Valor 10,00')).toMatch(/rejeitado/i);
    expect(porQueNaoLeu('PIX NAO EFETUADO')).toMatch(/não efetuado/);
  });
  it('o resto continua "não achei o valor"', () => { expect(porQueNaoLeu('qualquer texto')).toMatch(/Não achei o valor/); });
  it('o extrato do banco na pasta de comprovantes: coloque em Extratos (18/12/2026)', () => {
    const extrato = ['Extrato de Conta Corrente', 'Agência 0001-9 Conta 12345-6', 'Saldo Anterior 0,00', '01/04 Pix - Recebido 10,00', '02/04 Tarifa 1,00', '03/04 Pix - Enviado 5,00'].join('\n');
    expect(porQueNaoLeu(extrato)).toMatch(/extrato do banco.*coloque em Extratos/);
  });
});
