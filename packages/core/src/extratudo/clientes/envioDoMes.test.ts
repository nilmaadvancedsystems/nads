// O que perguntar ao cliente no mês (30/12/2026: sem o envio pelo Mandei): Clientes e Fornecedores juntos.
import { describe, expect, it } from 'vitest';
import { chaveDoItem, perguntasDaQuestao, questoesDoMes, type DocClientes, type ItemDoRazao, type MarcaDoCliente } from './index';

const item = (nf: string, valor: number, status: ItemDoRazao['status'] = 'aberto'): ItemDoRazao => ({ data: '2026-08-10', nf, descricao: 'Venda a prazo', valor, status });
function marca(nome: string, itens: ItemDoRazao[], perguntar?: ItemDoRazao[]): MarcaDoCliente {
  return {
    nome, saldo: itens.reduce((t, i) => t + i.valor, 0), situacao: 'conferido',
    razao: { arquivo: 'razao.xls', notas: [], saldo: 0, devolucoes: 0, duplicadas: [], itens },
    ...(perguntar ? { perguntar: perguntar.map(chaveDoItem) } : {}),
  };
}
const n1 = item('100', 500), n2 = item('200', 300), f1 = item('77', 1200);
const clientes: DocClientes = { contas: { '1.1': marca('MERCADO', [n1, n2], [n1]), '1.2': marca('PADARIA', [n2]) } };
const fornecedores: DocClientes = { contas: { '2.1': marca('ATACADO', [f1], [f1]) } };

describe('o que perguntar ao cliente', () => {
  it('as contas com linha no "+" dos dois lados', () => {
    const q = questoesDoMes([{ lado: 'clientes', doc: clientes, anterior: null }, { lado: 'fornecedores', doc: fornecedores, anterior: null }]);
    expect(q.map(x => [x.lado, x.codigo])).toEqual([['clientes', '1.1'], ['fornecedores', '2.1']]);
    expect(perguntasDaQuestao(q[0])).toBe('NF 100');
  });

  it('o lado que já foi mandado num ticket antigo continua na relação', () => {
    expect(questoesDoMes([{ lado: 'clientes', doc: { ...clientes, enviado: '1.1=x' }, anterior: null }]).map(x => x.codigo)).toEqual(['1.1']);
  });

  it('o conferido do mês anterior que passa também entra; sem nada no "+", nada', () => {
    const anterior: DocClientes = { contas: { '1.9': marca('LOJA', [item('9', 50)], [item('9', 50)]) } };
    expect(questoesDoMes([{ lado: 'clientes', doc: { contas: {} }, anterior }]).map(x => x.codigo)).toEqual(['1.9']);
    expect(questoesDoMes([{ lado: 'clientes', doc: { contas: { '1.2': marca('PADARIA', [n2]) } }, anterior: null }])).toEqual([]);
  });
});
