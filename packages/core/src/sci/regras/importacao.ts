// Importar no SCI pelo nads (07/12/2026, o Vitor: "importou, conferiu, se tiver errado, tiver a identificacao do que importou e ir
// exatamente naquele lancamento e pronto"; "voce ir no lancamento e filtrar, depois gerar um lancamento e importar de novo"): cada
// linha que o nads mandou tem a sua chave na coluna Lote do SCI. A conferência acha a linha pela chave e compara; a correção exclui
// pela chave e importa a certa numa planilha nova, com outro lote.
import { limparDocumento } from '../../formatos';
import type { LancamentoSci } from '../tipos';
import type { LancamentoDaConsulta } from './consulta';
import { semAcento } from './plano';

/** esperando = ainda não conferida; repetido = a mesma chave mais de uma vez no SCI */
export type SituacaoNoSci = 'esperando' | 'certo' | 'faltando' | 'diferente' | 'repetido';

export interface LinhaImportada {
  /** a identidade da linha na tela (não muda quando ela é importada de novo com outra chave) */
  id: string;
  /** a chave na coluna Lote do SCI (M000012003); '' = ainda não foi para lá */
  chave: string;
  /** o ano do lote da chave (a exclusão no SCI filtra nele) */
  ano: string;
  /** como deve ficar no SCI */
  lancamento: LancamentoSci;
  situacao: SituacaoNoSci;
  /** o que está diferente: "valor: no SCI 100,00" */
  diferencas: string[];
  /** quantas linhas do SCI têm a chave */
  copias: number;
  /** a data que está no SCI (a conferência depois da correção olha também esse mês) */
  dataNoSci?: string;
  /** as diferenças que a pessoa mandou deixar como estão no SCI */
  aceitas?: string;
  /** a pessoa mudou a linha depois de importada: vai na próxima correção */
  mudada?: boolean;
}

const numero = (s: string) => s.trim().replace(/^0+(?=\d)/, '');
const ehNumero = (s: string) => /^\d+$/.test(s.trim());
/** o participante vai pelo CNPJ/CPF: o CNPJ com letras também se compara */
const ehParticipante = (s: string) => ehNumero(s) || /[A-Z]/.test(limparDocumento(s));
const participante = (s: string) => numero(limparDocumento(s));
const texto = (s: string) => semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = (d: string) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : 'sem data');

/**
 * O que está diferente entre o lançamento do nads e o do SCI. O histórico e o participante só contam quando o SCI mostra o número
 * (a consulta pode trazer o nome); o complemento, só quando um não está dentro do outro (o SCI pode cortar ou juntar o texto).
 */
export function diferencasNoSci(l: LancamentoSci, s: LancamentoDaConsulta): string[] {
  const d: string[] = [];
  if (l.data !== s.data) d.push('data: no SCI ' + dataBR(s.data));
  if (numero(l.debito) !== numero(s.debito)) d.push('débito: no SCI ' + (s.debito || 'vazio'));
  if (numero(l.credito) !== numero(s.credito)) d.push('crédito: no SCI ' + (s.credito || 'vazio'));
  if (l.valor !== s.valor) d.push('valor: no SCI ' + reais(s.valor));
  if (ehNumero(s.historico) && ehNumero(l.historico) && numero(l.historico) !== numero(s.historico)) d.push('histórico: no SCI ' + s.historico);
  if (ehParticipante(s.participanteD) && ehParticipante(l.participanteD) && participante(l.participanteD) !== participante(s.participanteD)) d.push('participante a débito: no SCI ' + s.participanteD);
  if (ehParticipante(s.participanteC) && ehParticipante(l.participanteC) && participante(l.participanteC) !== participante(s.participanteC)) d.push('participante a crédito: no SCI ' + s.participanteC);
  const [a, b] = [texto(l.complemento), texto(s.complemento)];
  if (a && !b.includes(a) && !(b && a.includes(b))) d.push('complemento: no SCI ' + (s.complemento || 'vazio'));
  return d;
}

/** Cada linha contra a consulta do SCI, pela chave. A consulta tem de cobrir os meses de mesesDaConferencia. */
export function conferirImportacao(linhas: readonly LinhaImportada[], consulta: readonly LancamentoDaConsulta[]): LinhaImportada[] {
  const pelaChave = new Map<string, LancamentoDaConsulta[]>();
  for (const l of consulta) {
    const k = (l.lote || '').trim().toUpperCase();
    if (k) pelaChave.set(k, [...(pelaChave.get(k) || []), l]);
  }
  return linhas.map(l => {
    // o lote se repete em outro ano: só vale o do ano da chave
    const la = l.chave ? (pelaChave.get(l.chave) || []).filter(s => !l.ano || !s.data || s.data.startsWith(l.ano)) : [];
    const base = { ...l, copias: la.length, dataNoSci: la[0]?.data || '' };
    if (!la.length) return { ...base, situacao: 'faltando' as const, diferencas: [] };
    const todas = la.map(s => diferencasNoSci(l.lancamento, s));
    if (la.length > 1) return { ...base, situacao: 'repetido' as const, diferencas: todas.find(d => d.length) || [] };
    if (todas[0].length && todas[0].join('|') === l.aceitas) return { ...base, situacao: 'certo' as const, diferencas: [] };
    return { ...base, situacao: todas[0].length ? 'diferente' as const : 'certo' as const, diferencas: todas[0] };
  });
}

/** A competência para o robô puxar a consulta: o mês, se for um só; senão o ano todo (00/AAAA). '' sem data nenhuma. */
export function competenciaDaConferencia(linhas: readonly LinhaImportada[]): string {
  const meses = [...new Set(linhas.flatMap(l => [l.lancamento.data.slice(0, 7), (l.dataNoSci || '').slice(0, 7)]).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort();
  if (!meses.length) return '';
  if (meses.length === 1) return meses[0].slice(5) + '/' + meses[0].slice(0, 4);
  const anos = new Set(meses.map(m => m.slice(0, 4)));
  return anos.size === 1 ? '00/' + meses[0].slice(0, 4) : '00/0000';
}

/**
 * Os grupos que andam juntos: o lançamento de dois lados vai sozinho; as partidas de um múltiplo (um lado só, seguidas, na mesma
 * data) vão até o débito fechar com o crédito. Corrigir uma partida leva o múltiplo inteiro: o SCI não aceita metade.
 */
export function gruposDaImportacao<T extends { lancamento: LancamentoSci }>(linhas: readonly T[]): T[][] {
  const grupos: T[][] = [];
  let aberto: T[] = [];
  let saldo = 0;
  for (const l of linhas) {
    const { debito, credito, valor } = l.lancamento;
    if (debito && credito) {
      if (aberto.length) { grupos.push(aberto); aberto = []; saldo = 0; }
      grupos.push([l]);
      continue;
    }
    aberto.push(l);
    saldo += debito ? valor : -valor;
    if (saldo === 0) { grupos.push(aberto); aberto = []; }
  }
  if (aberto.length) grupos.push(aberto);
  return grupos;
}

const precisa = (l: LinhaImportada) => !!l.mudada || l.situacao === 'faltando' || l.situacao === 'diferente' || l.situacao === 'repetido';
/** a mesma chave duas vezes e as duas certas: basta excluir as que sobram */
const soSobra = (l: LinhaImportada) => l.situacao === 'repetido' && !l.mudada && !l.diferencas.length;

export interface Correcao {
  /** as chaves a excluir no SCI, uma exclusão cada (a repetida aparece mais de uma vez) */
  excluir: { chave: string; ano: string }[];
  /** os ids das linhas que vão na planilha nova, na ordem */
  importar: string[];
}

/** O que falta fazer no SCI para ele ficar como o nads: só o que está errado, faltando ou foi mudado. */
export function correcaoDaImportacao(linhas: readonly LinhaImportada[]): Correcao {
  const r: Correcao = { excluir: [], importar: [] };
  for (const g of gruposPelaOrigem(linhas)) {
    if (!g.some(precisa)) continue;
    if (g.every(l => !precisa(l) || soSobra(l))) {
      for (const l of g) if (soSobra(l)) for (let i = 1; i < l.copias; i++) r.excluir.push({ chave: l.chave, ano: l.ano });
      continue;
    }
    for (const l of g) {
      for (let i = 0; i < l.copias; i++) r.excluir.push({ chave: l.chave, ano: l.ano });
      r.importar.push(l.id);
    }
  }
  return r;
}

/** o grupo fica preso ao id (id do grupo + "." + a partida): mudar um valor no meio da correção não desmancha o múltiplo */
function gruposPelaOrigem(linhas: readonly LinhaImportada[]): LinhaImportada[][] {
  const m = new Map<string, LinhaImportada[]>();
  for (const l of linhas) { const g = l.id.split('.')[0]; m.set(g, [...(m.get(g) || []), l]); }
  return [...m.values()];
}

/** As linhas para começar: só os lançamentos prontos, cada múltiplo com o mesmo grupo no id. */
export function linhasParaImportar(lancamentos: readonly LancamentoSci[]): LinhaImportada[] {
  const prontos = lancamentos.filter(l => !l.problemas.length).map(lancamento => ({ lancamento }));
  return gruposDaImportacao(prontos).flatMap((g, i) => g.map((x, j) => ({
    id: (i + 1) + '.' + (j + 1), chave: '', ano: '', lancamento: x.lancamento, situacao: 'esperando' as const, diferencas: [], copias: 0,
  })));
}

/** O que impede a correção de ir (a linha que a pessoa editou); '' = pode. */
export function problemaDaCorrecao(linhas: readonly LinhaImportada[], importar: readonly string[]): string {
  const vao = new Set(importar);
  const escolhidas = linhas.filter(l => vao.has(l.id));
  for (const { lancamento: l } of escolhidas) {
    const qual = 'O lançamento de ' + dataBR(l.data) + ', ' + reais(l.valor);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.data)) return 'Um lançamento está sem data.';
    if (!l.debito && !l.credito) return qual + ', está sem conta.';
    if (l.debito && l.debito === l.credito) return qual + ', está com débito e crédito na mesma conta.';
    if (!(l.valor > 0)) return qual + ', está sem valor.';
    if (!l.historico) return qual + ', está sem histórico.';
  }
  if (new Set(escolhidas.map(l => l.lancamento.data.slice(0, 4))).size > 1) return 'A correção tem dois anos: o lote é de um ano só. Corrija um ano de cada vez.';
  for (const g of gruposPelaOrigem(escolhidas)) {
    const soma = g.reduce((s, l) => s + (l.lancamento.debito ? l.lancamento.valor : 0) - (l.lancamento.credito ? l.lancamento.valor : 0), 0);
    if (soma) return 'O múltiplo de ' + dataBR(g[0].lancamento.data) + ' não fecha: diferença de ' + reais(Math.abs(soma)) + ' entre débito e crédito.';
    if (new Set(g.map(l => l.lancamento.data)).size > 1) return 'As partidas do múltiplo de ' + dataBR(g[0].lancamento.data) + ' estão em datas diferentes.';
  }
  return '';
}

const iguala = (l: LancamentoSci) => [l.data, numero(l.debito), numero(l.credito), l.valor, texto(l.complemento), l.documento.trim()].join('|');
/** Quantos destes lançamentos já estão em outra importação (o clique repetido): o aviso antes de mandar. */
export function jaImportados(novas: readonly LinhaImportada[], anteriores: readonly LinhaImportada[]): number {
  const conta = new Map<string, number>();
  for (const l of anteriores) if (l.chave && l.situacao !== 'faltando') conta.set(iguala(l.lancamento), (conta.get(iguala(l.lancamento)) || 0) + 1);
  let n = 0;
  for (const l of novas) { const k = iguala(l.lancamento); const c = conta.get(k) || 0; if (c) { n++; conta.set(k, c - 1); } }
  return n;
}
