// A leitura da planilha do Aegro que o grupo manda todo mês: a aba das contas (o que foi lançado no mês) e a do extrato (o
// que foi pago). As colunas são achadas pelo nome; a empresa, o centro, a unidade e o local saem dos Agrupadores.
import * as XLSX from 'xlsx';
import type { LinhaDoAegro } from './tipos';

/** As categorias do Aegro que são compra ou serviço; salário, imposto, banco, empréstimo e receita ficam de fora. */
const COMPRA = /^(4\.1\.[1-7]\b|4\.1\.8\.(19|21|23|25|27)\b|4\.1\.9\b|4\.2\.(2|3|4|7|8|9|10|12|15)\b|4\.2\.1\.(15|16)\b|4\.2\.11\.2\b|4\.2\.6\.2\b|4\.4\b)/;
export const ehCompra = (categoria: string) => COMPRA.test(categoria.trim());

const limpo = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
export const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
const digitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');
/** "POSTO X - COD: 4894" → "POSTO X" */
export const nomeDoFornecedor = (v: unknown) => semAcento(limpo(v).replace(/\s*-\s*COD\b.*$/i, ''));

/** O número da coluna Nota Fiscal: "NF13", "0065" e "65-1" → "13", "65"; recibo, boleto e "AGUARDANDO NF" → "". */
export function numeroDaNota(v: unknown): string {
  const m = limpo(v).toUpperCase().match(/^(?:N\s*F\s*[A-Z-]*\s*[:º°.]?\s*)?0*(\d{1,15})(?:[-/ ]\d{1,2})?$/);
  return m ? m[1] : '';
}

const dataIso = (v: unknown): string => {
  if (typeof v === 'number' && v > 20000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const m = limpo(v).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
};
const numero = (v: unknown): number => {
  if (typeof v === 'number') return v;
  const n = Number(limpo(v).replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const centavos = (n: number) => Math.round(n * 100) / 100;

/** "4.1.1.7 Inseticida (2,2%), 4.1.1.6 Herbicida (97,8%)" → cada categoria com a parte dela no valor. */
function categoriasDe(texto: string, valor: number): { nome: string; valor: number }[] {
  const partes = [...texto.matchAll(/(\d[\d.]* .*?) \((\d+(?:,\d+)?)%\)(?:, |$)/g)];
  if (!partes.length) return [{ nome: texto, valor }];
  return partes.map(p => ({ nome: p[1].trim(), valor: centavos(valor * Number(p[2].replace(',', '.')) / 100) }));
}

const agrupador = (texto: string, sigla: string) => {
  const todos = texto.split(',').map(limpo).filter(p => p.startsWith(sigla + ' - ')).map(p => p.slice(sigla.length + 3));
  return [...new Set(todos)].join(' / ');
};

/** Os números de 2 a 15 dígitos escritos depois de "NF" (a descrição e a coluna da nota com mais de um número). */
function numerosDe(documento: string, descricao: string): string[] {
  const dep = [...descricao.matchAll(/\bNF[SE]?\b[\s:º°.]*([\d\s/-]+)/gi)].map(m => m[1]).join(' ');
  const doc = /\bM[EÊ]S\b|\d{2}\/20\d{2}/i.test(documento) ? '' : documento;
  return [...new Set((doc + ' ' + dep).match(/\d{2,15}/g)?.map(x => x.replace(/^0+/, '')).filter(x => x.length >= 2) || [])];
}

/** As placas na descrição ("REFERENTE ABASTECIMENTO ABC1D23"): a antiga e a do Mercosul. */
const placasDe = (descricao: string) => [...new Set([...semAcento(descricao).matchAll(/(?:^|[^A-Z0-9])([A-Z]{3})[- ]?(\d[A-J0-9]\d{2})(?![A-Z0-9])/g)].map(m => m[1] + m[2]))];

export interface PlanilhaDoAegro {
  linhas: LinhaDoAegro[];
  /** a competência que mais aparece nas contas (AAAA-MM) */ competencia: string;
}

type Folha = { linhas: unknown[][]; coluna: (nome: string) => number };

function folhaCom(wb: XLSX.WorkBook, colunas: readonly string[]): Folha | null {
  for (const nome of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nome], { header: 1, raw: true, defval: null });
    const i = aoa.slice(0, 15).findIndex(l => { const t = l.map(c => semAcento(limpo(c))); return colunas.every(c => t.includes(c)); });
    if (i < 0) continue;
    const cab = aoa[i].map(c => semAcento(limpo(c)));
    return { linhas: aoa.slice(i + 1), coluna: c => cab.indexOf(c) };
  }
  return null;
}

export function lerPlanilhaDoAegro(bytes: ArrayBuffer | Uint8Array): PlanilhaDoAegro {
  const wb = XLSX.read(bytes, { type: 'array' });
  const contas = folhaCom(wb, ['DATA', 'FORNECEDOR', 'NOTA FISCAL', 'CATEGORIA FINANCEIRA', 'AGRUPADORES', 'VALOR LIQUIDO (R$)']);
  const extrato = folhaCom(wb, ['DATA LANCAMENTO', 'FORNECEDOR', 'NOTA FISCAL', 'CATEGORIA FINANCEIRA', 'AGRUPADORES', 'SAIDA']);
  if (!contas || !extrato) throw new Error('Não achei as bases do Aegro nesta planilha (a das contas e a do extrato).');

  const cnpjs = new Map<string, Set<string>>();
  const cnpjDoExtrato = extrato.coluna('DOCUMENTO FORNECEDOR(CNPJ/CPF)');
  for (const l of extrato.linhas) {
    const doc = digitos(l[cnpjDoExtrato]);
    if (doc.length !== 14) continue;
    const n = nomeDoFornecedor(l[extrato.coluna('FORNECEDOR')]);
    (cnpjs.get(n) || cnpjs.set(n, new Set()).get(n)!).add(doc);
  }

  const linhas: LinhaDoAegro[] = [];
  const por = (f: Folha, base: LinhaDoAegro['base'], valorDe: (l: unknown[]) => number, data: string, itens: string) => {
    const c = { forn: f.coluna('FORNECEDOR'), nota: f.coluna('NOTA FISCAL'), cat: f.coluna('CATEGORIA FINANCEIRA'), agr: f.coluna('AGRUPADORES'), desc: f.coluna('DESCRICAO'), data: f.coluna(data), item: f.coluna(itens) };
    f.linhas.forEach((l, i) => {
      const valor = centavos(valorDe(l));
      const categorias = categoriasDe(limpo(l[c.cat]), valor);
      // só compra: a linha da folha traz nome, CPF e conta de funcionário e não pode ser guardada
      if (valor <= 0 || !categorias.some(x => ehCompra(x.nome))) return;
      const fornecedor = nomeDoFornecedor(l[c.forn]);
      // o funcionário cadastrado como fornecedor ("FULANO - func.") e o benefício pago a ele, sem nota
      if (/(^|[^A-Z])FUNC([^A-Z]|$)/.test(fornecedor) || (!numeroDaNota(l[c.nota]) && /^4\.(1\.8|2\.1|2\.11)\./.test(categorias[0].nome))) return;
      const doc = base === 'extrato' ? digitos(l[cnpjDoExtrato]) : '';
      const agr = limpo(l[c.agr]);
      const documento = limpo(l[c.nota]).slice(0, 60);
      const placas = placasDe(String(l[c.desc] ?? ''));
      linhas.push({
        id: base[0] + i, base, fornecedor, cnpjs: doc.length === 14 ? [doc] : base === 'conta' ? [...(cnpjs.get(fornecedor) || [])] : [],
        nota: numeroDaNota(l[c.nota]), documento, numeros: numerosDe(documento, limpo(l[c.desc])), valor, data: dataIso(l[c.data]), categorias,
        empresa: agrupador(agr, 'EM'), centro: agrupador(agr, 'CC'), unidade: agrupador(agr, 'BU'), local: agrupador(agr, 'LC'), item: limpo(l[c.item]).slice(0, 120), ...(placas.length ? { placas } : {}),
      });
    });
  };
  por(contas, 'conta', l => -numero(l[contas.coluna('VALOR LIQUIDO (R$)')]), 'DATA', 'ITEM');
  por(extrato, 'extrato', l => numero(l[extrato.coluna('SAIDA')]), 'DATA LANCAMENTO', 'PRODUTOS');

  const meses = new Map<string, number>();
  for (const l of linhas) if (l.base === 'conta' && l.data) meses.set(l.data.slice(0, 7), (meses.get(l.data.slice(0, 7)) || 0) + 1);
  return { linhas, competencia: [...meses].sort((a, b) => b[1] - a[1])[0]?.[0] || '' };
}
