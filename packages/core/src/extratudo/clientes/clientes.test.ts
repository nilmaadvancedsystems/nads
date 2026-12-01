import { describe, expect, it } from 'vitest';
import {
  adiantamentoNoDinamico, emprestimosNoDinamico, emprestimoBancario, resultadoErradoNoDinamico, tipoDoRazao, razoesPedidos, contaDoTipoNoDinamico, mesesFaltandoNoRazao, conferirFechamento, dinamicoCompletoDeTeste, assinaturaDoEnvio, clientesDoDinamico, comBalancete, conferidosQuePassam, credores, credoresNoPeriodo, dinamicoDeTeste, docDoDocumento, lerBalanceteDinamico, razaoComPendencia, situacaoDe, textoDaMensagem,
} from './index';

// o formato do balancete dinâmico do Alterdata (292, bdinamico.xls)
const ROWS = [
  ['Código', 'Classificação', 'Descrição', 'Saldo Anterior', '07/2026', '08/2026'],
  ['1', '1', 'ATIVO', '1249894.75', '2622767.24', '2902895.66'],
  ['00120', '1.1.2.02', 'CLIENTES', '323140.06', '622741.24', '165611.29'],
  ['12006', '1.1.2.02.006', 'MERCEARIA P  F LTDA  EPP', '0.00', '839.33', '2353.98'],
  ['12013', '1.1.2.02.012', 'BRAZIL E AMORIM SUPERMERCADOS LTDA', '2001.28', '2786.35', '0.00'],
  ['12014', '1.1.2.02.013', 'AMORIM SUPERMERCADOS LTDA', '991.69', '519.87', '-150.00'],
  ['10101', '1.1.1.01.001', 'Caixa Geral', '104937.05', '1171815.62', '1904284.71'],
];

describe('clientes (a etapa Clientes da Tarefa)', () => {
  it('lê o dinâmico e acha as contas de cliente no mês (as analíticas debaixo de CLIENTES)', () => {
    const d = lerBalanceteDinamico(ROWS);
    expect(d.meses).toEqual(['2026-07', '2026-08']);
    const c = clientesDoDinamico(d, '2026-08');
    expect(c.map(x => [x.codigo, x.nome, x.saldo])).toEqual([['12006', 'MERCEARIA P F LTDA EPP', 2353.98], ['12013', 'BRAZIL E AMORIM SUPERMERCADOS LTDA', 0], ['12014', 'AMORIM SUPERMERCADOS LTDA', -150]]);
    expect(() => lerBalanceteDinamico([['a', 'b']])).toThrow(/cabeçalho/);
  });
  it('o credor no dinâmico ou no balancete atual é a prioridade', () => {
    const c = comBalancete(clientesDoDinamico(lerBalanceteDinamico(ROWS), '2026-08'), {
      12006: { codigo: '12006', nome: 'M', dc: 'C', grupo: 'Ativo', valor: 10 },
    });
    expect(credores(c).map(x => x.codigo)).toEqual(['12006', '12014']);
  });
  // um razão importado com um só item (Vitor, 07/10/2026: o Conferido é só do razão: nota em aberto ou pagamento solto)
  const razaoCom = (status: 'aberto' | 'pagamento' | 'devolucao', interno = false) => ({
    arquivo: 'x.xls', notas: [], saldo: 10, devolucoes: 0, duplicadas: [],
    itens: [{ data: '2026-08-05', nf: status === 'aberto' ? '1' : '', descricao: '', valor: 10, status, ...(interno ? { interno } : {}) }],
  });
  it('a situação: zerado é Ok, com saldo é Pendente; Conferido só pelo razão (nota em aberto ou pagamento solto)', () => {
    const [m, b] = clientesDoDinamico(lerBalanceteDinamico(ROWS), '2026-08');
    expect([situacaoDe(m), situacaoDe(b)]).toEqual(['pendente', 'ok']);
    // o conferido manual de antes (sem razão) não vale mais
    expect(situacaoDe(m, { nome: '', saldo: 0, situacao: 'conferido' })).toBe('pendente');
    expect(situacaoDe(m, { nome: '', saldo: 0, situacao: 'pendente', razao: razaoCom('aberto') })).toBe('conferido');
    expect(situacaoDe(m, { nome: '', saldo: 0, situacao: 'pendente', razao: razaoCom('pagamento') })).toBe('conferido');
    // só devolução, ou só a duplicidade (que é do escritório): não é o que perguntar ao cliente
    expect(situacaoDe(m, { nome: '', saldo: 0, situacao: 'pendente', razao: razaoCom('devolucao') })).toBe('pendente');
    expect(razaoComPendencia(razaoCom('pagamento', true))).toBe(false);
    // a nota quitada pelas baixas aceitas: Ok; com saldo ainda, continua Conferido (15/10/2026)
    const r = razaoCom('aberto');
    const chave = r.itens[0].data + '|' + r.itens[0].nf + '|' + r.itens[0].valor.toFixed(2) + '|aberto';
    const baixa = (centavos: number) => ({ [chave]: [{ data: '2026-08-20', valor: centavos, historico: 'PIX', banco: 'Banco' }] });
    expect(situacaoDe(m, { nome: '', saldo: 0, situacao: 'conferido', razao: r, baixas: baixa(Math.round(r.itens[0].valor * 100)) })).toBe('ok');
    expect(situacaoDe(m, { nome: '', saldo: 0, situacao: 'conferido', razao: r, baixas: baixa(1) })).toBe('conferido');
    // o Ok é do sistema: a conta zerada é Ok mesmo com razão; um Ok marcado antes não vale para quem tem saldo
    expect([situacaoDe(b, { nome: '', saldo: 0, situacao: 'conferido', razao: razaoCom('aberto') }), situacaoDe(m, { nome: '', saldo: 0, situacao: 'ok' })]).toEqual(['ok', 'pendente']);
  });
  it('os conferidos pelo razão passam para o mês seguinte; o conferido manual, não', () => {
    const ant = docDoDocumento({ contas: { 12006: { nome: 'M', saldo: 10, situacao: 'conferido', obs: 'NF 1', razao: razaoCom('aberto') }, 12014: { nome: 'C', saldo: 5, situacao: 'conferido' }, 12013: { nome: 'B', saldo: 0, situacao: 'ok' }, x: { situacao: 'outra' } } });
    expect(Object.keys(ant.contas)).toEqual(['12006', '12013', '12014']);
    expect(Object.keys(conferidosQuePassam(ant, { contas: {} }))).toEqual(['12006']);
    expect(conferidosQuePassam(ant, { contas: { 12006: { nome: 'M', saldo: 0, situacao: 'ok' } } })).toEqual({});
  });
  it('a mensagem com a lista dos conferidos', () => {
    const t = textoDaMensagem('{empresa} {mes}: {lista}', 'FITO', '08/2026', [{ codigo: '1', nome: 'M', saldo: 1234.5, obs: 'NF 9' }]);
    expect(t).toBe('FITO 08/2026: • M — R$ 1.234,50 — NF 9');
  });
});

describe('dinamicoDeTeste', () => {
  it('traz os clientes do mês, com ou sem credores', () => {
    const sem = clientesDoDinamico(dinamicoDeTeste('2026-01', false), '2026-01');
    expect(sem.length).toBe(8);
    expect(credores(sem)).toEqual([]);
    const com = dinamicoDeTeste('2026-01', true);
    expect(com.meses).toEqual(['2025-12', '2026-01']);
    expect(credores(clientesDoDinamico(com, '2026-01')).length).toBe(2);
  });
});

describe('credoresNoPeriodo', () => {
  it('os clientes credores em algum mês até o da etapa, com o saldo mês a mês', () => {
    const d = lerBalanceteDinamico(ROWS);
    expect(credoresNoPeriodo(d, '2026-08')).toEqual([
      { codigo: '12014', nome: 'AMORIM SUPERMERCADOS LTDA', saldos: [{ mes: '2026-07', saldo: 519.87 }, { mes: '2026-08', saldo: -150 }] },
    ]);
    expect(credoresNoPeriodo(d, '2026-07')).toEqual([]);
  });
});

describe('o avançar trava até mandar o que vai ser questionado (08/10/2026)', () => {
  it('a assinatura: as contas com linhas adicionadas, em qualquer ordem; sem nada, vazia; guardada no documento do mês', () => {
    const a = assinaturaDoEnvio([{ codigo: '12006', perguntar: ['b', 'a'] }, { codigo: '12013' }]);
    expect(a).toBe('12006=a,b');
    expect(assinaturaDoEnvio([{ codigo: '12006', perguntar: ['a', 'b'] }])).toBe(a);
    expect(assinaturaDoEnvio([{ codigo: '12006', perguntar: ['a'] }])).not.toBe(a);
    expect(assinaturaDoEnvio([])).toBe('');
    expect(docDoDocumento({ contas: {}, enviado: a }).enviado).toBe(a);
    expect('enviado' in docDoDocumento({ contas: {} })).toBe(false);
  });
});

describe('adiantamento a fornecedores e de clientes no dinâmico (15/10/2026)', () => {
  const linha = (descricao: string, saldos: Record<string, number>) => ({ codigo: '1', classificacao: '1.1.4.01', descricao, saldoAnterior: 0, saldos });
  it('com saldo no mês ou no de antes, entra; sem a conta ou zerada, não; só os meses que o dinâmico tem', () => {
    const d = { meses: ['2026-01', '2026-02', '2026-03'], linhas: [linha('ADIANTAMENTO A FORNECEDORES', { '2026-01': 0, '2026-02': 500, '2026-03': 0 })] };
    expect(adiantamentoNoDinamico(d, ['2026-01', '2026-02', '2026-03', '2026-04'], 'fornecedores')).toEqual({ cobertos: ['2026-01', '2026-02', '2026-03'], com: ['2026-02', '2026-03'] });
    const sem = { meses: ['2026-01'], linhas: [linha('CLIENTES', { '2026-01': 100 }), linha('Adiantamentos a Fornecedores', { '2026-01': 0 })] };
    expect(adiantamentoNoDinamico(sem, ['2026-01'], 'fornecedores').com).toEqual([]);
    expect(adiantamentoNoDinamico({ meses: ['2026-01'], linhas: [linha('ADTO. A FORNECEDORES', { '2026-01': 10 })] }, ['2026-01'], 'fornecedores').com).toEqual(['2026-01']);
    // o de clientes olha a conta dele (a de fornecedores não conta)
    const ambos = { meses: ['2026-01'], linhas: [linha('ADIANTAMENTO DE CLIENTES', { '2026-01': -300 }), linha('ADIANTAMENTO A FORNECEDORES', { '2026-01': 0 })] };
    expect(adiantamentoNoDinamico(ambos, ['2026-01'], 'clientes').com).toEqual(['2026-01']);
    expect(adiantamentoNoDinamico(ambos, ['2026-01'], 'fornecedores').com).toEqual([]);
    expect(adiantamentoNoDinamico({ meses: ['2026-01'], linhas: [linha('CLIENTES', { '2026-01': 100 })] }, ['2026-01'], 'clientes').com).toEqual([]);
  });
});

describe('empréstimos no dinâmico (15/10/2026)', () => {
  const linha = (classificacao: string, descricao: string, saldos: Record<string, number>) => ({ codigo: '1', classificacao, descricao, saldoAnterior: 0, saldos });
  it('só o bancário: o de terceiros e o mútuo não entram (19/10/2026)', () => {
    const d = { meses: ['2026-01'], linhas: [
      linha('2.1.1.04', 'EMPRESTIMOS E FINANCIAMENTOS', { '2026-01': -9000 }),
      linha('2.1.1.04.001', 'Banco Exemplo - Empréstimos', { '2026-01': 0 }),
      linha('2.1.1.04.002', 'Empréstimo de Terceiros', { '2026-01': -5000 }),
      linha('2.1.1.04.003', 'EMPRESA EXEMPLO - Empréstimo Mútuo', { '2026-01': -4000 }),
    ] };
    expect(emprestimosNoDinamico(d, ['2026-01']).com).toEqual([]);
    expect(['2.1.1.04.001', '2.1.1.04.002', '2.1.1.04.003'].map(c => emprestimoBancario(d, d.linhas.find(l => l.classificacao === c)!))).toEqual([true, false, false]);
  });
  it('só o do Passivo com saldo; o empréstimo a sócios do Ativo e os juros não contam', () => {
    const d = { meses: ['2026-01', '2026-02'], linhas: [
      linha('1.1.5.01', 'EMPRESTIMOS A SOCIOS', { '2026-01': 900, '2026-02': 900 }),
      linha('2.1.3', 'EMPRÉSTIMOS E FINANCIAMENTOS', { '2026-01': 0, '2026-02': -5000 }),
      linha('4.2.1.01', 'JUROS SOBRE EMPRESTIMOS', { '2026-01': 50, '2026-02': 50 }),
    ] };
    expect(emprestimosNoDinamico(d, ['2026-01', '2026-02'])).toEqual({ cobertos: ['2026-01', '2026-02'], com: ['2026-02'] });
    expect(emprestimosNoDinamico({ meses: ['2026-01'], linhas: [d.linhas[0], d.linhas[2]] }, ['2026-01']).com).toEqual([]);
    // o cheque especial não é empréstimo, mesmo debaixo do grupo (a sintética soma ele)
    const cheque = { meses: ['2026-08'], linhas: [linha('2.1.1.04', 'EMPRESTIMOS BANCARIOS', { '2026-08': -6000 }), linha('2.1.1.04.001', 'Banco Teste - Cheque Especial', { '2026-08': -6000 })] };
    expect(emprestimosNoDinamico(cheque, ['2026-08']).com).toEqual([]);
    const contrato = { meses: ['2026-08'], linhas: [...cheque.linhas, linha('2.1.1.04.002', 'Banco Teste - Capital de giro', { '2026-08': -1000 })] };
    expect(emprestimosNoDinamico(contrato, ['2026-08']).com).toEqual(['2026-08']);
  });
});

describe('despesas credoras e receitas devedoras no dinâmico (16/10/2026)', () => {
  const linha = (classificacao: string, descricao: string, saldos: Record<string, number>) => ({ codigo: classificacao, classificacao, descricao, saldoAnterior: 0, saldos });
  const d = { meses: ['2026-01', '2026-02'], linhas: [
    linha('3', 'RECEITAS', {}), linha('3.1.1', 'RECEITA BRUTA', {}),
    linha('3.1.1.01', 'Venda de Serviços', { '2026-01': -1000, '2026-02': 50 }),
    linha('3.1.2', '( - ) DEDUÇÕES RECEITA BRUTA', {}), linha('3.1.2.01', 'Simples Nacional', { '2026-01': 60, '2026-02': 120 }),
    linha('4', 'CUSTOS E DESPESAS', {}), linha('4.2.1', 'DESPESAS ADMINISTRATIVAS', {}),
    linha('4.2.1.01', 'Telefone', { '2026-01': 100, '2026-02': -20 }),
    linha('4.2.1.02', '(-) Devolução de Uso e Consumo', { '2026-01': -121, '2026-02': -121 }),
    linha('4.2.1.03', 'Água', { '2026-01': 30, '2026-02': 60 }),
  ] };
  it('a receita devedora e a despesa credora, por mês; as redutoras "(-)" e as deduções ficam de fora', () => {
    expect(resultadoErradoNoDinamico(d, ['2026-01', '2026-02']).map(x => [x.nome, x.tipo, x.meses])).toEqual([
      ['Venda de Serviços', 'receita', [{ mes: '2026-02', saldo: 50 }]],
      ['Telefone', 'despesa', [{ mes: '2026-02', saldo: 20 }]],
    ]);
  });

  it('o grupo "Receitas e despesas": manda o subgrupo mais perto da conta (10/11/2026)', () => {
    const linha = (classificacao: string, descricao: string, saldo: number) => ({ codigo: classificacao, classificacao, descricao, saldoAnterior: 0, saldos: { '2026-01': saldo } });
    const misto = { meses: ['2026-01'], linhas: [
      linha('3', 'RECEITAS E DESPESAS', 0), linha('3.1', 'RECEITAS OPERACIONAIS BRUTAS', 0), linha('3.1.1', 'Venda de Produtos', 40),
      linha('3.6', 'CUSTO NA ATIVIDADE', 0), linha('3.6.1', 'Compra de Insumos a prazo', 500), linha('3.6.2', 'Frete sobre Compras', -30),
      linha('3.9', 'APURACAO DE RESULTADO', 0), linha('3.9.1', 'Exercicio Corrente', 900),
    ] };
    expect(resultadoErradoNoDinamico(misto, ['2026-01']).map(x => [x.nome, x.tipo])).toEqual([['Venda de Produtos', 'receita'], ['Frete sobre Compras', 'despesa']]);
  });
});

describe('de que é o razão, pelo dinâmico (16/10/2026)', () => {
  const linha = (codigo: string, classificacao: string, descricao: string) => ({ codigo, classificacao, descricao, saldoAnterior: 0, saldos: { '2026-01': 1 } });
  const d = { meses: ['2026-01'], linhas: [
    linha('5', '1.1.1', 'CAIXA'), linha('10101', '1.1.1.01', 'Caixa Geral'),
    linha('120', '1.1.2.01', 'CLIENTES'), linha('11512', '1.1.2.01.001', 'CLIENTE EXEMPLO LTDA'),
    linha('12401', '1.1.2.06.001', 'Adiantamento Salarial'),
    linha('300', '2.1.1.01', 'FORNECEDORES'), linha('20001', '2.1.1.01.001', 'FORNECEDOR EXEMPLO'),
    linha('52001', '2.1.1.02.001', 'Salários a Pagar'), linha('52003', '2.1.1.02.003', 'INSS a Recolher'),
    linha('52004', '2.1.1.02.004', 'FGTS a Recolher'), linha('60005', '2.1.1.02.005', 'Pro-labore a Pagar'),
    linha('54010', '2.1.1.03.010', 'Simples Nacional a Recolher'), linha('2104', '2.1.1.04', 'EMPRESTIMOS BANCARIOS'),
    linha('21041', '2.1.1.04.001', 'Banco Exemplo - Capital de giro'), linha('21042', '2.1.1.04.002', 'Banco Exemplo - Cheque Especial'),
    linha('99999', '4.2.1.01', 'Telefone'),
  ] };
  it('cada código na sua etapa; o cheque especial e a despesa, em nenhuma', () => {
    expect(['10101', '11512', '12401', '20001', '52001', '52003', '52004', '60005', '54010', '21041', '21042', '99999', '777'].map(c => tipoDoRazao(d, c)))
      .toEqual(['caixa', 'cliente', 'adiantamento-salarial', 'fornecedor', 'salarios', 'inss', 'fgts', 'prolabore', 'simples', 'emprestimo', null, null, null]);
  });
  it('os razões pedidos (19/10/2026): só as analíticas que alguma etapa usa, na ordem das etapas, sem clientes e fornecedores', () => {
    expect(razoesPedidos(d).map(r => r.codigo + ' ' + r.tipo)).toEqual([
      '10101 caixa', '12401 adiantamento-salarial', '21041 emprestimo', '52001 salarios', '52003 inss', '52004 fgts', '60005 prolabore', '54010 simples',
    ]);
    // a conta parada (sem saldo nem movimento) não é pedida
    const parada = { ...d, linhas: d.linhas.map(l => (l.codigo === '54010' ? { ...l, saldos: { '2026-01': 0 } } : l)) };
    expect(razoesPedidos(parada).some(r => r.codigo === '54010')).toBe(false);
  });
  it('a conta do tipo para o botão Vitor (01/12/2026, a 581): a analítica, não a sintética "SALARIOS A PAGAR" de cima', () => {
    const din = { meses: ['2026-01'], linhas: [
      linha('00214', '2.1.3.04', 'OBRIGACOES SOCIAIS'), linha('21401', '2.1.3.04.001', 'INSS a recolher'),
      linha('00215', '2.1.3.05', 'SALARIOS A PAGAR'), linha('21501', '2.1.3.05.001', 'Salários a pagar'),
    ] };
    expect(contaDoTipoNoDinamico(din, 'salarios')).toBe('21501');
    expect(contaDoTipoNoDinamico(din, 'inss')).toBe('21401');
    expect(contaDoTipoNoDinamico(din, 'fgts')).toBe('');
  });
  it('os meses que faltam no razão: o dinâmico mexeu e o razão não tem lançamento; o mês parado não falta', () => {
    const din = { meses: ['2026-01', '2026-02', '2026-03', '2026-04'], linhas: [
      { codigo: '52001', classificacao: '2.1.1.02.001', descricao: 'Salários a Pagar', saldoAnterior: -100, saldos: { '2026-01': -200, '2026-02': -200, '2026-03': -300, '2026-04': -150 } },
    ] };
    const razao = { lancamentos: [{ data: '2026-01-31' }, { data: '2026-04-30' }] };
    // janeiro e abril estão no razão; fevereiro não mexeu; março mexeu e não está
    expect(mesesFaltandoNoRazao(din, '52001', razao, ['2026-01', '2026-02', '2026-03', '2026-04'])).toEqual(['2026-03']);
    expect(mesesFaltandoNoRazao(din, '99999', razao, ['2026-03'])).toEqual([]);
  });
});

describe('o fechamento pelo dinâmico (16/10/2026)', () => {
  const linha = (codigo: string, classificacao: string, descricao: string, saldos: Record<string, number>) => ({ codigo, classificacao, descricao, saldoAnterior: 0, saldos });
  const certo = { meses: ['2026-01'], linhas: [
    linha('1', '1', 'ATIVO', { '2026-01': 1000 }), linha('10101', '1.1.1.01', 'Caixa Geral', { '2026-01': 1000 }),
    linha('2', '2', 'PASSIVO', { '2026-01': -1000 }), linha('52001', '2.1.1.02.001', 'Salários a Pagar', { '2026-01': -1000 }),
  ] };
  it('tudo certo: nenhuma pendência', () => {
    expect(conferirFechamento(certo, ['2026-01'])).toEqual([]);
  });
  it('o balancete que não fecha, o caixa credor e a obrigação devedora', () => {
    const errado = { meses: ['2026-01'], linhas: [
      linha('1', '1', 'ATIVO', { '2026-01': -200 }), linha('10101', '1.1.1.01', 'Caixa Geral', { '2026-01': -200 }),
      linha('2', '2', 'PASSIVO', { '2026-01': 150 }), linha('52001', '2.1.1.02.001', 'Salários a Pagar', { '2026-01': 150 }),
    ] };
    expect(conferirFechamento(errado, ['2026-01']).map(p => [p.id, p.contas.map(c => c.nome)])).toEqual([
      ['balancete', ['Diferença']], ['caixa', ['Caixa Geral']], ['passivo', ['Salários a Pagar']],
    ]);
  });
  it('o dinâmico completo de teste: certo, nada; com pendências, cada uma no seu lugar', () => {
    expect(conferirFechamento(dinamicoCompletoDeTeste(['2026-01', '2026-02'], false), ['2026-01', '2026-02'])).toEqual([]);
    expect(conferirFechamento(dinamicoCompletoDeTeste(['2026-01', '2026-02'], true), ['2026-01', '2026-02']).map(p => p.id))
      .toEqual(['clientes', 'adiantamento-salarial', 'passivo', 'despesas', 'receitas']);
  });
});
