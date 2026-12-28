import { describe, expect, it } from 'vitest';
import { conferirFgts, type GuiaDoFgts, type LancamentoDoBanco } from './fgts';
import type { RazaoDaConta } from './razao';

// dados inventados (28/12/2026): o mês com a guia mensal e a rescisória
const razao = (linhas: [string, number, string][]): RazaoDaConta => {
  let saldo = 0;
  const lancamentos = linhas.map(([data, valor, historico]) => {
    saldo = Math.round((saldo + valor) * 100) / 100;
    return { data, contrapartida: valor > 0 ? '81001' : '10501', nomeContrapartida: '', valor, codigoHistorico: '', historico, saldo };
  });
  return { lancamentos, saldoInicial: 0, saldoFinal: saldo, inicio: lancamentos[0].data, fim: lancamentos[lancamentos.length - 1].data };
};
const guia = (numero: string, vencimento: string, pessoas: [string, string, number][], emissao = ''): GuiaDoFgts => ({
  numero, competencia: '2026-05', vencimento, emissao, total: pessoas.reduce((s, p) => s + p[2], 0),
  trabalhadores: pessoas.map(([nome, cpf, valor]) => ({ nome, cpf, matricula: '', base: 0, valor })),
});
const MENSAL = guia('1', '2026-06-19', [['ANA TESTE', '111', 80]]);
const RESCISAO = guia('2', '2026-05-22', [['BRUNO TESTE', '222', 48]]);
const PROVISOES: [string, number, string][] = [
  ['2026-05-20', 48, 'FGTS a recolher s/ folha <05/2026> BRUNO TESTE'],
  ['2026-05-31', 80, 'FGTS a recolher s/ folha <05/2026> ANA TESTE'],
];
const MESES = ['2026-05', '2026-06'];

describe('a conferência do FGTS com duas guias no mesmo mês', () => {
  it('soma a mensal e a rescisória, casa um pagamento para cada e não sugere nada', () => {
    const c = conferirFgts(razao([PROVISOES[0], ['2026-05-22', -48, 'Pagamento FGTS'], PROVISOES[1], ['2026-06-19', -80, 'Pagamento FGTS']]), [RESCISAO, MENSAL], MESES);
    expect(c.sugestoes).toEqual([]);
    expect(c.meses[0]).toMatchObject({ provisao: 128, diferenca: 0, situacao: 'ok' });
    expect(c.meses[0].guia?.total).toBe(128);
    expect(c.meses[0].avisoDasGuias).toBeFalsy();
    expect(c.pagamentosSemGuia).toEqual([]);
    expect(c.antesDoPeriodo).toBe(0);
  });

  it('um só débito no razão com a soma das duas também vale', () => {
    const c = conferirFgts(razao([...PROVISOES, ['2026-06-19', -128, 'Pagamento FGTS']]), [RESCISAO, MENSAL], MESES);
    expect(c.sugestoes).toEqual([]);
    expect(c.meses[0].situacao).toBe('ok');
    expect(c.pagamentosSemGuia).toEqual([]);
  });

  it('só uma paga no extrato: sugere a baixa dela, e a que vence depois do período fica no saldo esperado', () => {
    const banco: LancamentoDoBanco[] = [{ data: '2026-05-22', valor: -4800, historico: 'PIX', banco: 'Banco X' }];
    const c = conferirFgts(razao(PROVISOES), [RESCISAO, MENSAL], ['2026-05'], banco);
    expect(c.sugestoes.map(s => [s.tipo, s.valor, s.data])).toEqual([['pagamento', 48, '2026-05-22']]);
    expect(c.saldoEsperado).toBe(80);
    expect(c.antesDoPeriodo).toBe(0);
  });

  it('a guia refeita igual, com outro número, não soma em dobro', () => {
    const refeita = guia('9', '2026-06-19', [['ANA TESTE', '111', 80]]);
    const c = conferirFgts(razao([PROVISOES[1], ['2026-06-19', -80, 'Pagamento FGTS']]), [MENSAL, refeita], MESES);
    expect(c.meses[0].guia?.total).toBe(80);
    expect(c.sugestoes).toEqual([]);
    expect(c.meses[0].avisoDasGuias).toContain('05/2026');
  });

  it('o mesmo trabalhador com valores diferentes (retificadora ou complementar): não soma, não sugere e avisa', () => {
    const outra = guia('9', '2026-06-19', [['ANA TESTE', '111', 90]], '2026-06-10');
    const c = conferirFgts(razao([PROVISOES[1]]), [MENSAL, outra], MESES);
    expect([80, 90]).toContain(c.meses[0].guia?.total);
    expect(c.sugestoes).toEqual([]);
    expect(c.meses[0].avisoDasGuias).toContain('05/2026');
  });
});
