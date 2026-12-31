// O andamento das empresas na competência, usado pela lista (Empresas) e pelos números (Insights):
// a competência escolhida (na URL), e para cada empresa as etapas feitas, a situação e a próxima etapa.
import { empresas, formatos, tarefas as t, usuarios } from '@nads/core';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useAcesso, useExecucoes, useRegimesDoEntregas, useRepo, useTodosOsCadastros } from '../../dados/repo';
import { useOperador, type Operador } from '../../casca/operador';
import { competenciasDaTela, podeAjustarAEmpresa, podeMexerNoCadastro } from '../../casca/navegacao';
import { useDepartamentoDaTela } from '../../casca/departamento';

export const SITUACOES: readonly { valor: t.SituacaoGeral; rotulo: string }[] = [
  { valor: 'parada', rotulo: 'Paradas' },
  { valor: 'em-andamento', rotulo: 'Em andamento' },
  { valor: 'nao-iniciada', rotulo: 'Não iniciadas' },
  { valor: 'concluida', rotulo: 'Concluídas' },
];

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** os níveis cujas empresas o diretor e o sênior do Contábil também veem */
const DE_BAIXO: readonly string[] = ['pleno', 'junior'];
/**
 * Os nomes que valem para a pessoa (a mesma regra de Cadastro › Empresas por responsável): o nome e, com sufixo
 * (Gustavo.S), o nome sem ele, quando ninguém mais da equipe começa assim.
 */
/** Contas que veem todas as empresas sem ser admin nem diretor, pelo login exato (Vitor, 06/11/2026: "libera todas as empresas para o fiscal xereta", o usuário). */
const LOGINS_COM_TODAS_AS_EMPRESAS = ['fiscal.xereta@nilma.local'];

function nomesDaPessoa(pessoa: string, equipe: readonly string[]): string[] {
  const base = pessoa.split('.')[0].trim();
  if (!base || igual(base, pessoa)) return [pessoa];
  const outros = equipe.filter(n => !igual(n, pessoa) && (igual(n, base) || n.toLowerCase().startsWith(base.toLowerCase() + '.')));
  return outros.length ? [pessoa] : [pessoa, base];
}

/** Minhas (só as da pessoa) ou todas (o admin e o diretor podem escolher; ?escopo=todas) */
export type EscopoDasEmpresas = 'minhas' | 'todas';

const ORDEM: Record<t.SituacaoGeral, number> = { parada: 0, 'em-andamento': 1, 'nao-iniciada': 2, concluida: 3 };
export const ACAO: Record<t.SituacaoGeral, string> = { parada: 'Retomar', 'em-andamento': 'Continuar', 'nao-iniciada': 'Iniciar', concluida: 'Ver' };

/**
 * As empresas da pessoa num setor (26/10/2026): ela é a responsável do setor no Cadastro (no Fiscal, sem escolha, o da
 * planilha do DP). A empresa sem responsável no setor não aparece para ninguém em "Minhas" (28/10/2026: "a pessoa não deve
 * ver as empresas que não estão ligadas a ela"); o admin e o diretor a veem em "Todas". Usado por Minhas empresas e pela
 * busca do menu ☰ (27/10/2026: "só é para aparecer as empresas que a pessoa tem").
 */
export function useEmpresasDaPessoa() {
  return useEmpresasDoOperador(useOperador().operador as Operador);
}

/**
 * As empresas que a pessoa abre na janela do Cadastro: quem mexe nele, todas as que vê; o júnior, só as em que é o responsável
 * no setor dele (30/12/2026). carregada: antes de o Cadastro chegar não dá para saber.
 */
export function useEmpresasQueAjusta() {
  const op = useOperador().operador;
  const daPessoa = useEmpresasDaPessoa();
  const mexe = podeMexerNoCadastro(op);
  return {
    carregada: mexe || daPessoa.carregada,
    pode: (emp: { nome: string; codigo: number | null }) => mexe || (podeAjustarAEmpresa(op) && daPessoa.carregada
      && (['contabil', 'fiscal'] as const).some(dep => op?.departamento === dep && daPessoa.minha(emp, dep))),
  };
}

/**
 * O mesmo, para quem passa o operador (o Concilia aí, o Conciliadorzinho e o Extratudo, que não ficam dentro da Tarefas:
 * o operador vem da conta da trava). null = sem conta (os exemplos desses aplicativos): vê todas, como antes.
 */
export function useEmpresasDoOperador(op: Operador | null) {
  const cadastros = useTodosOsCadastros();
  const daEquipe = useAcesso().equipe();
  const ativos = daEquipe.lista.filter(p => p.ativo);
  const equipe = ativos.map(p => p.nome);
  const nomes = op ? nomesDaPessoa(op.nome, equipe) : [];
  /**
   * O escolhido no Cadastro vale só se é da equipe daquele departamento (a mesma regra de Empresas por responsável,
   * daEquipeDoDep, 29/10/2026): fora dela (o Savio, do DP, no Fiscal), a empresa fica sem responsável ali e, no Fiscal,
   * vale o da planilha (30/10/2026: aparecer para quem a planilha diz). Sem a equipe lida, vale o escolhido, como antes.
   */
  const daEquipeDoDep = (dep: 'fiscal' | 'contabil', nome: string) => !ativos.length
    || ativos.some(p => (p.departamento === dep || (p.papeis as string[]).includes(dep)) && (igual(p.nome, nome) || igual(p.nome.split('.')[0], nome)));
  // (10/12/2026: um índice pelo código; antes cada empresa sem o nome no Cadastro percorria o Cadastro inteiro)
  const { porId } = cadastros;
  const porCodigo = useMemo(() => {
    const m = new Map<number, NonNullable<ReturnType<typeof porId.get>>>();
    for (const c of porId.values()) if (c.codigo != null && !m.has(c.codigo)) m.set(c.codigo, c);
    return m;
  }, [porId]);
  // o cadastro pelo nome e, se o nome não bate (o Concilia aí e o Extratudo têm a lista deles), pelo código do ERP
  const cadastroDe = (emp: { nome: string; codigo: number | null }) => cadastros.porId.get(formatos.slug(emp.nome))
    || (emp.codigo != null ? porCodigo.get(emp.codigo) : undefined);
  // com a competência, quem cuidava naquele mês (08/12/2026); se a pessoa saiu da equipe do setor, vale o de hoje
  const responsavelDe = (emp: { nome: string; codigo: number | null }, dep: 'fiscal' | 'contabil', competencia?: string) => {
    const antigo = empresas.cadastro.responsavelAntigo(cadastroDe(emp), dep, competencia);
    if (antigo && daEquipeDoDep(dep, antigo)) return antigo;
    const escolhido = cadastroDe(emp)?.responsaveis?.[dep] || '';
    const r = escolhido && daEquipeDoDep(dep, escolhido) ? escolhido : '';
    return r || (dep === 'fiscal' ? empresas.clienteDoDp(emp.codigo)?.responsavel || '' : '');
  };
  /**
   * No Contábil, o diretor e o sênior veem também as empresas dos plenos e dos júniores (Vitor, 25/11/2026: "para diretores e
   * seniores, vai aparecer as empresas dos plenos e dos juniores, essa e a regra"); o pleno e o júnior, só as deles.
   */
  const nivelDe = (nome: string) => ativos.find(p => igual(p.nome, nome) || igual(p.nome.split('.')[0], nome))?.nivel;
  /** a conta da equipe (ativa) que tem esse nome de responsável: o filtro de responsável vai pelo uid dela, nunca pelo nome */
  const contaDe = (nome: string) => (nome ? ativos.find(p => igual(p.nome, nome) || igual(p.nome.split('.')[0], nome)) : undefined);
  /** a conta de quem está entrando, pelo e-mail */
  const email = op?.email?.trim().toLowerCase() || '';
  const minhaConta = email ? ativos.find(p => p.email?.trim().toLowerCase() === email) : undefined;
  const veOsDeBaixo = (dep: 'fiscal' | 'contabil') => dep === 'contabil' && !!op && (usuarios.nivelDeDiretor(op.nivel) || op.nivel === 'senior');
  return {
    /** o admin, o diretor (26/10/2026) e as contas liberadas pelo login podem ver todas */
    podeVerTodas: !op || !!op.admin || usuarios.nivelDeDiretor(op.nivel) || (!!op.email && LOGINS_COM_TODAS_AS_EMPRESAS.includes(op.email.trim().toLowerCase())),
    /**
     * o Cadastro chegou de verdade (a lista que falhou não conta: vazia, ela barraria todo mundo; 30/10/2026), e a equipe
     * (quem é de cada departamento decide se o escolhido vale)
     */
    carregada: cadastros.carregada && !cadastros.falhou && daEquipe.carregada,
    /** a leitura do Cadastro falhou e está tentando de novo */
    falhou: cadastros.falhou,
    /** só a empresa em que a pessoa é a responsável do setor (a sem responsável fica de fora) */
    e: (emp: { nome: string; codigo: number | null }, dep: 'fiscal' | 'contabil', competencia?: string) => {
      const r = responsavelDe(emp, dep, competencia);
      return !!r && (nomes.some(n => igual(n, r)) || (veOsDeBaixo(dep) && DE_BAIXO.includes(nivelDe(r) || '')));
    },
    /** a própria pessoa é a responsável do setor (sem contar a regra do diretor e do sênior, que veem também as dos de baixo) */
    minha: (emp: { nome: string; codigo: number | null }, dep: 'fiscal' | 'contabil', competencia?: string) => { const r = responsavelDe(emp, dep, competencia); return !!r && nomes.some(n => igual(n, r)); },
    /** quem o Cadastro diz que é o responsável do setor ('' = ninguém), para o aviso dizer o que foi conferido */
    responsavel: responsavelDe,
    /** a conta (ativa) do responsável, para o filtro de responsável (pelo uid) */
    contaDe,
    /** a conta de quem está entrando (pelo e-mail) */
    minhaConta,
    /** quantas empresas o Cadastro trouxe (0 com a leitura certa quer dizer que ela veio vazia) */
    noCadastro: cadastros.porId.size,
  };
}

/**
 * As empresas que a pessoa pode abrir em qualquer tela que escolhe empresa (29/10/2026: "se eu não sou encarregado dela
 * não tem porque eu ter acesso a ela"; "se não é encarregado não deve nem ver"): o admin e o diretor, todas; no Fiscal e no
 * Contábil, só as que ela é a responsável do setor no Cadastro (sem nenhuma marcada, nenhuma); o DP ainda não tem o
 * responsável por empresa, então vê todas.
 * carregada: o Cadastro (de onde vem o responsável) já chegou; antes disso a lista filtrada sai vazia.
 */
export function useEmpresasPermitidas() {
  return useEmpresasPermitidasDoOperador(useOperador().operador);
}

/**
 * Os setores em que a pessoa só vê as empresas de que é a responsável no Cadastro. O Fiscal voltou a ter o filtro (Vitor,
 * 09/11/2026: "eu quero somente aparecendo as empresas de cada um"); o Contábil também, com a relação do Contábil no
 * Cadastro (Vitor, 25/11/2026), e o diretor e o sênior vendo também as dos plenos e dos júniores (useEmpresasDoOperador).
 * A exceção do Fiscal é a conta Fiscal Xereta (LOGINS_COM_TODAS_AS_EMPRESAS).
 */
const SETORES_COM_RESPONSAVEL: readonly ('fiscal' | 'contabil')[] = ['fiscal', 'contabil'];

/** O mesmo, com o operador passado (os aplicativos fora da Tarefas; null = sem conta: todas). */
export function useEmpresasPermitidasDoOperador(op: Operador | null) {
  const daPessoa = useEmpresasDoOperador(op);
  const setor = op && SETORES_COM_RESPONSAVEL.includes(op.departamento as 'fiscal' | 'contabil') ? (op.departamento as 'fiscal' | 'contabil') : null;
  const filtra = !daPessoa.podeVerTodas && !!setor;
  // quem cuida hoje abre qualquer mês; quem cuidava antes, só os meses dele (08/12/2026)
  const pode = (e: { nome: string; codigo: number | null }, meses: readonly string[] = []) => !filtra || !setor || daPessoa.e(e, setor)
    || (meses.length > 0 && meses.every(m => daPessoa.e(e, setor, m)));
  return {
    filtra,
    carregada: !filtra || daPessoa.carregada,
    /** não deu para ler quem é o responsável (está tentando de novo): não dá para dizer que a empresa é de outra pessoa */
    falhou: filtra && daPessoa.falhou,
    pode,
    /**
     * O que foi conferido, para o aviso de "não é o responsável" (30/10/2026: a Clara barrada nas empresas que o admin deu a
     * ela): quem entrou, o setor, quem o Cadastro diz que é o responsável e quantas empresas o Cadastro trouxe.
     */
    explicar: (e: { nome: string; codigo: number | null }) => ({
      voce: op?.nome || '', setor: setor === 'fiscal' ? 'Fiscal' : setor === 'contabil' ? 'Contábil' : '',
      responsavel: setor ? daPessoa.responsavel(e, setor) : '', noCadastro: daPessoa.noCadastro,
    }),
    /** a empresa é da pessoa naquele mês (as contagens de uma competência) */
    doMes: (e: { nome: string; codigo: number | null }, competencia: string) => !filtra || !setor || daPessoa.e(e, setor, competencia),
    filtrar: <T extends { nome: string; codigo: number | null }>(lista: readonly T[]): T[] => (filtra ? lista.filter(e => pode(e)) : [...lista]),
  };
}

export function useAndamento() {
  useRegimesDoEntregas(); // o regime do Entregas, quando chega
  const repo = useRepo();
  const op = useOperador().operador as Operador;
  const [params, setParams] = useSearchParams();
  const competencias = competenciasDaTela(12);
  const competencia = competencias.includes(params.get('competencia') || '') ? (params.get('competencia') as string) : competencias[0];
  // a rotina da tela: a do Fiscal no módulo Fiscal; senão, a do departamento da pessoa
  const { dep } = useDepartamentoDaTela();
  const rotinaDoDep = t.rotinaDo(dep);
  const { execucoes, carregada } = useExecucoes(competencia, dep);
  // está no SCI? (o "Está no SCI" do Cadastro), para as abas Alterdata e SCI de Minhas empresas do Contábil (25/11/2026)
  const todosOsCadastros = useTodosOsCadastros();
  const sciPorCodigo = new Set<number>();
  const sciPorNome = new Set<string>();
  for (const [chave, c] of todosOsCadastros.porId) if (c.noSci) { sciPorNome.add(chave); if (c.codigo != null) sciPorCodigo.add(c.codigo); }
  const noSci = (emp: { nome: string; codigo: number | null }) => sciPorNome.has(formatos.slug(emp.nome)) || (emp.codigo != null && sciPorCodigo.has(emp.codigo));
  const porNome = new Map(execucoes.map(e => [e.empresa, e]));

  // só as empresas da pessoa (26/10/2026: "o minhas empresas tem que aparecer só as empresas da pessoa e tem que mudar
  // dependendo do setor dela"): as que têm ela como responsável do setor no Cadastro (no Fiscal, sem escolha, o da
  // planilha), como em Cadastro › Empresas por responsável. O admin e o diretor veem todas (sem escolha: Vitor, 04/11/2026,
  // "remove o minhas e deixa todas"). O DP não tem responsável por empresa no nads: lista todas.
  const daPessoa = useEmpresasDaPessoa();
  const podeVerTodas = daPessoa.podeVerTodas;
  const escopo: EscopoDasEmpresas = podeVerTodas ? 'todas' : 'minhas';
  // o Fiscal e o Contábil filtram pelo responsável do setor no Cadastro (29/10/2026: "se não é encarregado não deve nem
  // ver"; antes o Contábil ficava com todas); o DP ainda não tem o responsável por empresa
  const temResponsavel = SETORES_COM_RESPONSAVEL.includes(dep as 'fiscal' | 'contabil');
  const filtrar = escopo === 'minhas' && temResponsavel;

  // as empresas da rotina: o DP, os clientes da planilha do DP; o Contábil e o Fiscal, a lista do escritório
  // o responsável na lista, para o dono, o diretor e o sênior (Vitor, 25/11/2026: "para donos, diretores e seniores, coloca a coluna
  // responsavel, se caso for o propio usuario deixa vazio sem o nome, as que ele nao for responsavel deixe levemente ofuscado"); e,
  // no Contábil, o diretor e o sênior não veem a empresa sem responsável ("as empresas que nao tem responsavel contabil, pode
  // ocultar tambem para eles"; o sênior já não via: useEmpresasDoOperador)
  const setorDoResponsavel = temResponsavel ? (dep as 'fiscal' | 'contabil') : null;
  const verResponsavel = !!setorDoResponsavel && (usuarios.nivelDeDiretor(op.nivel) || op.nivel === 'senior');
  const semResponsavelFora = setorDoResponsavel === 'contabil' && (op.nivel === 'diretor' || op.nivel === 'senior');
  const linhas = rotinaDoDep ? t.empresasDaRotina(dep, repo.listarEmpresas()).filter(emp => (!filtrar || daPessoa.e(emp, dep as 'fiscal' | 'contabil', competencia))
    && (!semResponsavelFora || !!daPessoa.responsavel(emp, 'contabil', competencia))).map(emp => {
    const ex = porNome.get(emp.nome) || null;
    // a rotina da empresa (16/10/2026): no Contábil, a 62 (com o LCDPR) conta 1 etapa só
    const rotina = t.rotinaDaEmpresa(dep, emp.codigo) || rotinaDoDep;
    const p = t.progresso(ex, rotina);
    const situacao = t.situacaoGeral(ex, rotina);
    const proxima = t.proximaEtapa(ex, rotina);
    // a última vez que quem está trabalhando mexeu nesta empresa (para 'Minhas recentes' do Iniciar)
    const minhas = ex ? Object.values(ex.etapas).filter(e => e.por === op.nome).map(e => e.em) : [];
    const mexiEm = minhas.length ? minhas.reduce((x, y) => (y > x ? y : x)) : null;
    const minha = !setorDoResponsavel || daPessoa.minha(emp, setorDoResponsavel, competencia);
    // a conta do responsável (o filtro de responsável vai pelo uid dela; sem conta ativa = sem responsável)
    const conta = verResponsavel ? daPessoa.contaDe(daPessoa.responsavel(emp, setorDoResponsavel as 'fiscal' | 'contabil', competencia)) : undefined;
    return {
      /** o uid da conta do responsável ('' = sem responsável), para o filtro de responsável */
      responsavelUid: conta?.uid || '',
      /** o nome da conta do responsável, para o menu do filtro */
      responsavelConta: conta ? [conta.nome, conta.sobrenome].filter(Boolean).join(' ') : '',
      /** quem é o responsável do setor, em branco quando é a própria pessoa (só para quem vê a coluna) */
      responsavel: verResponsavel && !minha ? daPessoa.responsavel(emp, setorDoResponsavel as 'fiscal' | 'contabil', competencia) : '',
      /** a empresa não é da pessoa (a linha fica apagada para quem vê a coluna) */
      deOutro: verResponsavel && !minha,
      /** a empresa está no SCI (a aba SCI de Minhas empresas); as outras são do Alterdata */
      noSci: noSci(emp),
      empresa: emp, chave: (emp.codigo ?? '') + emp.nome, codigo: emp.codigo, nome: emp.nome, nomeNaTela: empresas.nomeParaMostrar(emp), rota: empresas.rotaDaEmpresa(emp),
      concluidas: p.concluidas, total: p.total, situacao, rotuloSituacao: t.ROTULO_SITUACAO_GERAL[situacao],
      proxima: proxima ? proxima.nome : '—', acao: ACAO[situacao], mexiEm,
      // a etapa em que a empresa está (em branco se ainda não começou ou já terminou)
      etapaAtual: situacao === 'nao-iniciada' || !proxima ? '' : proxima.nome,
      // a última vez que alguém mexeu nesta empresa na competência (de qualquer pessoa)
      ultimaVez: t.ultimaVez(ex),
    };
  // na mesma situação, as da pessoa primeiro e as dos outros mais abaixo (25/11/2026: "Priorize as empresas do usuario em primeiro
  // (quando o paramentro e de igual para igual) e deixe as dos outros mais abaixo da tabela")
  }).sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao] || Number(a.deOutro) - Number(b.deOutro)) : [];

  /** Muda um parâmetro da URL mantendo os outros (competência, situação). */
  function mudar(chave: string, valor: string) {
    const novo = new URLSearchParams(params);
    if (valor) novo.set(chave, valor); else novo.delete(chave);
    setParams(novo);
  }

  return {
    temRotina: !!rotinaDoDep,
    departamento: op.departamento,
    competencia,
    competencias: competencias.map(c => ({ valor: c, rotulo: t.rotuloCompetencia(c) })),
    setCompetencia: (c: string) => mudar('competencia', c),
    /** a competência veio no endereço (voltou de outra tela): não pergunta de novo */
    competenciaEscolhida: params.has('competencia'),
    params, setParams, mudar,
    carregando: !carregada || (filtrar && !daPessoa.carregada),
    linhas,
    /** a coluna Responsável (o dono, o diretor e o sênior) */
    verResponsavel,
    /** o uid da conta de quem está entrando (o "Eu" do filtro de responsável) */
    meuUid: daPessoa.minhaConta?.uid || '',
    /** se o setor tem responsável por empresa, e se quem vê é o admin ou o diretor (vê todas) */
    podeVerTodas: podeVerTodas && temResponsavel,
    escopo,
    filtrandoPorResponsavel: filtrar,
    contar: (s: t.SituacaoGeral) => linhas.filter(l => l.situacao === s).length,
  };
}
