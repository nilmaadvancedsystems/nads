// O painel do ano do LCDPR (07/12/2026). Tudo fictício.
import { describe, expect, it } from 'vitest';
import { anoDoLcdpr, type AnoDoAlterdata, type Lancamento, type LancamentoDoAlterdata } from '.';

const CNPJ = '11222333000181';
const nf = (o: Partial<Lancamento>): Lancamento => ({
  id: 1, origem: 'NF', data: '2026-07-05', documento: '10', cnpj: CNPJ, fornecedor: 'X', categoria: '', contaDeved: '875', contaCred: '35', codHist: '', historico: '', valor: 100,
  imovel: '', tipoDoc: '', tipoLanc: '', produto: '', ncm: '', revisar: false, origemRegra: 'NCM', ...o,
});
const alt = (o: Partial<LancamentoDoAlterdata>): LancamentoDoAlterdata => ({
  data: '2026-07-05', conta: '875', contaNome: '', contrapartida: '35', contrapartidaNome: '', valor: 100, historico: '', documento: '10', imovel: '', tipoLanc: '2', tipoDoc: '1', cnpj: CNPJ, ...o,
});
const ano = (lancamentos: LancamentoDoAlterdata[]): AnoDoAlterdata[] => [{ ano: '2026', origem: '', geradoEm: '', quantos: 0, total: 0, lancamentos }];

describe('o ano do LCDPR', () => {
  it('o mês lançado: só a nota de fora e a de outro valor ficam para conferir', () => {
    const [jul] = anoDoLcdpr(['2026-07'], new Map([['2026-07', [nf({}), nf({ id: 2, documento: '11', valor: 7 }), nf({ id: 3, documento: '12' }), nf({ id: 4, documento: '13', contaDeved: '784' })]]]),
      ano([alt({}), alt({ documento: '12', valor: 90 }), alt({ documento: '13' })]));
    expect(jul.lancados).toHaveLength(3);
    expect(jul.conferir.map(i => [i.nads?.documento, i.resultado])).toEqual([['11', 'soNads'], ['12', 'valor']]);
  });
  it('a nota paga e lançada no mês seguinte não fica para conferir', () => {
    const [jun] = anoDoLcdpr(['2026-06'], new Map([['2026-06', [nf({ data: '2026-06-28' })]]]), ano([alt({ data: '2026-06-01', documento: '1', cnpj: '', conta: '966' }), alt({})]));
    expect(jun.conferir).toEqual([]);
  });
  it('o mês que falta lançar: as notas sem o pagamento (o feito à mão não conta)', () => {
    const [ago] = anoDoLcdpr(['2026-08'], new Map([['2026-08', [nf({ emissao: '2026-08-01' }), nf({ id: 2 }), nf({ id: 3, origem: 'Manual' })]]]), ano([alt({})]));
    expect(ago).toMatchObject({ lancados: [], notas: 2, conferir: [] });
    expect(ago.semPagamento.map(l => l.id)).toEqual([2]);
  });
  it('a folha e as guias, no Alterdata ou no nads', () => {
    const r = anoDoLcdpr(['2026-07', '2026-08'], new Map([['2026-07', [nf({ origem: 'Manual', contaDeved: '719' })]]]), ano([alt({ conta: '980' })]));
    expect(r.map(m => m.faltaDaFolha)).toEqual([['FGTS'], ['folha', 'INSS', 'FGTS']]);
  });
});
