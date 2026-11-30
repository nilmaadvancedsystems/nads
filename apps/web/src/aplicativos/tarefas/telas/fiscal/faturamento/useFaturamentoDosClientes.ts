// ViewModel do Faturamento dos clientes (Fiscal › Faturamento; Heverton, 20/10/2026: "relação de faturamento dos
// clientes"; o usuário decidiu em 21/10/2026: é a receita de cada cliente). O período (o mês, o ano até o mês, ou os
// últimos 12 meses), uma linha por cliente com o faturamento de cada mês, o total e a variação contra o mês anterior, e
// de onde veio cada número (hoje, as NF-e e NFC-e emitidas no SIEG; core tarefas.sieg.faturamento). Sem dado, vazio.
// Exporta para o Excel e imprime. Fica no Fiscal porque o dado é do Fiscal (o SIEG, a mesma fonte do Painel) e a tela
// das Solicitações, onde o pedido nasceu, é da Entregas.
import { empresas as emp, formatos, tarefas as t } from '@nads/core';
import { useEmpresasPermitidas } from '../../empresas/andamento';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useRepo, useSieg } from '../../../dados/repo';
import { imprimirHtml } from '../../dp/imprimirHtml';

const f = t.sieg;

export function useFaturamentoDosClientes() {
  const repo = useRepo();
  const sieg = useSieg();
  const { toast } = useRetorno();
  const [periodo, setPeriodo] = useState<t.sieg.PeriodoDoFaturamento>('12m');
  const [competencia, setCompetencia] = useState(() => competenciasDaTela(1)[0]);
  const [busca, setBusca] = useState('');
  const [regime, setRegime] = useState('');
  const [soComDado, setSoComDado] = useState(true);
  // o cliente aberto no faturamento detalhado (22/10/2026: "quando eu clique no cliente abra um faturamento detalhado")
  const [aberto, setAberto] = useState<number | null>(null);
  // o mês em foco no gráfico (30/11/2026, o visual da Área do Cliente): passar o mouse ou clicar mostra o valor dele
  const [foco, setFoco] = useState<string | null>(null);
  const competencias = f.competenciasDoPeriodo(periodo, competencia);
  // cada mês numa consulta só (todos os clientes; a mesma do Painel do Fiscal)
  const meses = competencias.map(c => sieg.doMes(c));
  const permitidas = useEmpresasPermitidas();
  const empresas = permitidas.filtrar(repo.listarEmpresas()).filter(e => e.codigo != null).map(e => ({ codigo: e.codigo as number, nome: e.nome, regime: e.regime || '' }));
  // a receita do PGDAS-D que o robô do e-CAC trouxe (25/11/2026): vale mais que o SIEG no mês que tem; no Simples, é a
  // única (o mês sem ela fica vazio)
  const pgdas = sieg.pgdas();
  const todas = f.linhasDoFaturamento(empresas, competencias, c => sieg.doMes(c).saidas, false, codigo => pgdas.empresas.get(codigo));
  const consultas = [...pgdas.empresas.values()].map(e => e.consultadoEm).filter(Boolean).sort();
  const q = busca.trim();
  const achadas = q ? new Set(emp.buscarEmpresas(todas, q).map(e => e.codigo)) : null;
  const linhas = todas.filter(l => (!achadas || achadas.has(l.codigo)) && (!regime || l.regime === regime) && (!soComDado || l.total != null));
  const totalDoMes = (c: string) => { const v = linhas.reduce((s, l) => s + (l.meses[c]?.valor || 0), 0); return linhas.some(l => l.meses[c]) ? Math.round(v * 100) / 100 : null; };
  // os números do topo (23/10/2026, como nos painéis de receita: o número com a comparação): o último mês com dado
  // contra o anterior, quantos clientes faturaram e o maior
  const mesesComDado = competencias.filter(c => totalDoMes(c) != null);
  const ultimo = mesesComDado[mesesComDado.length - 1];
  const penultimo = mesesComDado[mesesComDado.length - 2];
  const vUltimo = ultimo ? totalDoMes(ultimo) || 0 : 0, vPenultimo = penultimo ? totalDoMes(penultimo) || 0 : 0;
  const maior = linhas.reduce<(typeof linhas)[number] | null>((m, l) => (!m || (l.total || 0) > (m.total || 0) ? l : m), null);
  // o gráfico mês a mês e os maiores clientes (30/11/2026: "copia o faturamento da área do cliente"; o visual da tela toda)
  const totais = competencias.map(c => ({ c, v: totalDoMes(c) }));
  const topo = formatos.topoDoEixo(Math.max(0, ...totais.map(x => x.v || 0)));
  const emFoco = foco && competencias.includes(foco) ? foco : ultimo || null;
  const grafico = {
    colunas: totais.map(({ c, v }) => ({
      chave: c, rotulo: f.mesCurto(c), vazia: v == null, foco: c === emFoco,
      altura: v == null ? 0 : Math.max(1, Math.round((v / topo) * 1000) / 10),
      valor: v == null ? '' : 'R$ ' + formatos.valorCurto(v),
      aria: t.rotuloCompetencia(c) + ': ' + (v == null ? 'sem dado' : formatos.reais(v)),
    })),
    eixo: [0, topo / 2, topo].map(v => ({ valor: v ? formatos.valorCurto(v) : '0', posicao: Math.round((v / topo) * 1000) / 10 })),
    foco: emFoco ? { rotulo: t.rotuloCompetencia(emFoco), valor: formatos.reais(totalDoMes(emFoco) || 0), clientes: linhas.filter(l => l.meses[emFoco]).length } : null,
  };
  const ordenadas = [...linhas].filter(l => (l.total || 0) > 0).sort((a, b) => (b.total || 0) - (a.total || 0));
  const doMaior = ordenadas[0]?.total || 1;
  const outros = ordenadas.slice(5);
  const ranking = {
    itens: ordenadas.slice(0, 5).map(l => ({ chave: String(l.codigo), codigo: l.codigo, nome: l.nome, detalhe: [l.codigo, l.regime].filter(Boolean).join(' · '), valor: formatos.reais(l.total || 0), largura: Math.max(2, Math.round(((l.total || 0) / doMaior) * 100)) })),
    fim: outros.length ? { texto: 'Outros ' + outros.length + (outros.length === 1 ? ' cliente' : ' clientes'), valor: formatos.reais(outros.reduce((x, l) => x + (l.total || 0), 0)) } : null,
  };
  const rotuloDoPeriodo = periodo === 'mes' ? t.rotuloCompetencia(competencia) : periodo === 'ano' ? 'Janeiro a ' + t.rotuloCompetencia(competencia) : '12 meses até ' + t.rotuloCompetencia(competencia);
  return {
    exemplos: sieg.exemplos,
    carregando: meses.some(m => !m.carregado) || !pgdas.carregado,
    periodo, setPeriodo, periodos: f.PERIODOS_DO_FATURAMENTO,
    competencia, setCompetencia,
    busca, setBusca,
    regime, setRegime, regimes: [...new Set(empresas.map(e => e.regime).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    soComDado, alternarSoComDado: () => setSoComDado(s => !s),
    competencias: competencias.map(c => ({ chave: c, rotulo: f.mesCurto(c), total: totalDoMes(c) })),
    linhas,
    /** o faturamento detalhado: o cliente aberto, as competências do período, abrir e fechar */
    aberto: aberto == null ? null : linhas.find(l => l.codigo === aberto) || todas.find(l => l.codigo === aberto) || null,
    competenciasDoPeriodo: competencias,
    abrir: (codigo: number) => setAberto(codigo),
    fechar: () => setAberto(null),
    semDado: todas.filter(l => l.total == null).length,
    totalGeral: linhas.reduce((s, l) => s + (l.total || 0), 0),
    numeros: {
      ultimo: ultimo ? { rotulo: t.rotuloCompetencia(ultimo), valor: vUltimo, anterior: penultimo ? f.mesCurto(penultimo) : '', variacao: vPenultimo ? Math.round(((vUltimo - vPenultimo) / vPenultimo) * 1000) / 10 : null } : null,
      clientes: linhas.filter(l => l.total != null).length,
      maior: maior && maior.total ? { nome: maior.nome, valor: maior.total } : null,
    },
    fonte: f.FONTE_SIEG,
    /** de onde veio o número da célula (25/11/2026): a Receita (PGDAS-D) ou o SIEG */
    fonteDaCelula: (fonte: string) => (fonte === t.pgdas.FONTE_RECEITA_CURTA ? t.pgdas.FONTE_RECEITA + ' · a receita declarada' : f.FONTE_SIEG),
    /** a última consulta do robô do e-CAC ('' = nenhuma empresa com o PGDAS-D ainda) */
    receitaConsultada: consultas.length ? t.pgdas.consultadoEmTexto(consultas[consultas.length - 1]) : '',
    rotuloDoPeriodo,
    grafico, focar: (c: string | null) => setFoco(c),
    ranking,
    exportar() {
      const p = f.planilhaDoFaturamento(linhas, competencias);
      return { bytes: t.planilhaXlsx('Faturamento', p.cabecalho, p.linhas), nome: 'Faturamento dos clientes ' + competencias[0] + (competencias.length > 1 ? ' a ' + competencias[competencias.length - 1] : '') + '.xlsx' };
    },
    imprimir() {
      imprimirHtml(f.htmlDoFaturamento({ titulo: 'Faturamento dos clientes · ' + rotuloDoPeriodo, linhas, competencias }));
      toast('Relação pronta: escolha a impressora');
    },
  };
}
