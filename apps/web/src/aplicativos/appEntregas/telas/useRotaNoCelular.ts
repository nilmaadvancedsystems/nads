// ViewModel da Rota no app (01/12/2026, 2ª versão: "queria que fosse mais completo, não menos"). Por baixo é a Rota inteira do
// nads (useRotaDeEntregas: a ordem, as paradas juntas e aglutinadas, a previsão, o filtro por região e por pessoa, Ler guia,
// os vencimentos, os atestados, as obrigações do mês, a Folha e 13º do DP e, para o admin, Ordem fixa, Protocolos e
// Qualidade). O que o app põe a mais: o progresso do dia (o anel), a próxima parada em destaque, o mapa e a ligação de cada
// parada, "Organizar" (mudar a ordem com ↑ e ↓, no lugar do arrastar do mouse) e as entregas feitas hoje.
import { entregas } from '@nads/core';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useEntregasDeDocumentos } from '../../tarefas/dados/repo';
import { useJanelasDasEntregas } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { useRotaDeEntregas } from '../../tarefas/telas/entregas/useRotaDeEntregas';
import { useEstadoDosAvisos } from '../casca/useAvisosDoApp';
import { abrirFora, vibrar } from '../dados/aparelho';

export type VistaDaRota = 'fazer' | 'feitas';

export function useRotaNoCelular() {
  const rota = useRotaDeEntregas();
  const repo = useEntregasDeDocumentos();
  const janelas = useJanelasDasEntregas();
  const navegar = useNavigate();
  const avisos = useEstadoDosAvisos();
  const [vista, setVista] = useState<VistaDaRota>('fazer');
  const [organizar, setOrganizar] = useState(false);
  const clientes = repo.clientes().lista;
  const naRota = repo.naRota().lista;
  const hoje = repo.hoje().lista;
  const porId = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes]);
  const feitas = useMemo(() => entregas.confirmadasHoje([hoje]).sort((a, b) => entregas.quandoFoi(b).localeCompare(entregas.quandoFoi(a))), [hoje]);
  const resumo = entregas.resumoDaRotaDoDia(naRota, feitas);
  const total = resumo.faltam + resumo.entregues + resumo.naoRealizadas;

  const paradas = rota.linhas.map((l, i) => {
    const c = l.e.clienteId ? porId.get(l.e.clienteId) : undefined;
    const mapa = entregas.linkDoMapa(c);
    const ligar = entregas.linkDaLigacao(c?.telefone);
    return {
      ...l,
      endereco: c ? entregas.enderecoCompleto(c) : '',
      quando: c && !l.aviso ? entregas.recebeQuando(c) : '',
      referencia: c?.pontoReferencia || '',
      irAteLa: mapa ? () => { vibrar('leve'); abrirFora(mapa); } : null,
      ligar: ligar ? () => { vibrar('leve'); abrirFora(ligar); } : null,
      abrirCliente: l.e.clienteId ? () => janelas.abrir({ tipo: 'cliente', clienteId: l.e.clienteId as string, consulta: false }) : null,
      subir: i > 0 ? () => { vibrar('leve'); rota.moverComTeclado(l.e.id, -1); } : null,
      descer: i < rota.linhas.length - 1 ? () => { vibrar('leve'); rota.moverComTeclado(l.e.id, 1); } : null,
    };
  });
  // a próxima parada fica em destaque (sem busca, sem filtro e fora do Organizar: aí a lista é a ordem pura)
  const filtrando = !!rota.busca.trim() || rota.zonas.length > 0 || !!rota.pessoa;
  const destaque = !organizar && !filtrando ? paradas[0] || null : null;

  return {
    exemplos: rota.exemplos,
    carregando: rota.carregando,
    erro: rota.erro,
    avisosDesligados: avisos.permissao === 'nao',
    // ---- as categorias (o admin tem Ordem fixa, Protocolos e Qualidade) ----
    categorias: rota.categorias,
    categoria: rota.categoria,
    setCategoria: (c: typeof rota.categoria) => { vibrar('leve'); rota.setCategoria(c); },
    rota,
    // ---- o dia ----
    progresso: { feitas: resumo.entregues + resumo.naoRealizadas, total, fracao: total ? (resumo.entregues + resumo.naoRealizadas) / total : 0 },
    resumo: resumo.texto,
    previsao: rota.previsao,
    vista, setVista: (v: VistaDaRota) => { vibrar('leve'); setVista(v); },
    // ---- ações do dia ----
    lerGuia: rota.lerGuia,
    adicionar: () => navegar('/app/nova'),
    organizar, alternarOrganizar: () => { vibrar('leve'); setOrganizar(o => !o); },
    organizarPelaFixa: rota.organizarPelaFixa,
    organizandoPelaFixa: rota.organizando,
    abrirDecimo: rota.decimoDoDp.abrir,
    decimoAberto: rota.decimoDoDp.aberto,
    fecharDecimo: rota.decimoDoDp.fechar,
    // ---- filtros ----
    busca: rota.busca, setBusca: rota.setBusca,
    zonas: rota.zonasDaRota.map(z => ({ ...z, ativa: rota.zonas.includes(z.valor), alternar: () => { vibrar('leve'); rota.alternarZona(z.valor); } })),
    pessoas: rota.pessoas, pessoa: rota.pessoa, setPessoa: rota.setPessoa,
    aglutinar: rota.aglutinar, alternarAglutinar: rota.alternarAglutinar,
    filtrando,
    // ---- as paradas ----
    destaque,
    paradas: destaque ? paradas.slice(1) : paradas,
    quantas: paradas.length,
    abrirJuntas: rota.abrirJuntas,
    vencimentos: rota.vencimentos, maisVencimentos: rota.maisVencimentos, alternarVencimentos: rota.alternarVencimentos,
    abrirParada: rota.abrirParada,
    atestados: rota.atestados, concluirAtestado: rota.concluirAtestado,
    obrigacoes: rota.obrigacoes,
    // ---- feitas hoje ----
    feitas: feitas.map(e => ({
      e,
      hora: entregas.horaDaEntrega(e),
      naoEntregue: e.status === 'falha',
      sub: (e.status === 'falha' ? 'não entregue' + (e.motivoFalha ? ': ' + e.motivoFalha : '') : entregas.textoDosItens(e.itens)) + (e.recebedor ? ' · ' + e.recebedor : ''),
      abrir: () => janelas.abrir({ tipo: 'entrega', entrega: e, nome: e.clienteNome, clienteId: e.clienteId || null, voltar: null }),
    })),
  };
}
