// Dois lançamentos iguais no banco e a nota de 1 ou 2 números no razão (28/12/2026). Nomes e valores inventados.
import { describe, expect, it } from 'vitest';
import { lerRazao } from '../../tarefas/regras/razao';
import { comBaixa, faltaDaNota, lancamentosLivres, type LancamentoDoBanco } from './sugestaoDeBaixa';
import { comLancamentoDigitado, conferirRazaoDoCliente, razaoDaMarca } from './razao';
import { situacaoDe, zeradoNoRazao, type MarcaDoCliente } from './index';

const pix: LancamentoDoBanco = { data: '2026-08-10', valor: 5000, historico: 'PIX RECEBIDO CLIENTE TESTE', banco: 'Sicoob' };

describe('dois Pix iguais no mesmo dia', () => {
  it('com um aceito, o outro continua livre; com os dois, nenhum', () => {
    expect(lancamentosLivres([pix, { ...pix }], [pix])).toHaveLength(1);
    expect(lancamentosLivres([pix, { ...pix }], [pix, pix])).toEqual([]);
    expect(lancamentosLivres([pix], [{ ...pix, banco: 'BB' }])).toEqual([pix]);
  });
  it('os dois quitam a nota; o terceiro clique não passa do que o extrato tem', () => {
    let b = comBaixa(undefined, 'n', pix, true, 2);
    b = comBaixa(b, 'n', pix, true, 2);
    b = comBaixa(b, 'n', pix, true, 2);
    expect(b?.n).toHaveLength(2);
    expect(faltaDaNota(100, b?.n)).toBe(0);
  });
  it('desfazer tira um de cada vez; sem dizer quantos, o repetido não duplica', () => {
    const dois = comBaixa(comBaixa(undefined, 'n', pix, true, 2), 'n', pix, true, 2);
    const um = comBaixa(dois, 'n', pix, false);
    expect(um?.n).toHaveLength(1);
    expect(comBaixa(um, 'n', pix, false)).toBeUndefined();
    expect(comBaixa(comBaixa(undefined, 'n', pix, true), 'n', pix, true)?.n).toHaveLength(1);
  });
});

const CAB = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo', 'Observação'];
const L = (data: string, contra: string, nome: string, valor: number, hist: string) => ['Falso', '', data, '', contra, nome, valor, '', hist, '', ''];
// a coluna Saldo acumulada, como o Alterdata exporta
const comSaldo = (ls: unknown[][]) => { let s = 0; return ls.map(l => { s += l[6] as number; return [...l.slice(0, 9), s, '']; }); };
const CNPJ = '11222333000144-CLIENTE TESTE LTDA';
const venda = (nf: string, valor: number) => L('05/08/2026', '96501', 'Vendas', -valor, 'Pelas vendas de mercadorias a prazo conforme Nota Fiscal Eletronica n°  - ' + nf + '-' + CNPJ);
const conferir = (...ls: unknown[][]) => conferirRazaoDoCliente(lerRazao([CAB, ...comSaldo(ls)] as never), '2026-08');

describe('a nota de 1 ou 2 números no recebimento', () => {
  it('quita a nota, com e sem DUP', () => {
    for (const h of ['Recebimento de clientes 45 - CLIENTE TESTE', 'Recebimento de clientes  45 -DUP.001 -' + CNPJ, 'Recebimento de clientes 045']) {
      const r = conferir(venda('45', 100), L('10/08/2026', '10503', 'Banco', 100, h));
      expect([h, r.emAberto, r.semNota]).toEqual([h, [], []]);
    }
  });
  it('a ordem da parcela e a competência não são nota', () => {
    for (const h of ['Recebimento de clientes 2ª parcela da NF', 'Recebimento de clientes 08/2026']) {
      const r = conferir(venda('2', 100), venda('8', 100), L('10/08/2026', '10503', 'Banco', 100, h));
      expect([h, r.emAberto.map(n => n.nf)]).toEqual([h, ['2', '8']]);
    }
  });
  it('a data depois de "clientes" não é nota', () => {
    for (const h of ['Recebimento de clientes 05/08/2026 - CLIENTE TESTE', 'Recebimento de clientes 05-08-2026']) {
      const r = conferir(venda('5', 100), L('10/08/2026', '10503', 'Banco', 100, h));
      expect([h, r.emAberto.map(n => n.nf)]).toEqual([h, ['5']]);
    }
  });
  it('duas parcelas da nota curta, uma em cada conta, não são duplicidade', () => {
    const r = conferir(venda('45', 200), L('10/08/2026', '10503', 'Banco', 100, 'Recebimento de clientes 45/001'), L('10/08/2026', '10101', 'Caixa', 100, 'Recebimento de clientes 45/002'));
    expect([r.emAberto, r.duplicados]).toEqual([[], []]);
  });
  it('a nota comprida continua valendo', () => {
    expect(conferir(venda('9078', 100), L('10/08/2026', '10503', 'Banco', 100, 'Recebimento de clientes 9078 -DUP.001')).emAberto).toEqual([]);
  });
});

describe('o digitado sem número de nota no razão zerado', () => {
  const zerado = razaoDaMarca('r.xls', conferir(venda('45', 100), L('10/08/2026', '10503', 'Banco', 100, 'Recebimento de clientes 45')));
  const marca = (razao: typeof zerado): MarcaDoCliente => ({ nome: 'C', saldo: 100, situacao: 'pendente', razao });
  const conta = { codigo: '1', nome: 'C', saldo: 100, noBalancete: null } as never;
  it('em aberto, a conta não fica Ok; sem digitado, fica', () => {
    expect(situacaoDe(conta, marca(zerado))).toBe('ok');
    const com = comLancamentoDigitado(zerado, { data: '2026-08-20', nf: '', descricao: 'x', valor: 100, status: 'aberto' }, 100);
    expect(zeradoNoRazao(marca(com))).toBe(false);
    expect(situacaoDe(conta, marca(com))).toBe('conferido');
  });
});
