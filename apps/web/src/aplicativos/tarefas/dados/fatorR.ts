// A Projeção do Fator R (26/11/2026: a planilha "PROJEÇÃO FATOR R 6.0" do Fiscal em Fiscal › Ferramentas): os documentos da
// empresa por ano (fatorR/{ano}_{código}, a receita e a folha digitadas ou do PDF) e o PGDAS-D dela que o robô do e-CAC
// trouxe (pgdas/{código}). Lido uma vez ao abrir a empresa (sem ficar ouvindo: as leituras do banco já passam da cota).
// Interface + a versão de exemplo; a do banco é fatorR.firestore.ts.
import { tarefas as t } from '@nads/core';

const f = t.fatorR;

export interface EmpresaDoFatorR {
  carregada: boolean;
  /** a leitura dos documentos falhou (sem permissão, sem internet) */
  falhou: boolean;
  anos: ReadonlyMap<number, t.fatorR.FatorRDoAno>;
  /** o PGDAS-D do robô; null = a empresa ainda não tem (ou a leitura dele falhou) */
  pgdas: t.fatorR.PgdasParaOFatorR | null;
  /** quando o robô consultou (ISO); '' sem o PGDAS-D */
  pgdasConsultadoEm: string;
}

export interface RepoFatorR {
  exemplos: boolean;
  /** pedir já lê (uma vez) os documentos dos anos e o PGDAS-D da empresa */
  daEmpresa(codigo: number, anos: readonly number[]): EmpresaDoFatorR;
  /** grava os documentos (com quem e quando) e já mostra na tela */
  salvar(docs: readonly t.fatorR.FatorRDoAno[]): Promise<void>;
  /**
   * o extrato do PGDAS-D subido aqui também vai para o faturamento (27/11/2026: "quando a pessoa for fazer a planilha de fator
   * r e subir o extrato do pgdas ja subir la no faturamento"): junta no pgdas/{código}, o mesmo que o robô do e-CAC grava e
   * que a relação de faturamento do Fiscal e a Área do Cliente leem. true = foi; false = não deu (nos exemplos, sem gravar)
   */
  extratoNoFaturamento(empresa: { codigo: number; cnpj: string; nome: string }, extrato: t.pgdas.ExtratoDoPgdas): Promise<boolean>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

const chave = (codigo: number, anos: readonly number[]) => codigo + ':' + anos.join(',');

/** Os números de exemplo (sem o banco): a receita e a folha digitadas até 2025 e, de 2026, o PGDAS-D do robô. */
export function exemploDoFatorR(codigo: number, hoje: Date): { docs: t.fatorR.FatorRDoAno[]; pgdas: t.fatorR.PgdasParaOFatorR } {
  const base = 30000 + (codigo % 7) * 5000;
  const docs = new Map<number, t.fatorR.FatorRDoAno>();
  const pgdas: { meses: Record<string, { receita: number; atividades?: t.pgdas.AtividadeDoExtrato[] }>; folhas: Record<string, { valor: number }> } = { meses: {}, folhas: {} };
  const atual = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  const ultimoFechado = f.somarMeses(atual, -1);
  f.competenciasEntre(f.somarMeses(atual, -24), ultimoFechado).forEach((c, i) => {
    const receita = Math.round((base + ((i * 3917) % 9000)) * 100) / 100;
    const folha = Math.round((base * 0.27 + ((i * 1733) % 1500)) * 100) / 100;
    if (c >= hoje.getFullYear() + '-01') {
      // o extrato do próprio mês: serviço com fator r, serviço do Anexo III sem ele e a obra no Anexo IV
      const noIV = Math.round(receita * 30) / 100, noIII = Math.round(receita * 20) / 100;
      pgdas.meses[c] = { receita, atividades: [
        { descricao: 'Prestação de Serviços, exceto para o exterior - Não sujeitos ao fator “r” e tributados pelo Anexo III', receita: noIII, anexo: 'III' },
        { descricao: 'Prestação de Serviços, exceto para o exterior - Sujeitos ao fator “r”', receita: Math.round((receita - noIV - noIII) * 100) / 100 },
        { descricao: 'Prestação de Serviços, exceto para o exterior - Sujeitos ao Anexo IV', receita: noIV, anexo: 'IV' },
      ] };
      if (c < ultimoFechado) pgdas.folhas[c] = { valor: folha }; return; }
    const ano = Number(c.slice(0, 4));
    let d = docs.get(ano) ?? f.fatorRVazio(ano, codigo);
    d = f.comValorDoMes(f.comValorDoMes(d, c, 'receita', receita), c, 'folha', folha);
    docs.set(ano, d);
  });
  return { docs: [...docs.values()], pgdas };
}

export function criarFatorRMemoria(semente: (codigo: number) => { docs: t.fatorR.FatorRDoAno[]; pgdas: t.fatorR.PgdasParaOFatorR | null } = () => ({ docs: [], pgdas: null })): RepoFatorR {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const guardados = new Map<string, t.fatorR.FatorRDoAno>();
  const pgdas = new Map<number, t.fatorR.PgdasParaOFatorR | null>();
  const vistas = new Map<string, EmpresaDoFatorR>();
  const daSemente = (codigo: number) => {
    if (pgdas.has(codigo)) return;
    const s = semente(codigo);
    pgdas.set(codigo, s.pgdas);
    for (const d of s.docs) guardados.set(f.idDoFatorR(d.ano, d.codigo), d);
  };
  return {
    exemplos: true,
    daEmpresa(codigo, anos) {
      const k = chave(codigo, anos);
      let v = vistas.get(k);
      if (!v) {
        daSemente(codigo);
        const p = pgdas.get(codigo) || null;
        v = { carregada: true, falhou: false, pgdas: p, pgdasConsultadoEm: p ? new Date().toISOString() : '',
          anos: new Map(anos.map(a => [a, guardados.get(f.idDoFatorR(a, codigo)) ?? f.fatorRVazio(a, codigo)])) };
        vistas.set(k, v);
      }
      return v;
    },
    async extratoNoFaturamento(empresa, extrato) {
      daSemente(empresa.codigo);
      const novo = t.pgdas.juntarExtrato(null, extrato, empresa, new Date());
      const antes = pgdas.get(empresa.codigo);
      pgdas.set(empresa.codigo, { ...novo, meses: { ...(antes?.meses || {}), ...novo.meses }, folhas: { ...(antes?.folhas || {}), ...novo.folhas } } as t.fatorR.PgdasParaOFatorR);
      vistas.clear();
      ver++; for (const o of ouvintes) o();
      return true;
    },
    async salvar(docs) {
      for (const d of docs) guardados.set(f.idDoFatorR(d.ano, d.codigo), { ...d, atualizadoEm: new Date().toISOString(), atualizadoPor: 'exemplo' });
      vistas.clear(); ver++; for (const o of ouvintes) o();
    },
    assinar(o) { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
    versao: () => ver,
  };
}
