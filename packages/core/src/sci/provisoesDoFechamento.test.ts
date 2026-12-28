// O fechamento do período: os casos em que saía lançamento ou valor errado sem aviso (28/12/2026). Dados fictícios.
import { describe, expect, it } from 'vitest';
import { fechamentoDoPeriodo, ladoDaProvisao, provisoesDaConta, type LancamentoDaConsulta } from './index';

const l = (data: string, debito: string, credito: string, valor: number, complemento = '', extra: Partial<LancamentoDaConsulta> = {}): LancamentoDaConsulta => ({
  data, debito, credito, valor, historico: '', complemento, documento: '', tipo: '', participanteD: '', participanteC: '', lancadoEm: '', alteradoEm: '', ...extra,
});
const base = { caixa: '5', banco: '7', historicoPagamento: '813', historicoRecebimento: '478', de: '2026-01', ate: '2026-12' };
const fornecedores = { codigo: '148', classificacao: '02.1.1.02.001', nome: 'Fornecedores' };
const simples = { codigo: '200', classificacao: '02.1.1.03.001', nome: 'SIMPLES a Pagar' };
const saida = (data: string, valor: number, historico = 'PAG') => ({ data, valor: -valor, historico });

describe('a linha do extrato que já está lançada no SCI', () => {
  it('não paga outra provisão', () => {
    const ls = [l('2026-09-05', '300', '148', 100000, 'NF 1'), l('2026-10-05', '300', '148', 100000, 'NF 2'), l('2026-10-09', '148', '7', 100000)];
    const f = fechamentoDoPeriodo(ls, [fornecedores], { ...base, extrato: [saida('2026-10-09', 100000)] });
    expect(f.pagamentos.map(x => x.pelo)).toEqual(['caixa']);
    expect(f.movimentoNoBanco).toBe(0);
  });

  it('não aparece como sem conta, uma para um: a segunda igual fica livre', () => {
    const ls = [l('2026-10-09', '702', '7', 3500)];
    const f = fechamentoDoPeriodo(ls, [fornecedores], { ...base, extrato: [saida('2026-10-09', 3500, 'Tarifa 1'), saida('2026-10-09', 3500, 'Tarifa 2')] });
    expect(f.extratoSemProvisao.map(e => e.historico)).toEqual(['Tarifa 2']);
  });

  it('o sentido conta: a entrada lançada no SCI não usa a saída', () => {
    const f = fechamentoDoPeriodo([l('2026-10-09', '7', '300', 3500)], [fornecedores], { ...base, extrato: [saida('2026-10-09', 3500)] });
    expect(f.extratoSemProvisao).toHaveLength(1);
  });

  it('o principal e os juros lançados separados somam a linha do extrato', () => {
    const ls = [
      l('2026-09-05', '300', '148', 100000, 'NF 2', { documento: '2' }),
      l('2026-10-09', '148', '7', 100000, '', { documento: '1' }),
      l('2026-10-09', '999', '7', 2000, 'Multa e juros', { documento: '1' }),
    ];
    const f = fechamentoDoPeriodo(ls, [fornecedores], { ...base, juros: '999', extrato: [saida('2026-10-09', 102000)] });
    expect(f.extratoSemProvisao).toHaveLength(0);
  });
});

describe('os valores iguais antes dos com acréscimo, entre todas as contas', () => {
  it('multa e juros de uma conta não toma a saída exata de outra', () => {
    const ls = [l('2026-10-05', '300', '148', 100000, 'NF'), l('2026-10-05', '284', '200', 120000, 'DAS')];
    const f = fechamentoDoPeriodo(ls, [fornecedores, simples], { ...base, juros: '999', extrato: [saida('2026-10-20', 120000)] });
    expect(f.pagamentos.map(x => [x.conta.codigo, x.pelo, x.acrescimo?.valor ?? 0])).toEqual([['148', 'caixa', 0], ['200', 'banco', 0]]);
  });

  it('a deixada em aberto não segura a linha', () => {
    const ls = [l('2026-10-05', '284', '200', 120000, 'DAS'), l('2026-10-05', '300', '148', 120000, 'NF')];
    const f = fechamentoDoPeriodo(ls, [simples, fornecedores], {
      ...base, extrato: [saida('2026-10-20', 120000)], deixarAbertas: new Set(['200|2026-10-05|120000||DAS']),
    });
    expect(f.pagamentos.map(x => [x.conta.codigo, x.pelo])).toEqual([['148', 'banco']]);
    expect(f.abertas.map(x => x.conta.codigo)).toEqual(['200']);
  });
});

describe('estoques, aplicações e tributos a compensar não são conta a receber', () => {
  it('não têm provisão; clientes e cartões continuam', () => {
    for (const c of ['01.1.2.05.002', '01.1.2.06.001', '01.1.2.07.001', '01.1.2.09.001', '01.1.2.11.001']) expect(ladoDaProvisao(c), c).toBeNull();
    for (const c of ['01.1.2.01.001', '01.1.2.02.001', '01.1.2.03.001', '01.1.2.04.001']) expect(ladoDaProvisao(c), c).toBe('debito');
  });
});

describe('o pagamento quita a provisão do mesmo participante e documento', () => {
  it('o pago do participante 77 não quita a NF do 45', () => {
    const ls = [
      l('2026-09-01', '300', '148', 50000, 'NF 1', { participanteC: '45', documento: '1' }),
      l('2026-09-02', '300', '148', 50000, 'NF 2', { participanteC: '77', documento: '2' }),
      l('2026-09-10', '148', '5', 50000, '', { participanteD: '77' }),
    ];
    const f = fechamentoDoPeriodo(ls, [fornecedores], base);
    expect(f.pagamentos.map(x => [x.lancamento.participanteD, x.lancamento.documento])).toEqual([['45', '1']]);
  });

  it('pelo documento, e na quitação em ordem pelo participante', () => {
    const porDocumento = provisoesDaConta([
      l('2026-09-01', '300', '148', 50000, '', { documento: '1' }), l('2026-09-02', '300', '148', 50000, '', { documento: '2' }),
      l('2026-09-10', '148', '5', 50000, '', { documento: '2' }),
    ], '148', '02.1.1.02.001')!;
    expect(porDocumento.meses[0].provisoes.map(x => x.aberto)).toEqual([50000, 0]);
    const emParte = provisoesDaConta([
      l('2026-09-01', '300', '148', 50000, '', { participanteC: '45' }), l('2026-09-02', '300', '148', 80000, '', { participanteC: '77' }),
      l('2026-09-10', '148', '5', 30000, '', { participanteD: '77' }),
    ], '148', '02.1.1.02.001')!;
    expect(emParte.meses[0].provisoes.map(x => x.aberto)).toEqual([50000, 50000]);
  });
});

describe('a conta redutora', () => {
  it('a apropriação de encargos não vira pagamento; o empréstimo continua', () => {
    const contas = [
      { codigo: '687', classificacao: '02.1.2.01.006', nome: '(-)Encargos Financeiros a Apropriar' },
      { codigo: '645', classificacao: '02.2.1.01.004', nome: '(-) Encargos Financeiros' },
      { codigo: '153', classificacao: '02.1.2.01.001', nome: 'Empréstimos' },
    ];
    const ls = [l('2026-01-10', '687', '153', 1200000), l('2026-10-31', '500', '687', 100000), l('2026-10-31', '500', '645', 100000)];
    const f = fechamentoDoPeriodo(ls, contas, base);
    expect(f.pagamentos.map(x => x.conta.codigo)).toEqual(['153']);
  });
});
