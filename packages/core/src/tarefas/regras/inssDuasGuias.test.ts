import { describe, expect, it } from 'vitest';
import { competenciasTrocadasNoHistorico, conferirInss, type GuiaDoInss } from './inss';
import type { RazaoDaConta } from './razao';

// dados inventados (28/12/2026): dois DARFs da mesma competência
const razao = (linhas: [string, number, string][]): RazaoDaConta => {
  let saldo = 0;
  const lancamentos = linhas.map(([data, valor, historico]) => {
    saldo = Math.round((saldo + valor) * 100) / 100;
    return { data, contrapartida: valor > 0 ? '81002' : '10501', nomeContrapartida: '', valor, codigoHistorico: '', historico, saldo };
  });
  return { lancamentos, saldoInicial: 0, saldoFinal: saldo, inicio: '2026-05-01', fim: lancamentos[lancamentos.length - 1].data };
};
const guia = (numero: string, itens: [string, number][]): GuiaDoInss => {
  const total = itens.reduce((s, i) => s + i[1], 0);
  return { competencia: '2026-05', numero, vencimento: '2026-06-19', pagaEm: '2026-06-19', banco: '', principal: total, total,
    itens: itens.map(([codigo, v]) => ({ codigo, variacao: '01', descricao: 'CP', principal: v, total: v })) };
};
const SEG = guia('1', [['1082', 100]]);
const PAT = guia('2', [['1138', 200]]);
const PROVISOES: [string, number, string][] = [
  ['2026-05-31', 100, 'INSS descontado em folha a recolher <05/2026>'],
  ['2026-05-31', 200, 'INSS empresa a recolher <05/2026>'],
];
const PAGOS: [string, number, string][] = [['2026-06-19', -100, 'Pagamento de INSS'], ['2026-06-19', -200, 'Pagamento de INSS']];
const MESES = ['2026-05', '2026-06'];

describe('a conferência do INSS com duas guias no mesmo mês', () => {
  it('códigos diferentes somam: nada a lançar, cada uma com a sua baixa', () => {
    const c = conferirInss(razao([...PROVISOES, ...PAGOS]), [SEG, PAT], MESES, undefined, [], { soExatas: true });
    expect(c.meses[0]).toMatchObject({ provisao: 300, diferenca: 0 });
    expect(c.meses[0].guia?.principal).toBe(300);
    expect(c.meses[0].partes).toEqual([SEG, PAT]);
    expect(c.sugestoes).toEqual([]);
    expect(c.baixas).toHaveLength(2);
    expect(c.meses[0].avisoDasGuias).toBeFalsy();
  });

  it('o mesmo código em duas guias diferentes: não soma, não sugere provisão e avisa', () => {
    const outra = guia('3', [['1082', 130], ['1138', 200]]);
    const c = conferirInss(razao(PROVISOES), [SEG, outra], MESES);
    expect(c.meses[0].guia?.principal).toBe(100);
    expect(c.sugestoes.filter(s => s.tipo === 'provisao')).toEqual([]);
    expect(c.meses[0].avisoDasGuias).toContain('05/2026');
    expect(competenciasTrocadasNoHistorico(razao(PROVISOES), [SEG, outra], MESES)).toEqual([]);
  });

  it('a guia repetida com outro número não soma em dobro', () => {
    const c = conferirInss(razao([PROVISOES[0]]), [SEG, guia('8', [['1082', 100]])], MESES);
    expect(c.meses[0]).toMatchObject({ diferenca: 0 });
    expect(c.meses[0].guia?.principal).toBe(100);
    expect(c.meses[0].avisoDasGuias).toContain('05/2026');
  });
});
