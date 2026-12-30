// 29/12/2026: as devoluções conciliadas no Alterdata apareciam como pendência, porque a venda escrita "NF nº 520-CNPJ-NOME" não era
// lida e a conciliação era ignorada. Dados inventados.
import { describe, expect, it } from 'vitest';
import type { RazaoDaConta } from '../../tarefas/regras/razao';
import { conferirRazaoDoCliente, razaoComPendencia, razaoDaMarca, situacaoDe } from './index';

const DOC = '11222333000144-SIDERURGICA TESTE';
const venda = (nf: string) => 'Venda de Produção do estabelecimento confome NF nº ' + nf + '-' + DOC;
const devolucao = 'Pelo valor de devolução de vendas de mercadorias/produtos conf NF-e ? 47668-' + DOC;
const recebe = (nfs: string) => 'Recebimento de clientes ' + nfs + '-' + DOC;

const l = (data: string, valor: number, historico: string, conciliacao = '') => ({ data, valor, saldo: 0, historico, contrapartida: '10501', nomeContrapartida: 'Banco', ...(conciliacao ? { conciliacao } : {}) });
/** o saldo que já vinha de antes (devedor) */
const conferir = (antes: number, ls: ReturnType<typeof l>[]) => conferirRazaoDoCliente({ saldoInicial: -antes, lancamentos: ls } as unknown as RazaoDaConta, '2026-11');
const itens = (r: ReturnType<typeof conferir>) => razaoDaMarca('r.xls', r).itens.map(i => [i.nf, i.valor, i.status]);

const lancamentos = (c: string) => [
  l('2026-04-09', -29750, venda('544'), c), l('2026-04-14', -175, venda('546'), c), l('2026-04-14', 1241, devolucao, c), l('2026-04-15', 28684, recebe('544, 546'), c),
];

describe('a devolução conciliada', () => {
  it('não vira pendência: sobra só o saldo de antes do razão', () => {
    const r = conferir(21558.68, lancamentos('Conciliação manual'));
    expect([r.saldo, r.devolucoes, r.emAberto, r.aMais, r.semNota]).toEqual([21558.68, [], [], [], []]);
    expect(itens(r)).toEqual([['', 21558.68, 'aberto']]);
  });

  it('com a conta zerada antes, não sobra nada', () => {
    const r = conferir(0, lancamentos('Conciliação manual'));
    expect(itens(r)).toEqual([]);
    expect(razaoComPendencia(razaoDaMarca('r.xls', r))).toBe(false);
    expect(situacaoDe({ codigo: '1', nome: 'SIDERURGICA TESTE', saldo: 0 } as never)).toBe('ok');
  });

  it('o conciliado que não soma zero não é escondido', () => {
    const r = conferir(0, [...lancamentos('Conciliação manual'), l('2026-05-02', -500, venda('547'), 'Conciliação manual')]);
    expect(r.devolucoes).toHaveLength(1);
    expect(r.emAberto.map(n => n.nf)).toContain('547');
  });

  it('o não conciliado continua aparecendo', () => {
    const r = conferir(0, [...lancamentos('Conciliação manual'), l('2026-05-02', -500, venda('547'), 'Não conciliado')]);
    expect(r.saldo).toBe(500);
    expect(itens(r)).toEqual([['547', 500, 'aberto']]);
  });
});

describe('a venda "NF nº 520-CNPJ-NOME" e o recebimento de duas notas', () => {
  it('a venda é lida como nota', () => {
    const r = conferir(0, [l('2026-01-05', -900, venda('520'))]);
    expect(itens(r)).toEqual([['520', 900, 'aberto']]);
  });

  it('o recebimento "546,547" quita as duas, sem sobra em uma e falta na outra', () => {
    const r = conferir(0, [l('2026-01-05', -450, venda('546')), l('2026-01-06', -487.5, venda('547')), l('2026-01-20', 937.5, recebe('546,547'))]);
    expect([r.saldo, r.emAberto, r.aMais]).toEqual([0, [], []]);
  });

  it('pagando menos que as duas, a falta fica na última', () => {
    const r = conferir(0, [l('2026-01-05', -450, venda('546')), l('2026-01-06', -487.5, venda('547')), l('2026-01-20', 900, recebe('546,547'))]);
    expect(r.emAberto.map(n => [n.nf, n.aberto])).toEqual([['547', 37.5]]);
  });
});
