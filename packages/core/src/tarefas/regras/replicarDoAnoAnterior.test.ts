import { describe, expect, it } from 'vitest';
import { lerRazao } from './razao';
import {
  colunaDoControleDaConta, colunaPeloRazao, competenciaDoHistorico, historicoDoAno, linhasDaReplicacao, modeloDoHistorico, naoApareceram, padroesDoRazao, periodosDaReplicacao,
  replicarDoAnoAnterior, valorDigitado,
} from './replicarDoAnoAnterior';

// O razão como o robô devolve (o XLS da conciliação do Alterdata, o mesmo do RAZAO DISSIDIO da 237 de 03/12/2026): Status
// conciliação, Data, Lançamento automático, Contrapartida, Descrição, Valor, Histórico, Descrição histórico, Saldo. Os
// históricos são os da 237 (ICMS, DAE) e da 287 (lucros), com os números dos DAE e os nomes dos sócios trocados.
const CAB = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo', 'Observação'];
type L = [data: string, contra: string, nome: string, valor: number, cod: string, hist: string];
function razao(ls: L[]) {
  let s = 0;
  return lerRazao([CAB, ...ls.map(([d, c, n, v, h, t]) => { s = Math.round((s + v) * 100) / 100; return [true, 'Não conciliado', d, '', c, n, v, h, t, s, '']; })]);
}
const fim = (a: number, m: number) => String(new Date(a, m, 0).getDate()) + '/' + String(m).padStart(2, '0') + '/' + a;
const mm = (m: number) => String(m).padStart(2, '0');

// ICMS a recolher (21601) da 237: a provisão no último dia, contra o (-) ICMS sobre vendas, e o pagamento no dia 10 do mês
// seguinte pelo Bradesco; uma multa avulsa em 05/2025 (não é padrão)
const ICMS = [120.5, 98.1, 77.4, 130, 16.2, 96.01, 44, 31.4, 50, 61.3, 70.2, 88.8];
function icms2025(): L[] {
  const ls: L[] = [];
  ls.push(['10/01/2025', '10502', 'Banco Bradesco S/A', -99.9, '00031', 'Pago ICMS ref. <12/2024> conforme DAE 00.311111111-11 quitado.']);
  for (let m = 1; m <= 12; m++) {
    ls.push([fim(2025, m), '40207', '(-) ICMS sobre vendas', ICMS[m - 1], '00130', 'Pelo valor de ICMS a recolher ref. <' + mm(m) + '/2025> conforme DAE 00.33' + m + '451575-64']);
    if (m < 12) ls.push(['10/' + mm(m + 1) + '/2025', '10502', 'Banco Bradesco S/A', -ICMS[m - 1], '00031', 'Pago ICMS ref. <' + mm(m) + '/2025> conforme DAE 00.33' + m + '451575-64 quitado.']);
  }
  ls.push(['20/05/2025', '35001', 'Multas e Juros', -3.21, '00500', 'Ajuste de multa ICMS']);
  return ls.sort((a, b) => a[0].split('/').reverse().join().localeCompare(b[0].split('/').reverse().join()));
}

describe('Replicar do ano anterior: o histórico', () => {
  it('o modelo tira as datas, as competências e o número do DAE', () => {
    expect(modeloDoHistorico('Pelo valor de ICMS a recolher ref. <07/2025> conforme DAE 00.330451575-64'))
      .toBe(modeloDoHistorico('Pelo valor de ICMS a recolher ref. <08/2026> conforme DAE 00.332305884-61'));
    expect(modeloDoHistorico('Pagamento PIS ref. 11/2025')).toBe('PAGAMENTO PIS REF. #');
    expect(modeloDoHistorico('Folha de MARÇO/2025')).toBe(modeloDoHistorico('Folha de abril de 2025'));
  });
  it('passa as datas para o ano seguinte, sem o número do documento e sem passar duas vezes', () => {
    expect(historicoDoAno('Pelo valor de ICMS a recolher ref. <07/2025> conforme DAE 00.330451575-64', 1)).toBe('Pelo valor de ICMS a recolher ref. <07/2026> conforme DAE');
    expect(historicoDoAno('Pago ICMS ref. <12/2024> quitado em 10/01/2025', 1)).toBe('Pago ICMS ref. <12/2025> quitado em 10/01/2026');
    expect(historicoDoAno('Pagamento de lucros distribuidos ref. 03/2025 SOCIO UM', 1)).toBe('Pagamento de lucros distribuidos ref. 03/2026 SOCIO UM');
    expect(historicoDoAno('Pelo valor de INSS/Dissídio descontado em folha a recolher <07/2026> FULANO', 1)).toBe('Pelo valor de INSS/Dissídio descontado em folha a recolher <07/2027> FULANO');
    expect(historicoDoAno('COFINS de Março/2025', 1)).toBe('COFINS de Março/2026');
  });
  it('a competência do histórico', () => {
    expect(competenciaDoHistorico('Pago ICMS ref. <12/2025> conforme DAE')).toBe('2025-12');
    expect(competenciaDoHistorico('Pagamento PIS ref. 3/2026')).toBe('2026-03');
    expect(competenciaDoHistorico('Pelo valor de Lucros á distribuir SOCIO UM')).toBe('');
  });
  it('o valor digitado', () => {
    expect(valorDigitado('1.234,5')).toBe(1234.5);
    expect(valorDigitado('R$ 96,01')).toBe(96.01);
    expect(valorDigitado('0,00')).toBeNull();
    expect(valorDigitado('abc')).toBeNull();
  });
});

describe('Replicar do ano anterior: os padrões', () => {
  it('ICMS: a provisão no último dia e o pagamento no dia 10; a multa avulsa e o pagamento de 12/2024 ficam de fora', () => {
    const { padroes, avulsos } = padroesDoRazao(razao(icms2025()));
    expect(padroes).toHaveLength(2);
    const [prov, pag] = padroes;
    expect(prov).toMatchObject({ contrapartida: '40207', lado: 'C', dia: 'ultimo', banco: false, vezes: 12 });
    expect(prov.meses).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    // o pagamento de 01/2025 (o de 12/2024) também entra no padrão do pagamento: o histórico é o mesmo sem as datas
    expect(pag).toMatchObject({ contrapartida: '10502', lado: 'D', dia: 10, banco: true, vezes: 12 });
    expect(avulsos).toBe(1);
  });
});

describe('Replicar do ano anterior: o que falta no ano atual', () => {
  // 2026: provisões de 01 a 07 lançadas; os pagamentos de 01 a 07 saíram pelo Banco do Brasil (outro banco)
  function icms2026(): L[] {
    const ls: L[] = [['10/01/2026', '10601', 'Banco do Brasil', -88.8, '00031', 'Pago ICMS ref. <12/2025> conforme DAE 00.399 quitado.']];
    for (let m = 1; m <= 7; m++) {
      ls.push([fim(2026, m), '40207', '(-) ICMS sobre vendas', 10 * m, '00130', 'Pelo valor de ICMS a recolher ref. <' + mm(m) + '/2026> conforme DAE 00.' + m]);
      if (m < 7) ls.push(['10/' + mm(m + 1) + '/2026', '10601', 'Banco do Brasil', -10 * m, '00031', 'Pago ICMS ref. <' + mm(m) + '/2026> quitado.']);
    }
    return ls.sort((a, b) => a[0].split('/').reverse().join().localeCompare(b[0].split('/').reverse().join()));
  }
  const meses = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
  // as guias do Controle de tributos: 08 e 09 (a de 07 já foi provisionada; a de 10 ainda não chegou)
  const guias: Record<string, number> = { '2026-07': 70, '2026-08': 81.25, '2026-09': 90.1 };

  it('não repete o que já está; o pagamento por outro banco conta como lançado', () => {
    const r = replicarDoAnoAnterior({ conta: '21601', anterior: razao(icms2025()), atual: razao(icms2026()), meses, valorDoMes: c => guias[c] });
    expect(r.jaLancados).toBe(7 + 7);
    expect(r.faltam.map(l => l.data + ' D' + l.debito + ' C' + l.credito)).toEqual([
      '10/08/2026 D21601 C10502', '31/08/2026 D40207 C21601',
      '10/09/2026 D21601 C10502', '30/09/2026 D40207 C21601',
      '10/10/2026 D21601 C10502', '31/10/2026 D40207 C21601',
    ]);
  });

  it('o valor vem da guia da competência do histórico; sem guia, sem valor', () => {
    const r = replicarDoAnoAnterior({ conta: '21601', anterior: razao(icms2025()), atual: razao(icms2026()), meses, valorDoMes: c => guias[c] });
    const prov08 = r.faltam.find(l => l.mes === '2026-08' && l.lado === 'C')!;
    expect(prov08).toMatchObject({ competencia: '2026-08', valor: 81.25, origem: 'documento', historico: 'Pelo valor de ICMS a recolher ref. <08/2026> conforme DAE' });
    expect(prov08.anterior).toMatchObject({ data: '2025-08-31', valor: 31.4 });
    // o pagamento de 08 é o da competência 07 (o histórico diz)
    expect(r.faltam.find(l => l.mes === '2026-08' && l.lado === 'D')).toMatchObject({ competencia: '2026-07', valor: 70 });
    expect(r.faltam.find(l => l.mes === '2026-10' && l.lado === 'C')).toMatchObject({ valor: null, origem: '' });
  });

  it('sem nada no ano atual, replica o ano todo até o último mês', () => {
    const r = replicarDoAnoAnterior({ conta: '21601', anterior: razao(icms2025()), atual: null, meses: ['2026-01', '2026-02', '2026-03'] });
    expect(r.faltam).toHaveLength(6);
    expect(r.faltam[1]).toMatchObject({ data: '31/01/2026', historico: 'Pelo valor de ICMS a recolher ref. <01/2026> conforme DAE', valor: null });
    expect(r.faltam[0]).toMatchObject({ data: '10/01/2026', historico: 'Pago ICMS ref. <12/2025> conforme DAE quitado.' });
  });

  it('a planilha só leva as linhas com valor, sem o código do histórico', () => {
    const r = replicarDoAnoAnterior({ conta: '21601', anterior: razao(icms2025()), atual: razao(icms2026()), meses, valorDoMes: c => guias[c] });
    const ls = linhasDaReplicacao(r.faltam);
    expect(ls).toHaveLength(5);
    expect(ls[0]).toEqual({ automatico: '', data: '10/08/2026', debito: '21601', credito: '10502', codHistorico: '', historico: 'Pago ICMS ref. <07/2026> conforme DAE quitado.', valor: 70, documento: '' });
  });

  it('o documento digitado vai na coluna Documento, só os números', () => {
    const r = replicarDoAnoAnterior({ conta: '21601', anterior: razao(icms2025()), atual: null, meses: ['2026-01'] });
    expect(linhasDaReplicacao([{ ...r.faltam[1], valor: 10, documento: '00.330451575-64' }])[0].documento).toBe('0033045157564');
  });

  it('depois de importar: bateu quando cada mandado aparece no razão; o que não apareceu volta', () => {
    const r = replicarDoAnoAnterior({ conta: '21601', anterior: razao(icms2025()), atual: razao(icms2026()), meses, valorDoMes: c => guias[c] });
    const mandados = r.faltam.filter(l => l.valor != null);
    const depois = razao([...icms2026(), ['10/08/2026', '10502', 'Banco Bradesco S/A', -70, '', 'Pago ICMS ref. <07/2026> conforme DAE quitado.'],
      ['31/08/2026', '40207', '(-) ICMS sobre vendas', 81.25, '', 'Pelo valor de ICMS a recolher ref. <08/2026> conforme DAE']]);
    expect(naoApareceram(mandados, depois).map(l => l.data)).toEqual(['10/09/2026', '30/09/2026', '10/10/2026']);
  });
});

describe('Replicar do ano anterior: os lucros (dois sócios, a 287)', () => {
  // a distribuição D 26501 / C 22001 e o pagamento D 22001 / C Caixa, por sócio, nos meses que teve lucro
  function lucros2025(): L[] {
    const ls: L[] = [];
    for (const m of [3, 6, 9, 12]) {
      for (const [socio, v] of [['SOCIO UM', 5000], ['SOCIO DOIS', 3000]] as const) {
        ls.push([fim(2025, m), '26501', 'Lucros/Prejuízos Acumulados', v, '92032', 'Pelo valor de Lucros á distribuir ' + socio]);
        ls.push([fim(2025, m), '10101', 'Caixa', -v, '92033', 'Pagamento de lucros distribuidos ' + socio]);
      }
    }
    return ls;
  }
  it('um padrão por sócio e lado, nos mesmos meses; sem valor (dois créditos no mês: a guia não é de um só)', () => {
    const r = replicarDoAnoAnterior({ conta: '22001', anterior: razao(lucros2025()), atual: null, meses: ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'], valorDoMes: () => 999 });
    expect(r.padroes).toHaveLength(4);
    expect(r.faltam).toHaveLength(8);
    expect(r.faltam.every(l => l.valor === null)).toBe(true);
    expect(r.faltam.filter(l => l.mes === '2026-03').map(l => l.historico)).toEqual([
      'Pelo valor de Lucros á distribuir SOCIO UM', 'Pelo valor de Lucros á distribuir SOCIO DOIS',
      'Pagamento de lucros distribuidos SOCIO UM', 'Pagamento de lucros distribuidos SOCIO DOIS',
    ]);
  });
});

describe('Replicar do ano anterior: os períodos', () => {
  it('o ano anterior inteiro e o atual até o último mês da etapa', () => {
    expect(periodosDaReplicacao(['2026-10', '2026-09'])).toEqual({ anterior: { de: '2025-01', ate: '2025-12' }, atual: { de: '2026-01', ate: '2026-10' } });
    expect(periodosDaReplicacao([])).toBeNull();
  });
});

describe('Replicar do ano anterior: a guia no Controle de tributos', () => {
  it('a coluna pelo nome da conta', () => {
    expect(colunaDoControleDaConta('PIS a Recolher')).toBe('pis');
    expect(colunaDoControleDaConta('COFINS a recolher')).toBe('cofins');
    expect(colunaDoControleDaConta('ICMS a Recolher')).toBe('icms');
    expect(colunaDoControleDaConta('ICMS Antecipação a pagar')).toBe('');
    expect(colunaDoControleDaConta('Simples Nacional a Recolher')).toBe('das');
    expect(colunaDoControleDaConta('Lucros a distribuir')).toBe('');
  });
});

// O PIS a recolher (21603) da 49 (teste de 09/12/2026): em 2025 o PIS de abril foi pago em 23/05 e o de julho em 26/08, pelo
// Caixa; em 2026 o de abril saiu em 24/07 pela InfinitePay e o de julho ainda não foi pago. Casar pela competência do
// histórico, em qualquer data do ano, e não pelo mês do lançamento.
describe('Replicar do ano anterior: o pagamento em outro mês (PIS da 49)', () => {
  const PROV = 'Pelo valor do PIS a recollher s/vendas de mercadorias ';
  function pis2025(): L[] {
    const ls: L[] = [];
    for (let m = 1; m <= 12; m++) ls.push([fim(2025, m), '40208', '(-) PIS s/ vendas', 50 + m, '00140', PROV + '<' + mm(m) + '/2025>']);
    ls.push(['23/05/2025', '10101', 'Caixa', -60.42, '00031', 'Pago PIS ref 04/2025 conforme DARF quitado.']);
    ls.push(['26/08/2025', '10101', 'Caixa', -77.86, '00031', 'Pago PIS ref 07/2025 conforme DARF quitado.']);
    return ls.sort((a, b) => a[0].split('/').reverse().join().localeCompare(b[0].split('/').reverse().join()));
  }
  function pis2026(): L[] {
    const ls: L[] = [];
    for (let m = 1; m <= 9; m++) ls.push([fim(2026, m), '40208', '(-) PIS s/ vendas', 70 + m, '00140', PROV + '<' + mm(m) + '/2026>']);
    ls.push(['24/07/2026', '10115', 'InfinitePay', -82.54, '00031', 'Pago PIS ref 04/2026 conforme DARF quitado.']);
    return ls.sort((a, b) => a[0].split('/').reverse().join().localeCompare(b[0].split('/').reverse().join()));
  }
  const meses = Array.from({ length: 10 }, (_, i) => '2026-' + mm(i + 1));

  it('o PIS de abril pago em julho por outro banco já está lançado; falta só o de julho e a provisão de outubro', () => {
    const r = replicarDoAnoAnterior({ conta: '21603', anterior: razao(pis2025()), atual: razao(pis2026()), meses });
    expect(r.faltam.map(l => [l.data, l.debito, l.credito, l.competencia])).toEqual([
      ['23/08/2026', '21603', '10101', '2026-07'],
      ['31/10/2026', '40208', '21603', '2026-10'],
    ]);
    expect(r.jaLancados).toBe(10);
  });

  it('sem a competência no histórico, casa pelo valor da guia em qualquer data', () => {
    const atual = pis2026().map((l): L => l[2] === 'InfinitePay' ? [l[0], l[1], l[2], l[3], l[4], 'Pago PIS conforme DARF'] : l);
    const guia: Record<string, number> = { '2026-04': 82.54, '2026-07': 90 };
    const r = replicarDoAnoAnterior({ conta: '21603', anterior: razao(pis2025()), atual: razao(atual), meses, valorDoMes: c => guia[c] });
    expect(r.faltam.map(l => [l.data, l.competencia, l.valor])).toEqual([['23/08/2026', '2026-07', 90], ['31/10/2026', '2026-10', null]]);
  });

  it('um pagamento de outra competência no mesmo mês não conta como o deste mês', () => {
    // em 2026 o pagamento de 05/2026 tem "ref 03/2026": não é o de abril (o de 2025 em maio era ref 04)
    const atual: L[] = [...pis2026().filter(l => l[2] !== 'InfinitePay'), ['25/05/2026', '10101', 'Caixa', -70, '00031', 'Pago PIS ref 03/2026 conforme DARF quitado.']];
    const r = replicarDoAnoAnterior({ conta: '21603', anterior: razao(pis2025()), atual: razao(atual), meses });
    expect(r.faltam.map(l => l.competencia)).toEqual(['2026-04', '2026-07', '2026-10']);
  });

  it('a competência digitada errada num mês de 2025 não faz faltar o mês de 2026 (setembro com <08/2025>)', () => {
    const anterior = pis2025().map((l): L => l[0] === '30/09/2025' ? [l[0], l[1], l[2], l[3], l[4], PROV + '<08/2025>'] : l);
    const r = replicarDoAnoAnterior({ conta: '21603', anterior: razao(anterior), atual: razao(pis2026()), meses });
    expect(r.faltam.map(l => [l.data, l.competencia])).toEqual([['23/08/2026', '2026-07'], ['31/10/2026', '2026-10']]);
    // e, se setembro faltasse, o histórico sairia com a competência certa
    const semSetembro = pis2026().filter(l => l[0] !== '30/09/2026');
    const s = replicarDoAnoAnterior({ conta: '21603', anterior: razao(anterior), atual: razao(semSetembro), meses });
    expect(s.faltam.find(l => l.mes === '2026-09')?.historico).toBe(PROV + '<09/2026>');
  });

  it('a coluna da guia pelos históricos, quando o nome da conta ainda não chegou', () => {
    expect(colunaPeloRazao(razao(pis2025()))).toBe('pis');
    expect(colunaPeloRazao(razao(icms2025()))).toBe('icms');
  });
});

