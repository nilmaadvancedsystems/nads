// ViewModel do Painel do DP (Vitor, 06/10/2026: o Checklist Folha "no nads, de maneira que entrasse no visual"): os
// clientes da planilha do DP na competência — os números do topo, as barras (por responsável, enquadramento e
// movimento), o progresso de cada responsável e a tabela com as obrigações de cada cliente. O status sai da rotina do
// DP (o que foi feito em cada etapa), não de um tique no navegador: todo mundo vê o mesmo, mês a mês.
// Tudo roda no tabelão (Vitor, 06/10/2026: "quero que tudo rode no tabelão, sem a parte de checklist"): clicar na
// bolinha da obrigação marca a etapa como feita (com quem e quando, como o executor grava); clicar de novo desfaz.
import { empresas, tarefas as t } from '@nads/core';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDoDp, guardarCompetenciaDoDp } from '../../casca/navegacao';
import { useOperador, type Operador } from '../../casca/operador';
import { useAcesso, useCategoriasDp, useExecucoes, useRepo, useTodosOsCadastros } from '../../dados/repo';
import { useClientesDoDp } from './useClientesDoDp';
import { useDocumentosDoDp } from './useDocumentosDoDp';
import { opcoesDoFiscal, useCobrancaDaReinf } from './useCobrancaDaReinf';
import { documentoFormatado } from '../financeiro/formatosDaNota';

/** Como cada obrigação está no mês: não tem, a fazer, feita, parada. */
export type EstadoDaObrigacao = 'nao-tem' | 'a-fazer' | 'feita' | 'parada';
/**
 * A situação do cliente no mês para o dashboard do Resumo (Savio, 15/10/2026: "o dashboard do DP semelhante ao do
 * Certificados"): feita (tudo que ele tem está feito), atrasada (falta algo e a competência já fechou), pendente (falta algo
 * e o mês ainda não fechou) e sem movimento (a planilha diz Sem Movimento, ou nada no mês).
 */
export type SituacaoDoDash = 'feita' | 'pendente' | 'atrasada' | 'sem';
export type Agrupar = 'nenhum' | 'responsavel' | 'agrupamento';

// as abas do DP: em abasDoPainel.ts (a rota lê sem baixar este painel)
import { ABAS_DO_PAINEL, type AbaDoPainel } from './abasDoPainel';
export { ABAS_DO_PAINEL, type AbaDoPainel };
/** a cor do painel do número (DP › Resumo) */
export type TomDoNumero = 'info' | 'ok' | 'aviso' | 'marca' | 'laranja' | 'roxo' | 'ciano' | 'neutro';
/** As partes da rotina: o submenu da aba Obrigações (na URL: ?parte=). */
export type ParteDoDp = 'folha' | 'esocial' | 'guias' | 'outras' | 'reinf' | 'entrega';
const PARTES_DO_DP: readonly { id: ParteDoDp; rotulo: string; obrigacoes: readonly string[] }[] = [
  // a Folha antes dos Recibos (Vitor, 07/10/2026)
  { id: 'folha', rotulo: 'Folha', obrigacoes: ['folha', 'recibos'] },
  { id: 'esocial', rotulo: 'eSocial', obrigacoes: ['s1200', 's1210', 's1299'] },
  { id: 'guias', rotulo: 'Guias', obrigacoes: ['dctfweb', 'darf', 'fgts', 'econsignado'] },
  { id: 'reinf', rotulo: 'REINF', obrigacoes: ['reinf'] },
  { id: 'entrega', rotulo: 'Entrega', obrigacoes: ['envio'] },
];
const COLUNA: Record<string, { id: string; rotulo: string; nome: string }> = Object.fromEntries([
  ...empresas.OBRIGACOES_DP.map(o => ({ id: o.id as string, rotulo: o.rotulo, nome: o.nome })),
  { id: 'reinf', rotulo: 'REINF', nome: 'EFD-REINF' }, { id: 'envio', rotulo: 'Entregue', nome: 'Entrega ao cliente' },
].map(o => [o.id, o]));

/**
 * As partes com as categorias novas (Vitor, 07/10/2026): cada uma no fim da parte dela; as de "Outras" numa parte própria,
 * antes da REINF.
 */
function partesCom(categorias: readonly empresas.CategoriaDoDp[]) {
  const da = (parte: string) => categorias.filter(c => c.parte === parte).map(c => c.id);
  const lista = PARTES_DO_DP.map(p => ({ ...p, obrigacoes: [...p.obrigacoes, ...da(p.id)] }));
  const outras = da('outras');
  if (outras.length) lista.splice(lista.findIndex(p => p.id === 'reinf'), 0, { id: 'outras', rotulo: 'Outras', obrigacoes: outras });
  return lista;
}

/** o nome de cada situação do dashboard (a legenda da rosca e o título da lista) */
export const ROTULO_DASH: Record<SituacaoDoDash, string> = { feita: 'Concluídos', pendente: 'Pendentes', atrasada: 'Atrasados', sem: 'Sem movimento' };

const SEM_RESPONSAVEL = 'Sem responsável';
// o filtro REINF é o check da coluna: transmitida (o Fiscal transmitiu) ou ainda não (quem não tem a REINF fica de fora)
const REINF_TRANSMITIDA = 'Transmitida';
const REINF_NAO_TRANSMITIDA = 'Não transmitida';
const rotuloDaReinf = (c: { obrigacoes: { id: string; estado: string }[] }) => {
  const e = c.obrigacoes.find(o => o.id === 'reinf')?.estado;
  return e === 'feita' ? REINF_TRANSMITIDA : e === 'a-fazer' ? REINF_NAO_TRANSMITIDA : null;
};
const contar = (xs: readonly string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) || 0) + 1);
  return [...m.entries()].map(([rotulo, qtd]) => ({ rotulo, qtd })).sort((a, b) => b.qtd - a.qtd || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
};
// o nome da planilha (em maiúsculas) como se escreve: FABIANA → Fabiana; GUSTAVO.P → Gustavo.P
const nomeDe = t.nomeDoResponsavelDoDp;
// o formatador é um só: a lista é refeita a cada tecla da busca, e o toLocaleString monta um novo a cada obrigação feita
const DIA_E_HORA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const diaEHora = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : DIA_E_HORA.format(d); };

export function usePainelDoDp(aba: AbaDoPainel = 'resumo') {
  const repo = useRepo();
  const op = useOperador().operador as Operador;
  const [params, setParams] = useSearchParams();
  // as empresas que estão no SCI (o "Está no SCI" do Cadastro): a linha fica levemente azul (26/11/2026: "faz a linha levemente azul
  // no departamento pessoal tambem, das empresas que estao na sci")
  const cadastros = useTodosOsCadastros();
  const noSci = new Set<number>();
  for (const c of cadastros.porId.values()) if (c.noSci && c.codigo != null) noSci.add(c.codigo);
  // do dia 20 em diante, o mês corrente também (a folha que está fechando)
  const { lista: competencias, padrao } = competenciasDoDp(12);
  const competencia = competencias.includes(params.get('competencia') || '') ? (params.get('competencia') as string) : padrao;
  const { execucoes, carregada } = useExecucoes(competencia, 'dp');
  const porNome = new Map(execucoes.map(e => [e.empresa, e]));
  const doDp = useClientesDoDp(competencia);
  // o Cobrar da REINF (Vitor, 14/12/2026: "o cara do dp quer cobrar"): o sino na REINF que falta, para o responsável fiscal
  const cobranca = useCobrancaDaReinf(competencia, carregada && doDp.carregado);
  // o CNPJ/CPF de cada cliente, como nas Configurações (10/11/2026: "quero que aqui tenha a informação do cnpj e o movimento")
  const documentos = useDocumentosDoDp(doDp.clientes).porCodigo;
  // as categorias novas: colunas na parte delas e a etapa dp-<id> da rotina do mês
  const categorias = useCategoriasDp().lista().lista;
  const partes = partesCom(categorias);
  const ordem = partes.flatMap(p => p.obrigacoes);
  const coluna: Record<string, { id: string; rotulo: string; nome: string }> = { ...COLUNA, ...Object.fromEntries(categorias.map(c => [c.id, { id: c.id, rotulo: c.rotulo, nome: c.nome }])) };

  const [busca, setBusca] = useState('');
  // os filtros de escolha (29/10/2026: "tenha como selecionar mais de um filtro"): cada um é a lista do que está marcado;
  // vazia = todos. Dentro de um filtro, basta uma das escolhas; entre filtros, todos têm de valer
  const [responsavel, setResponsavel] = useState<string[]>([]);
  const [movimento, setMovimento] = useState<string[]>([]);
  const [enquadramento, setEnquadramento] = useState<string[]>([]);
  // o Status (21/10/2026: "preciso de um filtro melhor de status, onde coloque concluída, não iniciada, em andamento etc."):
  // Pendentes é o de antes (tudo o que não está concluído); os outros, a Situação da linha
  const [status, setStatus] = useState<string[]>([]);
  const [agrupamento, setAgrupamento] = useState<string[]>([]);
  const [agrupar, setAgrupar] = useState<Agrupar>('nenhum');
  // o filtro de Entrega (Vitor, 07/10/2026: como chega ao cliente)
  const [entrega, setEntrega] = useState<string[]>([]);
  // o filtro da REINF (04/11/2026: "coloca a opção de reinf não autoriza de autorizada nos filtros")
  // por padrão, a tabela já abre nas não transmitidas (Vitor, 14/12/2026: "por padrao venha marcado nao transmitidas e nao
  // marcadas"); o Resumo e o 13º ficam com todas. Quem mexe no filtro (desliga, Limpar filtros) escolhe dali em diante
  const [filtroEscolhido, setFiltroEscolhido] = useState<string[] | null>(null);
  const filtroReinf = filtroEscolhido ?? (cobranca.ligada && aba !== 'resumo' ? [REINF_NAO_TRANSMITIDA] : []);
  const setFiltroReinf = (f: string[] | ((r: string[]) => string[])) => setFiltroEscolhido(typeof f === 'function' ? f(filtroReinf) : f);
  const filtroReinfDoDecimo = filtroEscolhido ?? [];
  // o responsável fiscal (Vitor, 14/12/2026: "deixa ele filtrar por responsavel e nao transmitidas, alem da funcao de pesquisa"):
  // pelo login (uid), com a novidade da REINF ligada
  const [respFiscal, setRespFiscal] = useState<string[]>([]);
  // o que o dashboard do Resumo escolheu para a lista: uma situação (a rosca) ou uma parte da rotina (a barra), nunca as duas
  const [situacaoEscolhida, setSituacaoEscolhida] = useState<SituacaoDoDash | null>(null);
  const [parteEscolhida, setParteEscolhida] = useState<ParteDoDp | null>(null);
  // a equipe do cadastro: no Progresso por responsável, só quem é do DP (e o "Sem responsável"); quem está no cadastro com
  // outro departamento sai (Vitor, 28/10/2026: "remove desse relatório"). Sem a equipe carregada, todos aparecem.
  const equipe = useAcesso().equipe();
  const primeiroNome = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().split(/[\s.]+/)[0] || '';
  const foraDoDp = new Set(equipe.carregada ? equipe.lista.filter(u => u.departamento && u.departamento !== 'dp').map(u => primeiroNome(u.nome)) : []);
  const doDpTambem = new Set(equipe.carregada ? equipe.lista.filter(u => u.departamento === 'dp').map(u => primeiroNome(u.nome)) : []);
  const noProgresso = (nome: string) => nome === SEM_RESPONSAVEL || doDpTambem.has(primeiroNome(nome)) || !foraDoDp.has(primeiroNome(nome));

  // os clientes como valem hoje (a planilha com o que mudou no Cadastro e nas Configurações do DP)
  const todas = doDp.clientes.map(c => {
    const ex = porNome.get(c.nomeNaTela) || null;
    const temAlguma = c.obrigacoes.length > 0;
    const estadoDe = (etapa: string, tem: boolean): EstadoDaObrigacao => {
      if (!tem) return 'nao-tem';
      const est = t.estadoDa(ex, etapa);
      return est?.situacao === 'feita' || est?.situacao === 'dispensada' ? 'feita' : est?.situacao === 'interrompida' ? 'parada' : 'a-fazer';
    };
    // as obrigações e, no fim, o Entregue (a entrega ao cliente fecha o mês)
    const obrigacoes = [
      ...empresas.OBRIGACOES_DP.map(o => ({ id: o.id as string, etapa: 'dp-' + o.id, estado: estadoDe('dp-' + o.id, c.obrigacoes.includes(o.id)) })),
      ...categorias.map(o => ({ id: o.id, etapa: 'dp-' + o.id, estado: estadoDe('dp-' + o.id, c.obrigacoes.includes(o.id)) })),
      // a REINF, para quem tem a REINF autorizada ("faltou a reinf")
      { id: 'reinf', etapa: 'dp-reinf', estado: estadoDe('dp-reinf', c.reinfAutorizada) },
      { id: 'envio', etapa: 'dp-envio', estado: estadoDe('dp-envio', temAlguma) },
    ].sort((a, b) => ordem.indexOf(a.id) - ordem.indexOf(b.id)).map(o => {
      const est = t.estadoDa(ex, o.etapa);
      return { ...o, quem: est && o.estado === 'feita' ? est.por + ' em ' + diaEHora(est.em) : '' };
    });
    // a situação pelo que a tabela mostra: todas as obrigações que o cliente tem (e o Entregue) feitas = concluída
    const tem = obrigacoes.filter(o => o.estado !== 'nao-tem');
    const feitas = tem.filter(o => o.estado === 'feita').length;
    const parada = tem.some(o => o.estado === 'parada');
    const concluida = !temAlguma || feitas === tem.length;
    const situacao: t.SituacaoGeral = concluida ? 'concluida' : parada ? 'parada' : feitas > 0 ? 'em-andamento' : 'nao-iniciada';
    const reinfPendente = obrigacoes.some(o => o.id === 'reinf' && (o.estado === 'a-fazer' || o.estado === 'parada'));
    return {
      ...c, chave: String(c.codigo), responsavelNome: nomeDe(c.responsavel), ex, reinfPendente,
      /** a cobrança da REINF na linha (null = sem a novidade ou nada a cobrar) */
      cobrancaReinf: cobranca.daLinha({ codigo: c.codigo, nomeNaTela: c.nomeNaTela, ex, reinfPendente }),
      /** o responsável fiscal (o login) para o filtro */
      fiscal: cobranca.ligada ? cobranca.fiscalDe(c) : null,
      /** a empresa está no SCI (a linha levemente azul) */
      noSci: noSci.has(c.codigo),
      /** o CNPJ/CPF só com os dígitos (o que se copia) e com a máscara (o que aparece) */
      documento: documentos.get(c.codigo) || '', documentoNaTela: documentoFormatado(documentos.get(c.codigo) || ''),
      obrigacoes, concluida, temAlguma,
      situacao: !temAlguma ? 'Nada no mês' : t.ROTULO_SITUACAO_GERAL[situacao], parada, andamento: situacao === 'em-andamento',
      /** a situação para o filtro Status (Nada no mês = sem obrigação no mês) */
      situacaoId: !temAlguma ? 'nada' as const : situacao,
    };
  });

  // a busca pelo nome, pelo código e, como nas Configurações, pelo CNPJ/CPF (com ou sem pontos)
  const buscaDigitos = busca.replace(/\D/g, '');
  const achadas = busca.trim() ? new Set([
    ...empresas.buscarEmpresas(todas.map(c => ({ codigo: c.codigo, nome: c.nomeNaTela, regime: c.enquadramento })), busca).map(e => e.codigo),
    ...(buscaDigitos.length >= 5 ? todas.filter(c => c.documento.includes(buscaDigitos)).map(c => c.codigo) : []),
  ]) : null;
  // o filtro Pendente em saiu (12/11/2026: "quando eu marco filtros do dp ele buga a reinf"; "volta com o da reinf e remove esse")
  const filtradas = todas.filter(c => (!achadas || achadas.has(c.codigo)) && (!responsavel.length || responsavel.includes(c.responsavelNome)) && (!entrega.length || entrega.includes(c.entrega)) && (!filtroReinf.length || filtroReinf.includes(rotuloDaReinf(c) ?? ''))
    && (!respFiscal.length || (!!c.fiscal && respFiscal.includes(c.fiscal.chave)))
    && (!movimento.length || movimento.includes(c.movimento)) && (!enquadramento.length || enquadramento.includes(c.enquadramento))
    && (!agrupamento.length || agrupamento.includes(c.agrupamento)) && (!status.length || status.some(s => (s === 'pendentes' ? !c.concluida : c.situacaoId === s))))
    .sort((a, b) => a.nomeNaTela.localeCompare(b.nomeNaTela, 'pt-BR'));

  // a tabela em grupos (por responsável ou agrupamento), cada um com quantos já fecharam
  const chaveDoGrupo = (c: (typeof todas)[number]) => (agrupar === 'responsavel' ? c.responsavelNome : agrupar === 'agrupamento' ? c.agrupamento || 'Sem agrupamento' : '');

  // fora do Resumo: só os clientes que têm a parte, com as colunas dela e a situação só dela
  // uma tabela só, com as colunas agrupadas pelas partes (Vitor, 07/10/2026: "unifique isso de maneira organizada, acho que
  // quebrou demais as tabelas"): sem parte escolhida
  const parte = null as (typeof PARTES_DO_DP)[number] | null;
  const faltaNa = (c: (typeof todas)[number], p: (typeof PARTES_DO_DP)[number]) =>
    c.obrigacoes.some(o => p.obrigacoes.includes(o.id) && o.estado !== 'nao-tem' && o.estado !== 'feita');
  const linhasDaParte = parte ? filtradas.flatMap(c => {
    const minhas = c.obrigacoes.filter(o => parte.obrigacoes.includes(o.id) && o.estado !== 'nao-tem');
    if (!minhas.length) return [];
    const feitas = minhas.filter(o => o.estado === 'feita').length;
    const parada = minhas.some(o => o.estado === 'parada');
    return [{
      ...c, obrigacoes: c.obrigacoes.filter(o => parte.obrigacoes.includes(o.id)), concluida: feitas === minhas.length, parada,
      situacao: feitas === minhas.length ? 'Feito' : parada ? 'Parada' : feitas ? 'Falta ' + (minhas.length - feitas) : 'A fazer',
    }];
  }) : filtradas;
  const mudarParam = (chave: string, valor: string) => {
    const novo = new URLSearchParams(params);
    if (valor) novo.set(chave, valor); else novo.delete(chave);
    setParams(novo);
  };

  // o dashboard (Savio, 15/10/2026), com os prazos legais (revisão da UI, 18/10/2026: t.prazosDoDp, com as fontes): cada
  // parte pendente tem o prazo dela (a folha no 5º dia útil, o eSocial e a REINF no dia 15, as guias no dia 20…).
  // Atrasado = tem uma parte pendente com o prazo vencido; Pendente = falta algo, mas tudo no prazo. Sem nenhum prazo
  // cadastrado (só as categorias do nads), vale o fim do mês da competência, como antes.
  const hoje0 = new Date(); hoje0.setHours(0, 0, 0, 0);
  const fimDoMes = new Date(Number(competencia.slice(0, 4)), Number(competencia.slice(5, 7)), 0);
  const diasAteFechar = Math.round((fimDoMes.getTime() - hoje0.getTime()) / 86400000);
  /** a parte pendente de prazo mais cedo do cliente (a mais urgente) */
  const urgenteDe = (c: (typeof todas)[number]) => {
    const tem = c.obrigacoes.filter(o => o.estado !== 'nao-tem');
    return t.prazoMaisUrgenteDoDp(tem.filter(o => o.estado !== 'feita').map(o => o.id), tem.map(o => o.id), competencia, hoje0);
  };
  const diasDoPrazo = (c: (typeof todas)[number]) => urgenteDe(c)?.dias ?? diasAteFechar;
  const situacaoDash = (c: (typeof todas)[number]): SituacaoDoDash => c.movimento === 'Sem Movimento' || !c.temAlguma ? 'sem'
    : c.concluida ? 'feita' : diasDoPrazo(c) < 0 ? 'atrasada' : 'pendente';
  const daSituacao = new Map(filtradas.map(c => [c.chave, situacaoDash(c)]));
  const contagemDash: Record<SituacaoDoDash, number> = { feita: 0, pendente: 0, atrasada: 0, sem: 0 };
  for (const s of daSituacao.values()) contagemDash[s]++;
  const parteDe = (id: string) => partes.find(p => p.id === id) || null;
  const escolhida = parteEscolhida ? parteDe(parteEscolhida) : null;
  // sem escolha, a lista é a de quem ainda tem o que fazer (atrasados e pendentes)
  const daLista = filtradas.filter(c => {
    const s = daSituacao.get(c.chave);
    if (escolhida) return faltaNa(c, escolhida);
    return situacaoEscolhida ? s === situacaoEscolhida : s === 'atrasada' || s === 'pendente';
  });
  const diasDesde = (iso: string) => Math.max(0, Math.floor((hoje0.getTime() - new Date(iso).setHours(0, 0, 0, 0)) / 86400000));
  // os que pedem atenção: primeiro os parados (há quantos dias), depois os que o mês já fechou ou está fechando
  const atencao = filtradas.filter(c => ['atrasada', 'pendente'].includes(daSituacao.get(c.chave) || '')).map(c => {
    const tem = c.obrigacoes.filter(o => o.estado !== 'nao-tem');
    const paradas = tem.filter(o => o.estado === 'parada');
    const desde = paradas.map(o => t.estadoDa(c.ex, o.etapa)?.em).filter((x): x is string => !!x).map(diasDesde);
    const parado = paradas.length > 0 && desde.length > 0;
    const urgente = urgenteDe(c);
    return {
      chave: c.chave, codigo: c.codigo, nome: c.nomeNaTela, responsavel: c.responsavelNome, parado,
      /** o prazo real da parte mais urgente: negativo = venceu há N dias (sem prazo cadastrado, o fim do mês) */
      dias: urgente ? urgente.dias : diasAteFechar,
      /** a parte mais urgente ("FGTS"), para o cartão */
      parte: urgente ? COLUNA[urgente.obrigacao]?.rotulo || urgente.obrigacao : '',
      /** parado há N dias (o que está interrompido) */
      paradoHa: parado ? Math.max(...desde) : 0,
      faltam: tem.length - tem.filter(o => o.estado === 'feita').length, total: tem.length, paradas: paradas.length,
    };
  }).sort((a, b) => a.dias - b.dias || Number(b.parado) - Number(a.parado) || a.nome.localeCompare(b.nome, 'pt-BR'));

  // os painéis do topo com o mesmo critério da rosca (revisão da UI, 18/10/2026: antes o "Concluídos" de cima contava o
  // cliente sem movimento, que a rosca põe em "Sem movimento"): Concluídos = com movimento e tudo feito; Pendentes = os
  // atrasados e os pendentes da rosca; Sem movimento = a planilha diz Sem Movimento ou o cliente não tem nada no mês
  const concluidas = contagemDash.feita;
  const reinf = t.reinfDoMes(filtradas.map(c => ({ temReinf: c.reinfAutorizada, transmitida: c.obrigacoes.some(o => o.id === 'reinf' && o.estado === 'feita') })));
  const comMovimento = filtradas.length - contagemDash.sem;
  const responsaveis = contar(todas.map(c => c.responsavelNome)).map(r => r.rotulo);

  return {
    carregando: !carregada || !doDp.carregado,
    competencia,
    competencias: competencias.map(c => ({ valor: c, rotulo: t.rotuloCompetencia(c) })),
    setCompetencia: (c: string) => { guardarCompetenciaDoDp(c); mudarParam('competencia', c); },
    resumo: aba === 'resumo',
    /** o submenu das Obrigações: cada parte com quantos clientes ainda faltam nela */
    parte: parte ? parte.id : null,
    partes: partes.map(p => {
      const n = filtradas.filter(c => faltaNa(c, p)).length;
      return { valor: p.id, rotulo: p.rotulo + (n ? ' · ' + n : '') };
    }),
    setParte: (p: ParteDoDp) => mudarParam('parte', p === partes[0].id ? '' : p),
    tituloDaParte: parte ? parte.rotulo : 'Obrigações do mês',
    /** os grupos do cabeçalho (Folha, eSocial, Guias, REINF, Entrega), na ordem das colunas, e a primeira coluna de cada um */
    // a Entrega com a coluna Onde (como chega ao cliente)
    gruposDeColunas: partes.map(p => ({ rotulo: p.rotulo, colunas: p.obrigacoes.length + (p.id === 'entrega' ? 1 : 0) })),
    primeiras: new Set(partes.map(p => p.obrigacoes[0])),
    /** quantos clientes ainda faltam nesta parte */
    faltam: linhasDaParte.filter(c => !c.concluida).length,
    // os painéis coloridos (Sávio, 07/10/2026: "painéis coloridos para os totais de clientes, totais de concluídos, totais
    // de pendentes"; 08/10: "quero que colora todos"): o tom diz o que é (azul o total, verde o feito, amarelo o que falta,
    // o vermelho do nads a folha; laranja o pró-labore, roxo o sem movimento, ciano a REINF)
    numeros: [
      { rotulo: 'Clientes', valor: filtradas.length, dica: '', tom: 'info' },
      { rotulo: 'Concluídos', valor: concluidas, dica: comMovimento ? Math.round((concluidas / comMovimento) * 100) + '% dos com movimento' : '', tom: 'ok' },
      { rotulo: 'Pendentes', valor: contagemDash.pendente + contagemDash.atrasada, dica: contagemDash.atrasada ? contagemDash.atrasada + ' atrasados' : '', tom: 'aviso' },
      { rotulo: 'Com folha', valor: filtradas.filter(c => c.movimento === 'Folha').length, dica: '', tom: 'marca' },
      { rotulo: 'Pró-labore', valor: filtradas.filter(c => c.movimento === 'Pró-Labore').length, dica: '', tom: 'laranja' },
      { rotulo: 'Sem movimento', valor: contagemDash.sem, dica: '', tom: 'roxo' },
      // a REINF (21/10/2026: "fica como 19 sendo que não marcou nada"): antes contava quem TEM a REINF e parecia feito;
      // agora as transmitidas, de quantas há
      { rotulo: 'REINF transmitidas', valor: reinf.feitas, dica: 'de ' + reinf.total + ' com REINF', tom: 'ciano' },
    ] as { rotulo: string; valor: number; dica: string; tom: TomDoNumero }[],
    /** o dashboard do Resumo no padrão do Certificados (Savio, 15/10/2026) */
    dash: {
      contagem: contagemDash,
      situacao: situacaoEscolhida, parte: parteEscolhida,
      escolherSituacao: (s: SituacaoDoDash) => { setParteEscolhida(null); setSituacaoEscolhida(x => (x === s ? null : s)); },
      escolherParte: (p: string) => { setSituacaoEscolhida(null); setParteEscolhida(x => (x === p ? null : p as ParteDoDp)); },
      /** as barras: quantos clientes ainda faltam em cada parte da rotina */
      porParte: partes.map(p => ({ id: p.id, rotulo: p.rotulo, faltam: filtradas.filter(c => faltaNa(c, p)).length })),
      atencao,
      diasAteFechar,
      tituloDaLista: escolhida ? 'Faltam em ' + escolhida.rotulo : situacaoEscolhida ? ROTULO_DASH[situacaoEscolhida] : 'Ainda faltam',
      lista: daLista.map(c => {
        const tem = c.obrigacoes.filter(o => o.estado !== 'nao-tem');
        return { chave: c.chave, codigo: c.codigo, nome: c.nomeNaTela, responsavel: c.responsavelNome, feitas: tem.filter(o => o.estado === 'feita').length, total: tem.length, situacao: daSituacao.get(c.chave) as SituacaoDoDash, rotuloDaSituacao: c.situacao };
      }),
    },
    barras: [
      { titulo: 'Por responsável', linhas: contar(filtradas.map(c => c.responsavelNome)) },
      { titulo: 'Enquadramento', linhas: contar(filtradas.map(c => c.enquadramento)) },
      { titulo: 'Movimento', linhas: contar(filtradas.map(c => c.movimento)) },
    ],
    progresso: responsaveis.map(r => {
      const deles = filtradas.filter(c => c.responsavelNome === r);
      const feitos = deles.filter(c => c.concluida).length;
      return { nome: r, total: deles.length, feitos, pct: deles.length ? Math.round((feitos / deles.length) * 100) : 0, parados: deles.filter(c => c.parada).length };
    }).filter(r => r.total > 0 && noProgresso(r.nome)),
    colunas: ordem.map(id => coluna[id]).filter(o => !parte || parte.obrigacoes.includes(o.id)),
    grupos: agrupar === 'nenhum'
      ? [{ nome: '', linhas: linhasDaParte, feitas: 0 }]
      : [...new Set(linhasDaParte.map(chaveDoGrupo))].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(nome => {
        const linhas = linhasDaParte.filter(c => chaveDoGrupo(c) === nome);
        return { nome, linhas, feitas: linhas.filter(c => c.concluida).length };
      }),
    quantas: linhasDaParte.length,
    filtros: {
      busca, setBusca, responsavel, setResponsavel, movimento, setMovimento, enquadramento, setEnquadramento,
      status, setStatus, agrupamento, setAgrupamento, agrupar, setAgrupar,
      /** o Status no 13º: os mesmos, sem a contagem do mês (a do 13º é outra) e sem o Nada no mês */
      statusDoDecimo: [{ valor: 'pendentes', rotulo: 'Pendentes' }, ...(['nao-iniciada', 'em-andamento', 'parada', 'concluida'] as const).map(id => ({ valor: id, rotulo: t.ROTULO_SITUACAO_GERAL[id] }))],
      /** todos os filtros, para a lista do 13º */
      doDecimo: {
        busca, responsavel, status, movimento, enquadramento, entrega, agrupamento,
        passaNaReinf: (c: { codigo: number; reinfAutorizada: boolean }) => {
          const x = todas.find(y => y.codigo === c.codigo);
          return (!filtroReinfDoDecimo.length || filtroReinfDoDecimo.includes((x ? rotuloDaReinf(x) : null) ?? ''))
            && (!respFiscal.length || (!!x?.fiscal && respFiscal.includes(x.fiscal.chave)));
        },
        documentoDe: (codigo: number) => documentos.get(codigo) || '',
      },
      /** as opções do Status, com quantos clientes em cada (Pendentes = tudo o que não está concluído) */
      statusOpcoes: [
        { valor: 'pendentes', rotulo: 'Pendentes (' + todas.filter(c => !c.concluida).length + ')' },
        ...(['nao-iniciada', 'em-andamento', 'parada', 'concluida', 'nada'] as const).map(id => ({
          valor: id, rotulo: (id === 'nada' ? 'Nada no mês' : t.ROTULO_SITUACAO_GERAL[id]) + ' (' + todas.filter(c => c.situacaoId === id).length + ')',
        })),
      ],
      responsaveis,
      movimentos: contar(todas.map(c => c.movimento)).map(x => x.rotulo),
      enquadramentos: contar(todas.map(c => c.enquadramento)).map(x => x.rotulo),
      agrupamentos: contar(todas.map(c => c.agrupamento).filter(Boolean)).map(x => x.rotulo).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      entrega, setEntrega, reinf: filtroReinf, setReinf: setFiltroReinf, opcoesDaReinf: [REINF_TRANSMITIDA, REINF_NAO_TRANSMITIDA],
      /** o responsável fiscal (pelo uid), com quantas REINF não transmitidas cada um tem */
      respFiscal, setRespFiscal, fiscais: cobranca.ligada ? opcoesDoFiscal(todas.map(c => ({ fiscal: c.fiscal, pendente: rotuloDaReinf(c) === REINF_NAO_TRANSMITIDA }))) : [],
      /** o "Não transmitidas" do topo da tabela: o mesmo filtro REINF, só com a não transmitida */
      naoTransmitidas: filtroReinf.length === 1 && filtroReinf[0] === REINF_NAO_TRANSMITIDA,
      quantasNaoTransmitidas: todas.filter(c => rotuloDaReinf(c) === REINF_NAO_TRANSMITIDA).length,
      alternarNaoTransmitidas: () => setFiltroReinf(r => (r.length === 1 && r[0] === REINF_NAO_TRANSMITIDA ? [] : [REINF_NAO_TRANSMITIDA])),
      entregas: contar(todas.map(c => c.entrega).filter(Boolean)).map(x => x.rotulo),
      algum: !!(busca || responsavel.length || movimento.length || enquadramento.length || status.length || agrupamento.length || entrega.length || filtroReinf.length || respFiscal.length),
      limpar: () => { setBusca(''); setResponsavel([]); setMovimento([]); setEnquadramento([]); setStatus([]); setAgrupamento([]); setEntrega([]); setFiltroReinf([]); setRespFiscal([]); },
    },
    /** a tabela que está na tela (com os filtros e a ordem dela), em Excel (Vitor, 07/10/2026) */
    exportar() {
      const ROTULO: Record<EstadoDaObrigacao, string> = { 'nao-tem': '—', 'a-fazer': 'A fazer', feita: 'Feita', parada: 'Parada' };
      const cols = ordem.map(id => coluna[id]);
      const agrupado = agrupar !== 'nenhum';
      const linhas = (agrupar === 'nenhum' ? [{ nome: '', linhas: linhasDaParte }] : [...new Set(linhasDaParte.map(chaveDoGrupo))]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')).map(nome => ({ nome, linhas: linhasDaParte.filter(c => chaveDoGrupo(c) === nome) })))
        .flatMap(g => g.linhas.map(c => [
          ...(agrupado ? [g.nome] : []), c.codigo, c.nomeNaTela, c.documentoNaTela, c.movimento, c.responsavelNome, c.ex?.valores?.folha ?? null,
          ...cols.map(col => ROTULO[c.obrigacoes.find(o => o.id === col.id)?.estado || 'nao-tem']), c.entrega, c.situacao,
        ]));
      const cabecalho = [...(agrupado ? [agrupar === 'responsavel' ? 'Responsável (grupo)' : 'Agrupamento'] : []), 'Cód.', 'Cliente', 'CNPJ/CPF', 'Movimento', 'Responsável', 'Folha do mês',
        ...cols.map(col => col.nome), 'Onde', 'Situação'];
      return { bytes: t.planilhaXlsx('Obrigações ' + competencia.slice(5, 7) + '-' + competencia.slice(0, 4), cabecalho, linhas), nome: 'DP obrigações ' + competencia + '.xlsx' };
    },
    /** o Cobrar da REINF: um cliente, ou todas as pendentes que a tabela mostra (com os filtros) */
    reinf: {
      ligada: cobranca.ligada, prazo: cobranca.prazo,
      /** o Lembrar REINF (14/12/2026): todas as empresas da competência com a REINF não transmitida (sem os filtros da tabela) */
      pendentes: cobranca.ligada ? todas.filter(c => c.reinfPendente).length : 0,
      linhas: () => cobranca.linhasDoLembrete(todas),
      cobrarEstas: (codigos: readonly number[]) => cobranca.cobrarEstas(todas.filter(c => codigos.includes(c.codigo))),
    },
    /** a bolinha da obrigação: a fazer → feita; feita → volta a fazer (grava com quem e quando, como o executor) */
    /** o total da folha do mês que o DP informou (o Fiscal vê ao lado do faturamento; Vitor, 07/10/2026) */
    folhaDe: (codigo: number): number | null => todas.find(x => x.codigo === codigo)?.ex?.valores?.folha ?? null,
    /** o DP informa o total da folha do mês do cliente (fica na execução do DP: valores.folha) */
    informarFolha(codigo: number, valor: number) {
      if (!carregada || !doDp.carregado) return;
      const c = todas.find(x => x.codigo === codigo);
      if (!c) return;
      const ex = c.ex || t.execucaoNova(c.nomeNaTela, c.codigo, competencia, 'dp');
      const r = t.informarValor(ex, 'dp-folha', 'folha', valor, op.nome, new Date());
      repo.gravar(r.execucao, r.evento);
    },
    alternar(codigo: number, etapa: string) {
      if (!carregada || !doDp.carregado) return;
      const c = todas.find(x => x.codigo === codigo);
      const o = c?.obrigacoes.find(x => x.etapa === etapa);
      // a REINF só o Fiscal marca (ao transmitir); no DP é só leitura
      if (!c || !o || o.estado === 'nao-tem' || etapa === 'dp-reinf') return;
      const ex = c.ex || t.execucaoNova(c.nomeNaTela, c.codigo, competencia, 'dp');
      const r = o.estado === 'feita' ? t.voltarPara(ex, etapa, op.nome, new Date()) : t.fazer(ex, etapa, op.nome, new Date());
      repo.gravar(r.execucao, r.evento);
    },
  };
}

export type VmPainelDoDp = ReturnType<typeof usePainelDoDp>;
