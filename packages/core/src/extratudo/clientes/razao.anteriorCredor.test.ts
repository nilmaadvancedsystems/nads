// 28/12/2026: a venda coberta pelo saldo credor de antes aparecia em aberto sem o crédito na relação. Dados inventados.
import { describe, expect, it } from 'vitest';
import type { RazaoDaConta } from '../../tarefas/regras/razao';
import { chaveDoItem, definirItem, docDoDocumento, itensPerguntaveis, razaoComPendencia, razaoDaMarca, conferirRazaoDoCliente, type LadoDaConta } from './index';

const venda = (nf: string, data: string, valor: number) => ({ data, valor: -valor, saldo: 0, historico: 'Venda a prazo - ' + nf + '-11222333000144-LOJA TESTE', contrapartida: '30001', nomeContrapartida: 'Venda' });
const razao = (lancamentos: ReturnType<typeof venda>[]) => ({ saldoInicial: 500, lancamentos }) as unknown as RazaoDaConta;
const marcaDe = (l: ReturnType<typeof venda>[], lado: LadoDaConta = 'clientes') => razaoDaMarca('razao.xls', conferirRazaoDoCliente(razao(l), '2026-01', lado), lado);
const soma = (m: ReturnType<typeof marcaDe>) => m.itens.reduce((t, i) => t + i.valor, 0);

describe('o saldo anterior credor', () => {
  const m = marcaDe([venda('10', '2026-01-05', 500), venda('11', '2026-01-09', 200)]);
  it('aparece como item que abate: a relação soma o saldo', () => {
    expect(m.saldo).toBe(200);
    expect(m.itens[0]).toMatchObject({ descricao: expect.stringContaining('Saldo anterior credor'), valor: -500 });
    expect(soma(m)).toBe(200);
  });
  it('é só do escritório: não se pergunta ao cliente nem vai no ticket', () => {
    const credito = m.itens[0];
    expect(itensPerguntaveis(m).map(i => i.nf)).toEqual(['10', '11']);
    expect(definirItem(m, undefined, chaveDoItem(credito), true)).toBeUndefined();
  });
  it('sozinho não é pendência, e sobrevive à releitura do banco', () => {
    const so = marcaDe([]);
    expect(so.itens.map(i => i.valor)).toEqual([-500]);
    expect(razaoComPendencia(so)).toBe(false);
    expect(docDoDocumento({ contas: { '1': { situacao: 'pendente', razao: so } } }).contas['1'].razao?.itens).toEqual(so.itens);
  });
});
