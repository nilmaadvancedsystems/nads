import { describe, expect, it } from 'vitest';
import {
  arvoreDoBalancete, balanceteDeExemplo, balanceteDosPedacos, dadosDaCompetencia, filtrarContas, FORMATO_DO_BALANCETE, comLado, idsDasPartes, lerArquivoDoBalancete, razaoDaConta, totaisDoRazaoPorMes, reduzidaNaTela,
  resumoDoBalancete, saldoNaTela, totaisDoBalancete, variacaoDaConta, type ContaDoBalancete,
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

  it('a árvore mostra só o que está embaixo de grupos abertos, com a profundidade e se tem filhos', () => {
    const tudo = arvoreDoBalancete(ex.contas, () => true);
    expect(tudo).toHaveLength(ex.contas.length);
    expect(tudo.find(l => l.conta.classificador === '1')).toMatchObject({ fundo: 0, temFilhos: true, aberta: true });
    expect(tudo.find(l => l.conta.classificador === '1.1.1.01.001')).toMatchObject({ fundo: 4, temFilhos: false, aberta: false });
    // até o nível 2: os grupos de nível 1 abertos, o resto fechado
    const ate2 = arvoreDoBalancete(ex.contas, c => c.nivel < 2);
    expect(ate2.map(l => l.conta.classificador)).toEqual(['1', '1.1', '1.2', '2', '2.1', '2.3', '3', '3.1', '4', '4.1']);
    // fechou o ativo: some tudo de baixo dele, mesmo o que estava aberto
    const semAtivo = arvoreDoBalancete(ex.contas, c => c.classificador !== '1');
    expect(semAtivo.filter(l => l.conta.classificador.startsWith('1')).map(l => l.conta.classificador)).toEqual(['1']);
    // na busca, a lista sem os grupos: a profundidade conta só o que está nela
    const busca = arvoreDoBalancete(filtrarContas(ex.contas, { todas: false, busca: 'caixa' }), () => true);
    expect(busca.map(l => [l.conta.classificador, l.fundo])).toEqual([['1.1.1.01', 0], ['1.1.1.01.001', 1]]);
  });

  it('a variação do saldo: pelo tamanho, com subir ruim no passivo e na despesa', () => {
    const c = (classificador: string, saldoAnterior: number, saldoAtual: number) => ({ ...conta('1.1.1.01.001'), classificador, saldoAnterior, saldoAtual }) as ContaDoBalancete;
    expect(variacaoDaConta(c('1.1', -1000, -1100))).toEqual({ pct: 10, subirEhRuim: false });
    expect(variacaoDaConta(c('2.1', 1000, 1100))).toEqual({ pct: 10, subirEhRuim: true });
    expect(variacaoDaConta(c('4.1', -100, -50))).toEqual({ pct: -50, subirEhRuim: true });
    expect(variacaoDaConta(c('3.1', 0, 1800))).toEqual({ pct: null, subirEhRuim: false });
    expect(variacaoDaConta(c('1.2', -8000, -8000)).pct).toBeNull();
  });

  it('o resumo: ativo, passivo sem o PL, PL e o resultado do período, e o ativo fecha com o resto', () => {
    const r = resumoDoBalancete(ex.contas);
    expect(r.ativo).toEqual({ anterior: 11500, atual: 12350 });
    expect(r.passivo).toEqual({ anterior: 2400, atual: 2600, semPl: true });
    expect(r.pl).toEqual({ anterior: 9100, atual: 9100 });
    expect(r.resultado).toEqual({ receitas: 1800, despesas: 1150, valor: 650 });
    expect(r.passivo!.atual + r.pl!.atual + r.resultado!.valor).toBe(r.ativo!.atual);
    // um plano sem PL nem contas de resultado
    const curto = resumoDoBalancete(ex.contas.filter(x => !x.classificador.startsWith('2.3') && Number(x.classificador[0]) < 3));
    expect(curto.passivo?.semPl).toBe(false);
    expect([curto.pl, curto.resultado]).toEqual([null, null]);
  });

  it('o grupo escolhido nos números do topo: ativo, passivo (com o PL) ou resultado', () => {
    const primeiras = (grupo: 'ativo' | 'passivo' | 'resultado') => [...new Set(filtrarContas(ex.contas, { todas: true, busca: '', grupo }).map(c => c.classificador[0]))];
    expect(primeiras('ativo')).toEqual(['1']);
    expect(primeiras('passivo')).toEqual(['2']);
    expect(primeiras('resultado')).toEqual(['3', '4']);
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
