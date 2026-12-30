import { describe, expect, it } from 'vitest';
import { lerExtratoPgdas, type ExtratoPgdas } from './extratoPgdas';
import { A, B, extrato } from './extratoPgdas.fixtures';
import { cnpjFormatado, faixaDoRbt12, REGRA_IBS_CBS_2026, relatorioDoExtrato, type RegraIbsCbs } from './relatorioPgdas';

const validada: RegraIbsCbs = { ...REGRA_IBS_CBS_2026, validada: true };
const ler = (d: Parameters<typeof extrato>[0]) => lerExtratoPgdas(extrato(d)) as ExtratoPgdas;

describe('o relatório do PGDAS-D (15/12/2026)', () => {
  it('a faixa do Simples pelo RBT12, e o CNPJ formatado', () => {
    expect([0, 180000, 180000.01, 540000, 720000, 3600000, 4800000, 5000000].map(faixaDoRbt12)).toEqual([1, 1, 2, 3, 3, 5, 6, 6]);
    expect(cnpjFormatado('11222333000181')).toBe('11.222.333/0001-81');
    expect(cnpjFormatado('12345')).toBe('12345');
  });

  it('serviços: cabeçalho, faturamento, 12 meses e a alíquota de cada atividade', () => {
    const r = relatorioDoExtrato(ler(A), validada);
    expect(r.rascunho).toBe(false);
    expect(r.empresa).toEqual({ nome: 'EMPRESA FICTICIA DE SERVICOS LTDA', cnpj: '11.222.333/0001-81', municipio: 'CIDADE EXEMPLO', uf: 'MG', regime: 'Simples Nacional' });
    expect(r.periodo).toBe('09/2026');
    expect(r.atividades).toEqual(['Serviços (Anexo III)', 'Serviços (Anexo III) · ISS retido']);
    expect(r.faturamento).toMatchObject({ rbt12: 540000, media: 45000, mesesNaMedia: 12, faixa: 3, percentualDoLimite: 11.25, sublimite: 3600000 });
    expect(r.faturamento.faixaTexto).toBe('3ª faixa: de R$ 360.000,01 a R$ 720.000,00');
    expect(r.meses).toHaveLength(12);
    // o mês do PA (09/2026, RPA de 50 mil) e os 11 antes dele (18/12/2026)
    expect(r.meses[0]).toEqual({ rotulo: '10/2025', valor: 45000 });
    expect(r.meses[10]).toEqual({ rotulo: '08/2026', valor: 45000 });
    expect(r.meses[11]).toEqual({ rotulo: '09/2026', valor: 50000 });
    expect(r.totalDosMeses).toBe(11 * 45000 + 50000);
    expect(r.aliquotas[0]).toMatchObject({ receita: 40000, aliquotaEfetiva: 10.2333 });
    expect(r.aliquotas[1]).toMatchObject({ receita: 10000, aliquotaEfetiva: 6.9075 });
    // ISS, ICMS, PIS e COFINS à parte (18/12/2026): a soma das atividades e o % sobre a receita do mês (50 mil); a atividade
    // com ISS retido não soma ISS
    const e = ler(A);
    const soma = (t: 'ISS' | 'ICMS' | 'PIS' | 'COFINS') => Math.round(e.atividades.reduce((s, a) => s + a.tributos[t], 0) * 100) / 100;
    expect(r.tributosSeparados.map(t => t.tributo)).toEqual(['ISS', 'ICMS', 'PIS', 'COFINS']);
    for (const t of r.tributosSeparados) {
      expect(t.valor).toBe(soma(t.tributo));
      expect(t.percentualDaReceita).toBeCloseTo((t.valor / 50000) * 100, 3);
    }
    expect(r.tributosSeparados[0].valor).toBe(e.atividades[0].tributos.ISS);
    expect(r.tributosSeparados.find(t => t.tributo === 'ICMS')?.valor).toBe(0);
    // a CBS (PIS + COFINS) e o IBS (ICMS + ISS) com a alíquota sobre a receita do mês (18/12/2026)
    const valorDe = (t: string) => r.tributosSeparados.find(x => x.tributo === t)!.valor;
    expect(r.ibsCbs.cbs.valor).toBeCloseTo(valorDe('PIS') + valorDe('COFINS'), 2);
    expect(r.ibsCbs.ibs.valor).toBeCloseTo(valorDe('ICMS') + valorDe('ISS'), 2);
    expect(r.ibsCbs.cbs.aliquota).toBeCloseTo((r.ibsCbs.cbs.valor / 50000) * 100, 3);
    expect(r.ibsCbs.ibs.aliquota).toBeCloseTo((r.ibsCbs.ibs.valor / 50000) * 100, 3);
    expect(r.das).toEqual({ valor: 4784.08, vencimento: '20/10/2026', numero: '07202600000000001' });
  });

  it('indústria com exportação: o mês soma interno e externo', () => {
    const r = relatorioDoExtrato(ler(B), validada);
    expect(r.atividades).toEqual(['Venda de produtos industrializados (Anexo II)']);
    expect(r.faturamento.rbt12).toBe(500000);
    expect(r.meses.find(m => m.rotulo === '06/2026')?.valor).toBe(50000);
    expect(r.meses).toHaveLength(12);
    expect(r.meses[11].rotulo).toBe(r.periodo);
    expect(r.totalDosMeses).toBe(r.meses.reduce((s, m) => s + m.valor, 0));
    expect(r.aliquotas[0]).toMatchObject({ aliquotaEfetiva: 7.1125 });
  });

  it('com a regra não validada, o relatório é rascunho', () => {
    expect(relatorioDoExtrato(ler(A), { ...REGRA_IBS_CBS_2026, validada: false }).rascunho).toBe(true);
    // a de 2026 foi validada pelo dono em 18/12/2026: o relatório sai definitivo
    expect(relatorioDoExtrato(ler(A), REGRA_IBS_CBS_2026).rascunho).toBe(false);
  });

  it('o PA de um ano depois do da regra é rascunho; o do ano dela e os antigos, não', () => {
    const doPa = (periodo: string) => relatorioDoExtrato({ ...ler(A), periodo }, REGRA_IBS_CBS_2026).rascunho;
    expect(['2025-12', '2026-12', '2027-01'].map(doPa)).toEqual([false, false, true]);
  });

  it('o rodapé traz a apuração, o DAS e a base legal, nesta ordem', () => {
    const r = relatorioDoExtrato(ler(A), validada);
    expect(r.rodape[0]).toBe('Fontes: Extrato do PGDAS-D, apuração nº 11222333202609001; DAS nº 07202600000000001.');
    expect(r.rodape[1]).toContain('Lei Complementar nº 123/2006, art. 18');
    expect(r.rodape.join(' ')).toContain('Emenda Constitucional nº 132/2023');
    expect(r.rodape.join(' ')).toContain('Lei Complementar nº 214/2025');
  });

  it('sem DAS gerado, o relatório sai sem o bloco do DAS (e o rodapé sem o número dele)', () => {
    const r = relatorioDoExtrato(ler({ ...A, das: null }), validada);
    expect(r.das).toBeNull();
    expect(r.rodape[0]).toBe('Fontes: Extrato do PGDAS-D, apuração nº 11222333202609001.');
  });
});

it('o CNPJ com letras formatado', () => {
  expect(cnpjFormatado('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
});
