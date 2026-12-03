// ViewModel da janela "13º do DP" da Rota (11/11/2026: "quero que as empresas do dp que estão como office boy e estão com o
// 13 salario pronto suba para a rota", "no modulo do entregas como um botão"). As empresas do DP com folha que recebem pelo
// office boy (a entrega do DP, que se muda nas Configurações do DP), a parcela de cada uma na tabela do 13º (DP ›
// Obrigações › 13º salário; desde 26/11/2026, pronta = os Recibos e a Folha marcados, o papel que o office boy leva) e o que já está na rota ou já foi entregue; "Pôr na
// rota" grava uma parada por empresa que falta (entregas.entregaDoDecimo). A regra fica no core (decimoParaARota).
import { entregas, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useState } from 'react';
import { useEntregasDeDocumentos, useExecucoes } from '../../dados/repo';
import { useClientesDoDp } from '../dp/useClientesDoDp';

const ROTULO: Record<entregas.SituacaoDoDecimo, { rotulo: string; tom: 'ok' | 'warn' | 'bad' | 'neutral' }> = {
  vai: { rotulo: 'Vai para a rota', tom: 'warn' },
  'na-rota': { rotulo: 'Já está na rota', tom: 'neutral' },
  entregue: { rotulo: 'Já entregue', tom: 'ok' },
  'sem-cadastro': { rotulo: 'Sem cadastro no Entregas', tom: 'bad' },
  'falta-marcar': { rotulo: 'Falta marcar no 13º', tom: 'neutral' },
};

/** O que a janela põe na rota: a folha do mês ou uma parcela do 13º. */
export type DocumentoDaJanela = 'folha' | t.ParcelaDoDecimo;

export function useJanelaDoDecimoDoDp(fechar: () => void) {
  const repo = useEntregasDeDocumentos();
  const retorno = useRetorno();
  const doMesAgora = t.parcelaDoMes();
  const ano = doMesAgora?.ano ?? new Date().getFullYear();
  // a folha do mês (26/11/2026: "quero poder puxar folha de pagamento também"): a que está para sair (até o dia 10, a do mês
  // que passou; depois, a do mês corrente; 30/11/2026: "não entreguei essas folhas, nem foram geradas"), e dá para trocar o mês
  const [competenciaDaFolha, setCompetenciaDaFolha] = useState(() => entregas.competenciaDaFolhaAEntregar(new Date()));
  // abre no 13º da época (novembro a janeiro); fora dela, só a folha
  const [escolhido, setEscolhido] = useState<DocumentoDaJanela>(doMesAgora?.parcela ?? 'folha');
  const documento = useMemo(() => (escolhido === 'folha' ? entregas.documentoDaFolha(competenciaDaFolha) : entregas.documentoDoDecimo(escolhido, ano)), [escolhido, competenciaDaFolha, ano]);
  const competencia = documento.competencia;
  // o DP: a entrega e o movimento como valem na competência (no 13º, a de dezembro: quem tem empregado tem 13º) e as marcas
  const doDp = useClientesDoDp(escolhido === 'folha' ? competenciaDaFolha : ano + '-12');
  const { execucoes, carregada } = useExecucoes(escolhido === 'folha' ? competenciaDaFolha : t.competenciaDoDecimo(ano), 'dp');
  // o Entregas: todos os clientes (o office boy pode ainda não ser cliente marcado do Entregas) e as entregas do mês
  const clientes = repo.clientes();
  const doMes = repo.doMes(competencia);
  useEffect(() => { void repo.garantirTodosOsClientes(); }, [repo]);
  // o documento deste mês lançado na competência seguinte (03/12/2026: "tem algumas que já entreguei e tá marcando vai pra
  // rota"; a Nova entrega vinha com o mês de hoje): as confirmadas do dia 1 ao 20 do mês seguinte, uma leitura por competência
  const [doMesSeguinte, setDoMesSeguinte] = useState<{ competencia: string; lista: entregas.Entrega[] } | null>(null);
  useEffect(() => {
    let vivo = true;
    const { inicio, fim } = entregas.periodoDaCompetenciaSeguinte(competencia);
    repo.doPeriodo(inicio, fim).then(lista => { if (vivo) setDoMesSeguinte({ competencia, lista }); }, () => { if (vivo) setDoMesSeguinte({ competencia, lista: [] }); });
    return () => { vivo = false; };
  }, [repo, competencia]);
  const seguinte = doMesSeguinte?.competencia === competencia ? doMesSeguinte.lista : null;
  const [gravando, setGravando] = useState(false);

  const linhas = useMemo(() => {
    const porNome = new Map(execucoes.map(e => [e.empresa, e]));
    // pronta = só o papel que o office boy leva (26/11/2026: "tem 13 que já tá marcado e não puxa lá"): os Recibos e a Folha
    const pronta = (ex: (typeof execucoes)[number] | null) => (escolhido === 'folha' ? t.folhaProntaParaEntregar(ex) : t.parcelaProntaParaEntregar(ex, escolhido));
    const empresasDoDp = doDp.clientes.filter(c => c.movimento === 'Folha' && c.entrega === 'Office boy')
      .map(c => ({ codigo: c.codigo, nome: c.nomeNaTela, pronta: pronta(porNome.get(c.nomeNaTela) || null) }));
    return entregas.dpParaARota({ documento, empresas: empresasDoDp, clientes: clientes.lista, doMes: doMes.lista, doMesSeguinte: seguinte || [] });
  }, [execucoes, doDp.clientes, escolhido, documento, clientes.lista, doMes.lista, seguinte]);
  const vao = linhas.filter(l => l.situacao === 'vai' && l.cliente);
  const carregando = !carregada || !doDp.carregado || !clientes.carregada || !doMes.carregada || !seguinte;
  const ROTULOS: Record<entregas.SituacaoDoDecimo, { rotulo: string; tom: 'ok' | 'warn' | 'bad' | 'neutral' }> = {
    ...ROTULO, 'falta-marcar': { rotulo: escolhido === 'folha' ? 'Falta marcar Recibos e Folha no DP' : 'Falta marcar Recibos e Folha no 13º', tom: 'neutral' },
  };

  return {
    carregando,
    erro: doMes.erro || clientes.erro,
    titulo: 'Folha e 13º do DP',
    sub: documento.tipo + ' · ' + entregas.rotuloDaCompetencia(competencia) + ' — as empresas do DP com folha que recebem pelo office boy, com os Recibos e a Folha marcados',
    escolhido, setEscolhido,
    /** a folha do mês sempre; as parcelas do 13º só na época (novembro a janeiro) */
    opcoes: [
      { valor: 'folha' as DocumentoDaJanela, rotulo: 'Folha · ' + entregas.rotuloDaCompetencia(competenciaDaFolha) },
      ...(doMesAgora ? t.PARCELAS_DO_13.map(p => ({ valor: p.id as DocumentoDaJanela, rotulo: '13º ' + p.rotulo + ' · ' + p.mes })) : []),
    ],
    // o "Já entregue" com a data, para conferir (30/11/2026)
    linhas: linhas.map(l => ({ chave: String(l.codigo), nome: l.nome, ...ROTULOS[l.situacao], ...(l.situacao === 'entregue' && l.entregueEm ? { rotulo: 'Já entregue em ' + l.entregueEm.slice(8, 10) + '/' + l.entregueEm.slice(5, 7) + (l.lancadaEm ? ' (lançada em ' + entregas.rotuloDaCompetencia(l.lancadaEm) + ')' : '') } : {}) })),
    competenciaDaFolha, setCompetenciaDaFolha,
    contagem: (s: entregas.SituacaoDoDecimo) => linhas.filter(l => l.situacao === s).length,
    quantasVao: vao.length,
    gravando,
    fechar,
    async porNaRota() {
      if (gravando || !vao.length) return;
      setGravando(true);
      // todas num lote só (30/11/2026: 19 paradas recusadas pelo disjuntor, "60 gravações em 1 min", quando eram uma a uma)
      try {
        const { resultado } = await repo.registrarVarias(vao.map(l => entregas.entregaDoDp(l.cliente as entregas.ClienteDaRota, documento)));
        const foram = vao.length;
        retorno.aviso({ tom: 'ok', titulo: foram + (foram === 1 ? ' empresa foi' : ' empresas foram') + ' para a rota com ' + (escolhido === 'folha' ? 'a folha.' : 'o 13º.') + (resultado === 'aparelho' ? ' Ficaram no aparelho e sobem quando voltar o sinal.' : '') });
        fechar();
      } catch (e) {
        retorno.aviso({ tom: 'erro', titulo: 'Não consegui pôr na rota: ' + (e instanceof Error ? e.message : String(e)) });
      } finally { setGravando(false); }
    },
  };
}
