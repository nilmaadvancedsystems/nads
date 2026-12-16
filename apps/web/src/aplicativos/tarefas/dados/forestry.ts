// As compras das empresas Forestry (08/12/2026): as notas, o plano e o histórico do backup do Alterdata (o robô grava em
// forestryCompras), a planilha do Aegro do mês e o que o Fernando decidiu em cada nota (forestryDestinos). Interface + a
// versão de exemplo; a do banco é forestry.firestore.ts.
import type { forestry as f } from '@nads/core';

export interface PlanilhaGuardada { linhas: f.LinhaDoAegro[]; arquivo: string; lidaEm: string; lidaPor: string }

export interface MesDoForestry {
  carregada: boolean;
  falhou: boolean;
  notas: f.NotaDoAlterdata[];
  /** as dos 4 meses de trás: ensinam a conta de cada categoria */
  anteriores: f.NotaDoAlterdata[];
  /** null = o robô ainda não gravou o ano */
  base: f.BaseDoAlterdata | null;
  planilha: PlanilhaGuardada | null;
  decisoes: Readonly<Record<string, f.DecisaoDaNota>>;
}
export const MES_VAZIO: MesDoForestry = { carregada: false, falhou: false, notas: [], anteriores: [], base: null, planilha: null, decisoes: {} };

/** O que muda numa nota; null tira o campo (a conta volta à sugerida, a nota deixa de estar conferida). */
export type MudancaDaNota = { d?: string | null; c?: string | null; h?: string | null; x?: string | null; n?: string | null; dt?: string | null; ok?: true | null; saiu?: string | null };

export interface RepoForestry {
  exemplos: boolean;
  /** o mês (AAAA-MM); pedir já começa a ler */
  doMes(competencia: string): MesDoForestry;
  guardarPlanilha(competencia: string, arquivo: string, linhas: readonly f.LinhaDoAegro[]): Promise<void>;
  decidir(competencia: string, mudancas: Readonly<Record<string, MudancaDaNota>>): Promise<void>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

/** 2026-01 → 2025-12, 2025-11, 2025-10, 2025-09 */
export function mesesAnteriores(competencia: string, quantos = 4): string[] {
  const [a, m] = competencia.split('-').map(Number);
  return Array.from({ length: quantos }, (_, i) => new Date(Date.UTC(a, m - 2 - i, 1)).toISOString().slice(0, 7));
}

/** As notas de exemplo (tudo fictício). */
export const EXEMPLO_FORESTRY: { notas: f.NotaDoAlterdata[]; anteriores: f.NotaDoAlterdata[]; base: f.BaseDoAlterdata } = {
  anteriores: [],
  notas: ([
    [413, 'NF', '11111111000111', '1001', 5, 429.9, '1407'], [413, 'NF', '22222222000122', '1002', 9, 15300, '1556'], [413, 'SERV', '33333333000133', '17', 10, 2320, ''],
    [418, 'NF', '44444444000144', '702', 11, 250, '1653'], [418, 'NF', '55555555000155', '88', 12, 97.5, '1556'], [417, 'NF', '44444444000144', '703', 12, 131.2, '1653'],
  ] as [number, f.TipoDaNota, string, string, number, number, string][]).map(([e, t, cnpj, n, dia, v, cf]) => {
    const data = mesesAnteriores(new Date().toISOString().slice(0, 7), 1)[0] + '-' + String(dia).padStart(2, '0');
    return { e, t, f: cnpj, n, s: '1', em: data, en: data, v, cf, d: '', c: '', k: 'sem lancamento' };
  }),
  base: {
    planos: { 413: '413', 417: '413', 418: '413' },
    contas: [['413', '4501', '4.2.3.1.008.03', 'Pecas e acessorios', 1], ['413', '4734', '4.2.3.1.025.01', 'Combustível e lubrificantes', 1], ['413', '5012', '4.3.1.1.003.01', 'Honorarios Contabeis', 1], ['413', '743', '1.2.1.4.001.02', 'Floresta em Formação', 1], ['413', '1295', '1.2.3.2.011.05', 'Implementos agricolas diversos', 0]],
    historico: [[413, '11111111000111', 'NF', '4501', 8, 4100, ''], [413, '22222222000122', 'NF', '743', 2, 9000, ''], [413, '22222222000122', 'NF', '4501', 1, 300, ''], [413, '33333333000133', 'SERV', '5012', 10, 23200, ''], [418, '44444444000144', 'NF', '4734', 30, 9100, ''], [417, '44444444000144', 'NF', '4734', 12, 2100, '']],
    fornecedores: [['413', '11111111000111', '9001', 8], ['413', '22222222000122', '9002', 3], ['413', '33333333000133', '9003', 10], ['413', '44444444000144', '9004', 42]],
    historicos: [['', '00066', 'Pela aquisição de peças conf nota fiscal nº'], ['', '00061', 'Pela compra de combustíveis conf nota fiscal'], ['', '00215', 'Pelo valor de Serviços Tomados conf. NF nº'], ['', '00121', 'Pelo valor de honorários contábeis a pagar']],
    usoHistorico: [[413, 'NF', '4501', '00066', 40], [413, 'SERV', '5012', '00121', 10], [418, 'NF', '4734', '00061', 30], [417, 'NF', '4734', '00061', 12]],
    histFornecedor: [[413, '11111111000111', 'NF', '00066', 8]],
    nomes: [['11111111000111', 'EXEMPLO PECAS LTDA'], ['22222222000122', 'EXEMPLO AGRICOLA LTDA'], ['33333333000133', 'EXEMPLO CONTABILIDADE LTDA'], ['44444444000144', 'POSTO EXEMPLO LTDA'], ['55555555000155', 'LOJA NOVA EXEMPLO LTDA']],
  },
};

/** Aplica a mudança numa decisão (o null tira o campo). */
export function comMudanca(antes: f.DecisaoDaNota | undefined, m: MudancaDaNota, por: string, em: string): f.DecisaoDaNota {
  const r: Record<string, unknown> = { ...antes, por, em };
  for (const [k, v] of Object.entries(m)) if (v === null) delete r[k]; else if (v !== undefined) r[k] = v;
  return r as f.DecisaoDaNota;
}

export function criarForestryMemoria(): RepoForestry {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const meses = new Map<string, MesDoForestry>();
  const doMes = (c: string) => {
    let m = meses.get(c);
    if (!m) { m = { ...MES_VAZIO, carregada: true, ...EXEMPLO_FORESTRY, notas: EXEMPLO_FORESTRY.notas.filter(n => n.en.startsWith(c)) }; meses.set(c, m); }
    return m;
  };
  const trocar = (c: string, x: Partial<MesDoForestry>) => { meses.set(c, { ...doMes(c), ...x }); ver++; for (const o of ouvintes) o(); };
  return {
    exemplos: true,
    doMes,
    async guardarPlanilha(c, arquivo, linhas) { trocar(c, { planilha: { linhas: [...linhas], arquivo, lidaEm: new Date().toISOString(), lidaPor: 'exemplo' } }); },
    async decidir(c, ms) {
      const decisoes = { ...doMes(c).decisoes };
      for (const [id, m] of Object.entries(ms)) decisoes[id] = comMudanca(decisoes[id], m, 'exemplo', new Date().toISOString());
      trocar(c, { decisoes });
    },
    assinar(o) { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
    versao: () => ver,
  };
}
