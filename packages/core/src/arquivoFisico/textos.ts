// As contas pequenas que o mapa, a busca, o lote e as filas do arquivo físico dividem (23/12/2026, a tela refeita). É de uso
// interno: não sai pelo index.
import { nomeParaMostrar } from '../empresas/razaoSocial';
import { diaEmBrasilia } from '../formatos';
import { mesesDaCaixa, rotuloDaCompetencia, type Caixa, type Envelope } from './caixas';
import { procurarEnvelope, type EnvelopeImpresso } from './envelopeLido';
import { lerLugar, MAXIMO_DE_FILEIRAS, MAXIMO_DE_PRATELEIRAS, rotuloDoLugar, type Lugar } from './locais';

/** Para comparar textos: sem acento, sem maiúscula e com um espaço só entre as palavras. */
export const simples = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** 'dd/mm/aaaa' do dia de Brasília de um instante (ou de uma data pura); '' quando não é data. */
export const dataBr = (iso: string) => diaEmBrasilia(iso).split('-').reverse().join('/');

/** 'a', 'a e b', 'a, b e c'. */
export const listaEscrita = (xs: readonly (string | number)[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1]);

/** Os anos em ordem crescente: '2022', '2021 e 2022'; com três ou mais, o intervalo: '2019 a 2022'. */
export function anosEscritos(anos: readonly number[]): string {
  const xs = [...anos].sort((a, b) => a - b);
  return xs.length < 3 ? listaEscrita(xs) : xs[0] + ' a ' + xs[xs.length - 1];
}

/** O primeiro nome de quem levou, até 12 letras: é o que cabe na tábua da estante. */
export const primeiroNome = (quem: string) => (quem.trim().split(/\s+/)[0] || 'alguém').slice(0, 12);

/** Os dias de calendário (de Brasília) entre um instante e agora: o que saiu ontem à tarde é 'há 1 dia', não 'hoje'. */
export function diasCorridos(iso: string, agora: Date): number {
  const d = Math.round((Date.parse(diaEmBrasilia(agora)) - Date.parse(diaEmBrasilia(iso))) / 86_400_000);
  return Number.isFinite(d) ? Math.max(0, d) : 0;
}

/** O lugar da caixa; null para o texto livre, o vazio e o número que o arquivo não tem como ter (Prateleira 50). */
export function lugarDaCaixa(local: string): Lugar | null {
  const l = lerLugar(local);
  return l && l.prateleira <= MAXIMO_DE_PRATELEIRAS && l.fileira <= MAXIMO_DE_FILEIRAS ? l : null;
}

/** O lugar no jeito padrão, o texto livre como está, ou 'Sem prateleira'. */
export function localEscrito(local: string): string {
  const l = lerLugar(local);
  return l ? rotuloDoLugar(l) : local.trim() || 'Sem prateleira';
}

/** 'Envelope 03/2025', com a observação quando há ('Envelope 03/2025 (Notas de entrada)'): dois do mesmo mês não se confundem. */
export const nomeDoEnvelope = (e: Pick<Envelope, 'competencia' | 'observacao'>) => rotuloDaCompetencia(e.competencia) + (e.observacao ? ' (' + e.observacao + ')' : '');

/** Quantos envelopes e de que meses: '12 · jan–dez', '3' ou 'nenhum'. */
export function resumoDosEnvelopes(c: Pick<Caixa, 'envelopes' | 'ano'>): string {
  if (!c.envelopes.length) return 'nenhum';
  const meses = mesesDaCaixa(c);
  return c.envelopes.length + (meses ? ' · ' + meses : '');
}

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * Os meses dos envelopes juntando os seguidos, para a coluna Envelopes: 'jan–nov', 'jan–jun, ago', 'mar' ou 'nenhum'. O de outro
 * ano leva o ano ('dez/2025, jan–nov'), para não passar por mês desta caixa; o que não é de mês conta à parte ('+ 2 outros').
 */
export function mesesDosEnvelopes(c: Pick<Caixa, 'envelopes' | 'ano'>): string {
  if (!c.envelopes.length) return 'nenhum';
  // cada mês vira um número só (ano × 12 + mês), e dois envelopes do mesmo mês contam uma vez
  const meses = new Set<number>();
  let outros = 0;
  for (const e of c.envelopes) {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(e.competencia);
    if (m) meses.add(Number(m[1]) * 12 + Number(m[2]) - 1); else outros++;
  }
  const trechos: { ano: number; de: number; ate: number }[] = [];
  for (const n of [...meses].sort((a, b) => a - b)) {
    const ano = Math.floor(n / 12), mes = n % 12, antes = trechos[trechos.length - 1];
    // o trecho não atravessa o ano: 'dez/2025' e 'jan' ficam separados
    if (antes && antes.ano === ano && antes.ate === mes - 1) antes.ate = mes;
    else trechos.push({ ano, de: mes, ate: mes });
  }
  const escritos = trechos.map(t => MESES_CURTOS[t.de] + (t.ate > t.de ? '–' + MESES_CURTOS[t.ate] : '') + (t.ano === c.ano ? '' : '/' + t.ano)).join(', ');
  const aParte = outros ? outros + (outros === 1 ? ' outro' : ' outros') : '';
  return escritos && aParte ? escritos + ' + ' + aParte : escritos || aParte;
}

/** A ordem das listas: código, ano mais novo, departamento e caixa. */
export const compararCaixas = (a: Caixa, b: Caixa) => a.codigo - b.codigo || b.ano - a.ano || a.departamento.localeCompare(b.departamento) || a.numero - b.numero;

/** As caixas de cada empresa, numa passada; a do ano mais novo primeiro. */
export function caixasPorEmpresa(caixas: readonly Caixa[]): Map<number, Caixa[]> {
  const m = new Map<number, Caixa[]>();
  for (const c of caixas) { const l = m.get(c.codigo); if (l) l.push(c); else m.set(c.codigo, [c]); }
  for (const l of m.values()) l.sort(compararCaixas);
  return m;
}

/** Os impressos que ainda esperam. É a conta de aguardandoArquivamento, olhando só as caixas da empresa de cada um. */
export function impressosQueEsperam(impressos: readonly EnvelopeImpresso[], porEmpresa: ReadonlyMap<number, readonly Caixa[]>): EnvelopeImpresso[] {
  return impressos.filter(x => !x.arquivadoEm && procurarEnvelope(porEmpresa.get(x.codigo) || [], x).situacao !== 'guardado');
}

/** Os nomes por que a empresa é achada: o da lista e a razão social trocada no Cadastro. */
function nomesDa(e: { nome: string }): string {
  const mostrado = nomeParaMostrar(e.nome);
  return simples(mostrado === e.nome ? e.nome : e.nome + ' ' + mostrado);
}

/** O texto inteiro faz parte do nome de alguma empresa ("POSTO 2000" é nome, não empresa e ano). */
export function ehParteDeUmNome(texto: string, empresas: readonly { nome: string }[]): boolean {
  const q = simples(texto);
  return /[a-z]/.test(q) && empresas.some(e => nomesDa(e).includes(q));
}

/** As empresas do texto: só números, o código exato; em letras, o nome com todas as palavras; "565 COMÉRCIO", os dois. */
export function empresasQueBatem<T extends { codigo: number; nome: string }>(empresas: readonly T[], texto: string): T[] {
  const q = simples(texto);
  if (!q) return [];
  if (/^\d+$/.test(q)) return empresas.filter(e => e.codigo === Number(q));
  const temTodas = (e: T, palavras: readonly string[]) => { const n = nomesDa(e); return palavras.every(p => n.includes(p)); };
  const achadas = empresas.filter(e => temTodas(e, q.split(' ')));
  if (achadas.length) return achadas;
  const m = /^(\d+)[\s\-–—·]+(.+)$/.exec(q);
  return m ? empresas.filter(e => e.codigo === Number(m[1]) && temTodas(e, m[2].split(' '))) : [];
}
