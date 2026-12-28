// O saldo da conta banco no período: o extrato × o razão, dia a dia e no fim (Vitor, 05/10/2026: a etapa Exclusão do
// Creditor — depois de importar o .xls do Creditor no Alterdata e excluir o lançamento do total, a pessoa reimporta o
// razão do banco e o nads confere se o saldo bate no período). O razão não traz saldo de abertura: ele começa do mesmo
// saldo anterior do extrato e anda com o próprio movimento. O cheque especial do razão (ajuste e estorno, que não
// estão no extrato) fica de fora, como na conferência do banco. Valores em centavos.
import type { ArquivoLido, EmpresaExtrator, LancamentoDoArquivo } from '../tipos';
import { arquivosDoBanco } from './bancos';
import { conferenciaDoBanco } from './situacaoDoBanco';
import { conferir } from './conferencia';
import { movimentoDoExtrato } from './movimento';
import { naDataDoRazao } from './dataDoRazao';

/** Um dia em que o saldo do razão não bate com o do extrato. */
export interface DiaDoSaldo { data: string; extrato: number; razao: number; diferenca: number }

export interface SaldoDoPeriodo {
  /** tem extrato e razão no período */
  completo: boolean;
  /** o saldo do extrato no fim do período */
  extrato: number;
  /** o saldo do razão no fim do período (do mesmo saldo anterior) */
  razao: number;
  bate: boolean;
  /** os dias em que o saldo (acumulado) não bate, em ordem */
  dias: DiaDoSaldo[];
}

export function saldoDoPeriodo(empresa: EmpresaExtrator, banco: string, primeiro: string, meses: readonly string[], semMovimento: readonly string[] = []): SaldoDoPeriodo {
  const e = naDataDoRazao(empresa, banco, primeiro);
  const ms = [...new Set(meses)].sort();
  const vazio = { completo: false, extrato: 0, razao: 0, bate: false, dias: [] };
  if (!ms.length) return vazio;
  const doMes = (lado: 'banco' | 'sistema', mes: string): LancamentoDoArquivo[] =>
    arquivosDoBanco(e, banco, primeiro, lado, mes).flatMap(a =>
      a.lancamentos.flatMap((l, i) => (l.data.startsWith(mes) ? [{ ...l, id: a.id + ':' + i, idArquivo: a.id, lado }] : [])));
  const extrato = ms.flatMap(m => doMes('banco', m));
  const razaoBruto = ms.flatMap(m => doMes('sistema', m));
  if (!extrato.length || !razaoBruto.length) return vazio;
  // o cheque especial do razão fica de fora (as mesmas linhas que a conferência do banco tira)
  // (e o "Ajuste de exercícios anteriores" que bate com o saldo do extrato: implanta o saldo de abertura, que aqui já vem
  // do extrato; 26/10/2026)
  const doBanco = conferenciaDoBanco(e, banco, primeiro, ms, semMovimento);
  const cheque = new Set([...doBanco.cheque.linhas, ...doBanco.ajustes].map(l => l.id));
  const razao = razaoBruto.filter(l => !cheque.has(l.id));
  // o razão com o sinal ao contrário do extrato (débito/crédito): vira
  const sinal = conferir(extrato, razao).sistemaInvertido ? -1 : 1;
  const mov = movimentoDoExtrato(e, banco, primeiro, ms[0], ms[ms.length - 1]);
  const porDia = (ls: readonly LancamentoDoArquivo[], s: number) => {
    const m = new Map<string, number>();
    for (const l of ls) m.set(l.data, (m.get(l.data) || 0) + s * l.valor);
    return m;
  };
  const doExtrato = porDia(extrato, 1), doRazao = porDia(razao, sinal);
  const datas = [...new Set([...doExtrato.keys(), ...doRazao.keys()])].sort();
  let saldoE = mov.saldoAnterior, saldoR = mov.saldoAnterior;
  const dias: DiaDoSaldo[] = [];
  for (const d of datas) {
    saldoE += doExtrato.get(d) || 0;
    saldoR += doRazao.get(d) || 0;
    if (saldoE !== saldoR) dias.push({ data: d, extrato: saldoE, razao: saldoR, diferenca: saldoR - saldoE });
  }
  return { completo: true, extrato: saldoE, razao: saldoR, bate: saldoE === saldoR, dias };
}

/** Uma parte do .xls do Creditor que deve estar no razão do banco ('aaaa-mm-dd'; centavos, sem sinal). */
export interface ParteEsperada { data: string; valor: number; historico: string }

/**
 * As partes do .xls do Creditor que ainda não estão no razão do banco (Vitor, 05/10/2026: o Ok da Exclusão só vale
 * com o total trocado pelas partes — antes de importar o .xls, o razão com o total também fecha com o extrato).
 * Cada parte acha uma linha do razão com a mesma data e o mesmo valor (qualquer sinal), uma linha para cada parte.
 */
export function partesForaDoRazao(e: EmpresaExtrator, banco: string, primeiro: string, meses: readonly string[], partes: readonly ParteEsperada[]): ParteEsperada[] {
  const sobra = new Map<string, number>();
  for (const m of [...new Set(meses)]) {
    for (const a of arquivosDoBanco(e, banco, primeiro, 'sistema', m)) {
      for (const l of a.lancamentos) {
        if (!l.data.startsWith(m)) continue;
        const k = l.data + '|' + Math.abs(l.valor);
        sobra.set(k, (sobra.get(k) || 0) + 1);
      }
    }
  }
  return partes.filter(p => {
    const k = p.data + '|' + Math.abs(p.valor);
    const n = sobra.get(k) || 0;
    if (!n) return true;
    sobra.set(k, n - 1);
    return false;
  });
}

/** Uma parte com sinal (centavos: + entra no banco, − sai), para o razão de teste. */
export interface ParteComSinal { data: string; valor: number; historico: string }

const TOTAL_DO_CREDITOR = /cr[eé]d\.?\s*liq/i;

/**
 * O razão de teste da Exclusão (o ⚡ do modo desenvolvedor): o extrato do período como razão; com as partes, o total do
 * CRÉD.LIQ. de cada dia sai e entram as partes do .xls do Creditor (o caso que dá Ok); sem elas, fica o total (o caso
 * de antes de excluir no Alterdata: o saldo bate, mas faltam as partes).
 */
export function razaoDeTesteDaExclusao(e: EmpresaExtrator, banco: string, primeiro: string, meses: readonly string[], partes: readonly ParteComSinal[] | null): ArquivoLido {
  const ms = [...new Set(meses)].sort();
  const extrato = ms.flatMap(m => arquivosDoBanco(e, banco, primeiro, 'banco', m).flatMap(a => a.lancamentos.filter(l => l.data.startsWith(m))));
  const lancamentos = partes
    ? [...extrato.filter(l => !TOTAL_DO_CREDITOR.test(l.historico)), ...partes.filter(p => ms.some(m => p.data.startsWith(m)))]
    : extrato.slice();
  lancamentos.sort((a, b) => a.data.localeCompare(b.data));
  return { nome: 'TESTE razão ' + (ms.length > 1 ? ms[0] + ' a ' + ms[ms.length - 1] : ms[0] || '') + (partes ? ' (com as partes)' : ' (com o total)') + '.xls', lancamentos, erro: null };
}
