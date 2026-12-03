import { describe, expect, it } from 'vitest';
import {
  balanceteDeExemplo, balanceteDosPedacos, dadosDaCompetencia, filtrarContas, FORMATO_DO_BALANCETE, lerArquivoDoBalancete, razaoDaConta, saldoNaTela, totaisDoBalancete,
} from './alterdataBalancete';

const ex = balanceteDeExemplo(292);
const conta = (classificador: string) => ex.contas.find(c => c.classificador === classificador)!;

describe('balancete do Alterdata', () => {
  it('soma os totais só das analíticas, e a partida dobrada fecha', () => {
    expect(totaisDoBalancete(ex.contas)).toEqual({ debito: -1150, credito: 1150, diferenca: 0 });
  });

  it('o razão começa no saldo anterior e termina no saldo atual de cada analítica (débito negativo)', () => {
    for (const c of ex.contas.filter(x => x.tipo === 1)) {
      const linhas = razaoDaConta(c, ex.lancamentos);
      expect(linhas.length ? linhas[linhas.length - 1].saldo : c.saldoAnterior).toBe(c.saldoAtual);
    }
    const caixa = razaoDaConta(conta('1.1.1.01.001'), ex.lancamentos);
    expect(caixa.map(x => [x.ehDebito, x.saldo, x.contrapartida?.classificador])).toEqual([[true, -1500, '2.1.1.01.001'], [false, -1200, '1.1.1.02.001']]);
  });

  it('esconde as contas zeradas e busca sem acento', () => {
    expect(filtrarContas(ex.contas, { todas: false, busca: '' })).toHaveLength(ex.contas.length - 1);
    expect(filtrarContas(ex.contas, { todas: true, busca: 'DISPONÍVEL' }).map(c => c.classificador)).toEqual(['1.1.1']);
  });

  it('inverte o sinal do saldo só na conta marcada', () => {
    expect(saldoNaTela({ inverteSinal: 0 }, -10)).toBe(-10);
    expect(saldoNaTela({ inverteSinal: 1 }, -10)).toBe(10);
    expect(Object.is(saldoNaTela({ inverteSinal: 1 }, 0), 0)).toBe(true);
  });

  it('usa os dados do mês e, sem eles, os do ano', () => {
    const ano = { ...ex, competencia: '2026' };
    expect(dadosDaCompetencia([ano, ex], '2026-09')).toBe(ex);
    expect(dadosDaCompetencia([ano, ex], '2026-08')).toBe(ano);
    expect(dadosDaCompetencia([ano, ex], '2025-09')).toBeNull();
  });

  it('lê o arquivo gerado e deixa de fora o que não é do contrato', () => {
    const sujo = { formato: FORMATO_DO_BALANCETE, ...ex, lancamentos: [{ ...ex.lancamentos[0], complemento: 'nome de alguém' }] };
    const lido = lerArquivoDoBalancete('\uFEFF' + JSON.stringify(sujo));
    expect(lido.contas).toEqual(ex.contas);
    expect(lido.lancamentos[0]).toEqual(ex.lancamentos[0]);
  });

  it('recusa o arquivo que não é do balancete ou tem número faltando', () => {
    expect(() => lerArquivoDoBalancete('x')).toThrow('.json');
    expect(() => lerArquivoDoBalancete('{"contas":[]}')).toThrow('não é um balancete');
    const furado = { formato: FORMATO_DO_BALANCETE, ...ex, contas: [{ ...ex.contas[0], debito: null }] };
    expect(() => lerArquivoDoBalancete(JSON.stringify(furado))).toThrow('número inválido');
  });

  it('junta os pedaços da geração do documento, fora de ordem, e recusa quando falta um', () => {
    const json = JSON.stringify({ formato: FORMATO_DO_BALANCETE, ...ex });
    const b64 = Buffer.from(json, 'utf8').toString('base64');
    const meio = Math.floor(b64.length / 2);
    const cabeca = { codigo: 292, competencia: ex.competencia, geradoEm: 'agora', partes: 2 };
    const pedacos = [
      { n: 1, geradoEm: 'agora', dados: b64.slice(meio) },
      { n: 2, geradoEm: 'antes', dados: 'sobra' },
      { n: 0, geradoEm: 'agora', dados: b64.slice(0, meio) },
    ];
    expect(balanceteDosPedacos(cabeca, pedacos).contas).toEqual(ex.contas);
    expect(() => balanceteDosPedacos(cabeca, pedacos.slice(0, 2))).toThrow('faltam pedaços');
    expect(() => balanceteDosPedacos({ ...cabeca, codigo: 1 }, pedacos)).toThrow('outra empresa');
  });
});
