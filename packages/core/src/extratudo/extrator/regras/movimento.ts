// O movimento do extrato de uma conta na competência (a setinha da linha do banco): cada lançamento com o
// saldo depois dele. O saldo acumula tudo o que foi importado daquela conta antes (os meses anteriores
// entram no "saldo anterior"). O começo é o saldo anterior que o primeiro extrato importado traz (a linha
// "SALDO ANTERIOR" do PDF; Vitor, 01/10/2026: antes de 2026 não há meses no sistema, então o de janeiro abre a
// conta); sem ele, conta a partir de zero.
import type { ArquivoImportado, EmpresaExtrator, RegistroAuditoria } from '../tipos';
import { bancoDoArquivo, soAPontaDoMes } from './bancos';
import { naDataDoRazao } from './dataDoRazao';

export interface LinhaDoMovimento { data: string; historico: string; valor: number; saldo: number }
/** Todos os extratos importados da conta, do primeiro ao último mês. */
export const TODOS_OS_MESES = { de: '0000-00', ate: '9999-99' } as const;

/** abertura: o saldo anterior do primeiro extrato (null = o extrato não trouxe; conta de zero); mesesAntes: houve lançamento antes da competência */
export interface MovimentoDoExtrato { saldoAnterior: number; abertura: number | null; mesesAntes: boolean; linhas: LinhaDoMovimento[]; entradas: number; saidas: number }

/** ate: a última competência que entra (sem = só a competência); "todos" = movimentoDoExtrato(…, TODOS_OS_MESES.de, TODOS_OS_MESES.ate) */
export function movimentoDoExtrato(e: EmpresaExtrator, banco: string, primeiro: string, competencia: string, ate = competencia): MovimentoDoExtrato {
  // (o lançamento de duas datas do BB vai no dia em que o razão o lançou)
  const doBanco = naDataDoRazao(e, banco, primeiro).arquivos.filter(a => a.lado === 'banco' && bancoDoArquivo(a, primeiro) === banco);
  // o primeiro extrato (o do lançamento mais antigo): o saldo anterior dele abre a conta
  const comeco = (a: { lancamentos: { data: string }[] }) => a.lancamentos.reduce((m, l) => (l.data < m ? l.data : m), '9999');
  // (dois começando no mesmo dia: o que traz o saldo anterior abre a conta, em qualquer ordem de importação)
  const semSaldo = (a: { saldoAnterior?: number }) => (typeof a.saldoAnterior === 'number' ? 0 : 1);
  const primeiroExtrato = doBanco.slice().sort((a, b) => comeco(a).localeCompare(comeco(b)) || semSaldo(a) - semSaldo(b))[0];
  const abertura = primeiroExtrato && typeof primeiroExtrato.saldoAnterior === 'number' ? primeiroExtrato.saldoAnterior : null;
  const todos = doBanco
    .flatMap(a => a.lancamentos)
    .map((l, i) => ({ ...l, i }))
    .sort((a, b) => a.data.localeCompare(b.data) || a.i - b.i);
  // o buraco depois da ponta de um PDF (30/11/2026, a 581: o PDF de antes vai até 03/03 e não há outro de março): a soma dos
  // lançamentos perde o resto do mês, e o extrato que começa no mês seguinte traz o saldo do banco naquele dia: dali em diante
  // vale o saldo dele (sem isso, abril a outubro saíam com dias negativos que o banco não teve)
  const reancoras = doBanco.flatMap(a => {
    if (a === primeiroExtrato || typeof a.saldoAnterior !== 'number' || !a.lancamentos.length) return [];
    const inicio = comeco(a);
    const [ano, mes] = inicio.slice(0, 7).split('-').map(Number);
    const antes = mes === 1 ? (ano - 1) + '-12' : ano + '-' + String(mes - 1).padStart(2, '0');
    const doMesAntes = doBanco.filter(b => b !== a && b.lancamentos.some(l => l.data.startsWith(antes)));
    // dois meses seguidos sem nenhum lançamento antes deste extrato, e lançamento mais antigo que isso: a soma não atravessa o
    // buraco (na 429 o extrato do BB de 07/2025 abria a conta e janeiro/2026 saía com saldo de −8.937,36 em vez de −18.845,25,
    // o que o extrato imprime; Vitor, 15/12/2026): o saldo anterior que este extrato traz vale dali em diante
    const antes2 = mes <= 2 ? (ano - 1) + '-' + String(mes + 10).padStart(2, '0') : ano + '-' + String(mes - 2).padStart(2, '0');
    const buraco = !doMesAntes.length && !doBanco.some(b => b !== a && b.lancamentos.some(l => l.data.startsWith(antes2)))
      && doBanco.some(b => b !== a && b.lancamentos.some(l => l.data < antes2));
    return buraco || (doMesAntes.length && soAPontaDoMes(doMesAntes, [], antes)) ? [{ data: inicio, saldo: a.saldoAnterior }] : [];
  }).sort((a, b) => a.data.localeCompare(b.data));
  let saldo = abertura ?? 0;
  let saldoAnterior = saldo;
  let mesesAntes = false;
  const linhas: LinhaDoMovimento[] = [];
  for (const l of todos) {
    if (l.data.slice(0, 7) > ate) break;
    while (reancoras.length && l.data >= reancoras[0].data) saldo = reancoras.shift()!.saldo;
    saldo += l.valor;
    if (l.data.slice(0, 7) >= competencia) linhas.push({ data: l.data, historico: l.historico, valor: l.valor, saldo });
    else { saldoAnterior = saldo; mesesAntes = true; }
  }
  return {
    saldoAnterior, abertura, mesesAntes, linhas,
    entradas: linhas.filter(l => l.valor > 0).reduce((t, l) => t + l.valor, 0),
    saidas: linhas.filter(l => l.valor < 0).reduce((t, l) => t + l.valor, 0),
  };
}

const comecoDo = (a: { lancamentos: { data: string }[] }) => a.lancamentos.reduce((m, l) => (l.data < m ? l.data : m), '9999');

/**
 * Os extratos que abrem a conta (o primeiro de cada banco) e vieram do Drive sem o saldo anterior — os importados antes
 * de a leitura guardar o saldo. A tela pede o arquivo ao robô de novo e lê só o saldo (definirSaldoAnterior).
 */
export function extratosSemSaldoAnterior(e: EmpresaExtrator, primeiro: string): ArquivoImportado[] {
  const porBanco = new Map<string, ArquivoImportado>();
  for (const a of e.arquivos) {
    if (a.lado !== 'banco' || !a.lancamentos.length) continue;
    const b = bancoDoArquivo(a, primeiro);
    const atual = porBanco.get(b);
    if (!atual || comecoDo(a) < comecoDo(atual)) porBanco.set(b, a);
  }
  return [...porBanco.values()].filter(a => typeof a.saldoAnterior !== 'number' && !!a.drive);
}

/** Grava no arquivo o saldo anterior lido do extrato (fica no histórico). */
/**
 * Liga o extrato importado (do computador ou do e-mail) ao arquivo que foi para o Drive (Vitor, 19/10/2026: "quando upar no
 * Drive… ele fica igual aos outros"): com o drive, a célula mostra o logo do Drive e o olhinho abre o arquivo de lá.
 */
export function definirDriveDoArquivo(e: EmpresaExtrator, arquivoId: string, drive: { id: string; nome: string }, agora: Date): EmpresaExtrator {
  const a = e.arquivos.find(x => x.id === arquivoId);
  if (!a || a.drive?.id === drive.id) return e;
  const reg: RegistroAuditoria = { ts: agora.toISOString(), acao: 'Ligou ao Drive', detalhe: a.nome + ' · ' + drive.nome, tom: 'ok' };
  return { ...e, arquivos: e.arquivos.map(x => (x.id === arquivoId ? { ...x, drive } : x)), auditoria: [reg, ...e.auditoria] };
}

export function definirSaldoAnterior(e: EmpresaExtrator, arquivoId: string, saldo: number, agora: Date): EmpresaExtrator {
  const a = e.arquivos.find(x => x.id === arquivoId);
  if (!a || a.saldoAnterior === saldo) return e;
  const reg: RegistroAuditoria = { ts: agora.toISOString(), acao: 'Leu o saldo anterior', detalhe: a.nome + ' · ' + (saldo / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }), tom: 'ok' };
  return { ...e, arquivos: e.arquivos.map(x => (x.id === arquivoId ? { ...x, saldoAnterior: saldo } : x)), auditoria: [reg, ...e.auditoria] };
}
