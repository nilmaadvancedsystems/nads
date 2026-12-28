import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../tipos';
import { lancamentosDoPdf, type ItemDeTexto } from './extrato';
import { conferenciaDoBanco } from './situacaoDoBanco';
import { correcoesDoRazao } from './correcoes';
import { naDataDoRazao } from './dataDoRazao';
import { movimentoDoExtrato } from './movimento';
import { saldoDoPeriodo } from './saldoDoPeriodo';

const l = (data: string, valor: number, historico: string, extra: Partial<Lancamento> = {}): Lancamento => ({ data, valor, historico, ...extra });
const arq = (id: string, lado: 'banco' | 'sistema', lancamentos: Lancamento[]): ArquivoImportado =>
  ({ id, lado, nome: id, importadoEm: '2026-12-23', modo: 'primeira', banco: 'bb', lancamentos });
const empresa = (...arquivos: ArquivoImportado[]): EmpresaExtrator => ({ nome: 'T', auditoria: [], arquivos });

// a cobrança e a devolução dos juros no mesmo dia do extrato, com o mesmo valor
const julho = arq('jul', 'banco', [
  l('2026-07-10', 50000, 'Pix recebido'), l('2026-07-31', -2168, 'Cobrança de Juros'),
  l('2026-07-31', 2168, '619 Devolução Juros-Lim Esp', { movimento: '2026-08-03' }),
]);
const agosto = arq('ago', 'banco', [l('2026-08-03', 10000, 'Pix recebido'), l('2026-08-28', -4000, 'Tarifa')]);
// o razão da conciliação do Alterdata: a entrada no banco vem negativa
const razao = (dia: string) => arq('raz', 'sistema', [
  l('2026-07-10', -50000, 'Caixa', { conta: '1' }), l('2026-07-31', 2168, 'Juros', { conta: '2' }), l(dia, -2168, 'Caixa', { conta: '1' }),
  l('2026-08-03', -10000, 'Caixa', { conta: '1' }), l('2026-08-28', 4000, 'Tarifas', { conta: '3' }),
]);
const MESES = ['2026-07', '2026-08'];

describe('BB "Consultas": a linha de balancete 31/07 e movimento 03/08 segue a data do razão (chamado YKMHGN, 23/12/2026, na 174)', () => {
  it('o leitor deixa na Dt. balancete e guarda a Dt. movimento', () => {
    const linhas: [string, number][][] = [
      [['Consultas - Extrato de conta corrente', 120]], [['Período do', 40], ['07 / 2026', 160]],
      [['Dt.', 40], ['Dt.', 100], ['Histórico', 200], ['Valor R$', 400], ['Saldo', 480]], [['balancete', 40], ['movimento', 100]],
      [['30/07/2026', 40], ['31/07/2026', 100], ['624 Cobrança', 200], ['10,00 C', 400]],
      [['31/07/2026', 40], ['03/08/2026', 100], ['619 Devolução Juros-Lim Esp', 200], ['21,68 C', 400]],
    ];
    const pagina: ItemDeTexto[] = linhas.flatMap((x, i) => x.map(([texto, px]) => ({ texto, x: px, y: 800 - i * 14, largura: texto.length * 5 })));
    expect(lancamentosDoPdf([pagina], 'banco', 2026).map(x => [x.data, x.valor, x.balancete, x.movimento]))
      .toEqual([['2026-07-31', 1000, '2026-07-30', undefined], ['2026-07-31', 2168, undefined, '2026-08-03']]);
  });

  for (const dia of ['2026-08-03', '2026-07-31']) {
    it('o razão em ' + dia + ': nenhuma pendência, e o saldo bate todos os dias', () => {
      const e = empresa(julho, agosto, razao(dia));
      expect(conferenciaDoBanco(e, 'bb', 'bb', MESES).pendencias).toEqual([]);
      expect(correcoesDoRazao(e, 'bb', 'bb', MESES)).toEqual([]);
      expect(saldoDoPeriodo(e, 'bb', 'bb', MESES)).toMatchObject({ completo: true, bate: true, dias: [] });
      expect(movimentoDoExtrato(e, 'bb', 'bb', '2026-07', '2026-08').linhas.find(x => x.valor === 2168)?.data).toBe(dia);
    });
  }

  // a linha do print do dono (28/12/2026), com o complemento da de cima e o dela embaixo
  for (const dia of ['2026-05-04', '2026-04-30']) {
    it('a de 30/04 com movimento 04/05, 13,21, lida do PDF e com o razão em ' + dia + ': nenhuma pendência', () => {
      const linhas: [string, number][][] = [
        [['Consultas - Extrato de conta corrente', 120]], [['Período do', 40], ['04 / 2026', 160]],
        [['Dt.', 7], ['Dt.', 55], ['Ag. origem', 105], ['Lote', 157], ['Histórico', 190], ['Documento', 400], ['Valor R$', 480], ['Saldo', 540]], [['balancete', 7], ['movimento', 55]],
        [['30/04/2026', 7], ['0000', 115], ['00000', 157], ['345 BB RF CP Automático', 190], ['351', 420], ['500,00 D', 480]], [['Rende Facil', 190]],
        [['30/04/2026', 7], ['04/05/2026', 55], ['0000', 115], ['12378', 157], ['619 Devolução Juros-Lim Esp', 190], ['511.057.727', 400], ['13,21 C', 480]], [['dias sem juros', 190]],
      ];
      const pagina: ItemDeTexto[] = linhas.flatMap((x, i) => x.map(([texto, px]) => ({ texto, x: px, y: 800 - i * 14, largura: texto.length * 5 })));
      const lidos = lancamentosDoPdf([pagina], 'banco', 2026);
      expect(lidos.map(x => [x.data, x.valor, x.movimento])).toEqual([['2026-04-30', -50000, undefined], ['2026-04-30', 1321, '2026-05-04']]);
      const e = empresa(arq('abr', 'banco', lidos), arq('mai', 'banco', [l('2026-05-10', 7000, 'Pix recebido')]),
        arq('raz', 'sistema', [l('2026-04-30', -50000, 'Aplicação'), l(dia, 1321, 'Juros'), l('2026-05-10', 7000, 'Caixa')]));
      for (const meses of [['2026-04', '2026-05'], ['2026-04'], ['2026-05']]) expect(conferenciaDoBanco(e, 'bb', 'bb', meses).pendencias).toEqual([]);
    });
  }

  it('um mês de cada vez também não acusa', () => {
    const e = empresa(julho, agosto, razao('2026-08-03'));
    for (const m of MESES) expect(conferenciaDoBanco(e, 'bb', 'bb', [m]).pendencias).toEqual([]);
  });

  it('a que o extrato do mês seguinte traz pela Dt. movimento vai para a Dt. balancete, se o razão a tem lá', () => {
    const soJulho = arq('jul', 'banco', julho.lancamentos.slice(0, 2));
    const comEla = arq('ago', 'banco', [l('2026-08-03', 2168, '619 Devolução Juros-Lim Esp', { balancete: '2026-07-31' }), ...agosto.lancamentos]);
    expect(conferenciaDoBanco(empresa(soJulho, comEla, razao('2026-07-31')), 'bb', 'bb', MESES).pendencias).toEqual([]);
  });

  it('sem ela no razão, continua pendência na Dt. balancete, e nada muda de dia', () => {
    const sem = razao('2026-08-03');
    const e = empresa(julho, agosto, { ...sem, lancamentos: sem.lancamentos.filter((_, i) => i !== 2) });
    expect(naDataDoRazao(e, 'bb', 'bb')).toBe(e);
    expect(correcoesDoRazao(e, 'bb', 'bb', MESES).map(c => [c.data, c.tipo, c.noBanco])).toEqual([['2026-07-31', 'falta', 2168]]);
  });

  it('o mesmo valor em 03/08 que já é de outro lançamento do extrato não puxa a devolução', () => {
    const outro = arq('ago', 'banco', [l('2026-08-03', 2168, 'Pix recebido'), ...agosto.lancamentos]);
    const e = empresa(julho, outro, razao('2026-08-03'));
    expect(naDataDoRazao(e, 'bb', 'bb')).toBe(e);
  });

  it('não grava nada: a empresa guardada fica como estava, e aplicar de novo não muda mais', () => {
    const e = empresa(julho, agosto, razao('2026-08-03'));
    const r = naDataDoRazao(e, 'bb', 'bb');
    expect(e.arquivos[0].lancamentos[2].data).toBe('2026-07-31');
    expect(r.arquivos[0].lancamentos[2]).toMatchObject({ data: '2026-08-03', balancete: '2026-07-31' });
    expect(naDataDoRazao(r, 'bb', 'bb')).toBe(r);
  });
});
