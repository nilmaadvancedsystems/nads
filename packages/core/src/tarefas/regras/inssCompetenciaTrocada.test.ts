import { describe, expect, it } from 'vitest';
import { competenciasTrocadasNoHistorico, conferirInss, type GuiaDoInss } from './inss';
import { lerRazao } from './razao';

const CAB = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo', 'Observação'];
const L = (data: string, contra: string, valor: number, hist: string, saldo: number) => ['', '', data, '', contra, contra ? 'Férias a Pagar' : '', valor, '', hist, saldo, ''];
const guia = (competencia: string, principal: number, pagaEm: string): GuiaDoInss => ({ competencia, numero: '', vencimento: pagaEm, pagaEm, banco: '', itens: [], principal, total: principal });
const MESES = ['2026-09', '2026-10'];
const GUIAS = [guia('2026-09', 1000, '2026-10-19'), guia('2026-10', 1214.56, '2026-11-16')];

// a 287 (09/12/2026): as férias de 09 lançadas em 02/10 com "<09/2026>", que a guia de 10 pagou
const RAZAO = lerRazao([CAB,
  L('30/09/2026', '21406', 1000, 'Pelo valor de INSS descontado em folha a recolher  <09/2026> FULANO', 1000),
  L('02/10/2026', '21409', 3.76, 'Pelo valor de INSS a recolher em férias <09/2026> ROBSON GUALBERTO DANTAS', 1003.76),
  L('02/10/2026', '21409', 10.8, 'Pelo valor de INSS a recolher em férias <09/2026> GISLENE SANTANA DOS SANTOS', 1014.56),
  L('19/10/2026', '', -1000, 'Pagamento de INSS <09/2026>', 14.56),
  L('31/10/2026', '21406', 1200, 'Pelo valor de INSS descontado em folha a recolher  <10/2026> FULANO', 1214.56),
]);

describe('a competência trocada no histórico (Vitor, 09/12/2026, na 287)', () => {
  it('acha as férias de 02/10 com "<09/2026>" que a guia de 10 pagou e dá o histórico com "<10/2026>"', () => {
    expect(conferirInss(RAZAO, GUIAS, MESES).meses.map(m => m.diferenca)).toEqual([-14.56, 14.56]);
    const x = competenciasTrocadasNoHistorico(RAZAO, GUIAS, MESES);
    expect(x.map(i => [i.lancamento.valor, i.de, i.para, i.nome, i.historicoNovo])).toEqual([
      [3.76, '2026-09', '2026-10', 'ROBSON GUALBERTO DANTAS', 'Pelo valor de INSS a recolher em férias <10/2026> ROBSON GUALBERTO DANTAS'],
      [10.8, '2026-09', '2026-10', 'GISLENE SANTANA DOS SANTOS', 'Pelo valor de INSS a recolher em férias <10/2026> GISLENE SANTANA DOS SANTOS'],
    ]);
  });
  it('não mexe quando levar para o mês da data não zera os dois meses (a guia de 10 sem as férias)', () => {
    expect(competenciasTrocadasNoHistorico(RAZAO, [GUIAS[0], guia('2026-10', 1200, '2026-11-16')], MESES)).toEqual([]);
  });
  it('não mexe no pagamento nem quando a guia bate', () => {
    expect(competenciasTrocadasNoHistorico(RAZAO, [guia('2026-09', 1014.56, '2026-10-19'), guia('2026-10', 1200, '2026-11-16')], MESES)).toEqual([]);
  });
});
