// ViewModel do Salários no Caixa (Vitor, 17/12/2026: "vc mesmo cria o lançamento replicando os salários pagos com o caixa"; a
// novidade 'holerite-com-baixa'): os salários que já foram pagos e ainda não estão no Caixa (as contas de salário pagas sem a saída
// e os comprovantes que o Financeiro subiu no Ihul!, desde que o Ihul! começou), para conferir e lançar de uma vez. Cada saída tem
// o id fixo do salário (não entra duas vezes); a conta de salário ganha o lancamentoId, como no Pagar pelo Caixa. A que parece já
// estar no Caixa (o mesmo valor no mesmo mês) vem desmarcada.
import { carteira, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import { useOperador } from '../../casca/operador';
import { useCaixa, useCarteira, useContasPagar } from '../../dados/repo';
import { INICIO_DA_CARTEIRA } from '../carteira/comum';

const mensagem = (e: unknown, o: string) => (e instanceof Error && e.message ? e.message : o);

export function useSalariosNoCaixa(fechar: () => void) {
  const repo = useContasPagar();
  const caixa = useCaixa();
  const cart = useCarteira();
  const { toast, modal } = useRetorno();
  const quem = useOperador().operador?.nome || '';
  const contas = repo.contas(), lancamentos = caixa.lancamentos(), plano = caixa.plano();
  // os meses do Ihul! (de novembro de 2026 até hoje)
  const meses = carteira.ultimosMeses(new Date(), 24).filter(m => m >= INICIO_DA_CARTEIRA);
  const docsDosMeses = meses.map(m => cart.documentosDoMes(m));
  const carregada = contas.carregada && lancamentos.carregada && plano.carregada && docsDosMeses.every(d => d.carregada);
  const erro = contas.erro || lancamentos.erro || plano.erro || docsDosMeses.find(d => d.erro)?.erro || '';
  const docs = docsDosMeses.flatMap(d => d.lista);
  const versao = docsDosMeses.map(d => d.lista.length).join(',');
  const itens = useMemo(
    () => (carregada ? carteira.salariosParaOCaixa(contas.lista, docs, lancamentos.lista) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [carregada, contas.lista, lancamentos.lista, versao],
  );
  const contaDosSalarios = carteira.contaDosSalarios(plano.lista);
  // marcados: todos, menos os que parecem já estar no Caixa ou repetir outro da lista (até a pessoa mexer)
  const [escolha, setEscolha] = useState<Record<string, boolean>>({});
  const marcado = (id: string) => escolha[id] ?? !itens.some(x => x.id === id && (x.parecido || x.motivo));
  const marcados = itens.filter(x => marcado(x.id));
  const [lancando, setLancando] = useState(false);
  const [feitos, setFeitos] = useState<Record<string, string>>({});
  const nomeDaConta = (id?: string) => { const c = id ? plano.lista.find(p => p.id === id) : undefined; return c ? c.codigo + ' · ' + c.descricao : ''; };
  return {
    carregada, erro, itens, marcados, feitos, lancando,
    total: Math.round(marcados.reduce((t, x) => t + x.valor * 100, 0)) / 100,
    contaDosSalarios: contaDosSalarios ? contaDosSalarios.codigo + ' · ' + contaDosSalarios.descricao : '',
    contaDe: (x: carteira.SalarioParaOCaixa) => nomeDaConta(x.conta || contaDosSalarios?.id),
    marcado,
    alternar: (id: string) => setEscolha(e => ({ ...e, [id]: !marcado(id) })),
    todos: (sim: boolean) => setEscolha(Object.fromEntries(itens.map(x => [x.id, sim]))),
    async lancar() {
      const l = marcados.filter(x => feitos[x.id] !== 'ok');
      if (!l.length || lancando) return;
      const ok = await modal<boolean>({
        icone: 'dinheiro', titulo: 'Lançar no Caixa?', texto: (l.length === 1 ? '1 salário sai' : l.length + ' salários saem') + ' do Caixa, ' + formatos.reais(l.reduce((t, x) => t + x.valor, 0)) + ' no total, cada um na data do pagamento.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Lançar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return;
      setLancando(true);
      let n = 0;
      for (const x of l) {
        try {
          await caixa.salvarLancamento({
            id: x.id, data: x.data, descricao: carteira.descricaoDoSalario(x.nome, x.competencia), valor: x.valor, tipo: 'S',
            conta: x.conta || contaDosSalarios?.id, observacoes: x.origem,
          }, quem);
          const c = x.contaId ? contas.lista.find(k => k.id === x.contaId) : undefined;
          if (c?.pagamento) await repo.definirPagamento(c.id, { ...c.pagamento, lancamentoId: x.id });
          setFeitos(f => ({ ...f, [x.id]: 'ok' }));
          n++;
        } catch (e) { setFeitos(f => ({ ...f, [x.id]: mensagem(e, 'Não consegui lançar.') })); }
      }
      setLancando(false);
      if (n) toast(n === 1 ? '1 salário lançado no Caixa.' : n + ' salários lançados no Caixa.');
      if (n === l.length) fechar();
    },
  };
}
