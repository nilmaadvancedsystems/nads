// Os recibos de férias do DP do Alterdata (10/12/2026, o "PUXAR RELATORIO DE FERIAS" que o Vitor gravou): o robô do PC exporta em "XLS
// Relatório Arquivo" (o "Xlsx Dados" trazia só as verbas) (Férias › Relatórios de Férias › Recibo, as férias iniciadas no período, de todos os funcionários). Aqui, a leitura: de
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

/** O "RECIBO DE FÉRIAS INDIVIDUAIS" no "XLS Relatório Arquivo" (10/12/2026, a primeira real, na 49): um recibo por funcionário, cada um
 *  começando no título; o nome na linha depois de "Funcionário:"; o gozo na linha de dados depois de "Período a ser gozado" (as datas
 *  em ordem: o aquisitivo, o gozo, o retorno); os eventos com o código de 3 dígitos entre "Descrição | Rendimentos | Descontos" e o
 *  "Detalhamento do Cálculo do INSS"; o INSS de cada mês no detalhamento (a data e, depois, a base, a alíquota e o valor); o líquido
 *  depois de "Líquido:". O bruto é a soma de todos os rendimentos, com o arredondamento (o 999): bruto − INSS − IRRF = o líquido, e é o valor da
 *  provisão na conta contábil 21303 (10/12/2026, conferido na 49). */
function pelosRecibos(linhas: unknown[][]): FeriasDoFuncionario[] | null {
  const txt = (l: unknown[]) => l.map(c => normalizarTexto(cel(c)));
  const inicios = linhas.map((l, i) => (txt(l).some(t => /recibo de ferias/.test(t)) ? i : -1)).filter(i => i >= 0);
  if (!inicios.length) return null;
  const r: FeriasDoFuncionario[] = [];
  inicios.forEach((ini, k) => {
    const bloco = linhas.slice(ini, k + 1 < inicios.length ? inicios[k + 1] : linhas.length);
    const ts = bloco.map(txt);
    const iFunc = ts.findIndex(l => l.some(t => /^funcionario:?$/.test(t)));
    if (iFunc < 0) return;
    // o nome: na mesma linha, depois do rótulo, ou na linha seguinte (a primeira célula de texto)
    const nomeDe = (l: unknown[]) => l.map(cel).find(c => c && !/^funcion/i.test(normalizarTexto(c)) && /[a-z]{2}/i.test(c) && num(c) == null && !dataDaCelula(c)) || '';
    const nome = nomeDe(bloco[iFunc]) || nomeDe(bloco[iFunc + 1] || []);
    if (!nome) return;
    const f = novo(nome);
    const datas = (l: unknown[]) => l.map(c => dataDaCelula(c)).filter(Boolean);
    const iPer = ts.findIndex(l => l.some(t => /a ser gozado|periodo de gozo/.test(t)));
    if (iPer >= 0) {
      for (const l of bloco.slice(iPer + 1, iPer + 4)) {
        const ds = datas(l);
        if (ds.length >= 4) { f.gozo = { de: ds[2], ate: ds[3] }; break; }
        if (ds.length >= 2) { f.gozo = { de: ds[0], ate: ds[1] }; break; }
      }
    }
    const iCab = ts.findIndex(l => l.some(t => /^rendimentos?$|^proventos?$/.test(t)) && l.some(t => /^descontos?$/.test(t)));
    const iDet = ts.findIndex(l => l.some(t => /detalhamento/.test(t)));
    let rendimentos = 0, temRend = false;
    const inssEvento: EventoDasFerias[] = [];
    if (iCab >= 0) {
      const cRend = ts[iCab].findIndex(t => /^rendimentos?$|^proventos?$/.test(t)), cDesc = ts[iCab].findIndex(t => /^descontos?$/.test(t));
      for (const l of bloco.slice(iCab + 1, iDet > iCab ? iDet : undefined)) {
        const cs = l.map(cel);
        const iCod = cs.findIndex(c => /^\d{3}$/.test(c));
        if (iCod < 0) continue;
        const desc = cs.slice(iCod + 1).find(c => c && num(c) == null) || '';
        const iVal = cs.findIndex((c, i) => i > iCod && c && num(c) != null);
        if (!desc || iVal < 0) continue;
        const v = cent(num(cs[iVal])!);
        // o título fica à esquerda da sua coluna e o valor, alinhado à direita, cai algumas colunas depois (na 49: Rendimentos na 9 e os
        // valores na 11 e 12; Descontos na 14 e o valor na 16): da coluna do Descontos em diante é desconto
        const ehDesc = cDesc > cRend && cRend >= 0 ? iVal >= cDesc : ehInss(normalizarTexto(desc)) || ehIrrf(normalizarTexto(desc));
        const evento = cs[iCod] + ' ' + desc;
        f.eventos.push({ evento, valor: v });
        const t = normalizarTexto(desc);
        if (ehDesc) {
          if (ehInss(t)) inssEvento.push({ evento, valor: v });
          else if (ehIrrf(t) && f.irrf == null) f.irrf = v;
        } else { rendimentos += v; temRend = true; }
      }
    }
    if (temRend) f.bruto = cent(rendimentos);
    // o INSS de cada mês, no detalhamento: a data e, depois dela, a base, a alíquota e o valor
    if (iDet >= 0) {
      for (const l of bloco.slice(iDet + 1)) {
        if (txt(l).some(t => /liquido/.test(t))) break;
        const i = l.findIndex(c => dataDaCelula(c));
        if (i < 0) continue;
        const ns = l.slice(i + 1).filter(c => !dataDaCelula(c)).map(c => num(c)).filter((x): x is number => x != null);
        if (ns.length >= 3) f.inss.push({ evento: 'INSS ' + dataDaCelula(l[i]).slice(3), valor: cent(ns[2]) });
      }
    }
    const somaMeses = cent(f.inss.reduce((a, e) => a + e.valor, 0));
    const somaEvento = cent(inssEvento.reduce((a, e) => a + e.valor, 0));
    // o detalhamento que não fecha com o desconto do recibo não vale: fica o desconto
    if (!f.inss.length || (inssEvento.length && Math.abs(somaMeses - somaEvento) > 0.05)) f.inss = inssEvento;
    for (const l of bloco) {
      const t = txt(l);
      const i = t.findIndex(x => /^liquido:?$/.test(x));
      if (i < 0) continue;
      const v = l.slice(i + 1).map(c => num(c)).find(x => x != null);
      if (v != null) { f.liquido = cent(v); break; }
    }
    r.push(f);
  });
  return r.length ? r : null;
}

/** As linhas da planilha (todas as abas, em ordem) → as férias de cada funcionário. */
export function lerFeriasDoDp(linhasDaPlanilha: unknown[][]): FeriasDoDp {
  const linhas = linhasDaPlanilha.filter(l => Array.isArray(l) && l.some(c => cel(c)));
  const crua = linhas.map(l => l.map(c => dataDaCelula(c) || cel(c))).slice(0, 600);
  const fs = (pelosRecibos(linhas) || pelasColunas(linhas) || pelosRotulos(linhas)).filter(f => f.eventos.length);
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
