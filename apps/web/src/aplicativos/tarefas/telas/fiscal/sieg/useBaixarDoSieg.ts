// ViewModel do Fiscal › SIEG (31/10/2026: "coloca uma função de baixar do sieg q tinha na rotina … coloca um módulo la";
// "faz uma visualização mais completa, e também puxe entrada saída etc, tudo que de para puxar do sieg"): a empresa e o mês
// na barra, o painel do SIEG da rotina (as notas do mês, Contar agora e Baixar XMLs pelo robô) e, com os XMLs baixados, tudo
// que o SIEG traz no mês: saídas, entradas, serviços prestados e tomados e CT-e, cada um com o resumo por CFOP/CST/NBS e a
// tabela das notas (com busca; clicar abre o espelho), mais a sequência das saídas. As contas: core tarefas.sieg.painelDoSieg.
// A empresa aberta em Minhas empresas chega já escolhida (?empresa=código).
// Por período (10/12/2026, novidade 'sieg-por-periodo'): de dd/mm/aaaa até dd/mm/aaaa; os meses que o período toca juntos e só
// as notas das datas (core tarefas.sieg.notasDoPeriodo); o Baixar pede ao robô os meses que faltam (ele baixa mês a mês).
import { empresas as emp, sci, tarefas as t } from '@nads/core';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useNovidade } from '../../../../../comum/novidades';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useRepo, useSieg } from '../../../dados/repo';
import { useEmpresasPermitidas } from '../../empresas/andamento';

/** 'ibscbs': a conferência do IBS/CBS pela calculadora da Receita (21/11/2026) */
export type AbaDaTela = t.sieg.AbaDoSieg | 'sequencia' | 'ibscbs';
/** o resumo da aba: por CFOP, por CST (mercadorias) ou por NBS (serviços) */
export type ResumoPor = 'cfop' | 'cst' | 'nbs';
/** consultar por competência (o mês) ou por período (de uma data a outra) */
export type ModoDaConsulta = 'competencia' | 'periodo';
/** quantas notas a tabela mostra de cada vez (o resto pela busca) */
const NA_TABELA = 50;

export function useBaixarDoSieg() {
  const repo = useRepo();
  const sieg = useSieg();
  const [params] = useSearchParams();
  const [codigo, setCodigo] = useState<number | null>(() => Number(params.get('empresa')) || null);
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState(0);
  const [competencia, setCompetencia] = useState(() => competenciasDaTela(1)[0]);
  const [aba, setAba] = useState<AbaDaTela>('saidas');
  const [resumoPor, setResumoPor] = useState<ResumoPor>('cfop');
  const [buscaDaNota, setBuscaDaNota] = useState('');
  // só as canceladas na tabela (11/11/2026: "nas entradas quero ver qual nota foi cancelada")
  const [soCanceladas, setSoCanceladas] = useState(false);
  const [vendo, setVendo] = useState('');
  const porPeriodo = useNovidade('sieg-por-periodo');
  const [modoEscolhido, setModo] = useState<ModoDaConsulta>('competencia');
  const modo: ModoDaConsulta = porPeriodo ? modoEscolhido : 'competencia';
  // o período começa no mês da competência: do dia 1 ao último
  const [inicio, setInicio] = useState(() => primeiroDia(competencia));
  const [fim, setFim] = useState(() => ultimoDia(competencia));
  const [pedindo, setPedindo] = useState(false);

  const empresas = useEmpresasPermitidas().filtrar(repo.listarEmpresas()).filter(e => e.codigo != null);
  const empresa = codigo != null ? empresas.find(e => e.codigo === codigo) || null : null;
  const q = busca.trim();
  const achadas = q ? emp.buscarEmpresas(empresas, q).slice(0, 8) : [];
  const escolher = (e: { codigo: number | string | null }) => { setCodigo(Number(e.codigo)); setBusca(''); setBuscaDaNota(''); };

  // por período: o problema das datas ('' = vale) e os meses que ele toca
  const problema = modo === 'periodo' ? t.sieg.problemaDoPeriodo(inicio, fim) : '';
  const iniIso = t.sieg.dataIsoDoSieg(inicio) || '', fimIso = t.sieg.dataIsoDoSieg(fim) || '';
  const meses = modo === 'periodo' ? (problema ? [] : t.sieg.mesesDoPeriodo(iniIso, fimIso)) : [competencia];
  const doMes = empresa ? meses.map(m => ({ mes: m, ...sieg.notas(String(empresa.codigo), m) })) : [];
  const doSieg = modo === 'competencia' ? doMes[0] || null : null;
  const juntos = useJuntar(modo === 'periodo' && !!empresa && meses.length > 0 ? doMes.map(x => x.dados) : null, iniIso, fimIso, empresa ? String(empresa.codigo) : '');
  const dados = modo === 'periodo' ? juntos : doSieg?.dados || null;
  const faltam = modo === 'periodo' ? doMes.filter(x => x.carregadas && !x.dados).map(x => x.mes) : [];
  const painel = useMemo(() => (dados ? t.sieg.painelDoSieg(dados) : null), [dados]);

  const resumo = painel && aba !== 'sequencia' && aba !== 'ibscbs' ? painel.abas[aba] : null;
  const servico = aba === 'prestados' || aba === 'tomados';
  // o resumo escolhido vale para a aba (serviço só tem NBS; CT-e só CFOP)
  const por: ResumoPor = servico ? 'nbs' : aba === 'ctes' ? 'cfop' : resumoPor === 'nbs' ? 'cfop' : resumoPor;
  const achadasDaTabela = resumo ? resumo.linhas.filter(l => (!soCanceladas || l.cancelada) && t.sieg.linhaCombina(l, buscaDaNota)) : [];

  const mudarAba = (a: AbaDaTela) => { setAba(a); setBuscaDaNota(''); setSoCanceladas(false); };

  return {
    exemplos: sieg.exemplos,
    // a empresa e o mês
    empresa: empresa ? { codigo: empresa.codigo as number, nome: empresa.nome } : null,
    busca, setBusca: (v: string) => { setBusca(v); setAtivo(0); }, achadas, ativo, setAtivo,
    /** todas as que a pessoa pode abrir (a ListaDasEmpresas) */
    paraEscolher: empresas,
    mover(d: number) { setAtivo(i => Math.max(0, Math.min(achadas.length - 1, i + d))); },
    escolher,
    escolherDestacado() { const e = achadas[ativo]; if (e) escolher(e); },
    trocarEmpresa() { setCodigo(null); },
    competencia, setCompetencia,
    rotuloCompetencia: modo === 'periodo' ? (problema ? 'o período' : inicio + ' a ' + fim) : t.rotuloCompetencia(competencia),
    // por período (novidade 'sieg-por-periodo'; sem ela, só a competência)
    porPeriodo, modo, setModo,
    inicio, setInicio, fim, setFim,
    /** o que falta nas datas ('' = vale) */
    problema,
    /** os meses do período, cada um com os XMLs baixados ou não */
    mesesDoPeriodo: modo === 'periodo' ? doMes.map(x => ({ mes: x.mes, rotulo: t.rotuloCompetencia(x.mes), carregado: x.carregadas, baixado: !!x.dados, em: x.dados?.em || '' })) : [],
    /** os meses do período sem os XMLs baixados */
    faltam,
    pedindo,
    roboLigado: sieg.robo().ligado,
    /** pede ao robô os XMLs dos meses do período (todos = de novo, mesmo os já baixados) */
    async baixarPeriodo(todos: boolean) {
      if (!empresa) return;
      const lista = todos ? meses : faltam;
      setPedindo(true);
      try { for (const m of lista) await sieg.pedirXmls(String(empresa.codigo), m); }
      finally { setPedindo(false); }
      return lista.length;
    },
    // o que o SIEG trouxe
    carregando: !!empresa && doMes.some(x => !x.carregadas),
    semXml: !!empresa && doMes.length > 0 && doMes.every(x => x.carregadas) && !dados,
    painel,
    /** a conferência do IBS/CBS do mês (o robô grava no resumo do SIEG); null = ainda não conferiu */
    ibsCbs: modo === 'competencia' ? dados?.ibsCbs || null : null,
    /** o Integra NET da SCI (24/11/2026): "SCI: 214 enviadas · faltam 3 no SCI"; '' = desligado ou ainda não rodou */
    fraseDoSci: modo === 'competencia' ? sci.integracao.fraseDoIntegra(dados?.sci) : '',
    erroDoSci: modo === 'competencia' ? dados?.sci?.erro || '' : '',
    aba, mudarAba,
    resumo,
    servico,
    resumoPor: por, setResumoPor,
    grupos: resumo ? (por === 'cst' ? resumo.porCst : por === 'nbs' ? resumo.porNbs : resumo.porCfop) : [],
    buscaDaNota, setBuscaDaNota,
    /** a tabela só com as canceladas (o filtro aparece quando a aba tem alguma) */
    soCanceladas: soCanceladas && !!resumo && resumo.canceladas > 0, setSoCanceladas,
    notas: achadasDaTabela.slice(0, NA_TABELA),
    notasFora: Math.max(0, achadasDaTabela.length - NA_TABELA),
    // a nota aberta no espelho (a NFS-e abre o espelho do serviço, 11/11/2026: "a parte dos servicos tomados e prestados
    // nao e clicavel")
    vendo: dados && vendo ? t.sieg.notaDaLinha(dados, vendo) : null,
    verNota: (id: string) => setVendo(id),
    fecharNota: () => setVendo(''),
  };
}

const primeiroDia = (c: string) => '01/' + c.slice(5, 7) + '/' + c.slice(0, 4);
const ultimoDia = (c: string) => String(new Date(Number(c.slice(0, 4)), Number(c.slice(5, 7)), 0).getDate()) + '/' + c.slice(5, 7) + '/' + c.slice(0, 4);

/**
 * Os meses juntos, só com as notas do período (null = algum mês ainda carregando ou nenhum baixado). Guarda o resultado
 * enquanto os mesmos meses e as mesmas datas (os resumos são os mesmos objetos até o banco mudar).
 */
function useJuntar(lista: (t.sieg.NotasSieg | null)[] | null, inicio: string, fim: string, codigo: string): t.sieg.NotasSieg | null {
  const ultimo = useRef<{ lista: (t.sieg.NotasSieg | null)[]; chave: string; feito: t.sieg.NotasSieg | null } | null>(null);
  if (!lista) return null;
  const chave = inicio + '|' + fim + '|' + codigo;
  const u = ultimo.current;
  if (u && u.chave === chave && u.lista.length === lista.length && u.lista.every((x, i) => x === lista[i])) return u.feito;
  const baixados = lista.filter((x): x is t.sieg.NotasSieg => !!x);
  const feito = baixados.length ? t.sieg.notasDoPeriodo(baixados, inicio, fim, codigo) : null;
  ultimo.current = { lista, chave, feito };
  return feito;
}

export type VmBaixarDoSieg = ReturnType<typeof useBaixarDoSieg>;
