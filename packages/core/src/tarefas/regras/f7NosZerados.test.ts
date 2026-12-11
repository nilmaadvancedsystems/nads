import { describe, expect, it } from 'vitest';
import { lerRazao } from './razao';
import { conciliadasDoF7, f7NosZerados, itensDoF7, linhasDaConsulta, pesquisaQueIsola, resumoDoF7, somaEmCentavos } from './f7NosZerados';

// O razão como o robô devolve (o XLS da conciliação do Alterdata). A 21601 (ICMS a recolher) da 49: a provisão no último dia, o
// pagamento no dia 10 do mês seguinte, uma multa que entra no mesmo grupo e um mês em aberto.
const CAB = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo'];
type L = [data: string, contra: string, valor: number, hist: string, status?: string];
function razao(ls: L[]) {
  let s = 0;
  return lerRazao([CAB, ...ls.map(([d, c, v, t, st]) => { s = Math.round((s + v) * 100) / 100; return [true, st || 'Não conciliado', d, '', c, 'Conta ' + c, v, '00130', t, s]; })]);
}

describe('f7NosZerados', () => {
  it('a provisão e o pagamento da mesma competência zeram; o pagamento com multa também; o mês em aberto fica', () => {
    const r = razao([
      ['31/01/2026', '40207', 120.5, 'Pelo valor de ICMS a recolher ref. <01/2026> conforme DAE 00.331451575-64'],
      ['10/02/2026', '10502', -120.5, 'Pago ICMS ref. <01/2026> conforme DAE 00.331451575-64 quitado.'],
      ['28/02/2026', '40207', 98.1, 'Pelo valor de ICMS a recolher ref. <02/2026> conforme DAE 00.332451575-64'],
      ['10/03/2026', '10502', -100, 'Pago ICMS ref. <02/2026> conforme DAE 00.332451575-64 quitado.'],
      ['10/03/2026', '35001', 1.9, 'Multa e juros ICMS ref. <02/2026>'],
      ['31/03/2026', '40207', 77.4, 'Pelo valor de ICMS a recolher ref. <03/2026> conforme DAE 00.333451575-64'],
    ]);
    const f = f7NosZerados(r);
    expect(f.grupos.map(g => [g.competencia, g.pesquisa, g.de, g.ate, g.linhas.length])).toEqual([
      ['2026-01', '120,50', '2026-01', '2026-02', 2],
      ['2026-02', '<02/2026>', '2026-02', '2026-03', 3],
    ]);
    expect(f.fora).toEqual([]);
    expect(f.abertos).toBe(1);
  });

  it('não dá F7 no que não soma exatamente zero', () => {
    const r = razao([
      ['31/01/2026', '40207', 120.5, 'ICMS ref. <01/2026>'],
      ['10/02/2026', '10502', -120.49, 'Pago ICMS ref. <01/2026>'],
    ]);
    expect(f7NosZerados(r).grupos).toEqual([]);
  });

  it('a pesquisa tem de mostrar só as linhas do grupo: o valor que aparece em outra linha do período não serve', () => {
    const r = razao([
      ['31/01/2026', '40207', 66.65, 'PIS ref. 01/2026'],
      ['10/02/2026', '10502', -66.65, 'Pago PIS ref. 01/2026'],
      ['28/02/2026', '40207', 166.65, 'PIS ref. 02/2026'],
    ]);
    const f = f7NosZerados(r);
    // "66,65" também acha o 166,65 de 02; "ref. 01/2026" isola
    expect(f.grupos.map(g => g.pesquisa)).toEqual(['ref. 01/2026']);
    expect(pesquisaQueIsola([r.lancamentos[2]], r)).toBe('166,65');
  });

  it('o grupo já conciliado fica de fora; o que nenhuma pesquisa isola vai linha a linha', () => {
    const r = razao([
      ['31/01/2026', '40207', 50, 'Provisão 01/2026', 'Conciliação manual'],
      ['10/02/2026', '10502', -50, 'Pago 01/2026', 'Conciliação manual'],
      ['28/02/2026', '40207', 30, 'Provisão 02/2026'],
      ['10/03/2026', '10502', -30, 'Pago 02/2026'],
      ['10/03/2026', '10502', -30, 'Pago em dobro'],
    ]);
    const f = f7NosZerados(r);
    // 02: nenhuma pesquisa isola (o "Pago em dobro" de 30,00 aparece com o valor e "02/2026" está na data): vai linha a linha
    // o 30,00 se repete (a provisão, o pago e o pago em dobro): cada linha vai pelo pedaço do histórico que só ela tem
    expect(f.grupos.map(g => [g.competencia, g.linhaALinha, itensDoF7(g.linhas, r, g.de, g.ate)])).toEqual([['2026-02', true, [{ data: '28/02/2026', valor: '30,00', lado: 'C', linha: 1, pesquisa: 'Provisão 02/2026', status: 'Não conciliado' }, { data: '10/03/2026', valor: '30,00', lado: 'D', linha: 1, pesquisa: 'Pago 02/2026', status: 'Não conciliado' }]]]);
    expect(f.fora.map(x => [x.competencia, x.motivo])).toEqual([['2026-01', 'já conciliado']]);
  });

  it('a competência que não zera ainda dá o par provisão/pagamento do mesmo valor', () => {
    const r = razao([
      ['30/04/2026', '40207', 200, 'COFINS ref. <04/2026> DARF 12345678'],
      ['20/05/2026', '10502', -200, 'Pago COFINS ref. <04/2026> DARF 12345678'],
      ['25/05/2026', '10502', -15, 'Pago COFINS ref. <04/2026> complemento'],
    ]);
    const f = f7NosZerados(r);
    expect(f.grupos.map(g => [g.pesquisa, g.linhas.length])).toEqual([['200,00', 2]]);
    expect(f.abertos).toBe(1);
  });

  it('as linhas da consulta: o período e a pesquisa, como o conciliar do robô marca', () => {
    const r = razao([
      ['31/01/2026', '40207', 66.65, 'PIS ref. 01/2026'],
      ['10/02/2026', '10502', -66.65, 'Pago PIS ref. 01/2026'],
      ['28/02/2026', '40207', 166.65, 'PIS ref. 02/2026'],
    ]);
    expect(linhasDaConsulta(r, '2026-01', '2026-02').length).toBe(3);
    expect(somaEmCentavos(linhasDaConsulta(r, '2026-01', '2026-02', 'ref. 01/2026'))).toBe(0);
    expect(linhasDaConsulta(r, '2026-01', '2026-02', '66,65').length).toBe(3);
    expect(linhasDaConsulta(r, '2026-01', '2026-01').length).toBe(1);
  });

  it('o mês inteiro que zera: as vendas do dia sem "ref." e a compensação do fim do mês vão juntas, sem pesquisa', () => {
    const r = razao([
      ['10/02/2026', '10502', -50, 'Pago ICMS ref. <01/2026>', 'Conciliação manual'],
      ['31/01/2026', '40207', 50, 'ICMS ref. <01/2026>', 'Conciliação manual'],
      ['05/02/2026', '40207', 40, 'ICMS sobre vendas'],
      ['18/02/2026', '40207', 56.79, 'ICMS sobre vendas'],
      ['28/02/2026', '33001', -96.79, 'Compensação ICMS <02/2026>'],
      ['05/03/2026', '40207', 10, 'ICMS sobre vendas'],
    ]);
    const f = f7NosZerados(r);
    // o pagamento de 10/02 já está conciliado: o mês não vai sem pesquisa (marcaria ele também); as 3 abertas vão linha a linha
    expect(f.grupos.map(g => [g.competencia, g.pesquisa, g.de, g.ate, g.linhas.length, !!g.linhaALinha])).toEqual([['2026-02', '', '2026-02', '2026-02', 3, true]]);
    expect(f.abertos).toBe(1);
    expect(f.grupos[0].linhas.some(l => l.conciliacao === 'Conciliação manual')).toBe(false);
  });

  it('a 21309 da 49: o valor repetido vai pelo nome, e o mês seguinte não reusa o pagamento do grupo de antes', () => {
    const r = razao([
      ['30/09/2026', '31001', 202.56, 'INSS s/ folha <09/2026> PAULO SERGIO'],
      ['30/09/2026', '31001', 202.56, 'INSS s/ folha <09/2026> AILTON ALVES DOS SANTOS'],
      ['30/09/2026', '31001', 2784.88, 'INSS s/ folha <09/2026> demais'],
      ['20/10/2026', '10502', -3190, 'Pago INSS <09/2026> GPS'],
      ['31/10/2026', '31001', 210, 'INSS s/ folha <10/2026> PAULO SERGIO'],
      ['31/10/2026', '31001', 300, 'INSS s/ folha <10/2026> AILTON'],
    ]);
    const f = f7NosZerados(r);
    expect(f.grupos.map(g => [g.competencia, g.pesquisa, g.de, g.ate])).toEqual([['2026-09', '<09/2026>', '2026-09', '2026-10']]);
    const its = itensDoF7(f.grupos[0].linhas, r, '2026-09', '2026-10')!;
    expect(its.filter(i => i.valor === '202,56').map(i => [i.linha, i.pesquisa])).toEqual([[1, '<09/2026> PAULO'], [1, 'AILTON ALVES']]);   // "PAULO SERGIO" também está em 10
    expect(its.find(i => i.valor === '3.190,00')).toEqual({ data: '20/10/2026', valor: '3.190,00', lado: 'D', linha: 1, status: 'Não conciliado' });
  });

  it('a 21309 da 49, abril: o pagamento ref <04> contra as provisões com data em 04, mesmo com o histórico de outra competência', () => {
    const h = (c: string, q: string) => 'Pelo valor de INSS ' + q + ' a recolher <' + c + '/2026>';
    const r = razao([
      ['20/04/2026', '10502', -3304.56, 'Pagamento de INSS ref <03/2026>, conforme DARF.', 'Conciliação manual'],
      ['30/04/2026', '21303', 8.34, h('03', 'em férias') + ' PAULO SERGIO', 'Pendente'],
      ['30/04/2026', '21303', 15.92, h('04', 'em férias') + ' AILTON ALVES', 'Pendente'],
      ['30/04/2026', '21301', 153.1, h('04', 'descontado') + ' WILSON VIANA', 'Pendente'],
      ['30/04/2026', '21301', 193.41, h('04', 'descontado') + ' AILTON ALVES', 'Pendente'],
      ['30/04/2026', '21301', 196.67, h('04', 'descontado') + ' PAULO SERGIO', 'Pendente'],
      ['30/04/2026', '21303', 270.9, h('04', 'em férias') + ' WILSON VIANA', 'Pendente'],
      ['30/04/2026', '31118', 445, h('04', 'GILRAT')],
      ['30/04/2026', '31118', 556.24, h('04', 'terceiros'), 'Pendente'],
      ['30/04/2026', '31118', 2062, h('04', 'empresa'), 'Pendente'],
      ['20/05/2026', '', -3901.58, 'Pagamento de INSS ref <04/2026>, conforme DARF.', 'Pendente'],
      ['31/05/2026', '21301', 12.2, h('05', 'descontado') + ' AILTON ALVES', 'Pendente'],
      ['31/05/2026', '21303', 663.84, h('04', 'em férias') + ' AILTON ALVES', 'Pendente'],
      ['31/05/2026', '31118', 4038.05, h('05', 'empresa'), 'Pendente'],
      ['19/06/2026', '10502', -4724.61, 'Pagamento de INSS ref <05/2026> conforme DARF.', 'Pendente'],
    ]);
    const f = f7NosZerados(r);
    // abril fecha (3.901,58); maio não (falta 10,52): fica aberto
    expect(f.grupos.map(g => [g.competencia, g.de, g.ate, g.linhas.length, somaEmCentavos(g.linhas)])).toEqual([['2026-04', '2026-04', '2026-05', 10, 0]]);
    expect(f.abertos).toBe(5);   // os 4 de maio e o pagamento de 20/04, já conciliado fora de grupo
  });

  it('nenhum F7 em linha já conciliada: o grupo com parte conciliada leva só as abertas, se fecham; o resto fica de fora', () => {
    const r = razao([
      ['30/09/2026', '21301', 202.56, 'INSS <09/2026> PAULO SERGIO', 'Conciliação manual'],
      ['30/09/2026', '21301', 202.56, 'INSS <09/2026> AILTON ALVES'],
      ['20/10/2026', '10502', -405.12, 'Pagamento de INSS ref <09/2026>', 'Conciliação manual'],
      ['31/10/2026', '21301', 100, 'INSS <10/2026> PAULO SERGIO'],
      ['20/11/2026', '10502', -100, 'Pagamento de INSS ref <10/2026>'],
    ]);
    const f = f7NosZerados(r);
    // desde 10/12/2026 (o Vitor: "troca para conciliado"): a única aberta de 09 vai sozinha, porque o resto do grupo já está conciliado
    // e o grupo inteiro zera; nenhum F7 nas conciliadas
    expect(f.grupos.map(g => [g.competencia, g.linhas.length, (g.conciliadas || []).length])).toEqual([['2026-09', 1, 2], ['2026-10', 2, 0]]);
    expect(f.grupos[0].linhas[0].historico).toContain('AILTON');
    expect(f.fora).toEqual([]);
    expect(itensDoF7(r.lancamentos.slice(0, 2), r, '2026-09', '2026-10')).toBeNull();
    expect(resumoDoF7(linhasDaConsulta(r, '2026-09', '2026-10', '<09/2026>'))).toBeNull();
  });

  it('o pagamento aberto contra as provisões já conciliadas do mês: F7 só no pagamento, as conciliadas vão para a fila conferir (10/12/2026)', () => {
    const r = razao([
      ['31/05/2026', '42001', 100.1, 'Provisão INSS ref. <05/2026> FULANO', 'Conciliação manual'],
      ['31/05/2026', '42001', 50.25, 'Provisão INSS ref. <05/2026> BELTRANO', 'Conciliação manual'],
      ['19/06/2026', '10502', -150.35, 'Pago INSS ref. <05/2026>', 'Pendente'],
    ]);
    const f = f7NosZerados(r);
    expect(f.grupos).toHaveLength(1);
    const g = f.grupos[0];
    expect(g.linhaALinha).toBe(true);
    expect(g.linhas.map(l => l.valor)).toEqual([-150.35]);
    expect(conciliadasDoF7(g.conciliadas || [])).toEqual([
      { data: '31/05/2026', valor: '100,10', lado: 'C', status: 'Conciliação manual' },
      { data: '31/05/2026', valor: '50,25', lado: 'C', status: 'Conciliação manual' },
    ]);
    expect(itensDoF7(g.linhas, r, g.de, g.ate)).toEqual([{ data: '19/06/2026', valor: '150,35', lado: 'D', linha: 1, status: 'Pendente' }]);
  });

  it('o pagamento aberto que não fecha com as conciliadas não vai', () => {
    const r = razao([
      ['31/05/2026', '42001', 100.1, 'Provisão INSS ref. <05/2026>', 'Conciliação manual'],
      ['19/06/2026', '10502', -100.2, 'Pago INSS ref. <05/2026>', 'Pendente'],
    ]);
    expect(f7NosZerados(r).grupos).toEqual([]);
  });
});
