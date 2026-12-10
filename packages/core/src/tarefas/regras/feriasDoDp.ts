// Os recibos de férias do DP do Alterdata (10/12/2026, o "PUXAR RELATORIO DE FERIAS" que o Vitor gravou): o robô do PC exporta em "Xlsx
// Dados Arquivo" (Férias › Relatórios de Férias › Recibo, as férias iniciadas no período, de todos os funcionários). Aqui, a leitura: de
// cada funcionário, o período de gozo, os eventos, o bruto, o INSS (por linha, que pode vir um por mês), o IRRF e o líquido.
//
// O jeito exato da planilha só se conhece na primeira real. Dois jeitos: com o cabeçalho de colunas (nome, evento, valor, as datas)
// e uma linha por evento; ou o recibo como na tela, com os rótulos ("Nome", "Período de gozo", "INSS", "Líquido") e o valor na mesma
// linha. Sem achar funcionário, devolve só as linhas como vieram (a tela mostra a planilha crua).
import * as XLSX from 'xlsx';
import { normalizarTexto, num } from '../../formatos';

export interface EventoDasFerias { evento: string; valor: number }
export interface FeriasDoFuncionario {
  funcionario: string;
  /** o período de gozo (dd/mm/aaaa), se achou */
  gozo: { de: string; ate: string } | null;
  eventos: EventoDasFerias[];
  bruto: number | null;
  /** as linhas de INSS (pode vir uma por mês do gozo) */
  inss: EventoDasFerias[];
  irrf: number | null;
  liquido: number | null;
}
export interface FeriasDoDp { lida: boolean; funcionarios: FeriasDoFuncionario[]; crua: string[][] }

const cel = (v: unknown) => (v == null ? '' : String(v).trim());
const cent = (v: number) => Math.round(v * 100) / 100;

/** A data da célula (dd/mm/aaaa, aaaa-mm-dd ou o número do Excel) em dd/mm/aaaa; '' = não é data. */
export function dataDaCelula(v: unknown): string {
  if (typeof v === 'number' && v > 20000 && v < 80000 && Number.isInteger(v)) {
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear();
  }
  const s = cel(v);
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3];
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}
const datasDoTexto = (s: string) => [...s.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)].map(m => m[0]);

const ehInss = (t: string) => /\binss\b|previd/.test(t);
const ehIrrf = (t: string) => /\birrf\b|i\.?\s?r\.?\s?r\.?\s?f|imposto de renda|\bir\b/.test(t);
const ehLiquido = (t: string) => /liquido/.test(t);
const ehBruto = (t: string) => /total (de |dos )?(proventos|vencimentos)|\bbruto\b/.test(t);
const ehTotalDeDescontos = (t: string) => /total (de |dos )?descontos/.test(t);
const ehNome = (t: string) => /^(nome|funcionario|empregado|colaborador|trabalhador)( do (funcionario|empregado))?$/.test(t);

function fechar(f: FeriasDoFuncionario): FeriasDoFuncionario {
  for (const e of f.eventos) {
    const t = normalizarTexto(e.evento);
    if (ehInss(t)) f.inss.push(e);
    else if (ehIrrf(t) && f.irrf == null) f.irrf = e.valor;
    else if (ehLiquido(t) && f.liquido == null) f.liquido = e.valor;
    else if (ehBruto(t) && f.bruto == null) f.bruto = e.valor;
  }
  return f;
}
const novo = (funcionario: string): FeriasDoFuncionario => ({ funcionario, gozo: null, eventos: [], bruto: null, inss: [], irrf: null, liquido: null });

/** Com o cabeçalho de colunas: a do nome, a do evento, a do valor e as das datas do gozo. */
function pelasColunas(linhas: unknown[][]): FeriasDoFuncionario[] | null {
  const textos = linhas.map(l => l.map(c => normalizarTexto(cel(c))));
  const iCab = textos.findIndex(l => l.some(t => ehNome(t) || /^nome/.test(t)) && l.some(t => /valor|provento|desconto/.test(t)));
  if (iCab < 0) return null;
  const cab = textos[iCab];
  const cNome = cab.findIndex(t => ehNome(t) || /^nome/.test(t));
  const cEvento = cab.findIndex(t => /evento|verba|rubrica|descricao/.test(t));
  const cValor = cab.findIndex(t => /^valor/.test(t) || t === 'valor');
  const cProv = cab.findIndex(t => /provento|vencimento/.test(t)), cDesc = cab.findIndex(t => /desconto/.test(t));
  const cDe = cab.findIndex(t => /(inicio|inicial).*(gozo|ferias)|gozo.*(inicio|de)$|^inicio/.test(t));
  const cAte = cab.findIndex(t => /(fim|final|termino).*(gozo|ferias)|gozo.*(fim|ate)$|^(fim|termino)/.test(t));
  if (cEvento < 0 || (cValor < 0 && cProv < 0 && cDesc < 0)) return null;
  const por = new Map<string, FeriasDoFuncionario>();
  let atual = '';
  for (const l of linhas.slice(iCab + 1)) {
    if (cel(l[cNome])) atual = cel(l[cNome]);
    if (!atual) continue;
    const f = por.get(atual) || novo(atual);
    por.set(atual, f);
    if (!f.gozo && cDe >= 0 && cAte >= 0 && dataDaCelula(l[cDe]) && dataDaCelula(l[cAte])) f.gozo = { de: dataDaCelula(l[cDe]), ate: dataDaCelula(l[cAte]) };
    const evento = cel(l[cEvento]);
    const v = cValor >= 0 ? num(l[cValor]) : (num(l[cProv]) ?? num(l[cDesc]));
    if (evento && v != null) f.eventos.push({ evento, valor: cent(v) });
  }
  return [...por.values()].map(fechar);
}

/** O recibo como na tela: os rótulos e o valor (o último número) na mesma linha. */
function pelosRotulos(linhas: unknown[][]): FeriasDoFuncionario[] {
  const r: FeriasDoFuncionario[] = [];
  let f: FeriasDoFuncionario | null = null;
  for (const l of linhas) {
    const cs = l.map(cel);
    const ts = cs.map(normalizarTexto);
    const iNome = ts.findIndex(t => ehNome(t.replace(/:$/, '')));
    if (iNome >= 0) {
      const nome = cs.slice(iNome + 1).find(c => c && num(c) == null && !dataDaCelula(c));
      if (nome) { f = novo(nome); r.push(f); continue; }
    }
    if (!f) continue;
    const linha = ts.join(' ');
    if (!f.gozo && /gozo/.test(linha)) {
      const ds = l.flatMap(c => (typeof c === 'number' ? [dataDaCelula(c)].filter(Boolean) : datasDoTexto(cel(c))));
      if (ds.length >= 2) f.gozo = { de: ds[0], ate: ds[1] };
    }
    const nums = cs.map((c, i) => (dataDaCelula(l[i]) ? null : num(c))).filter((x): x is number => x != null);
    const rotulo = cs.find(c => c && num(c) == null && !/^\d+$/.test(c));
    if (rotulo && nums.length) f.eventos.push({ evento: rotulo, valor: cent(nums[nums.length - 1]) });
  }
  return r.map(fechar);
}

/** As linhas da planilha (todas as abas, em ordem) → as férias de cada funcionário. */
export function lerFeriasDoDp(linhasDaPlanilha: unknown[][]): FeriasDoDp {
  const linhas = linhasDaPlanilha.filter(l => Array.isArray(l) && l.some(c => cel(c)));
  const crua = linhas.map(l => l.map(c => dataDaCelula(c) || cel(c))).slice(0, 600);
  const fs = (pelasColunas(linhas) || pelosRotulos(linhas)).filter(f => f.eventos.length);
  // um recibo que não leu nada de valor (nem bruto, nem INSS, nem líquido) não conta como lido
  return { lida: fs.some(f => f.bruto != null || f.liquido != null || f.inss.length), funcionarios: fs, crua };
}

/** O arquivo (.xlsx, .xls) → as férias. */
export function lerFeriasDoDpDoArquivo(buf: ArrayBuffer): FeriasDoDp {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', raw: true }); }
  catch { throw new Error('Não consegui abrir a planilha dos recibos de férias.'); }
  const linhas: unknown[][] = [];
  for (const n of wb.SheetNames) linhas.push(...XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false }));
  return lerFeriasDoDp(linhas);
}
