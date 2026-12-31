// ViewModel do Faturamento dos clientes (Fiscal › Faturamento; Heverton, 20/10/2026: "relação de faturamento dos
// clientes"; o usuário decidiu em 21/10/2026: é a receita de cada cliente). O período: sempre os 12 meses até o mês
// escolhido (30/11/2026: "qual a lógica de ter seleção de mês e seleção de mês, 12 meses e ano"; saiu o Mês/Ano/12 meses),
// o mês escolhido em destaque com as notas dele; uma linha por cliente com o faturamento de cada mês, o total e a variação contra o mês anterior, e
// de onde veio cada número (a Receita, o backup do Alterdata e o SIEG, nesta ordem; core tarefas.sieg.doAlterdata). Sem
// dado, vazio.
// Exporta para o Excel e imprime. Fica no Fiscal porque o dado é do Fiscal (o SIEG, a mesma fonte do Painel) e a tela
// das Solicitações, onde o pedido nasceu, é da Entregas.
import { empresas as emp, tarefas as t } from '@nads/core';
import { useEmpresasPermitidas } from '../../empresas/andamento';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useAlterdata, useRepo, useSieg } from '../../../dados/repo';
import { imprimirHtml } from '../../dp/imprimirHtml';

const f = t.sieg;

export function useFaturamentoDosClientes() {
  const repo = useRepo();
  const sieg = useSieg();
  const alterdata = useAlterdata();
  const { toast } = useRetorno();
  const [competencia, setCompetencia] = useState(() => competenciasDaTela(1)[0]);
  const [busca, setBusca] = useState('');
  const [regime, setRegime] = useState('');
  const [soComDado, setSoComDado] = useState(true);
  // o cliente aberto no faturamento detalhado (22/10/2026: "quando eu clique no cliente abra um faturamento detalhado")
  const [params] = useSearchParams();
  const [aberto, setAberto] = useState<number | null>(() => Number(params.get('empresa')) || null);
  const competencias = f.competenciasDoPeriodo('12m', competencia);
  // cada mês numa consulta só (todos os clientes; a mesma do Painel do Fiscal)
  const meses = competencias.map(c => sieg.doMes(c));
  const permitidas = useEmpresasPermitidas();
  const empresas = permitidas.filtrar(repo.listarEmpresas()).filter(e => e.codigo != null).map(e => ({ codigo: e.codigo as number, nome: e.nome, regime: e.regime || '' }));
  // a receita do PGDAS-D que o robô do e-CAC trouxe (25/11/2026): vale mais que o SIEG no mês que tem; no Simples, é a
  // única (o mês sem ela fica vazio)
  const pgdas = sieg.pgdas();
  const linhasCom = (escriturado?: (codigo: number) => t.sieg.ReceitaDoAlterdata | null) =>
    f.linhasDoFaturamento(empresas, competencias, c => sieg.doMes(c).saidas, false, codigo => pgdas.empresas.get(codigo), escriturado);
  const todas = linhasCom();
  const consultas = [...pgdas.empresas.values()].map(e => e.consultadoEm).filter(Boolean).sort();
  // a empresa na barra (30/11/2026: "deixa que nem aqui", a Projeção do Fator R): pelo código ou pelo nome, ↑ ↓ e Enter
  const q = busca.trim();
  const [ativo, setAtivo] = useState(0);
  const achadas = q ? emp.buscarEmpresas(todas, q).slice(0, 8) : [];
  const escolherEmpresa = (e: { codigo: number | string | null }) => { if (e.codigo != null) { setAberto(Number(e.codigo)); setBusca(''); setAtivo(0); } };
  // a lista de todas (o Exportar e o Imprimir do Mais)
  const filtrar = (ls: typeof todas) => ls.filter(l => (!regime || l.regime === regime) && (!soComDado || l.total != null));
  const linhas = filtrar(todas);
  // o Excel e a impressão de todas (30/12/2026): o backup de todas as empresas se lê só no clique
  const [preparando, setPreparando] = useState(false);
  const comOBackup = async (fazer: (ls: typeof todas) => void) => {
    setPreparando(true);
    try {
      const anos = await Promise.all(f.anosDosMeses(competencias).map(async ano => ({ ano, totais: await alterdata.todosOsTotaisDoFiscal(ano) })));
      fazer(filtrar(linhasCom(codigo => f.juntarAnosDoAlterdata(anos.flatMap(a => { const x = a.totais.get(codigo); return x ? [{ ano: a.ano, totais: x }] : []; })))));
    } catch { toast('Não deu para ler o backup do Alterdata. Confira a internet e tente de novo.'); }
    finally { setPreparando(false); }
  };
  const totalDoMes = (c: string) => { const v = linhas.reduce((s, l) => s + (l.meses[c]?.valor || 0), 0); return linhas.some(l => l.meses[c]) ? Math.round(v * 100) / 100 : null; };
  // os números do topo (23/10/2026, como nos painéis de receita: o número com a comparação): o último mês com dado
  // contra o anterior, quantos clientes faturaram e o maior
  const mesesComDado = competencias.filter(c => totalDoMes(c) != null);
  const ultimo = mesesComDado[mesesComDado.length - 1];
  const penultimo = mesesComDado[mesesComDado.length - 2];
  const vUltimo = ultimo ? totalDoMes(ultimo) || 0 : 0, vPenultimo = penultimo ? totalDoMes(penultimo) || 0 : 0;
  const maior = linhas.reduce<(typeof linhas)[number] | null>((m, l) => (!m || (l.total || 0) > (m.total || 0) ? l : m), null);
  const rotuloDoPeriodo = '12 meses até ' + t.rotuloCompetencia(competencia);
  return {
    exemplos: sieg.exemplos,
    carregando: meses.some(m => !m.carregado) || !pgdas.carregado,
    competencia, setCompetencia,
    // a empresa (a peça EmpresaDaBarra)
    empresa: aberto == null ? null : (() => { const e = todas.find(l => l.codigo === aberto); return e ? { codigo: e.codigo, nome: e.nome } : null; })(),
    busca, setBusca: (v: string) => { setBusca(v); setAtivo(0); },
    achadas, ativo, setAtivo,
    /** todas as que a pessoa pode abrir (a ListaDasEmpresas) */
    paraEscolher: empresas,
    mover: (d: number) => setAtivo(i => Math.max(0, Math.min(achadas.length - 1, i + d))),
    escolher: escolherEmpresa,
    escolherDestacado: () => { const e = achadas[ativo]; if (e) escolherEmpresa(e); },
    trocarEmpresa: () => setAberto(null),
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
    preparando,
    exportar: (baixar: (bytes: Uint8Array, nome: string) => void) => comOBackup(ls => {
      const p = f.planilhaDoFaturamento(ls, competencias);
      baixar(t.planilhaXlsx('Faturamento', p.cabecalho, p.linhas), 'Faturamento dos clientes ' + competencias[0] + (competencias.length > 1 ? ' a ' + competencias[competencias.length - 1] : '') + '.xlsx');
    }),
    imprimir: () => comOBackup(ls => {
      imprimirHtml(f.htmlDoFaturamento({ titulo: 'Faturamento dos clientes · ' + rotuloDoPeriodo, linhas: ls, competencias }));
      toast('Relação pronta: escolha a impressora');
    }),
  };
}
