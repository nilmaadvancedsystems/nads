// O ano do LCDPR, um mês por linha (07/12/2026: "algo mais facil de se ver nao gostei do lcdpr no alterdata"): o que já foi
// lançado no Alterdata, as notas com o pagamento marcado e a folha com as guias. Puro: a tela dá os meses do nads e os anos
// do Alterdata (do backup).
import { conferirComOAlterdata, doMesNoAlterdata, type AnoDoAlterdata, type ItemDaConferencia, type LancamentoDoAlterdata } from './alterdata';
import type { ItemDaFolha } from './folha';
import { mesesAte } from './mes';
import type { Lancamento } from './tipos';

/** O que todo mês com empregado tem: as contas do plano do Alterdata (a 980 é a outra "Folha de Pagamento" dele). */
export const FOLHA_E_GUIAS: readonly { nome: string; contas: readonly string[] }[] = [
  { nome: 'folha', contas: ['708', '980'] }, { nome: 'INSS', contas: ['719'] }, { nome: 'FGTS', contas: ['709'] },
];

export interface MesDoAno {
  mes: string;
  /** o que está lançado no Alterdata */
  lancados: LancamentoDoAlterdata[];
  /** as notas e os CT-e do mês no nads, e as que ainda não têm o pagamento marcado */
  notas: number;
  semPagamento: Lancamento[];
  /** no mês já lançado: as notas do nads que não estão no Alterdata, ou estão com outro valor */
  conferir: ItemDaConferencia[];
  /** o que falta de folha e guias (nem no Alterdata, nem no nads) */
  faltaDaFolha: string[];
  /** quantos pagamentos do DP ainda não têm o dia e o banco */
  folhaParaMarcar: number;
}

/** nads: os lançamentos de cada mês (aaaa-mm), com os 3 meses antes do primeiro (a nota de um mês paga no outro). */
export function anoDoLcdpr(meses: readonly string[], nads: ReadonlyMap<string, readonly Lancamento[]>, anos: readonly AnoDoAlterdata[], paraMarcar: readonly ItemDaFolha[] = []): MesDoAno[] {
  const doNads = (m: string) => nads.get(m) || [];
  const todos = anos.flatMap(a => a.lancamentos);
  return meses.map(mes => {
    const lancados = doMesNoAlterdata(anos, mes), lancs = doNads(mes);
    const notas = lancs.filter(l => l.origem !== 'Manual');
    const ate = Number(mes.slice(0, 4)) + 1 + mes.slice(4);
    const conferir = lancados.length && notas.length
      ? conferirComOAlterdata(notas, lancados, {
        alterdata: todos.filter(l => l.data.slice(0, 7) > mes && l.data.slice(0, 7) <= ate),
        nads: mesesAte(mes, 4).slice(1).flatMap(doNads),
      }).itens.filter(i => i.resultado === 'soNads' || i.resultado === 'valor')
      : [];
    const contas = new Set([...lancados.map(l => l.conta), ...lancs.map(l => l.contaDeved)]);
    return {
      mes, lancados, notas: notas.length, semPagamento: notas.filter(l => !l.emissao), conferir,
      faltaDaFolha: FOLHA_E_GUIAS.filter(f => !f.contas.some(c => contas.has(c))).map(f => f.nome),
      folhaParaMarcar: paraMarcar.filter(i => i.data.slice(0, 7) === mes).length,
    };
  });
}
