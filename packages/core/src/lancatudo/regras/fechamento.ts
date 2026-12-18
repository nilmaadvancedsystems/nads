// O resumo do fechamento do mês (18/12/2026): o que falta em cada empresa para o mês fechar, na lista de empresas do Infinitus.
// "Mês fechado" é calculado (tudo conciliado e exportado), sem botão. Cada conta bancária grava o seu resumo no documento do mês
// (extrator/_resumo/lancatudo/{aaaa-mm}); a lista junta os bancos da empresa. Campo ausente (resumo antigo) = não se sabe,
// nunca falta. TypeScript puro.
import type { LinhaDoRegistro, MesDoLancatudo, TotaisDoRegistro } from '../tipos';
import { linhasParaExportar } from './exportacao';
import { linhasJaExportadas, separarJaExportadas } from './mudancas';
import { comprovantesDeOutraConta, type ComprovanteDoLancatudo } from './comprovantes';
import { comprovantesRepetidos } from './repetidos';
import type { FaixaDoExtrato } from './registro';

/**
 * O resumo do mês de uma conta bancária. Os campos novos (18/12/2026) são opcionais: o documento gravado antes não os tem, e a
 * lista os trata como "não se sabe". As sugeridas já entram em `pendentes` (a exportação trava por elas).
 */
export interface ResumoDoFechamento {
  linhas: number;
  pendentes: number;
  prontas: number;
  em: string;
  exportadoEm?: string;
  exportadoPor?: string;
  /** o nome do banco, para o "o que falta" dizer qual */
  nome?: string;
  /** nenhuma linha do extrato no mês */
  semExtrato?: boolean;
  /** o extrato do mês é só a ponta de um PDF de outro mês */
  ponta?: boolean;
  /** há comprovantes do mês fora da faixa do extrato (o extrato cobre só parte do mês) */
  parcial?: boolean;
  /** comprovantes sem linha no extrato (o mesmo número da página Comprovantes) */
  semLinha?: number;
  /** a conta bancária sem código contábil, ou com um código que o plano recusa */
  semCodigo?: boolean;
  /** linhas conciliadas que ainda não foram ao Alterdata */
  aExportar?: number;
}

export interface EntradaDoResumo {
  linhas: readonly LinhaDoRegistro[];
  totais: Pick<TotaisDoRegistro, 'linhas' | 'pendentes' | 'sugeridas' | 'conciliadas' | 'ignoradas' | 'noRazao'>;
  comprovantes: readonly ComprovanteDoLancatudo[];
  /** o número da conta do Cadastro (o comprovante de outra conta do mesmo banco não é "sem linha") */
  contaDoExtrato?: string;
  faixa: FaixaDoExtrato | null;
  ponta: boolean;
  contaDoBanco: string;
  problemaDoBanco: string | null;
  mes: MesDoLancatudo;
  banco: string;
  nome?: string;
  em: string;
}

/** Quantos comprovantes do banco não têm linha no extrato: sem os repetidos e os de outra conta, como a página Comprovantes. */
export function comprovantesSemLinha(linhas: readonly Pick<LinhaDoRegistro, 'comprovante' | 'lote'>[], comprovantes: readonly ComprovanteDoLancatudo[], contaDoExtrato = ''): number {
  const ids = new Set<string>();
  for (const l of linhas) {
    if (l.comprovante) ids.add(l.comprovante.id);
    for (const c of l.lote || []) ids.add(c.id);
  }
  const casou = (id: string) => ids.has(id);
  const repetidos = comprovantesRepetidos(comprovantes, casou);
  const deOutraConta = comprovantesDeOutraConta(comprovantes, contaDoExtrato, casou);
  return comprovantes.filter(c => !ids.has(c.id) && !repetidos.has(c.id) && !deOutraConta.has(c.id)).length;
}

/** O resumo do mês de um banco, com o que a tela da empresa já montou (nenhuma leitura a mais). */
export function resumoDoBancoNoMes(x: EntradaDoResumo): ResumoDoFechamento {
  // 18/12/2026: só o Alterdata (arquivo e alterdata), o mesmo filtro do aExportar; um envio ao SCI não fecha o mês do Infinitus
  const exportacoes = x.mes.exportacoes.filter(e => e.banco === x.banco && (e.destino === 'arquivo' || e.destino === 'alterdata'));
  const ultima = [...exportacoes].sort((a, b) => b.em.localeCompare(a.em))[0];
  // a exportação antiga sem as chaves das linhas: não dá para saber o que já foi; conta como tudo exportado
  const soSemChaves = exportacoes.length > 0 && exportacoes.every(e => !e.chaves?.length);
  const aExportar = soSemChaves ? 0 : separarJaExportadas(linhasParaExportar(x.linhas), linhasJaExportadas(x.mes, x.banco, 'alterdata')).novas.length;
  return {
    linhas: x.totais.linhas,
    pendentes: x.totais.pendentes + x.totais.sugeridas,
    prontas: x.totais.conciliadas + x.totais.ignoradas + x.totais.noRazao,
    em: x.em,
    // '' apaga a data que a Simples Conferência deixou (PD-5: o merge não apaga o campo omitido)
    exportadoEm: ultima?.em || '', exportadoPor: ultima?.por || '',
    ...(x.nome ? { nome: x.nome } : {}),
    semExtrato: x.linhas.length === 0,
    ponta: x.ponta,
    parcial: x.faixa?.fora != null,
    semLinha: comprovantesSemLinha(x.linhas, x.comprovantes, x.contaDoExtrato),
    semCodigo: !x.contaDoBanco || !!x.problemaDoBanco,
    aExportar,
  };
}

/** Os dois resumos dizem o mesmo (tudo menos a hora da gravação)? */
export function resumosIguais(a: ResumoDoFechamento | undefined, b: ResumoDoFechamento | undefined): boolean {
  if (!a || !b) return a === b;
  const sem = ({ em: _em, ...r }: ResumoDoFechamento) => r;
  const x = sem(a), y = sem(b);
  const chaves = new Set([...Object.keys(x), ...Object.keys(y)]) as Set<keyof typeof x>;
  // '' e ausente valem o mesmo na data da exportação
  for (const k of chaves) if ((x[k] ?? '') !== (y[k] ?? '')) return false;
  return true;
}

export type SecaoDaFalta = 'registro' | 'extrato' | 'comprovantes' | 'contas' | 'regras';
export interface FaltaNoFechamento { texto: string; secao: SecaoDaFalta; banco?: string }
/** 'abrir' (18/12/2026): nada falta nem há o que exportar do que se sabe, mas há banco não aberto ou resumo antigo */
export type SituacaoDoFechamento = 'nao-aberta' | 'no-sci' | 'falta' | 'exportar' | 'abrir' | 'exportada';

export interface BancoDoCadastroNoFechamento { id: string; nome: string; contaContabil?: string; desde?: string; ate?: string }

export interface FechamentoDaEmpresa {
  situacao: SituacaoDoFechamento;
  pct: number;
  linhas: number;
  faltas: FaltaNoFechamento[];
  /** o que não dá para saber: o banco do Cadastro sem resumo, o resumo antigo sem os campos novos */
  desconhecidos: string[];
  exportadoEm: string | null;
  exportadoPor: string;
}

/**
 * O fechamento do mês da empresa. bancosDoCadastro: as contas do Cadastro (null = o Cadastro não tem a lista); só as que valem
 * na competência contam, sem o banco genérico. cnpj: null = não se sabe (sem Cadastro). noSci: a empresa é lançada no SCI (o
 * resumo é só do Infinitus: ela aparece como "no SCI" mesmo com um resumo gravado antes, decisão do dono de 18/12/2026).
 */
export function fechamentoDaEmpresa(x: {
  bancosDoCadastro: readonly BancoDoCadastroNoFechamento[] | null;
  guardados: Readonly<Record<string, ResumoDoFechamento>> | undefined;
  cnpj: string | null;
  noSci: boolean;
  competencia: string;
}): FechamentoDaEmpresa {
  const guardados = Object.entries(x.guardados || {});
  const temGuardados = guardados.length > 0;
  // as contas que valem no mês (a mesma regra do contaValeNa do Cadastro), sem o banco genérico
  const doCadastro = (x.bancosDoCadastro || []).filter(b => (!b.desde || b.desde <= x.competencia) && (!b.ate || b.ate >= x.competencia));
  const nomeDe = (id: string, r?: ResumoDoFechamento) => r?.nome || doCadastro.find(b => b.id === id)?.nome || x.bancosDoCadastro?.find(b => b.id === id)?.nome || id;
  const faltas: FaltaNoFechamento[] = [];
  const por = (f: FaltaNoFechamento) => { if (!faltas.some(y => y.texto === f.texto)) faltas.push(f); };
  const desconhecidos: string[] = [];

  // a) sem nada guardado e sem conta bancária no Cadastro no mês
  if (!temGuardados && !doCadastro.length) por({ texto: 'conta do banco no Cadastro', secao: 'contas' });
  // b) sem o CNPJ (as regras e o que o nads aprende tiram o CNPJ da própria empresa do histórico)
  if (x.cnpj !== null && !x.cnpj.replace(/\D/g, '')) por({ texto: 'CNPJ no Cadastro', secao: 'regras' });
  // c) o código contábil do banco
  if (temGuardados) {
    for (const [id, r] of guardados) if (r.semCodigo === true) por({ texto: 'código do ' + nomeDe(id, r), secao: 'registro', banco: id });
  } else {
    for (const b of doCadastro) if (!b.contaContabil?.trim()) por({ texto: 'código do ' + b.nome, secao: 'registro', banco: b.id });
  }
  // d) o extrato do mês
  for (const [id, r] of guardados) {
    if (r.semExtrato === true || r.ponta === true) por({ texto: 'extrato do ' + nomeDe(id, r), secao: 'extrato', banco: id });
    else if (r.parcial === true) por({ texto: 'extrato inteiro do ' + nomeDe(id, r), secao: 'extrato', banco: id });
  }
  // e) as linhas sem conta (e as sugeridas), no banco que tem mais
  const maior = (campo: (r: ResumoDoFechamento) => number) => {
    let soma = 0, banco = '', n = -1;
    for (const [id, r] of guardados) { const v = campo(r); soma += v; if (v > n) { n = v; banco = id; } }
    return { soma, banco };
  };
  const sem = maior(r => r.pendentes || 0);
  if (sem.soma > 0) por({ texto: sem.soma + ' sem conta', secao: 'registro', banco: sem.banco });
  // f) os comprovantes sem linha no extrato (o mês sem comprovante não é falta)
  const comp = maior(r => r.semLinha || 0);
  if (comp.soma > 0) por({ texto: comp.soma + (comp.soma === 1 ? ' comprovante sem linha' : ' comprovantes sem linha'), secao: 'comprovantes', banco: comp.banco });

  // o que não se sabe: o banco do Cadastro que ninguém abriu (quando outros já têm resumo) e o resumo antigo
  if (temGuardados) {
    for (const b of doCadastro) if (!x.guardados?.[b.id]) desconhecidos.push(b.nome + ' não aberto no mês');
    for (const [id, r] of guardados) if (r.semExtrato === undefined) desconhecidos.push(nomeDe(id, r) + ': resumo antigo (abra o mês)');
  }

  const linhas = guardados.reduce((s, [, r]) => s + r.linhas, 0);
  const prontas = guardados.reduce((s, [, r]) => s + r.prontas, 0);
  const ultima = guardados.map(([, r]) => r).filter(r => r.exportadoEm).sort((a, b) => (b.exportadoEm || '').localeCompare(a.exportadoEm || ''))[0];
  const exportadoEm = ultima?.exportadoEm || null;
  // só o aExportar que se sabe (18/12/2026): o resumo antigo, sem o campo, não vira "exportar"; fica em "abrir" (abra o mês)
  const aExportar = guardados.reduce((s, [, r]) => s + (r.aExportar ?? 0), 0);
  const situacao: SituacaoDoFechamento = x.noSci ? 'no-sci'
    : !temGuardados ? 'nao-aberta'
    : faltas.length ? 'falta'
    : aExportar > 0 ? 'exportar'
    : desconhecidos.length ? 'abrir'
    : 'exportada';
  return {
    situacao, pct: linhas ? Math.floor((prontas / linhas) * 100) : 0, linhas, faltas, desconhecidos,
    exportadoEm, exportadoPor: ultima?.exportadoPor || '',
  };
}

/** As faltas numa frase curta: as duas primeiras e "+N" das outras. */
export function textoDasFaltas(faltas: readonly Pick<FaltaNoFechamento, 'texto'>[]): string {
  if (!faltas.length) return '';
  return faltas.slice(0, 2).map(f => f.texto).join(' · ') + (faltas.length > 2 ? ' +' + (faltas.length - 2) : '');
}
