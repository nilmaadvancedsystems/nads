// A Conferência INSS por Funcionário do DP do Alterdata (10/12/2026, o "PESQUISAR INSS POR FUNCIONARIO" que o Vitor gravou): o robô do
// PC exporta em "Xlsx Dados Arquivo" (eSocial › Conferências eSocial (Pré-fechamento) › Relatórios); aqui, a leitura: o INSS de cada
// funcionário e de cada verba, para achar diferenças como os 10,52 de 05/2026 da 49 (a guia contra a provisão).
//
// O "Dados Arquivo" do ReportBuilder sai com um cabeçalho de colunas (os nomes dos campos do relatório) e uma linha por item. Os nomes
// exatos só se conhecem na primeira planilha real: a leitura acha o cabeçalho pelos nomes (funcionário/nome/empregado, verba/evento/
// rubrica, base, valor/INSS) e, sem cabeçalho, devolve só as linhas como vieram (a tela mostra a planilha crua).
import * as XLSX from 'xlsx';
import { normalizarTexto, num } from '../../formatos';

export interface LinhaDoInss {
  funcionario: string;
  codigo: string;
  verba: string;
  base: number | null;
  valor: number;
}

export interface InssPorFuncionario {
  /** achou o cabeçalho (funcionário e valor): as linhas e os totais valem; senão, só a planilha crua */
  lida: boolean;
  /** os nomes das colunas como vieram (o cabeçalho), ou [] */
  cabecalho: string[];
  linhas: LinhaDoInss[];
  porFuncionario: { funcionario: string; codigo: string; total: number; verbas: { verba: string; valor: number }[] }[];
  porVerba: { verba: string; total: number }[];
  total: number;
  /** o total que a planilha traz (a linha "Total"), se houver: para conferir com a soma */
  totalDaPlanilha: number | null;
  /** as linhas como vieram (texto), até 400: a tela mostra quando não achou o cabeçalho */
  crua: string[][];
}

const cel = (v: unknown) => (v == null ? '' : String(v).trim());
const tem = (s: string, ...ps: string[]) => ps.some(p => s.includes(p));
const cent = (v: number) => Math.round(v * 100) / 100;

/** As colunas pelo nome do cabeçalho. -1 = não tem. */
function colunas(cab: string[]) {
  const n = cab.map(normalizarTexto);
  const achar = (ok: (s: string) => boolean) => n.findIndex(ok);
  const funcionario = achar(s => tem(s, 'funcionario', 'empregado', 'trabalhador', 'colaborador') && !tem(s, 'cod', 'matric', 'cpf'));
  const nome = funcionario >= 0 ? funcionario : achar(s => s === 'nome' || s.startsWith('nome '));
  const codigo = achar(s => tem(s, 'matric', 'contrato', 'cod func', 'codigo func', 'cod empregado') || s === 'codigo' || s === 'cod');
  const verba = achar(s => tem(s, 'verba', 'evento', 'rubrica', 'provento', 'descricao', 'incidencia'));
  const base = achar(s => tem(s, 'base'));
  // o valor do INSS: a coluna com "inss"/"contribuicao"/"desconto" que não é a base; senão, "valor"
  let valor = achar(s => tem(s, 'inss', 'contribuicao', 'desconto', 'previdencia') && !tem(s, 'base'));
  if (valor < 0) valor = achar(s => tem(s, 'valor') && !tem(s, 'base'));
  return { nome, codigo, verba, base, valor };
}

/** As linhas da planilha (todas as abas, em ordem) → o INSS por funcionário e por verba. */
export function lerInssPorFuncionario(linhasDaPlanilha: unknown[][]): InssPorFuncionario {
  const crua = linhasDaPlanilha.filter(l => Array.isArray(l) && l.some(c => cel(c))).map(l => l.map(cel));
  const vazio: InssPorFuncionario = { lida: false, cabecalho: [], linhas: [], porFuncionario: [], porVerba: [], total: 0, totalDaPlanilha: null, crua: crua.slice(0, 400) };
  const iCab = crua.findIndex(l => { const c = colunas(l); return c.nome >= 0 && c.valor >= 0 && c.nome !== c.valor; });
  if (iCab < 0) return vazio;
  const cabecalho = crua[iCab];
  const c = colunas(cabecalho);
  const linhas: LinhaDoInss[] = [];
  let totalDaPlanilha: number | null = null;
  let atual = { funcionario: '', codigo: '' };
  for (const l of crua.slice(iCab + 1)) {
    if (colunas(l).nome >= 0 && colunas(l).valor >= 0 && normalizarTexto(l.join(' ')) === normalizarTexto(cabecalho.join(' '))) continue;   // o cabeçalho repetido (outra página)
    const textos = l.map(normalizarTexto);
    const v = num(l[c.valor]);
    if (textos.some(t => /^total/.test(t))) {
      if (v != null && textos.some(t => /total geral|^total$/.test(t))) totalDaPlanilha = v;
      continue;
    }
    const f = cel(l[c.nome]);
    if (f) atual = { funcionario: f, codigo: c.codigo >= 0 ? cel(l[c.codigo]) : '' };
    if (v == null || !atual.funcionario) continue;
    linhas.push({ funcionario: atual.funcionario, codigo: atual.codigo, verba: c.verba >= 0 ? cel(l[c.verba]) : '', base: c.base >= 0 ? num(l[c.base]) : null, valor: v });
  }
  const porF = new Map<string, InssPorFuncionario['porFuncionario'][number]>();
  const porV = new Map<string, number>();
  for (const x of linhas) {
    const k = x.codigo + '|' + x.funcionario;
    const f = porF.get(k) || { funcionario: x.funcionario, codigo: x.codigo, total: 0, verbas: [] };
    f.total = cent(f.total + x.valor);
    f.verbas.push({ verba: x.verba || '(sem verba)', valor: x.valor });
    porF.set(k, f);
    porV.set(x.verba || '(sem verba)', cent((porV.get(x.verba || '(sem verba)') || 0) + x.valor));
  }
  return {
    lida: true, cabecalho, linhas,
    porFuncionario: [...porF.values()].sort((a, b) => a.funcionario.localeCompare(b.funcionario)),
    porVerba: [...porV].map(([verba, total]) => ({ verba, total })).sort((a, b) => b.total - a.total),
    total: cent(linhas.reduce((t, x) => t + x.valor, 0)), totalDaPlanilha, crua: crua.slice(0, 400),
  };
}

/** O arquivo (.xlsx, .xls) → o INSS por funcionário. */
export function lerInssPorFuncionarioDoArquivo(buf: ArrayBuffer): InssPorFuncionario {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', raw: true }); }
  catch { throw new Error('Não consegui abrir a planilha da Conferência INSS por Funcionário.'); }
  const linhas: unknown[][] = [];
  for (const n of wb.SheetNames) linhas.push(...XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false }));
  return lerInssPorFuncionario(linhas);
}
