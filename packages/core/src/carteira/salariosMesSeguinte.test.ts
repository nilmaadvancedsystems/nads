import { describe, expect, it } from 'vitest';
import { salariosParaOCaixa, type DocumentoDaCarteira } from './index';
import type { ContaAPagar } from '../financeiro/contasPagar';

const conta = (vencimento: string, valor = 2000): ContaAPagar => ({
  id: 'c1', numero: 1, vencimento, valor, funcionario: { uid: 'u', nome: 'Fulano', tipo: 'salario' },
  pagamento: { data: vencimento, valorPago: valor },
} as unknown as ContaAPagar);
const comprovante = (competencia: string, valor = 2000): DocumentoDaCarteira => ({
  id: 'd1', uid: 'u', nome: 'Fulano', tipo: 'comprovante', competencia, valor, arquivo: 'c.pdf', tamanho: 1, partes: 1, enviadoEm: competencia === '2026-12' ? '2027-01-05' : '2026-12-05', enviadoPor: '',
});

describe('Salários no Caixa: o salário pago no mês seguinte (28/12/2026)', () => {
  it('o comprovante de novembro fica na lista, com o motivo, porque é o da conta de dezembro', () => {
    const l = salariosParaOCaixa([conta('2026-12-05')], [comprovante('2026-11')], []);
    expect(l.map(x => [x.id, !!x.motivo])).toEqual([['salario-doc-d1', true], ['salario-conta-c1', false]]);
    expect(l[0].motivo).toContain('ID 1');
  });
  it('vale também na virada do ano e com a conta já lançada no Caixa', () => {
    const c = conta('2027-01-05');
    c.pagamento!.lancamentoId = 'x';
    expect(salariosParaOCaixa([c], [comprovante('2026-12')], []).map(x => !!x.motivo)).toEqual([true]);
  });
  it('outro valor é outro salário', () => {
    expect(salariosParaOCaixa([conta('2026-12-05', 2100)], [comprovante('2026-11')], []).map(x => !!x.motivo)).toEqual([false, false]);
  });
});
