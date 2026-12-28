// A folha de pagamento do DP do Alterdata (10/12/2026, o "PUXAR FOLHA DE PAGAMENTO DO DP" que o Vitor gravou): o robô do PC exporta a
// Folha › Relatórios da Folha e Adiantamento › Folha de Pagamento › Folha do mês em "XLS Relatório Arquivo". Aqui, a leitura de cada
// funcionário: os eventos (proventos e descontos), o total de proventos, a base do INSS, o INSS descontado, o IRRF e o líquido.
//
// O desenho exato só se conhece na primeira real (como nas férias). O que se sabe do Alterdata: um bloco por funcionário (o código e o
// nome em maiúsculas), os eventos com o código de 3 dígitos e o valor alinhado na coluna de Proventos/Vencimentos ou na de Descontos, e
// os totais com rótulo ("Total de Proventos", "Base INSS", "Líquido"). Sem achar funcionário, devolve só as linhas como vieram.
import * as XLSX from 'xlsx';
import { normalizarTexto, num } from '../../formatos';
import { dataDaCelula } from './feriasDoDp';

export interface EventoDaFolha { codigo: string; evento: string; valor: number; desconto: boolean }
export interface FuncionarioNaFolha {
  funcionario: string;
  eventos: EventoDaFolha[];
  proventos: number | null;
  baseInss: number | null;
  inss: number | null;
  irrf: number | null;
  liquido: number | null;
  /** as observações da linha do funcionário ("Férias de 30/04/2026 até 29/05/2026", "*** Férias Vencidas ***", afastamento) */
  avisos: string[];
}
/** referencia: o período do cabeçalho ("Ref.: 01/05/2026 a 31/05/2026"), para conferir que saiu o mês pedido */
export interface FolhaDoDp { lida: boolean; funcionarios: FuncionarioNaFolha[]; crua: string[][]; referencia: { de: string; ate: string } | null }

const cel = (v: unknown) => (v == null ? '' : String(v).trim());
const cent = (v: number) => Math.round(v * 100) / 100;
const ehInss = (t: string) => /\binss\b|previd/.test(t);
const ehIrrf = (t: string) => /\birrf\b|i\.?\s?r\.?\s?r\.?\s?f|imposto de renda/.test(t);
/** o nome do funcionário: letras maiúsculas, duas palavras ou mais, sem dígito */
const ehNomeMaiusculo = (c: string) => {
  // o sobrenome com hífen (só entre letras) e o apóstrofo tipográfico também são nome (28/12/2026)
  const n = c.replace(/(?<=[A-ZÀ-Ý])-(?=[A-ZÀ-Ý])/g, ' ').replace(/[’‘´`]/g, "'");
  return c.length >= 5 && /^[A-ZÀ-Ý][A-ZÀ-Ý.' ]+ [A-ZÀ-Ý.' ]+$/.test(n) && c === c.toUpperCase();
};
const ROTULOS: [keyof Pick<FuncionarioNaFolha, 'proventos' | 'baseInss' | 'liquido'>, RegExp][] = [
  ['proventos', /^total (de |dos )?(proventos|vencimentos)|^(proventos|vencimentos):?$/],
  ['baseInss', /(base|sal\.? contr\.?|salario de contribuicao).*inss|^base inss|^b\.? ?inss|^sal(ario)? contribuicao/],
  ['liquido', /^(valor )?liquido/],
];

function porBlocos(linhas: unknown[][]): FuncionarioNaFolha[] {
  const ts = linhas.map(l => l.map(c => normalizarTexto(cel(c))));
  // as colunas (o título fica à esquerda; o valor, alinhado à direita, cai nela ou depois): na 49, Adicionais na 9, Descontos na 12 e
  // Líquido na 14 (o valor do líquido às vezes na 15)
  let cProv = -1, cDesc = -1, cLiq = -1;
  const r: FuncionarioNaFolha[] = [];
  let f: FuncionarioNaFolha | null = null;
  linhas.forEach((l, i) => {
    const cs = l.map(cel);
    const t = ts[i];
    const iP = t.findIndex(x => /^(proventos|vencimentos|adicionais)$/.test(x)), iD = t.findIndex(x => /^descontos$/.test(x));
    if (iP >= 0 && iD > iP) { cProv = iP; cDesc = iD; cLiq = t.findIndex(x => /^liquido$/.test(x)); return; }
    // o começo de um funcionário: o código (5 ou 6 dígitos) e o nome em maiúsculas; ou só o nome, sem valor na linha
    const iNome = cs.findIndex(ehNomeMaiusculo);
    const comCodigo = iNome > 0 && /^\d{5,6}$/.test(cs[iNome - 1]);
    const temValor = cs.some((c, j) => j !== iNome && /[.,]\d{2}$/.test(c) && num(c) != null) || l.some(c => typeof c === 'number' && !Number.isInteger(c));
    if (iNome >= 0 && (comCodigo || !temValor) && !t.some(x => ROTULOS.some(([, re]) => re.test(x)))) {
      const novo: FuncionarioNaFolha = { funcionario: cs[iNome], eventos: [], proventos: null, baseInss: null, inss: null, irrf: null, liquido: null, avisos: [] };
      f = novo;
      r.push(novo);
      return;
    }
    if (!f) return;
    // a base do INSS no texto ("Base INSS: 162,64  (Aliq.: 7,5%)")
    for (const c of cs) {
      const m = /base (do )?inss\s*:?\s*([\d.]+,\d{2})/i.exec(c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
      if (m && f.baseInss == null) f.baseInss = cent(num(m[2])!);
    }
    // as observações do funcionário (as férias no mês, as vencidas, o afastamento)
    if (cs[0] && !/^\d+$/.test(cs[0]) && /ferias|afastad|aposentad|licenc|auxilio|aviso|demiti|rescis|matern/.test(t[0]) && f.avisos.length < 5) f.avisos.push(cs[0]);
    // os totais com rótulo (outros desenhos): o primeiro número depois do rótulo, só quando o rótulo não traz o número junto
    for (const [campo, re] of ROTULOS) {
      const k = t.findIndex(x => re.test(x) && !/\d/.test(x));
      if (k < 0 || f[campo] != null) continue;
      const v = l.slice(k + 1).filter(c => !dataDaCelula(c)).map(c => num(c)).find(x => x != null);
      if (v != null) f[campo] = cent(v);
    }
    const iCod = cs.findIndex(c => /^\d{3}$/.test(c));
    // a linha dos totais do funcionário: sem código, os números nas colunas de Adicionais, Descontos e Líquido
    if (iCod < 0 && !cs[0] && f.eventos.length && cDesc > cProv && cProv >= 0) {
      cs.forEach((c, j) => {
        const v = typeof l[j] === 'number' || /^-?[\d.]+,\d{2}$/.test(c) ? num(l[j]) : null;
        if (v == null || !f) return;
        if (cLiq > cDesc && j >= cLiq) { if (f.liquido == null) f.liquido = cent(v); }
        else if (j >= cProv && j < cDesc && f.proventos == null) f.proventos = cent(v);
      });
      return;
    }
    // um evento: o código de 3 dígitos, a descrição e o valor
    if (iCod < 0) return;
    const desc = cs.slice(iCod + 1).find(c => c && num(c) == null) || '';
    const vals = cs.map((c, j) => (j > iCod && c && num(l[j]) != null && !dataDaCelula(l[j]) ? j : -1)).filter(j => j >= 0);
    if (!desc || !vals.length) return;
    const j = vals[vals.length - 1];   // o valor é o último número (antes dele pode vir a referência: dias, horas, %)
    const desconto = cDesc > cProv && cProv >= 0 ? j >= cDesc : ehInss(normalizarTexto(desc)) || ehIrrf(normalizarTexto(desc));
    f.eventos.push({ codigo: cs[iCod], evento: desc, valor: cent(num(l[j])!), desconto });
  });
  return r.map(fechar);
}

function fechar(f: FuncionarioNaFolha): FuncionarioNaFolha {
  const soma = (q: (e: EventoDaFolha) => boolean) => cent(f.eventos.filter(q).reduce((a, e) => a + e.valor, 0));
  if (f.inss == null && f.eventos.some(e => e.desconto && ehInss(normalizarTexto(e.evento)))) f.inss = soma(e => e.desconto && ehInss(normalizarTexto(e.evento)));
  if (f.irrf == null && f.eventos.some(e => e.desconto && ehIrrf(normalizarTexto(e.evento)))) f.irrf = soma(e => e.desconto && ehIrrf(normalizarTexto(e.evento)));
  if (f.proventos == null && f.eventos.some(e => !e.desconto)) f.proventos = soma(e => !e.desconto);
  if (f.liquido == null && f.proventos != null) f.liquido = cent(f.proventos - soma(e => e.desconto));
  return f;
}

/** As linhas da planilha (todas as abas, em ordem) → a folha de cada funcionário. */
export function lerFolhaDoDp(linhasDaPlanilha: unknown[][]): FolhaDoDp {
  const linhas = linhasDaPlanilha.filter(l => Array.isArray(l) && l.some(c => cel(c)));
  const crua = linhas.map(l => l.map(c => dataDaCelula(c) || cel(c))).slice(0, 800);
  const fs = porBlocos(linhas).filter(f => f.eventos.length);
  // o período do cabeçalho: a linha do "Ref.:" com duas datas (10/12/2026: o mês digitado não pegou e saiu o mês de hoje)
  const lRef = linhas.find(l => /^ref\.?:?$/.test(normalizarTexto(cel(l[0]))) && l.filter(c => dataDaCelula(c)).length >= 2);
  const ds = lRef ? lRef.map(c => dataDaCelula(c)).filter(Boolean) : [];
  return { lida: fs.length > 0, funcionarios: fs, crua, referencia: ds.length >= 2 ? { de: ds[0], ate: ds[1] } : null };
}

/** O arquivo (.xls, .xlsx) → a folha. */
export function lerFolhaDoDpDoArquivo(buf: ArrayBuffer): FolhaDoDp {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', raw: true }); }
  catch { throw new Error('Não consegui abrir a planilha da folha.'); }
  const linhas: unknown[][] = [];
  for (const n of wb.SheetNames) linhas.push(...XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false }));
  return lerFolhaDoDp(linhas);
}
