// A competência trocada no histórico do INSS a recolher (09/12/2026, Vitor, na 287: "corrigindo da check no nads"): os lançamentos
// que a grade põe num mês e a guia do mês seguinte pagou (as férias de 02/10 com "<09/2026>") e o botão que pede ao robô do PC
// para trocar só a competência do histórico, um lançamento por pedido e um pedido de cada vez. Depois, puxar o razão de novo.
import { formatos, tarefas as t } from '@nads/core';
import { useEffect, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { ouvirRazoesDaConta, pedirHistoricoNovo, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
const dataBR = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const valorDoRobo = (n: number) => n.toFixed(2).replace('.', ',');
// o que o robô aceita (robo/alterdata-fila.js): fora disso ele não mexe, então o botão nem aparece
const HISTORICO_OK = /^[A-Za-zÀ-ú0-9 .,<>/()º°-]{3,200}$/;
const PESQUISA_OK = /^[A-Za-zÀ-ú0-9 .,'-]{1,60}$/;
const CONTA_OK = /^[0-9]{1,10}$/;

export function useHistoricoPeloRobo(o: { chave: string; codigo: number | null; empresa: string; conta: string; trocadas: readonly t.CompetenciaTrocada[] }) {
  const doPc = roboDePcDoUsuario();
  const conta = o.conta.trim();
  const disponivel = !!doPc && !!o.codigo && CONTA_OK.test(conta);
  // o pedido de cada lançamento (guardado: voltou à tela, vê como ficou)
  const [pedidos, setPedidos] = useGuardado<Record<string, string>>('inss-historicos|' + o.chave, {});
  const [doBanco, setDoBanco] = useState<PedidoDoRazaoDaConta[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  useEffect(() => {
    if (!disponivel || !o.codigo) return;
    return ouvirRazoesDaConta(o.codigo, setDoBanco, e => setFalha(e.message));
  }, [disponivel, o.codigo]);
  const pedidoDe = (k: string) => (pedidos[k] ? doBanco.find(p => p.id === pedidos[k]) || null : null);
  const itens = o.trocadas.map(x => {
    const l = x.lancamento;
    const k = l.data + '|' + l.valor + '|' + l.historico;
    const p = pedidoDe(k);
    const pesquisa = x.nome.slice(0, 60);
    const aceito = HISTORICO_OK.test(x.historicoNovo) && CONTA_OK.test(l.contrapartida) && (!pesquisa || PESQUISA_OK.test(pesquisa));
    return {
      chave: k, data: dataBR(l.data), valor: formatos.reais(l.valor), devedora: l.contrapartida, nomeDaDevedora: l.nomeContrapartida,
      de: t.rotuloNumericoCompetencia(x.de), para: t.rotuloNumericoCompetencia(x.para), historico: l.historico, historicoNovo: x.historicoNovo, aceito,
      situacao: !p ? 'falta' as const : ANDANDO.includes(p.status) ? 'andando' as const : p.status === 'pronto' ? 'feito' as const : p.status === 'erro' ? 'erro' as const : 'falta' as const,
      erro: p?.status === 'erro' ? p.erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '') : '',
      pedir: async () => {
        if (!disponivel || !o.codigo || !aceito) return;
        setFalha(''); setPedindo(true);
        try {
          const id = await pedirHistoricoNovo({
            codigo: o.codigo, empresa: o.empresa, conta, mes: l.data.slice(0, 7), data: dataBR(l.data), valor: valorDoRobo(l.valor), debito: l.contrapartida,
            historico: x.historicoNovo, pesquisa,
            // a trava: o nome da devedora no Alterdata tem de ter este pedaço (a mesma conta de antes)
            nomeDaDevedora: /[A-Za-zÀ-ú]{4,}/.exec(l.nomeContrapartida)?.[0] || '',
          });
          setPedidos(a => ({ ...a, [k]: id }));
        } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setPedindo(false); }
      },
    };
  });
  return {
    disponivel, rotulo: doPc?.rotulo || '', itens, erro: falha,
    /** um pedido de cada vez: com um andando, os outros esperam */
    ocupado: pedindo || itens.some(i => i.situacao === 'andando'),
    /** todos corrigidos no Alterdata: falta puxar o razão de novo */
    todosFeitos: itens.length > 0 && itens.every(i => i.situacao === 'feito'),
  };
}

export type HistoricoPeloRobo = ReturnType<typeof useHistoricoPeloRobo>;
