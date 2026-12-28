import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../tipos';
import { relerExtrato, tirarSobreposicaoDosExtratos } from './importacao';

// os achados da procura geral de 28/12/2026
const l = (data: string, valor: number, historico: string, extra: Partial<Lancamento> = {}): Lancamento => ({ data, valor, historico, ...extra });
const arq = (id: string, lancamentos: Lancamento[], extra: Partial<ArquivoImportado> = {}): ArquivoImportado =>
  ({ id, lado: 'banco', nome: id + '.pdf', importadoEm: '2026-12-23', modo: 'primeira', banco: 'bb', lancamentos, ...extra });
const empresa = (...arquivos: ArquivoImportado[]): EmpresaExtrator => ({ nome: 'T', auditoria: [], arquivos });
const limpar = (e: EmpresaExtrator) => tirarSobreposicaoDosExtratos(e, a => a.banco || '', new Date('2026-12-28')).empresa.arquivos.flatMap(a => a.lancamentos.map(x => x.data + ' ' + x.valor));

describe('o extrato importado com "apenas novas"', () => {
  it('relido com o histórico escrito de outro jeito, não repete o que o outro extrato já tem', () => {
    const e = empresa(arq('a', [l('2026-10-02', 10, 'Pix Maria'), l('2026-10-03', 20, 'Pix Joao')]), arq('b', [l('2026-10-20', 30, 'TED')], { modo: 'novas' }));
    const lido = { nome: 'b.pdf', erro: null, lancamentos: [l('2026-10-02', 10, 'Pix Maria detalhe'), l('2026-10-03', 20, 'Pix Joao detalhe'), l('2026-10-20', 30, 'TED detalhe')] };
    expect(relerExtrato(e, 'b', lido, new Date('2026-12-28')).arquivos[1].lancamentos.map(x => x.historico)).toEqual(['TED detalhe']);
  });
  it('a devolução do BB que o extrato do mês anterior já traz sai dele também', () => {
    expect(limpar(empresa(arq('set', [l('2026-09-30', 500, 'Devolução', { movimento: '2026-10-01' })]), arq('out', [l('2026-10-01', 500, 'Devolução', { balancete: '2026-09-30' })], { modo: 'novas' }))))
      .toEqual(['2026-09-30 500']);
  });
});

it('duas devoluções iguais, e só uma no extrato de antes: a outra fica', () => {
  const d = () => l('2026-10-01', 500, 'Devolução', { balancete: '2026-09-30' });
  expect(limpar(empresa(arq('set', [l('2026-09-30', 500, 'Devolução', { movimento: '2026-10-01' })]), arq('out', [d(), d()])))).toEqual(['2026-09-30 500', '2026-10-01 500']);
});
