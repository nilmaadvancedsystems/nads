import { describe, expect, it } from 'vitest';
import {
  balanceteDeExemplo, balanceteDosPedacos, dadosDaCompetencia, filtrarContas, FORMATO_DO_BALANCETE, comLado, idsDasPartes, lerArquivoDoBalancete, razaoDaConta, totaisDoRazaoPorMes, reduzidaNaTela,
  saldoNaTela, totaisDoBalancete,
} from './alterdataBalancete';

const ex = balanceteDeExemplo(292);
const conta = (classificador: string) => ex.contas.find(c => c.classificador === classificador)!;

describe('balancete do Alterdata', () => {
  it('soma os totais só das analíticas, e a partida dobrada fecha', () => {
    expect(totaisDoBalancete(ex.contas)).toEqual({ debito: -6200, credito: 6200, diferenca: 0 });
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

  it('junta os pedaços da versão do documento na ordem e recusa quando falta um', () => {
    const cabeca = {
      formato: FORMATO_DO_BALANCETE, codigo: 292, empresa: ex.empresa, competencia: ex.competencia, geradoEm: ex.geradoEm, origem: ex.origem,
      versao: 'v2', partes: { contas: 2, lancamentos: 1 },
    };
    expect(idsDasPartes(cabeca)).toEqual(['v2-contas-000', 'v2-contas-001', 'v2-lancamentos-000']);
    const pedacos = new Map([
      ['v2-lancamentos-000', JSON.stringify(ex.lancamentos)],
      ['v2-contas-001', JSON.stringify(ex.contas.slice(5))],
      ['v2-contas-000', JSON.stringify(ex.contas.slice(0, 5))],
      ['v1-contas-000', 'sobra'],
    ]);
    expect(balanceteDosPedacos(cabeca, pedacos)).toEqual(ex);
    expect(balanceteDosPedacos({ ...cabeca, alertaDados: 'saldo anterior não fecha' }, pedacos).alertaDados).toBe('saldo anterior não fecha');
    expect(balanceteDosPedacos({ ...cabeca, alertaDados: '' }, pedacos)).not.toHaveProperty('alertaDados');
    expect(() => balanceteDosPedacos({ ...cabeca, partes: { contas: 3, lancamentos: 1 } }, pedacos)).toThrow('faltam pedaços');
    expect(() => balanceteDosPedacos({ ...cabeca, versao: '' }, pedacos)).toThrow('sem a versão');
  });

  it('a conta sem código reduzido (negativo) mostra traço e a busca por número não a pega', () => {
    expect([reduzidaNaTela(-77), reduzidaNaTela(10101)]).toEqual(['—', '10101']);
    const sem = { ...conta('1.1.1.01.001'), reduzida: -98765 };
    expect(filtrarContas([sem], { todas: true, busca: '98765' })).toEqual([]);
    expect(filtrarContas([sem], { todas: true, busca: 'caixa' })).toEqual([sem]);
  });

  it('o exemplo fecha: cada grupo é a soma das de baixo e o saldo anterior e o atual somam zero', () => {
    const analiticas = ex.contas.filter(c => c.tipo === 1);
    for (const g of ex.contas.filter(c => c.tipo === 0)) {
      const debaixo = analiticas.filter(a => a.classificador.startsWith(g.classificador + '.'));
      expect(debaixo.reduce((t, a) => t + a.saldoAtual, 0)).toBeCloseTo(g.saldoAtual, 2);
    }
    expect(analiticas.reduce((t, a) => t + a.saldoAnterior, 0)).toBeCloseTo(0, 2);
    expect(analiticas.reduce((t, a) => t + a.saldoAtual, 0)).toBeCloseTo(0, 2);
    expect(ex.contas.map(c => c.classificador).indexOf('1.2')).toBeGreaterThan(ex.contas.map(c => c.classificador).indexOf('1.1.2.01.001'));
  });

  it('só o que mexeu: as contas com débito ou crédito no período', () => {
    const mexeram = filtrarContas(ex.contas, { todas: false, busca: '', soMovimento: true });
    expect(mexeram.map(c => c.classificador)).not.toContain('1.2.3.01.001'); // as máquinas só têm saldo
    expect(mexeram.map(c => c.classificador)).toContain('1.1.1.01.001');
    expect(filtrarContas(ex.contas, { todas: false, busca: 'aluguel', soMovimento: true }).map(c => c.reduzida)).toEqual([41201]);
  });

  it('até um nível: só as contas do nível escolhido para cima, como o balancete do Alterdata', () => {
    const ate2 = filtrarContas(ex.contas, { todas: false, busca: '', ateNivel: 2 });
    expect(ate2.map(c => c.classificador)).toEqual(['1', '1.1', '1.2', '2', '2.1', '2.3', '3', '3.1', '4', '4.1']);
    expect(filtrarContas(ex.contas, { todas: false, busca: '' })).toHaveLength(filtrarContas(ex.contas, { todas: false, busca: '', ateNivel: 0 }).length);
  });

  it('o valor com o lado, como nos relatórios: negativo é devedor', () => {
    expect(comLado(-1200)).toEqual({ valor: 1200, lado: 'D' });
    expect(comLado(950)).toEqual({ valor: 950, lado: 'C' });
    expect(comLado(0)).toEqual({ valor: 0, lado: '' });
    expect(comLado(-0.001)).toEqual({ valor: 0, lado: '' });
  });

  it('os totais do razão por mês: débitos, créditos e o saldo no fim de cada mês', () => {
    const caixa = conta('1.1.1.01.001');
    const outubro = [{ ...ex.lancamentos[0], chave: 'out1', data: '2026-10-04' }];
    const linhas = razaoDaConta(caixa, [...ex.lancamentos, ...outubro]);
    expect(totaisDoRazaoPorMes(linhas)).toEqual([
      { mes: '2026-09', debito: 500, credito: 300, saldo: -1200 },
      { mes: '2026-10', debito: 500, credito: 0, saldo: -1700 },
    ]);
    expect(totaisDoRazaoPorMes([])).toEqual([]);
  });
});
