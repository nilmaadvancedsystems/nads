// 28/12/2026: a conta que zerou no dinâmico do mês continuava indo no que perguntar pelo conferido do mês anterior. Dados inventados.
import { describe, expect, it } from 'vitest';
import { chaveDoItem, questoesDoMes, zeradasNoDinamico, type DocClientes, type ItemDoRazao, type MarcaDoCliente } from './index';
import { dinamicoCompletoDeTeste } from './deTeste';
import { clientesDoDinamico } from './index';

const item = (nf: string, valor: number): ItemDoRazao => ({ data: '2026-09-10', nf, descricao: 'Venda a prazo', valor, status: 'aberto' });
const marca = (nome: string, i: ItemDoRazao): MarcaDoCliente => ({
  nome, saldo: i.valor, situacao: 'conferido', perguntar: [chaveDoItem(i)],
  razao: { arquivo: 'razao.xls', notas: [], saldo: i.valor, devolucoes: 0, duplicadas: [], itens: [i] },
});
const anterior: DocClientes = { contas: { '101': marca('LOJA TESTE', item('501', 800)), '102': marca('MERCADO TESTE', item('502', 300)) } };
const vazio: DocClientes = { contas: {} };

describe('o envio do mês e a conta que zerou', () => {
  it('o conferido do mês anterior que zerou não vai; o que ainda tem saldo vai', () => {
    expect(questoesDoMes([{ lado: 'clientes', doc: vazio, anterior, zeradas: ['101'] }]).map(q => q.codigo)).toEqual(['102']);
  });
  it('sem o dinâmico, não tira nada', () => {
    expect(questoesDoMes([{ lado: 'clientes', doc: vazio, anterior }]).map(q => q.codigo)).toEqual(['101', '102']);
  });
  it('zeradas do dinâmico: só as que estão nele com saldo 0, e só se ele tem o mês', () => {
    const d = dinamicoCompletoDeTeste(['2026-10'], false);
    const contas = clientesDoDinamico(d, '2026-10');
    expect(zeradasNoDinamico(d, '2026-10', 'clientes')).toEqual(contas.filter(c => Math.abs(c.saldo) < 0.005).map(c => c.codigo));
    const zerado = { ...d, linhas: d.linhas.map(l => (l.codigo === contas[0].codigo ? { ...l, saldos: { ...l.saldos, '2026-10': 0 } } : l)) };
    expect(zeradasNoDinamico(zerado, '2026-10', 'clientes')).toContain(contas[0].codigo);
    expect(zeradasNoDinamico(zerado, '2027-05', 'clientes')).toEqual([]);
    expect(zeradasNoDinamico(null, '2026-10', 'clientes')).toEqual([]);
  });
});
