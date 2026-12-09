// ViewModel das linhas Salários a pagar e FGTS a recolher na etapa da folha (Vitor, 07/10/2026: "em FGTS e Salários deixe só
// um razão para upar; se tiver tudo zerado e saldos credores, show"). A pessoa importa o razão da conta (XLS da conciliação
// do Alterdata) e vê o saldo do fim de cada mês: a conta é do passivo, fica credor ou zera; o mês devedor é o errado.
// O que foi importado fica guardado neste navegador (Vitor, 15/10/2026: voltou, está onde parou; comum/guardado.ts).
import { formatos, releitura, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useGuardado } from '../../../../comum/guardado';
import { rotuloDaImportacao, useContabilDaEmpresa } from '../../../../comum/contabilDaEmpresa';
import { codigoDaEmpresa } from '../../etapas/dados/cadastro';
import { useContaDoTipo } from './useContaDoTipo';

const NOME: Record<t.ContaDaFolha, string> = { salarios: 'Salários a pagar', fgts: 'FGTS a recolher', prolabore: 'Pró-labore a pagar', honorarios: 'Honorários a pagar', simples: 'Simples Nacional a recolher' };

/** empresa: o nome (o razão importado na Importação, quando a etapa não tem o próprio; 16/10/2026) */
/** soImportar: o razão importado basta, sem cobrar o zerar nem o devedor (Vitor, 26/10/2026, Honorários: "deixa só importado,
 * às vezes o cliente não paga") */
export function useRazaoDaFolha(conta: t.ContaDaFolha, chave: string, meses: readonly string[], empresa = '', soImportar = false) {
  const { aviso } = useRetorno();
  const [razao, setRazao] = useGuardado<{ chave: string; arquivo: string; razao: t.RazaoDaConta } | null>('folha|' + conta + '|' + chave, null);
  // o da Importação (o upload único dos razões), pela conta reconhecida no dinâmico
  const contabil = useContabilDaEmpresa(empresa);
  const daImportacao = empresa ? contabil.razaoDoTipo(conta) : null;
  const contaDoRobo = useContaDoTipo(empresa, codigoDaEmpresa(empresa), empresa ? conta : null, empresa ? contabil.contaDoTipo(conta) : '');
  const proprio = razao && razao.chave === chave ? razao : null;
  const r = proprio || (daImportacao ? { chave, arquivo: rotuloDaImportacao(daImportacao), razao: daImportacao.razao } : null);

  async function importar(f: File | null) {
    if (!f) return;
    try {
      setRazao({ chave, arquivo: f.name, razao: releitura.lerRazao(await f.arrayBuffer(), f.name) });
    } catch (e) {
      aviso({ tom: 'erro', titulo: 'Não consegui ler o razão de ' + NOME[conta], texto: e instanceof Error ? e.message : String(e) });
    }
  }

  // sem o razão, o saldo do fim de cada mês pelo balancete dinâmico (Vitor, 09/12/2026, no Pró-labore da 49: "pq tá me pedindo
  // pró-labore? puxa do balancete"); o razão importado, quando tem, vale mais (traz os lançamentos)
  // (o Simples não: a conferência do DAS precisa dos lançamentos do razão)
  const codigoNoDinamico = empresa ? (contaDoRobo.conta || contabil.contaDoTipo(conta)) : '';
  const linhaDoDinamico = !r && conta !== 'simples' && codigoNoDinamico && contabil.dinamico ? contabil.dinamico.d.linhas.find(l => l.codigo === codigoNoDinamico) : undefined;
  // a conta que não está no dinâmico do período todo ficou zerada nele (o dinâmico só traz as contas com saldo)
  const dinamicoCobre = !!contabil.dinamico && meses.length > 0 && meses.every(m => contabil.dinamico!.d.meses.includes(m));
  const zerada = !r && conta !== 'simples' && !!codigoNoDinamico && !linhaDoDinamico && dinamicoCobre;
  const doBalancete = linhaDoDinamico ? t.mesesDoBalancete(linhaDoDinamico.saldoAnterior, linhaDoDinamico.saldos, meses)
    : zerada ? t.mesesDoBalancete(0, Object.fromEntries(meses.map(m => [m, 0])), meses) : null;
  const doPeriodo = r ? t.mesesDoRazao(r.razao, meses) : doBalancete || [];
  const temSaldos = !!r || !!doBalancete;
  // o passivo fica credor ou zera: o errado é o devedor (a mesma regra do Adiantamento de clientes)
  const devedores = t.mesesErrados(doPeriodo, 'clientes');
  // Salários tem que zerar (Vitor, 07/10/2026): a folha de antes paga no mês; a sobra trava
  // no Simples, o DAS pago com atraso ou em parcelas dentro do período não é sobra (01/12/2026, a 581: "no razão está tudo zeradinho")
  // (pelo balancete não dá para ver a sobra: sem os lançamentos, não se sabe quanto entrou a crédito no mês)
  const sobras = r && t.CONTAS_QUE_ZERAM.includes(conta) && !soImportar ? (conta === 'simples' ? t.sobrasNaoQuitadas(doPeriodo) : t.sobrasDaFolha(doPeriodo)) : [];
  return {
    conta, nome: NOME[conta],
    /** o botão Vitor do razão (19/11/2026): a conta pelo dinâmico */
    robo: empresa ? { empresa, codigo: codigoDaEmpresa(empresa), conta: contaDoRobo.conta, informar: contaDoRobo.informar, meses } : null,
    temRazao: temSaldos, arquivo: r?.arquivo || (doBalancete ? 'Pelo balancete dinâmico (conta ' + codigoNoDinamico + ')' : ''),
    /** os saldos vieram do balancete dinâmico, sem o razão (09/12/2026): o check não tira nada, e dá para importar o razão por cima */
    doBalancete: !r && !!doBalancete,
    /**
     * a empresa não tem a conta (01/12/2026, Vitor, no Pró-labore da 581: "Sim, dispensa"): com o dinâmico, o Cadastro e o
     * balancete carregados, nenhuma conta do tipo (nem a informada, nem pelo dinâmico, nem pelo nome) e nenhum razão importado
     */
    semConta: !!empresa && !r && !!contabil.dinamico && contaDoRobo.carregado && !contaDoRobo.conta,
    /** o razão importado (o Honorários tira dele a conta de despesa das provisões de antes) */
    razao: r?.razao ?? null,
    importar, remover: () => { setRazao(null); if (!proprio && daImportacao) contabil.tirarRazao(daImportacao.conta); },
    /** o Diário da conta (a Importação preenche; o razão próprio desta etapa, se houver, sai: a mais recente vence) */
    usarDiario: () => { if (contabil.usarDiarioDoTipo(conta, NOME[conta])) setRazao(null); },
    /** o ⚡: um razão de teste do período, certo ou com um mês devedor */
    teste: [
      { rotulo: NOME[conta] + ' de teste (credor e zerando)', onClick: () => setRazao({ chave, arquivo: 'TESTE razão de ' + NOME[conta] + '.xls', razao: t.razaoDaFolhaDeTeste(meses, conta, false) }) },
      { rotulo: NOME[conta] + ' de teste (com mês devedor)', onClick: () => setRazao({ chave, arquivo: 'TESTE razão de ' + NOME[conta] + '.xls', razao: t.razaoDaFolhaDeTeste(meses, conta, 'devedor') }) },
      ...(t.CONTAS_QUE_ZERAM.includes(conta) ? [{ rotulo: NOME[conta] + ' de teste (não zerou)', onClick: () => setRazao({ chave, arquivo: 'TESTE razão de ' + NOME[conta] + '.xls', razao: t.razaoDaFolhaDeTeste(meses, conta, 'sobra') }) }] : []),
    ],
    resumo: temSaldos ? [
      r ? doPeriodo.reduce((n, m) => n + m.lancamentos.length, 0) + ' lançamentos' : 'Saldos do balancete',
      ...(devedores.length ? ['Devedor em ' + devedores.map(t.rotuloNumericoCompetencia).join(', ')] : []),
      ...(sobras.length ? ['Não zerou em ' + sobras.map(x => t.rotuloNumericoCompetencia(x.mes)).join(', ')] : []),
      ...(!devedores.length && !sobras.length ? ['Ok'] : []),
    ] : [],
    ok: temSaldos && (soImportar || (!devedores.length && !sobras.length)),
    /** o razão é obrigatório (Salários) */
    obrigatorio: t.CONTAS_QUE_ZERAM.includes(conta),
    devedores: devedores.map(t.rotuloNumericoCompetencia),
    /** os meses em que a folha de antes não foi paga toda: o mês e quanto sobrou */
    sobras: sobras.map(x => ({ mes: t.rotuloNumericoCompetencia(x.mes), valor: formatos.reais(x.sobra) })),
    /** a grade: o saldo do fim de cada mês, sem D/C — o certo (credor ou zero) em branco, o devedor em azul */
    meses: doPeriodo.map(m => ({
      mes: m.mes, rotulo: t.rotuloNumericoCompetencia(m.mes), qtd: m.lancamentos.length,
      saldo: formatos.brl(Math.abs(m.saldoFinal)), errado: t.saldoErrado(m.saldoFinal, 'clientes'),
      sobra: sobras.some(x => x.mes === m.mes),
    })),
  };
}

export type RazaoDaFolha = ReturnType<typeof useRazaoDaFolha>;
