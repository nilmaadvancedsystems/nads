import { describe, expect, it } from 'vitest';
import { conta, empresa, nota, servico } from './__legado__/fixtures';
import { adaptarServicos, aoSair, desvincularConta, tirarDaCategoria, gravarLancVista, gravarVerificacao, importarNotas, marcarMesSemNotas, marcarNaoContabil, vincularConta } from './acoes';
import { naturezasSemConta } from './regras/empresa';
import { verifChave } from './regras/conciliacao';
import { FILTRO_MOVIMENTO_VAZIO } from './tipos';

const agora = new Date(2026, 8, 28, 10, 0, 0);

describe('aoSair', () => {
  it('"Apagar ao sair" ligado: tira o balancete e registra exclusão automática', () => {
    const e = empresa({ contas: [conta('1', 'Caixa'), conta('2', 'Banco')] });
    const x = aoSair(e, agora);
    expect(x.contas).toEqual([]);
    expect(x.importHistorico).toEqual([{ ts: agora.toISOString(), tipo: 'Balancete', qtd: 2, acao: 'excluido', auto: true }]);
    expect(e.contas.length).toBe(2); // a de entrada não muda
  });
  it('desligado (ou sem balancete): não mexe', () => {
    const e = empresa({ contas: [conta('1', 'Caixa')], autoLimparBalancete: false });
    expect(aoSair(e, agora)).toBe(e);
    const vazia = empresa();
    expect(aoSair(vazia, agora)).toBe(vazia);
  });
});

describe('gravarVerificacao', () => {
  it('mesmo estado: devolve a mesma empresa', () => {
    const e = empresa();
    expect(gravarVerificacao(e, FILTRO_MOVIMENTO_VAZIO, '31105', null, 't', agora)).toBe(e);
  });
  it('grava o estado e registra na categoria verificação', () => {
    const x = gravarVerificacao(empresa(), FILTRO_MOVIMENTO_VAZIO, '31105', 'ok', 'Conta 31105 · relatório sem pendências', agora);
    const ch = verifChave(FILTRO_MOVIMENTO_VAZIO, '31105');
    expect(x.verifConta[ch]).toBe('ok');
    expect(x.confHistorico[0]).toMatchObject({ chave: 'verif|' + ch, categoria: 'verificacao', acao: 'marcado' });
  });
});

describe('importarNotas', () => {
  const e = empresa({ entradas: [nota('1102', '6', 1, '1'), nota('1102', '6', 2, '2')] });
  it('sobrepor registra quantas foram substituídas', () => {
    const x = importarNotas(e, 'entradas', [nota('1102', '6', 3, '3')], 1, 'sobrepor', agora);
    expect(x.entradas.length).toBe(1);
    expect(x.importHistorico[0]).toEqual({ ts: agora.toISOString(), tipo: 'Entradas', qtd: 1, acao: 'importado', modo: 'sobreposto', substituidas: 2 });
  });
  it('novas não tem modo', () => {
    const x = importarNotas(e, 'entradas', e.entradas, 0, 'novas', agora);
    expect(x.importHistorico[0].modo).toBeUndefined();
  });
});

describe('gravarLancVista', () => {
  const V = 'Venda de mercadoria adquirida ou recebida de terceiros';
  const e = empresa({ vendaVista: { ativo: true, lancs: { [V]: '1' } } });
  it('mesmo valor: não muda', () => {
    const r = gravarLancVista(e, V, 'vista', '1');
    expect(r.mudou).toBe(false);
    expect(r.empresa).toBe(e);
  });
  it('só dígitos; vazio remove', () => {
    const r = gravarLancVista(e, V, 'prazo', ' 2a ');
    expect(r.mudou).toBe(true);
    expect(r.empresa.vendaVista.prazo).toEqual({ [V]: '2' });
    expect(r.mensagem).toBe('Lançamento a prazo: 2.');
    const r2 = gravarLancVista(e, V, 'vista', '');
    expect(r2.empresa.vendaVista.lancs).toEqual({});
    expect(r2.mensagem).toBe('Lançamento à vista removido.');
  });
});

describe('naturezasSemConta (o pontinho vermelho do Cadastro)', () => {
  it('as naturezas sem conta e sem o "Não vai para o Contábil"; por tipo; sem balancete ou sem notas, nenhuma', () => {
    const base = empresa({
      contas: [conta('10', 'Fornecedores')],
      entradas: [nota('1102', 'E', 100, '1'), nota('1556', 'E', 50, '2')],
      saidas: [nota('5102', 'S', 300, '3')],
    });
    const todas = naturezasSemConta(base);
    expect(todas.length).toBe(3);
    expect(naturezasSemConta(base, 'Saída').length).toBe(1);
    const [k1, k2] = naturezasSemConta(base, 'Entrada');
    const configurada = marcarNaoContabil(vincularConta(base, k1, '10'), k2, true);
    expect(naturezasSemConta(configurada, 'Entrada')).toEqual([]);
    expect(naturezasSemConta(empresa({ entradas: base.entradas }))).toEqual([]);
    expect(naturezasSemConta(empresa({ contas: base.contas }))).toEqual([]);
  });
});

describe('naturezasSemConta: a zerada não precisa de conta', () => {
  it('a natureza com valor zero (não teve movimento) fica de fora', () => {
    const e = empresa({ contas: [conta('10', 'Fornecedores')], saidas: [nota('5102', 'S', 0, '1'), nota('5405', 'S', 300, '2')] });
    expect(naturezasSemConta(e, 'Saída').length).toBe(1);
  });
});

describe('marcarMesSemNotas: o mês sem notas, marcado um a um', () => {
  it('marca, mantém em ordem e desmarca; a lista vazia sai da empresa', () => {
    let e = marcarMesSemNotas(empresa(), 'prestados', '2026-06', true);
    e = marcarMesSemNotas(e, 'prestados', '2026-05', true);
    expect(e.mesesSemNotas).toEqual({ prestados: ['2026-05', '2026-06'] });
    e = marcarMesSemNotas(e, 'prestados', '2026-05', false);
    e = marcarMesSemNotas(e, 'prestados', '2026-06', false);
    expect(e.mesesSemNotas).toBeUndefined();
  });
  it('mês que não é aaaa-mm não muda nada', () => {
    const e = empresa();
    expect(marcarMesSemNotas(e, 'saidas', '09/2026', true)).toBe(e);
  });
});

describe('adaptarServicos: o Cadastro de serviços se arruma sozinho (a Locação de sistemas da 237)', () => {
  const plano = [conta('31126', 'Locaçao de Sistemas', 0, 'Despesa'), conta('21409', 'Locaçao de Sistemas a pagar', 0, 'Passivo', 'C'), conta('31127', 'Despesas c/Serviços Terceiros (PJ)', 0, 'Despesa')];
  const e = empresa({ contas: plano, servTomados: [servico('1', 'SEDDAK LTDA', 190, '503'), servico('2', 'FULANO LTDA', 50, '527'), servico('3', 'MISTO LTDA', 10, '503'), servico('4', 'MISTO LTDA', 10, '527')] });
  it('o fornecedor do 503 entra no tipo e a única conta que serve é ligada; com lançamentos misturados, fica na geral', () => {
    const { empresa: x, feitos } = adaptarServicos(e);
    expect(x.naturezaConta).toMatchObject({ 'serv|tomados|cat:sistemas': ['31126'], 'serv|tomados|*': ['31127'] });
    expect(Object.keys(x.servCat.tomados || {})).toEqual(['seddak ltda']);
    expect(feitos).toHaveLength(3);
    expect(adaptarServicos(x).empresa).toBe(x);
  });
  it('o que a pessoa tirou não volta', () => {
    const x = tirarDaCategoria(desvincularConta(adaptarServicos(e).empresa, 'serv|tomados|*', '31127'), 'tomados', 'SEDDAK LTDA');
    expect(adaptarServicos(x)).toEqual({ empresa: x, feitos: [] });
  });
  it('duas contas servem, ou sem balancete: não escolhe', () => {
    const duas = { ...e, contas: [...plano, conta('31130', 'Software e Licenças', 0, 'Despesa')] };
    expect(adaptarServicos({ ...duas, contas: duas.contas.filter(c => c.codigo !== '31126').concat(conta('31131', 'Manutenção de Sistemas', 0, 'Despesa')) }).empresa.naturezaConta['serv|tomados|cat:sistemas']).toBeUndefined();
    expect(adaptarServicos(duas).empresa.naturezaConta['serv|tomados|cat:sistemas']).toEqual(['31126']);
    const sem = { ...e, contas: [] };
    expect(adaptarServicos(sem).empresa).toBe(sem);
  });
});
