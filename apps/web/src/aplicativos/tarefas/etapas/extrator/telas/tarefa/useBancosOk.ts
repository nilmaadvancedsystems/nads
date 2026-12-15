// ViewModel do "Ok" da linha do banco (Vitor, 01/10/2026): quando o extrato e o razão do banco batem no
// período (core: extrator.bancoOkNoPeriodo), a linha troca os botões pelo selo Ok e a setinha não abre mais.
// Quando um banco fica Ok depois de importar (não ao abrir a tela já Ok), aparece o mesmo "Tudo certo!" do
// Verificar por conta, que fecha sozinho. Enquanto não bate, "O que corrigir no razão" (core: extrator.correcoesDoRazao).
// Batendo, mas com dia que fecha negativo e sem o cheque especial no razão: "Conferido" no lugar do Ok; o clique abre a
// janela que explica (o saldo negativo de cada dia e o que fazer: o Cheque especial, lançar e importar o razão de novo).
import { creditor, extrator as x } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ouvirRazoesDaConta, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../../../dados/notasDoFiscal.firestore';
import type { usePonteDaTarefa } from '../../../../telas/executor/etapas/ponte';
import { nomeDoLote } from '../../../../../../comum/importarNoAlterdata';
import { useSessao } from '../../casca/sessao';
import type { useImportacao } from '../importacao/useImportacao';

type Vm = ReturnType<typeof useImportacao>;
type Ponte = ReturnType<typeof usePonteDaTarefa>;

const escapar = (t: string) => t.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));

/** ocupado: alguma importação ou busca no Drive rodando (o "Tudo certo!" só vem depois de uma) */
export function useBancosOk(vm: Vm, ponte: Ponte, ocupado: boolean): {
  razaoVazioDe: (banco: string) => string[];
  ok: Record<string, boolean>; correcoes: Record<string, x.CorrecaoDoRazao[]>; situacoes: Record<string, x.SituacaoDoBanco>;
  explicarCheque: (banco: { nome: string; conta?: string }, sit: x.SituacaoDoBanco) => void;
  exportarFaltas: (banco: { id: string; nome: string }) => void;
  /** as linhas do .xls das faltas (as mesmas do Baixar e do Importar no Alterdata); null = nada a gerar (e avisa por quê) */
  planilhaDasFaltas: (banco: { id: string; nome: string }, mes?: string) => x.SugestaoDeLancamento[] | null;
  /** o nome do lote das faltas de um banco no Contábil (pelos meses das pendências) */
  loteDasFaltas: (banco: { id: string; nome: string }, mes?: string) => string;
} {
  const s = useSessao();
  const { modal, aviso } = useRetorno();
  const emLote = vm.periodo.length > 1;
  const meses = emLote ? vm.periodo : [vm.competencia];
  const semMovimentoDe = (banco: string) => emLote
    ? meses.filter(m => (ponte.semMovimentoPorMes[m] || []).includes(banco))
    : ponte.semMovimento.includes(banco) ? meses : [];
  // os meses em que o robô puxou o razão da conta do banco e o Alterdata não tinha movimento ("Movimento 10/2026 não importado")
  const [pedidosDoRazao, setPedidosDoRazao] = useState<PedidoDoRazaoDaConta[]>([]);
  useEffect(() => {
    if (!roboDePcDoUsuario() || !s.codigo) return;
    return ouvirRazoesDaConta(s.codigo, setPedidosDoRazao, () => { /* sem o aviso do robô, vale só o que está no razão */ });
  }, [s.codigo]);
  const razaoVazioDe = (banco: string): string[] => {
    const conta = vm.contaContabilDe(banco);
    if (!conta) return [];
    // "Movimento 10/2026 não importado" ou, de vários meses, "Movimento 10/2026 a 11/2026 não importado"
    const doPedido = (erro: string): string[] => {
      const m = /Movimento (\d{2})\/(\d{4})(?: a (\d{2})\/(\d{4}))? não importado/.exec(erro);
      if (!m) return [];
      const de = m[2] + '-' + m[1], ate = m[3] ? m[4] + '-' + m[3] : de;
      return meses.filter(x => x >= de && x <= ate);
    };
    return [...new Set(pedidosDoRazao.filter(p => p.conta === conta && p.status === 'erro').flatMap(p => doPedido(p.erro || '')))];
  };
  const chaveRazaoVazio = vm.bancos.map(b => razaoVazioDe(b.id).join('.')).join(',');
  const chaveSemMov = vm.bancos.map(b => b.id + ':' + semMovimentoDe(b.id).join('.')).join(',');
  // a conferência de todos os meses de cada banco: só quando os arquivos, os meses ou os "sem movimento" mudam
  const { ok, correcoes, situacoes } = useMemo(() => {
    const ok: Record<string, boolean> = {};
    const correcoes: Record<string, x.CorrecaoDoRazao[]> = {};
    const situacoes: Record<string, x.SituacaoDoBanco> = {};
    for (const b of vm.bancos) {
      situacoes[b.id] = x.situacaoDoBancoNoPeriodo(s.empresa, b.id, vm.primeiro, meses, semMovimentoDe(b.id), razaoVazioDe(b.id));
      ok[b.id] = situacoes[b.id].tipo === 'ok';
      correcoes[b.id] = situacoes[b.id].tipo === 'pendente' ? x.correcoesDoRazao(s.empresa, b.id, vm.primeiro, meses, semMovimentoDe(b.id), razaoVazioDe(b.id)) : [];
    }
    return { ok, correcoes, situacoes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.empresa, vm.primeiro, meses.join(','), chaveSemMov, chaveRazaoVazio]);

  const antes = useRef<Record<string, boolean> | null>(null);
  const mexeu = useRef(false);
  if (ocupado) mexeu.current = true;
  const chave = vm.bancos.map(b => b.id + ':' + (ok[b.id] ? 1 : 0)).join(',');
  useEffect(() => {
    // compara com o que era antes da importação (no meio dela, ainda não)
    if (ocupado) return;
    const anterior = antes.current;
    antes.current = ok;
    if (!anterior || !mexeu.current) return;
    const novos = vm.bancos.filter(b => ok[b.id] && anterior[b.id] === false);
    if (!novos.length) return;
    mexeu.current = false;
    // um aviso, não janela (Vitor, 02/10/2026: não pede ação)
    aviso({ tom: 'ok', titulo: 'Tudo certo!', texto: novos.map(b => b.nome + (b.conta ? ' ' + b.conta : '')).join(' · ') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, ocupado]);

  /** O clique no "Conferido": o saldo negativo de cada dia e o que fazer. */
  function explicarCheque(banco: { nome: string; conta?: string }, sit: x.SituacaoDoBanco) {
    if (sit.tipo !== 'falta-cheque') return;
    void modal({
      icone: 'alert', titulo: 'Saldo negativo no banco',
      // só o banco (Vitor, 02/10/2026)
      html: '<b>' + escapar(banco.nome) + '</b>' + (banco.conta ? ' ' + escapar(banco.conta) : ''),
      // o Cheque especial é a etapa seguinte da Tarefa (06/11/2026: as ferramentas à parte saíram)
      texto: 'O cheque especial deste banco se faz na etapa seguinte, Cheque especial.',
      botoes: [{ rotulo: 'Entendi', valor: true, variante: 'btn-primary' }],
    });
  }

  /**
   * Os lançamentos do que entrou ou saiu no banco e não está no razão, num .xls para o Alterdata (Vitor, 13/10/2026): a
   * contrapartida pelo padrão do razão já importado; para a pessoa analisar e importar.
   */
  function planilhaDasFaltas(banco: { id: string; nome: string }, mes?: string): x.SugestaoDeLancamento[] | null {
    const conta = vm.contaContabilDe(banco.id);
    if (!conta) { vm.avisarErro(banco.nome + ': falta o código contábil da conta', 'Informe em Cadastro › Contas bancárias (o código da conta do banco no plano, ex.: 10506).'); return null; }
    const sugestoes = x.lancamentosDoQueFaltaNoRazao(s.empresa, banco.id, vm.primeiro, (correcoes[banco.id] || []).filter(daVez(banco.id, mes)), conta);
    if (!sugestoes.length) { vm.avisarErro(banco.nome + ': nada para gerar', 'Não há lançamento do banco faltando no razão, ou o razão importado não tem a contrapartida (importe o razão da conciliação do Alterdata).'); return null; }
    return sugestoes;
  }

  /** quais pendências entram: o mês pedido; "-" = as dos meses que não têm lote próprio; sem mês = todas */
  const daVez = (banco: string, mes?: string) => (c: x.CorrecaoDoRazao) => !mes || (mes === '-' ? !razaoVazioDe(banco).includes(c.data.slice(0, 7)) : c.data.startsWith(mes));

  const loteDasFaltas = (banco: { id: string; nome: string }, mes?: string) => nomeDoLote('Banco ' + banco.nome,
    (correcoes[banco.id] || []).filter(c => c.tipo === 'falta' && daVez(banco.id, mes)(c)).map(c => c.data.slice(8, 10) + '/' + c.data.slice(5, 7) + '/' + c.data.slice(0, 4)));

  function exportarFaltas(banco: { id: string; nome: string }) {
    const sugestoes = planilhaDasFaltas(banco);
    if (!sugestoes) return;
    const nome = 'lancamentos_' + (s.codigo ?? s.nome) + '_' + banco.nome.replace(/[^\w]+/g, '') + '.xls';
    baixarBytes(creditor.planilhaDeImportacao(sugestoes.map(g => g.linha)), nome, creditor.TIPO_XLS);
    const conferir = sugestoes.filter(g => g.origem === 'mais-usada').length;
    aviso({ tom: 'ok', titulo: sugestoes.length + (sugestoes.length === 1 ? ' lançamento gerado' : ' lançamentos gerados'), texto: nome + (conferir ? ' · ' + conferir + ' sem histórico parecido no razão (foi a conta mais usada): confira' : '') });
  }

  return { ok, correcoes, situacoes, razaoVazioDe, explicarCheque, exportarFaltas, planilhaDasFaltas, loteDasFaltas };
}
