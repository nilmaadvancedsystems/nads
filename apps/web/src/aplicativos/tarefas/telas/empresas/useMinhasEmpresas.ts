// ViewModel de "Minhas empresas": a barra de cima (competência, situação, busca e "Iniciar", que escolhe
// a empresa) e a lista, que ordena pela coluna clicada, com o botão de iniciar/continuar. Os números por situação ficam nos Insights.
import { empresas, tarefas as t } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { caminhoDaEmpresa, caminhoDoExecutor } from '../../casca/navegacao';
import { ACAO, SITUACOES, useAndamento } from './andamento';
import { useDepartamentoDaTela } from '../../casca/departamento';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../../comum/novidades';
import { useRepoPessoal } from '../../dados/repo';
import { useOperador } from '../../casca/operador';
import { alternarOculta, aplicarFixo, PARAMETROS_DO_FILTRO, descreverFiltro, escreverFiltro, filtroDaUrl, igualAoFixo, lerFiltro, PREFERENCIA_DO_FILTRO, podeFiltrar, temFiltroFixo, type FiltroSalvo } from './filtroSalvo';

export const LIMITE = 60;
/** Quantas empresas a lista do "Iniciar" mostra de uma vez. */
export const LIMITE_INICIAR = 30;

/** As colunas da tabela que ordenam (clicando no título, como na Consulta da Conferência). */
// todas as colunas ordenam no clique (25/11/2026: "coloca a funcao de ordem crescente ou descrescente nas colunas, quando a gente
// clica, ele organiza"): o código, a empresa, o responsável, o progresso, a etapa e a última vez
export type Coluna = 'codigo' | 'nome' | 'situacao' | 'responsavel' | 'progresso' | 'etapa' | 'quando';
const COLUNAS: readonly Coluna[] = ['codigo', 'nome', 'situacao', 'responsavel', 'progresso', 'etapa', 'quando'];
const ROTULO_COLUNA: Record<Coluna, string> = { codigo: 'Código', nome: 'Empresa', situacao: 'Situação', responsavel: 'Responsável', progresso: 'Progresso', etapa: 'Etapa', quando: 'Última vez' };

/** As abas do painel do Iniciar (como Local / Codespaces do botão Code do GitHub). */
export type AbaIniciar = 'escolher' | 'recentes' | 'lote';
/**
 * O filtro rápido da aba Empresas (como HTTPS / SSH / GitHub CLI), com os mesmos nomes da coluna Situação.
 * Sem nenhum escolhido = todas; clicar no escolhido de novo tira o filtro.
 */
export const FILTROS_INICIAR = (['nao-iniciada', 'em-andamento', 'parada'] as const).map(v => ({ valor: v, rotulo: t.ROTULO_SITUACAO_GERAL[v] }));
type FiltroIniciar = (typeof FILTROS_INICIAR)[number]['valor'] | 'todas';
/** Minhas recentes somem depois de 3 dias sem mexer. */
const RECENTE_MS = 3 * 24 * 60 * 60 * 1000;

type Linha = ReturnType<typeof useAndamento>['linhas'][number];
/** No filtro de responsável, a escolha das empresas sem responsável (as outras são o uid da conta). */
export const SEM_RESPONSAVEL = 'sem';

/** A aba de Minhas empresas do Contábil: as empresas do Alterdata ou as do SCI. */
export type SistemaContabil = 'alterdata' | 'sci';

/** ⚡ Dados de teste do "Mostrar apenas as minhas": cinco empresas fictícias, duas da pessoa e três de outro responsável. */
function linhasDeTeste(meuUid: string): Linha[] {
  const TOTAL = 14;
  return ([['em-andamento', 6, false], ['nao-iniciada', 0, false], ['parada', 2, true], ['nao-iniciada', 0, true], ['concluida', TOTAL, true]] as const)
    .map(([situacao, concluidas, deOutro], i) => {
      const nome = 'EMPRESA DE TESTE ' + (i + 1) + ' LTDA';
      const empresa = { codigo: 9990 + i, nome, regime: 'Simples Nacional' };
      return {
        responsavel: i === 3 ? '—' : deOutro ? 'Colega de teste' : '', deOutro, noSci: false,
        // a 4ª fica sem responsável, para ver o "Sem responsável" do filtro
        responsavelUid: i === 3 ? '' : deOutro ? 'teste-colega' : meuUid, responsavelConta: i === 3 ? '' : deOutro ? 'Colega de teste' : 'Pessoa de teste',
        empresa, chave: 'teste-' + i, codigo: empresa.codigo, nome, nomeNaTela: nome, rota: 'teste-' + (i + 1),
        concluidas, total: TOTAL, situacao, rotuloSituacao: t.ROTULO_SITUACAO_GERAL[situacao],
        proxima: '—', acao: ACAO[situacao], mexiEm: null, etapaAtual: '', ultimaVez: null,
      };
    });
}

export function useMinhasEmpresas() {
  const a = useAndamento();
  const navegar = useNavigate();
  const [busca, setBusca] = useState('');
  const [buscaIniciar, setBuscaIniciar] = useState('');
  const [abaIniciar, setAbaIniciar] = useState<AbaIniciar>('escolher');
  /** as empresas marcadas para "Iniciar em lote" (a rota de cada uma) */
  const [lote, setLote] = useState<string[]>([]);
  const [filtroIniciar, setFiltroIniciar] = useState<FiltroIniciar>('todas');
  const situacao = SITUACOES.some(s => s.valor === a.params.get('situacao')) ? (a.params.get('situacao') as t.SituacaoGeral) : '';
  // ordem na URL (?ordem=codigo&dir=desc); sem nada = situação (paradas primeiro), sem seta no título
  const escolhida = COLUNAS.includes(a.params.get('ordem') as Coluna);
  const coluna: Coluna = escolhida ? (a.params.get('ordem') as Coluna) : 'situacao';
  const dir: 'asc' | 'desc' = a.params.get('dir') === 'desc' ? 'desc' : 'asc';

  // as abas do Contábil (25/11/2026: "Coloca duas abas em minhas empresas de cada contábil, aba de alterdata e aba das empresas do
  // sci"): a do Alterdata, as que não estão no SCI; a do SCI, as com "Está no SCI" no Cadastro. Na URL (?sistema=sci); sem nada,
  // o Alterdata. Os números, a lista, o Iniciar e as recentes seguem a aba
  const { dep, comDep } = useDepartamentoDaTela();
  const comAbas = dep === 'contabil';
  const sistema: SistemaContabil = comAbas && a.params.get('sistema') === 'sci' ? 'sci' : 'alterdata';

  // "Mostrar apenas as minhas" (26/11/2026: "Coloca um botao de opção, 'Mostrar apenas as minhas'"): para quem vê a coluna
  // Responsável, esconde as empresas de outra pessoa; os números, a lista e o Iniciar seguem. Na URL (?apenas=minhas)
  const novidade = useNovidade('apenas-as-minhas');
  const [dev] = useModoDesenvolvedor();
  // ⚡ Dados de teste: empresas fictícias, da pessoa e de outro responsável, só na tela, para ver o botão funcionar
  const [teste, setTeste] = useState(false);
  // o uid da pessoa: o da conta pelo e-mail; sem ele, o das empresas em que ela é a responsável
  const meuUid = a.meuUid || a.linhas.find(l => !l.deOutro && l.responsavelUid)?.responsavelUid || (dev && teste ? 'teste-eu' : '');
  const comTeste = dev && teste ? [...a.linhas, ...linhasDeTeste(meuUid)] : a.linhas;
  const verResponsavel = a.verResponsavel || (dev && teste);
  // o filtro de responsável (Vitor, 14/12/2026: "filtro aqui ta bem lixo para seniores e diretores, donos. Queria um filtro de
  // responsavel"): quem vê a coluna Responsável escolhe uma ou várias pessoas (pelo uid da conta, nunca pelo nome) ou as sem
  // responsável; no lugar do "Mostrar apenas as minhas", que vira o atalho "Só as minhas" dentro dele. Na URL (?resp=uid1,uid2)
  const novaBarra = useNovidade('filtro-de-responsavel');
  const comFiltroDeResponsavel = novaBarra && verResponsavel;
  const temOpcaoApenasMinhas = novidade && verResponsavel && !comFiltroDeResponsavel;
  const apenasMinhas = temOpcaoApenasMinhas && a.params.get('apenas') === 'minhas';
  // o link antigo com "apenas as minhas" vira o filtro com a própria pessoa
  const respDaUrl = (a.params.get('resp') || '').split(',').filter(Boolean);
  const responsaveis = !comFiltroDeResponsavel ? [] : respDaUrl.length ? respDaUrl : a.params.get('apenas') === 'minhas' && meuUid ? [meuUid] : [];
  const doResponsavel = (l: Linha) => !responsaveis.length || responsaveis.includes(l.responsavelUid || SEM_RESPONSAVEL);
  const mudarResponsaveis = (lista: string[]) => {
    const novo = new URLSearchParams(a.params);
    novo.delete('apenas');
    if (lista.length) novo.set('resp', lista.join(',')); else novo.delete('resp');
    a.setParams(novo);
  };
  // ocultar empresas e fixar o filtro (10/12/2026): o sênior, o diretor e o dono, no Contábil; guardado na conta (filtroSalvo.ts)
  const pessoal = useRepoPessoal();
  const op = useOperador().operador;
  // na barra nova o botão Filtro saiu (Vitor, 14/12/2026: "Deixa so o filtro de responsavel e situacao", "remove isso aqui"): sem
  // ele, nada fica oculto e o filtro fixo não entra, para nenhuma empresa sumir sem ter como mostrar de novo. O que a pessoa
  // guardou continua na conta (sem a novidade, volta como era)
  const comFiltroSalvo = podeFiltrar(dep, op?.nivel) && !novaBarra;
  const guardado = comFiltroSalvo ? pessoal.preferencia(PREFERENCIA_DO_FILTRO) : '';
  // a mudança vale na hora; o banco confirma depois (sem internet, fica até sair da tela)
  const [local, setLocal] = useState<FiltroSalvo | null>(null);
  const filtroSalvo = local ?? lerFiltro(guardado);
  const guardar = (f: FiltroSalvo) => {
    setLocal(f);
    pessoal.guardarPreferencia(PREFERENCIA_DO_FILTRO, escreverFiltro(f)).catch(() => { /* sem internet: vale até sair da tela */ });
  };
  const [verOcultas, setVerOcultas] = useState(false);
  const ocultas = new Set(comFiltroSalvo ? filtroSalvo.ocultas : []);
  // ao abrir sem filtro na URL, entra o filtro fixo (uma vez, quando a preferência chega do banco)
  const fixoAplicado = useRef(false);
  useEffect(() => {
    if (fixoAplicado.current || !comFiltroSalvo || guardado === undefined) return;
    fixoAplicado.current = true;
    const novo = aplicarFixo(filtroSalvo, a.params);
    if (novo) a.setParams(novo, { replace: true });
  });
  const daAba = (comAbas ? comTeste.filter(l => l.noSci === (sistema === 'sci')) : comTeste).filter(l => !apenasMinhas || !l.deOutro);
  // as pessoas do filtro, com quantas empresas cada uma tem na aba (sem as ocultas, a não ser mostrando-as): a própria pessoa
  // primeiro, as outras em ordem alfabética, e as sem responsável no fim
  const contaveis = verOcultas || !comFiltroSalvo ? daAba : daAba.filter(l => !new Set(filtroSalvo.ocultas).has(l.chave));
  const porPessoa = new Map<string, { uid: string; nome: string; quantas: number }>();
  for (const l of contaveis) {
    const uid = l.responsavelUid || SEM_RESPONSAVEL;
    const p = porPessoa.get(uid) || { uid, nome: uid === SEM_RESPONSAVEL ? 'Sem responsável' : l.responsavelConta || l.responsavel, quantas: 0 };
    p.quantas++;
    porPessoa.set(uid, p);
  }
  // quem está no filtro e não tem empresa nesta aba continua no menu (com 0), para poder tirar
  for (const uid of responsaveis) if (!porPessoa.has(uid)) porPessoa.set(uid, { uid, nome: uid === SEM_RESPONSAVEL ? 'Sem responsável' : comTeste.find(l => l.responsavelUid === uid)?.responsavelConta || 'Outra pessoa', quantas: 0 });
  const pessoasDoFiltro = [...porPessoa.values()].filter(p => p.uid !== SEM_RESPONSAVEL)
    .sort((x, y) => Number(y.uid === meuUid) - Number(x.uid === meuUid) || x.nome.localeCompare(y.nome, 'pt-BR'));
  const semResponsavel = porPessoa.get(SEM_RESPONSAVEL) || null;
  const doSistemaComOcultas = daAba.filter(doResponsavel);
  const quantasOcultas = doSistemaComOcultas.filter(l => ocultas.has(l.chave)).length;
  const doSistema = verOcultas ? doSistemaComOcultas : doSistemaComOcultas.filter(l => !ocultas.has(l.chave));
  const nomeDoResponsavel = (uid: string) => uid === SEM_RESPONSAVEL ? 'sem responsável' : uid === meuUid ? 'as minhas' : (porPessoa.get(uid)?.nome || 'outra pessoa').split(' ')[0];
  const achadas = busca.trim() ? new Set(empresas.buscarEmpresas(doSistema.map(l => l.empresa), busca)) : null;
  const linhas = doSistema.filter(l => (!situacao || l.situacao === situacao) && (!achadas || achadas.has(l.empresa)));
  const comparar: Record<Coluna, (x: Linha, y: Linha) => number> = {
    codigo: (x, y) => (x.codigo ?? Infinity) - (y.codigo ?? Infinity),
    nome: (x, y) => x.nome.localeCompare(y.nome, 'pt-BR'),
    situacao: (x, y) => x.rotuloSituacao.localeCompare(y.rotuloSituacao, 'pt-BR'),
    // o responsável: o próprio (em branco) primeiro, depois os outros em ordem alfabética
    responsavel: (x, y) => x.responsavel.localeCompare(y.responsavel, 'pt-BR'),
    // o progresso pela porcentagem feita
    progresso: (x, y) => t.porcentagemDe(x.concluidas, x.total) - t.porcentagemDe(y.concluidas, y.total),
    // a etapa: as sem etapa (não começou ou terminou) no fim
    etapa: (x, y) => (!x.etapaAtual ? 1 : 0) - (!y.etapaAtual ? 1 : 0) || x.etapaAtual.localeCompare(y.etapaAtual, 'pt-BR'),
    // a última vez que mexeram: a mais antiga primeiro; as que ninguém mexeu, no fim
    quando: (x, y) => (!x.ultimaVez ? 1 : 0) - (!y.ultimaVez ? 1 : 0) || (x.ultimaVez || '').localeCompare(y.ultimaVez || ''),
  };
  // texto em ordem alfabética, número do menor para o maior; sem coluna escolhida fica a ordem de sempre
  // no empate, as da pessoa antes das dos outros (25/11/2026: "Priorize as empresas do usuario em primeiro (quando o paramentro e
  // de igual para igual)"), e depois o nome
  if (escolhida) linhas.sort((x, y) => (dir === 'asc' ? 1 : -1) * comparar[coluna](x, y) || Number(x.deOutro) - Number(y.deOutro) || x.nome.localeCompare(y.nome, 'pt-BR'));

  // "Iniciar": as empresas que ainda têm etapa a fazer (não faz sentido iniciar uma concluída), paradas e em
  // andamento primeiro, com filtro rápido e busca própria
  const abertas = doSistema.filter(l => l.situacao !== 'concluida');
  const doFiltro = abertas.filter(l => filtroIniciar === 'todas' || l.situacao === filtroIniciar);
  const achadasIniciar = buscaIniciar.trim() ? new Set(empresas.buscarEmpresas(doFiltro.map(l => l.empresa), buscaIniciar)) : null;
  const paraIniciar = doFiltro.filter(l => !achadasIniciar || achadasIniciar.has(l.empresa));

  const abrir = (rota: string) => navegar(comDep(caminhoDoExecutor(rota, a.competencia)));

  // Minhas recentes: onde quem está trabalhando mexeu nesta competência nos últimos 3 dias, a mais recente primeiro
  const minhas = doSistema.filter(l => l.mexiEm).sort((x, y) => (y.mexiEm as string).localeCompare(x.mexiEm as string));
  const agora = Date.now();
  const recentes = minhas.filter(l => agora - Date.parse(l.mexiEm as string) <= RECENTE_MS);
  const ultimaAberta = minhas.find(l => l.situacao !== 'concluida') || null;
  // a fila: as linhas já vêm paradas → em andamento → não iniciadas
  const proximaDaFila = abertas[0] || null;
  const paradas = doSistema.filter(l => l.situacao === 'parada').length;

  return {
    temRotina: a.temRotina,
    departamento: a.departamento,
    podeVerTodas: a.podeVerTodas, escopo: a.escopo, filtrandoPorResponsavel: a.filtrandoPorResponsavel,
    competencia: a.competencia,
    rotuloCompetencia: t.rotuloCompetencia(a.competencia),
    competencias: a.competencias,
    setCompetencia: a.setCompetencia,
    situacao,
    rotuloSituacao: SITUACOES.find(s => s.valor === situacao)?.rotulo || 'Todas',
    situacoes: SITUACOES,
    setSituacao: (s: string) => a.mudar('situacao', s),
    /** a coluna que a pessoa escolheu (null = a ordem de sempre, sem seta) */
    ordem: escolhida ? { coluna, dir } : null,
    /** clicar no título: ordena por ela em ordem crescente (A→Z, menor primeiro); clicar de novo inverte */
    ordenar: (c: Coluna) => {
      const novoDir = escolhida && c === coluna && dir === 'asc' ? 'desc' : 'asc';
      const novo = new URLSearchParams(a.params);
      novo.set('ordem', c);
      if (novoDir === 'desc') novo.set('dir', 'desc'); else novo.delete('dir');
      a.setParams(novo);
    },
    busca, setBusca,
    filtrando: !!situacao || !!busca.trim(),
    limparFiltros: () => { setBusca(''); a.mudar('situacao', ''); },
    carregando: a.carregando,
    /** a coluna Responsável, para o dono, o diretor e o sênior */
    verResponsavel,
    /** a barra nova (a novidade 'filtro-de-responsavel'): a busca à esquerda, sem o menu Situação (os números já filtram) */
    novaBarra,
    /** o filtro de responsável (quem vê a coluna Responsável, com a novidade) */
    comFiltroDeResponsavel, responsaveis, meuUid,
    pessoasDoFiltro, semResponsavel, totalDoFiltro: contaveis.length,
    rotuloDoFiltroDeResponsavel: !responsaveis.length ? 'Responsável'
      : responsaveis.length === 1 && responsaveis[0] === meuUid ? 'Só as minhas'
      : responsaveis.length === 1 ? (responsaveis[0] === SEM_RESPONSAVEL ? 'Sem responsável' : (porPessoa.get(responsaveis[0])?.nome || 'Responsável').split(' ')[0])
      : responsaveis.length + ' responsáveis',
    /** marca ou desmarca uma pessoa (ou as sem responsável); o menu fica aberto para marcar várias */
    alternarResponsavel: (uid: string) => mudarResponsaveis(responsaveis.includes(uid) ? responsaveis.filter(x => x !== uid) : [...responsaveis, uid]),
    /** "Só as minhas": só a própria pessoa (de novo, todos) */
    soAsMinhas: () => mudarResponsaveis(responsaveis.length === 1 && responsaveis[0] === meuUid ? [] : [meuUid]),
    todosOsResponsaveis: () => mudarResponsaveis([]),
    /** o botão "Mostrar apenas as minhas" (só para quem vê empresas de outra pessoa) */
    temOpcaoApenasMinhas, apenasMinhas,
    alternarApenasMinhas: () => a.mudar('apenas', apenasMinhas ? '' : 'minhas'),
    /** ocultar empresas e fixar o filtro (o sênior, o diretor e o dono, no Contábil) */
    comFiltroSalvo,
    alternarOculta: (chave: string) => guardar(alternarOculta(filtroSalvo, chave)),
    quantasOcultas, verOcultas,
    alternarVerOcultas: () => setVerOcultas(v => !v),
    mostrarTodasAsOcultas: () => { guardar({ ...filtroSalvo, ocultas: [] }); setVerOcultas(false); },
    temFiltroFixo: temFiltroFixo(filtroSalvo),
    filtroEhOFixo: temFiltroFixo(filtroSalvo) && igualAoFixo(filtroSalvo, a.params),
    temFiltroNaTela: Object.keys(filtroDaUrl(a.params)).length > 0,
    descricaoDoFixo: descreverFiltro(filtroSalvo.fixo, s => SITUACOES.find(x => x.valor === s)?.rotulo || s, c => ROTULO_COLUNA[c as Coluna] || c, nomeDoResponsavel),
    descricaoDaTela: descreverFiltro(filtroDaUrl(a.params), s => SITUACOES.find(x => x.valor === s)?.rotulo || s, c => ROTULO_COLUNA[c as Coluna] || c, nomeDoResponsavel),
    fixarFiltro: () => guardar({ ...filtroSalvo, fixo: filtroDaUrl(a.params) }),
    tirarFiltroFixo: () => guardar({ ...filtroSalvo, fixo: {} }),
    aplicarFiltroFixo: () => {
      const novo = new URLSearchParams(a.params);
      for (const p of PARAMETROS_DO_FILTRO) novo.delete(p);
      const comFixo = aplicarFixo(filtroSalvo, novo);
      a.setParams(comFixo || novo);
    },
    /** o ⚡ Dados de teste (modo desenvolvedor) */
    testeApenasMinhas: dev && novidade ? [{ rotulo: teste ? 'Tirar as empresas de teste' : 'Empresas de outro responsável', onClick: () => setTeste(v => !v) }] : [],
    // quando mexeram por último ("há 5 horas", "ontem"), e a data e hora completas para o título
    linhas: linhas.slice(0, LIMITE).map(l => ({
      ...l,
      oculta: ocultas.has(l.chave),
      quando: l.ultimaVez ? t.quandoFoi(l.ultimaVez, new Date()) : '',
      quandoCompleto: l.ultimaVez ? new Date(l.ultimaVez).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '',
      porcentagem: t.porcentagemDe(l.concluidas, l.total),
    })),
    total: linhas.length,
    /** as empresas por situação: as da pessoa (ou todas), sem a busca e a situação */
    resumo: t.resumoDoProgresso(doSistema),
    /** as abas Alterdata e SCI (só no Contábil) */
    abasDoSistema: comAbas ? [
      { valor: 'alterdata' as SistemaContabil, rotulo: 'Alterdata' },
      { valor: 'sci' as SistemaContabil, rotulo: 'SCI' },
    ] : null,
    sistema,
    setSistema: (s: SistemaContabil) => a.mudar('sistema', s === 'sci' ? 'sci' : ''),
    abrir,
    /** a página da empresa (insights dela) */
    abrirEmpresa: (rota: string) => navegar(comDep(caminhoDaEmpresa(rota, a.competencia))),
    // Iniciar
    buscaIniciar, setBuscaIniciar,
    paraIniciar: paraIniciar.slice(0, LIMITE_INICIAR),
    totalParaIniciar: paraIniciar.length,
    iniciar: (rota: string) => { setBuscaIniciar(''); abrir(rota); },
    /** ao entrar: a janela "Qual competência?" (sem a competência no endereço) */
    perguntarCompetencia: !a.competenciaEscolhida,
    abaIniciar, setAbaIniciar,
    // Iniciar em lote: marca as empresas (a caixinha à esquerda) e abre uma aba para cada uma
    lote, marcadaNoLote: (rota: string) => lote.includes(rota),
    /** as empresas já postas no lote (pelo "+"), na ordem em que entraram */
    loteLinhas: lote.map(rota => a.linhas.find(l => l.rota === rota)).filter((l): l is Linha => !!l),
    tirarDoLote: (rota: string) => setLote(v => v.filter(r => r !== rota)),
    alternarNoLote: (rota: string) => setLote(v => (v.includes(rota) ? v.filter(r => r !== rota) : [...v, rota])),
    podeIniciarEmLote: lote.length >= 2,
    /** as marcadas, com o endereço do executor (a tela abre uma aba para cada); zera a marcação */
    enderecosDoLote: () => {
      const r = lote.map(rota => { const l = a.linhas.find(x => x.rota === rota); return { endereco: caminhoDoExecutor(rota, a.competencia), rotulo: l ? (l.codigo != null ? l.codigo + ' · ' : '') + l.nome : rota }; });
      setLote([]);
      return r;
    },
    filtroIniciar, filtrosIniciar: FILTROS_INICIAR,
    setFiltroIniciar: (f: FiltroIniciar) => setFiltroIniciar(atual => (atual === f ? 'todas' : f)),
    recentes: recentes.slice(0, LIMITE_INICIAR),
    ultimaAberta, proximaDaFila, paradas,
    verParadas: () => { setBusca(''); a.mudar('situacao', 'parada'); },
  };
}
