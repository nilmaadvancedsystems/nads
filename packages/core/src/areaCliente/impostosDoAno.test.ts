import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { guiasDoQuadro, impostosDoAno, planilhaDosImpostos, quadroDosImpostos } from './impostosDoAno';

const g = (tipo: string, competencia: string, valor: number, tributo?: string) => ({ tipo: tipo as 'DAS', competencia, valor, ...(tributo ? { tributo } : {}) });
const guias = [g('DAS', '2026-10', 1000), g('DAS', '2026-11', 500.5), g('DARF', '2026-10', 200, 'IRRF'), g('FGTS', '2026-10', 300), g('DAS', '2025-12', 999)];

describe('os impostos do ano (2A.15)', () => {
  it('só as guias do ano, por imposto e mês, o maior primeiro', () => {
    const l = impostosDoAno(guias, 2026);
    expect(l.map(x => [x.imposto, x.total])).toEqual([['DAS', 1500.5], ['FGTS', 300], ['DARF IRRF', 200]]);
  });
  it('o quadro: faturamento das empresas somado, a folha, cada imposto, o total e o %; até o mês de hoje', () => {
    const q = quadroDosImpostos({
      ano: 2026, hoje: new Date(2026, 10, 23),
      faturamento: [{ meses: [{ competencia: '2026-10', total: 10000 }, { competencia: '2026-11', total: null }] }, { meses: [{ competencia: '2026-10', total: 5000 }] }],
      folha: [{ competencia: '2026-10', base: 4000 }],
      guias,
    });
    expect(q.colunas).toEqual(['DAS', 'FGTS', 'DARF IRRF']);
    expect(q.meses.length).toBe(11);
    const out = q.meses[9];
    expect([out.faturamento, out.folha, out.impostos, out.total, out.porcento]).toEqual([15000, 4000, [1000, 300, 200], 1500, 0.1]);
    expect(q.meses[10].faturamento).toBeNull();
    expect([q.totais.faturamento, q.totais.folha, q.totais.total]).toEqual([15000, 4000, 2000.5]);
    expect(q.temDado).toBe(true);
  });
  it('as guias antigas e o DAS do PGDAS-D entram, sem contar a mesma guia duas vezes', () => {
    const a = (tipo: 'DAS' | 'DAE' | 'DARF', competencia: string, valor: number, enviadoEm = '2026-01-01', tributo?: string) => ({ codigo: 309, tipo, competencia, valor, enviadoEm, ...(tributo ? { tributo } : {}) });
    const r = guiasDoQuadro([{ ...g('DAS', '2026-11', 100), id: 'das-2026-11-309' }],
      [a('DAS', '2026-11', 90), a('DAS', '2026-10', 75, '2026-11-19'), a('DAS', '2026-10', 70, '2026-11-16'), a('DAE', '2026-04', 30), a('DAE', '2026-04', 20), a('DAE', '2026-04', 20, '2026-02-02'), a('DARF', '2026-04', 5, '2026-05-01', 'INSS')],
      [{ codigo: 309, meses: [{ competencia: '2026-11', das: 100 }, { competencia: '2026-10', das: 75 }, { competencia: '2026-09', das: 60 }, { competencia: '2026-08' }] }, { codigo: 292, meses: [{ competencia: '2026-10', das: 11 }] }]);
    const somado = (nome: string) => impostosDoAno(r, 2026).find(x => x.imposto === nome)?.meses;
    expect(somado('DAS')?.slice(7)).toEqual([0, 60, 86, 100, 0]);
    expect(somado('DAE')?.[3]).toBe(50);
    expect(somado('DARF INSS')?.[3]).toBe(5);
  });
  it('o DAE em Documentos com outro valor soma com o da Área; o do mesmo valor é o mesmo', () => {
    const naArea = [{ ...g('DAE', '2026-12', 100), id: 'dae-2026-12-58' }, { ...g('DAE', '2026-12', 200), id: 'dae-2-2026-12-58' }];
    const antiga = (valor: number) => ({ codigo: 58, tipo: 'DAE' as const, competencia: '2026-12', valor, enviadoEm: '2026-12-01' });
    expect(guiasDoQuadro(naArea, [antiga(200), antiga(30)], []).map(x => x.valor)).toEqual([100, 200, 30]);
  });
  it('a parcela do Simples fica na lista, mas não soma no DAS do mês nem segura o do PGDAS-D', () => {
    const das = { ...g('DAS', '2026-12', 600), id: 'das-2026-12-58' };
    const parcelas = [{ ...g('DAS', '2026-12', 250), id: 'das-parcelamento-2026-12-58' }, { ...g('DAS', '2026-12', 90), id: 'das-parcelamento-2-2026-12-58' }];
    const pgdas = [{ codigo: 58, meses: [{ competencia: '2026-12', das: 600 }] }];
    for (const guias of [[das, ...parcelas], parcelas]) {
      const r = guiasDoQuadro(guias, [], pgdas);
      expect(r).toHaveLength(3);
      expect(impostosDoAno(r, 2026)).toMatchObject([{ imposto: 'DAS', total: 600 }]);
    }
  });
  it('mais de 6 impostos: o resto em "Outras guias"', () => {
    const muitas = ['DAS', 'DAE', 'DAM', 'FGTS', 'GPS', 'ISS', 'TAXA', 'ALVARA'].map((t, i) => g(t, '2026-03', 100 - i));
    const q = quadroDosImpostos({ ano: 2026, hoje: new Date(2026, 5, 1), faturamento: [], folha: [], guias: muitas });
    expect(q.colunas.length).toBe(7);
    expect(q.colunas[6]).toBe('Outras guias');
    expect(q.meses[2].impostos[6]).toBe(93 + 94);
  });
  it('a planilha diz que é das guias emitidas e fecha o total', () => {
    const q = quadroDosImpostos({ ano: 2026, hoje: new Date(2026, 10, 23), faturamento: [], folha: [], guias });
    const wb = XLSX.read(planilhaDosImpostos('PADARIA BOA', q), { type: 'array' });
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 });
    expect(String(aoa[1][0])).toContain('guias que o escritório emitiu');
    expect(aoa[3]).toEqual(['Mês', 'Faturamento (notas)', 'Folha (base do FGTS)', 'DAS', 'FGTS', 'DARF IRRF', 'Total das guias', '% do faturamento']);
    expect(aoa[aoa.length - 1][6]).toBe(2000.5);
  });
});
