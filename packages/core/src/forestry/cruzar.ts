// A nota do Alterdata com as linhas da planilha do Aegro: primeiro o número com o CNPJ (ou a raiz dele); sem CNPJ na
// planilha, o número com o valor na mesma empresa. As que sobram, numa segunda volta: o Aegro às vezes traz a nota sem
// número ("AGUARDANDO NF"), com outro número ou com dois juntos ("8977 174157").
import type { LinhaDoAegro, NotaDoAlterdata } from './tipos';

/** A empresa da planilha (o agrupador "EM") e os códigos dela no Alterdata, a matriz e as filiais. */
export const EMPRESAS_DO_AEGRO: Readonly<Record<string, readonly number[]>> = {
  'Brazilian Coffee': [568], 'Brazilian Forestry': [413, 414, 418, 453], 'Ouro Verde': [408, 409, 452, 476, 509], 'Fast Empreendimentos': [506],
  'Freedom Reforesting': [572, 582], Lavica: [415, 416], 'Kopek Forestry': [412], 'Spirou Consultoria e investimentos': [446],
  'Zelo Agroindustrias Ltda': [602], 'Ouro Preto Reflorestamos': [441], 'Minas Forestry': [411], '3M Empreendimentos Florestais': [462],
  'Viveiro Renascer': [567], 'Construtora e Incorporadora': [468], 'Vera Reflorestamento': [417],
};
export const mesmaEmpresa = (n: Pick<NotaDoAlterdata, 'e'>, l: Pick<LinhaDoAegro, 'empresa'>) => !!EMPRESAS_DO_AEGRO[l.empresa]?.includes(n.e);

/** Os jeitos de escrever o número: o da NFS-e nacional vem com o ano na frente ("002600000001196" também é "1196"). */
export function numerosDaNota(n: string): string[] {
  const s = n.replace(/^0+/, '') || '0';
  const m = s.length >= 9 ? s.match(/^(?:20)?2[5-9]0*(\d+)$/) : null;
  return m && m[1] !== s ? [m[1], s] : [s];
}

export const idDaNota = (n: NotaDoAlterdata) => [n.e, n.t, n.f, n.n.replace(/\D/g, '').replace(/^0+/, '') || '0', n.s.replace(/\W/g, '').replace(/^0+/, '') || '0', Math.round(n.v * 100)].join('-');

/**
 * O id de cada nota do mês. Duas pessoas físicas com o mesmo número e valor tinham o mesmo (28/12/2026): só na colisão, a
 * que entrou primeiro fica com o id de sempre (as decisões já gravadas) e as outras ganham a data de entrada.
 */
export function idsDasNotas(notas: readonly NotaDoAlterdata[]): Map<NotaDoAlterdata, string> {
  const ids = new Map<NotaDoAlterdata, string>();
  const usados = new Set<string>();
  for (const n of [...notas].sort((a, b) => a.en.localeCompare(b.en) || a.em.localeCompare(b.em))) {
    const base = idDaNota(n);
    let id = usados.has(base) ? base + '-' + n.en : base;
    for (let i = 2; usados.has(id); i++) id = base + '-' + n.en + '-' + i;
    usados.add(id);
    ids.set(n, id);
  }
  return ids;
}

const igual = (a: number, b: number) => Math.abs(a - b) < 0.05;
const raiz = (c: string) => c.slice(0, 8);
export const somaDe = (ls: readonly LinhaDoAegro[], base: LinhaDoAegro['base']) => Math.round(ls.filter(l => l.base === base).reduce((s, l) => s + l.valor, 0) * 100) / 100;

export type ComoAchou = 'numero' | 'parecida' | 'fora';
export interface Cruzamento { como: ComoAchou; linhas: LinhaDoAegro[] }

export function cruzar(notas: readonly NotaDoAlterdata[], planilha: readonly LinhaDoAegro[]): Map<string, Cruzamento> {
  const porNumero = new Map<string, LinhaDoAegro[]>();
  for (const l of planilha) if (l.nota) (porNumero.get(l.nota) || porNumero.set(l.nota, []).get(l.nota)!).push(l);
  const r = new Map<string, Cruzamento>();
  const ids = idsDasNotas(notas);
  const usadas = new Set<string>();
  const faltam: NotaDoAlterdata[] = [];
  for (const n of notas) {
    const c = numerosDaNota(n.n).flatMap(x => porNumero.get(x) || []);
    let m = c.filter(l => l.cnpjs.includes(n.f));
    if (!m.length && n.f.length === 14) m = c.filter(l => l.cnpjs.some(x => raiz(x) === raiz(n.f)));
    if (!m.length) m = c.filter(l => !l.cnpjs.length && mesmaEmpresa(n, l) && igual(somaDe(c.filter(x => x.fornecedor === l.fornecedor && !x.cnpjs.length), l.base), n.v));
    if (!m.length) { faltam.push(n); continue; }
    for (const l of m) usadas.add(l.id);
    r.set(ids.get(n)!, { como: 'numero', linhas: m });
  }
  for (const n of faltam) {
    const livres = planilha.filter(l => !usadas.has(l.id) && mesmaEmpresa(n, l));
    const doFornecedor = (l: LinhaDoAegro) => n.f.length === 14 && l.cnpjs.some(x => raiz(x) === raiz(n.f));
    const comNumero = (l: LinhaDoAegro) => numerosDaNota(n.n).some(x => x.length >= 3 && (l.nota === x || l.numeros.includes(x)));
    let m = livres.filter(l => comNumero(l) && (doFornecedor(l) || igual(l.valor, n.v)));
    // só o valor: a linha tem de ser de uma compra só daquele fornecedor, senão é chute
    if (!m.length) {
      const v = livres.filter(l => doFornecedor(l) && igual(l.valor, n.v));
      if (v.length && new Set(v.map(l => l.documento)).size === 1 && v.filter(l => l.base === 'conta').length <= 1) m = v;
    }
    for (const l of m) usadas.add(l.id);
    r.set(ids.get(n)!, { como: m.length ? 'parecida' : 'fora', linhas: m });
  }
  return r;
}
