// ViewModel do Lançatudo aberto numa empresa: as linhas do extrato do mês (o que o Extrator já leu) com a contrapartida,
// as regras da empresa e a saída para o Alterdata. As regras do negócio são do core (lancatudo); aqui só junta os dados
// (Extrator, Cadastro e o próprio Lançatudo no banco), guarda o que a pessoa faz e prepara o que a View mostra.
import { creditor, extrator, formatos, lancatudo as lt, type empresas, type tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useState } from 'react';
import { nomeDoLote } from '../../../../comum/importarNoAlterdata';
import { usePastaDeSaida } from '../../../../comum/usePastaDeSaida';
import type { Salvo } from '../../../../comum/pastaDeSaida';
import { useOperador } from '../../casca/operador';
import { repoDoExtrator, useExtratorDaEmpresa } from '../../dados/extrator';
import { repoDoCadastro } from '../../dados/fonte';
import { useCadastro, useRepoLancatudo } from '../../dados/repo';
import type { EmpresaDoLancatudo } from './useLancatudo';

export type FiltroDasLinhas = 'todas' | 'revisar' | 'conciliadas' | 'fora';

export const ROTULO_SITUACAO: Record<lt.SituacaoDaLinha, string> = {
  conciliada: 'Conciliada', sugerida: 'Sugerida', pendente: 'Sem conta', ignorada: 'Fora', 'no-razao': 'No razão',
};
export const ROTULO_ORIGEM: Record<lt.OrigemDaConta, string> = {
  pessoa: 'Escolhida na linha', regra: 'Pela regra', lembrada: 'Aprendida do favorecido', razao: 'Sugerida pelo razão (confirme)',
  lancada: 'Já está no razão do mês (o mesmo valor no mesmo dia)',
};
export const ROTULO_SENTIDO: Record<lt.SentidoDaRegra, string> = { entrada: 'Entrou no banco', saida: 'Saiu do banco', ambos: 'Entrou ou saiu' };
export const ROTULO_TIPO: Record<lt.TipoDaRegra, string> = { historico: 'Texto do histórico', favorecido: 'Favorecido (nome ou CPF/CNPJ)' };

/** A regra no formulário (id null = nova). */
export interface RegraNoFormulario extends lt.DadosDaRegra { id: string | null }

const regraVazia = (): RegraNoFormulario => ({ id: null, tipo: 'historico', expressao: '', sentido: 'saida', conta: '', comHistoricoDoExtrato: true, historico: '', codHistorico: '', descricao: '', banco: '' });

/** O nome do banco sem o "C/ MOVIMENTO" (ou "CONTA MOVIMENTO") do fim. */
const nomeCurtoDoBanco = (doPlano: string, doCadastro: string) => (doPlano.replace(/\s*[-–]?\s*(C\/\s*|CONTA\s+)MOVIMENTO\s*$/i, '').trim() || doCadastro);

/** como o "Exportado em…" diz para onde foi (o .xls não diz nada: é o de sempre) */
const DESTINO_DA_SAIDA: Record<string, string> = { conferencia: ' (Simples Conferência)', alterdata: ' (importado no Alterdata)', sci: ' (planilha do SCI)', lancamentos: ' (enviado aos Lançamentos do SCI)' };

const dataBR = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const rotuloDoMes = (c: string) => MESES[Number(c.slice(5, 7)) - 1] + ' de ' + c.slice(0, 4);

/**
 * planoDeFora: o plano no lugar do plano do Cadastro (o Extratudo dentro do minimum: o plano do SCI da empresa, 25/11/2026), para
 * as contas serem as mesmas dos Lançamentos do SCI
 */
export function useRegistroDoLancatudo(empresa: EmpresaDoLancatudo, competencia: string, bancoEscolhido: string | null, razaoDoServidor: readonly tarefas.LancamentoDoRobo[] | null = null,
  planoDeFora: readonly empresas.cadastro.ContaDoPlano[] | null = null) {
  const { operador } = useOperador();
  const quem = operador?.nome || '';
  const { aviso } = useRetorno();
  // a pasta do computador onde o .xls e a Simples Conferência são gravados direto (17/12/2026), sem a janela de salvar
  const pastaDeSaida = usePastaDeSaida('infinitus');
  const nome = empresa.nome;

  const e = useExtratorDaEmpresa(nome);
  const extratorChegou = repoDoExtrator().carregada(nome);
  const cad = useCadastro(nome, empresa.codigo);
  const repo = useRepoLancatudo();
  const cfg = repo.config(nome);
  const mesNoBanco = repo.mes(nome, competencia);

  const { bancos, primeiro } = useMemo(() => extrator.bancosDaEmpresaNa(e, cad.carregada ? cad.cadastro : null, empresa.codigo, competencia),
    [e, cad.carregada, cad.cadastro, empresa.codigo, competencia]);
  const banco = bancos.find(b => b.id === bancoEscolhido) || bancos[0];
  // o código contábil da conta bancária: o do Cadastro; sem ele, o escolhido aqui (18/11/2026: "tem que ter como configurar por aqui as contas")
  const contaDoCadastro = cad.cadastro.bancos?.find(b => b.id === banco.id)?.contaContabil || '';
  const contaDoBanco = lt.contaDoBancoNaConfig(cfg.config, banco.id, contaDoCadastro);
  const plano = useMemo(() => planoDeFora?.length ? planoDeFora : cad.plano?.contas.length ? cad.plano.contas : null, [planoDeFora, cad.plano]);
  const contasDoPlano = useMemo((): { codigo: string; nome: string }[] => (plano || []).filter(c => !c.sintetica).map(c => ({ codigo: c.codigo, nome: c.nome })), [plano]);
  const nomeDaConta = (codigo: string) => plano?.find(c => c.codigo === codigo)?.nome || '';

  // o razão do Alterdata do servidor (19/11/2026: o Atualizar), quando já chegou, toma o lugar do razão do Extrator no mês
  const dados = useMemo(() => {
    const doExtrator = lt.dadosDoBanco(e, banco.id, primeiro, competencia);
    return razaoDoServidor && contaDoBanco ? lt.comRazaoDoServidor(doExtrator, lt.razaoDaContaDoServidor(razaoDoServidor, contaDoBanco, competencia)) : doExtrator;
  }, [e, banco.id, primeiro, competencia, razaoDoServidor, contaDoBanco]);
  const decisoes = mesNoBanco.mes.decisoes[banco.id];
  // os meses com extrato deste banco (a tela vazia oferece, quando o mês escolhido não tem; os 6 mais novos)
  const mesesComExtrato = useMemo(() => lt.mesesComExtrato(e, banco.id, primeiro).filter(m => m !== competencia).slice(0, 6)
    .map(m => ({ valor: m, rotulo: rotuloDoMes(m) })), [e, banco.id, primeiro, competencia]);
  // os comprovantes do banco no mês (18/11/2026): casam com as linhas e ajudam a achar a conta
  const comprovantes = mesNoBanco.mes.comprovantes?.[banco.id];
  const linhas = useMemo(() => lt.montarRegistro({ dados, banco: banco.id, contaDoBanco, config: cfg.config, decisoes: decisoes || {}, plano, comprovantes: comprovantes || [] }),
    [dados, banco.id, contaDoBanco, cfg.config, decisoes, plano, comprovantes]);
  const totais = useMemo(() => lt.totaisDoRegistro(linhas), [linhas]);

  // ---- filtro, busca e seleção
  // como no LCDPR: Todos, Só REVISAR (sem conta ou sugerida) e Fora (no razão ou tirada da exportação)
  const [filtro, setFiltro] = useState<FiltroDasLinhas>('todas');
  const [busca, setBusca] = useState('');
  const [selecionadas, setSelecionadas] = useState<ReadonlySet<string>>(new Set());
  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return linhas.filter(l => {
      const passa = filtro === 'todas' || (filtro === 'revisar' ? l.situacao === 'pendente' || l.situacao === 'sugerida'
        : filtro === 'conciliadas' ? l.situacao === 'conciliada' : l.situacao === 'ignorada' || l.situacao === 'no-razao');
      if (!passa) return false;
      if (!b) return true;
      return l.historicoDoBanco.toLowerCase().includes(b) || l.historico.toLowerCase().includes(b) || (l.conta || '').includes(b)
        || l.nomeDaConta.toLowerCase().includes(b) || extrator.valorBR(Math.abs(l.valor)).includes(b);
    });
  }, [linhas, filtro, busca]);
  const marcar = (chave: string) => setSelecionadas(s => { const n = new Set(s); if (n.has(chave)) n.delete(chave); else n.add(chave); return n; });
  const todasMarcadas = visiveis.length > 0 && visiveis.every(l => selecionadas.has(l.chave));
  const marcarVisiveis = (sim: boolean) => setSelecionadas(sim ? new Set(visiveis.map(l => l.chave)) : new Set());
  const marcarRevisar = () => setSelecionadas(new Set(linhas.filter(l => l.situacao === 'pendente' || l.situacao === 'sugerida').map(l => l.chave)));

  // ---- a linha aberta na janela
  const [aberta, setAberta] = useState<string | null>(null);
  const linhaAberta = aberta ? linhas.find(l => l.chave === aberta) || null : null;

  // ---- gravar
  const pronto = extratorChegou && cad.carregada && cfg.carregada && mesNoBanco.carregado;
  // o resumo do mês desta conta para o painel da lista de empresas (17/12/2026): grava só quando os números mudam
  const resumoGuardado = empresa.codigo != null ? repo.resumos(competencia).porEmpresa.get(empresa.codigo)?.[banco.id] : undefined;
  const exportacaoDoResumo = mesNoBanco.mes.exportacoes.filter(x => x.banco === banco.id).sort((a, b) => b.em.localeCompare(a.em))[0];
  useEffect(() => {
    if (!pronto || empresa.codigo == null || !repo.resumos(competencia).carregado) return;
    const prontas = totais.conciliadas + totais.ignoradas + totais.noRazao;
    const g = resumoGuardado;
    if (g && g.linhas === totais.linhas && g.pendentes === totais.pendentes && g.prontas === prontas && (g.exportadoEm || '') === (exportacaoDoResumo?.em || '')) return;
    if (!g && !totais.linhas) return;
    repo.salvarResumo(competencia, empresa.codigo, banco.id, {
      linhas: totais.linhas, pendentes: totais.pendentes, prontas, em: new Date().toISOString(),
      ...(exportacaoDoResumo ? { exportadoEm: exportacaoDoResumo.em, exportadoPor: exportacaoDoResumo.por } : {}),
    }).catch(() => undefined);
  }, [pronto, empresa.codigo, competencia, banco.id, totais, resumoGuardado, exportacaoDoResumo, repo]);
  const falhou = (err: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para salvar', texto: (err as Error).message });
  const salvarMes = (m: lt.MesDoLancatudo) => { repo.salvarMes(nome, m).catch(falhou); };
  // o mês e as regras de AGORA, lidos do repositório na hora de gravar (17/12/2026): quem grava depois de um tempo (o plano
  // aberto, a leitura de arquivos, a resposta do robô) não regrava o mês do render antigo e não apaga o que entrou no meio
  // (os comprovantes gravados, a mudança de outra pessoa pelo onSnapshot)
  const mesAgora = () => repo.mes(nome, competencia).mes;
  const configAgora = () => repo.config(nome).config;
  /** guarda os comprovantes lidos; devolve quantos entraram (os repetidos ficam fora) */
  const guardarComprovantes = (novos: readonly lt.ComprovanteDoLancatudo[]): number => {
    if (!pronto || !novos.length) return 0;
    // o mês de agora (a leitura dos arquivos demora: alguém pode ter mexido enquanto isso)
    const r = lt.adicionarComprovantes(mesAgora(), banco.id, novos);
    if (r.entraram) salvarMes(r.mes);
    return r.entraram;
  };
  const salvarConfig = (c: lt.ConfigDoLancatudo) => { repo.salvarConfig(nome, c).catch(falhou); };
  // a conta da aplicação automática do banco (17/12/2026, como o Mister): duas regras deste banco, a aplicação (sai com APLIC) e o
  // resgate (entra com RESG), as duas para a conta da aplicação; trocar a conta troca as duas, apagar tira
  const APLICACAO = 'Aplicação automática';
  const regrasDaAplicacao = cfg.config.regras.filter(r => r.banco === banco.id && (r.descricao || '').startsWith(APLICACAO));
  const contaDaAplicacao = regrasDaAplicacao[0]?.conta || '';
  function definirAplicacao(digitada: string) {
    const conta = digitada.replace(/\D/g, '');
    if (conta === contaDaAplicacao) return;
    const p = conta ? problemaDaContraPartida(conta) : null;
    if (p) { aviso({ tom: 'erro', titulo: 'Conta não aceita', texto: p }); return; }
    let c = lt.excluirRegras(configAgora(), regrasDaAplicacao.map(r => r.id));
    if (conta) {
      const base = { tipo: 'historico' as const, banco: banco.id, conta, comHistoricoDoExtrato: false, codHistorico: '' };
      c = lt.criarRegra(c, { ...base, descricao: APLICACAO + ' (aplicação)', expressao: 'APLIC', sentido: 'saida', historico: 'Aplicação financeira' }, agora(), quem);
      c = lt.criarRegra(c, { ...base, descricao: APLICACAO + ' (resgate)', expressao: 'RESG', sentido: 'entrada', historico: 'Resgate de aplicação financeira' }, agora(), quem);
    }
    salvarConfig(c);
    aviso({ tom: 'ok', titulo: conta ? 'Aplicação automática' : 'Aplicação tirada', texto: conta ? 'Aplicações e resgates de ' + banco.nome + ' vão para a conta ' + conta + '.' : 'As duas regras da aplicação saíram.' });
  }
  const agora = () => new Date();

  /**
   * O problema da conta escolhida para a linha ou para a regra: a do plano e, desde 17/12/2026, a conta do próprio banco (D banco /
   * C banco não é lançamento; o Registro já deixa a linha pendente, aqui o aviso vem na hora de escolher)
   */
  const problemaDaContraPartida = (conta: string): string | null =>
    (conta && contaDoBanco && conta === contaDoBanco ? 'A conta ' + conta + ' é a do próprio banco: escolha a contrapartida.' : null) || lt.problemaDaConta(conta, plano);

  /** O código digitado ou escolhido ("10503" ou "10503 — Banco Sicoob") e o que está errado nele. */
  function contaValida(texto: string): { conta: string; problema: string | null } {
    const conta = (texto.match(/^\s*(\d+)/) || [])[1] || '';
    if (!conta) return { conta: '', problema: 'Informe o código reduzido da conta (só números).' };
    return { conta, problema: problemaDaContraPartida(conta) };
  }

  function escolherConta(chaves: readonly string[], texto: string): boolean {
    if (!pronto) return false;
    const { conta, problema } = contaValida(texto);
    if (problema) { aviso({ tom: 'erro', titulo: 'Conta não aceita', texto: problema }); return false; }
    const alvo = linhas.filter(l => chaves.includes(l.chave));
    if (!alvo.length) return false;
    const r = lt.escolherConta(mesAgora(), configAgora(), banco.id, alvo, conta, agora(), quem);
    salvarMes(r.mes);
    salvarConfig(r.config);
    setSelecionadas(new Set());
    return true;
  }

  /** Confirma as sugeridas (as marcadas, ou todas): cada uma com a conta que o razão sugeriu, e o nads aprende. */
  function confirmarSugeridas() {
    if (!pronto) return;
    const alvo = linhas.filter(l => l.situacao === 'sugerida' && (!selecionadas.size || selecionadas.has(l.chave)));
    if (!alvo.length) return;
    let mes = mesAgora(), config = configAgora();
    for (const l of alvo) {
      const r = lt.escolherConta(mes, config, banco.id, [l], l.conta as string, agora(), quem);
      mes = r.mes; config = r.config;
    }
    salvarMes(mes);
    salvarConfig(config);
    setSelecionadas(new Set());
    aviso({ tom: 'ok', titulo: alvo.length + (alvo.length === 1 ? ' linha confirmada' : ' linhas confirmadas') });
  }

  /** O OK da linha (o do Xero): a sugerida vira escolhida (e o nads aprende); sem conta, abre o plano. */
  function confirmar(l: lt.LinhaDoRegistro) {
    if (!l.conta || l.problema) { abrirPlano([l.chave]); return; }
    escolherConta([l.chave], l.conta);
  }

  const mudarLinha = (f: (m: lt.MesDoLancatudo) => lt.MesDoLancatudo) => { if (pronto) salvarMes(f(mesAgora())); };
  const removerConta = (chave: string) => mudarLinha(m => lt.removerConta(m, banco.id, chave, agora(), quem));
  const voltarAoAutomatico = (chave: string) => mudarLinha(m => lt.voltarAoAutomatico(m, banco.id, chave));
  const editarHistorico = (chave: string, h: string) => mudarLinha(m => lt.editarHistorico(m, banco.id, chave, h, agora(), quem));
  /**
   * Tira (ou volta) as linhas da exportação. Só as chaves das linhas que existem neste banco e mês (17/12/2026: a seleção de outro
   * banco não grava decisão aqui); a seleção só é limpa quando a ação veio da barra dos selecionados (daSelecao), não da janela da
   * linha.
   */
  const ignorar = (chaves: readonly string[], sim: boolean, daSelecao = false) => {
    const existem = new Set(linhas.map(l => l.chave));
    const validas = chaves.filter(k => existem.has(k));
    if (validas.length) mudarLinha(m => validas.reduce((x, k) => lt.ignorarLinha(x, banco.id, k, sim, agora(), quem), m));
    if (daSelecao) setSelecionadas(new Set());
  };

  // ---- regras
  const [regra, setRegra] = useState<RegraNoFormulario | null>(null);
  const problemaDaRegra = regra ? lt.problemaDaRegra(regra) || problemaDaContraPartida(regra.conta.trim()) : null;
  const linhasDaRegra = useMemo(() => {
    const n: Record<string, number> = {};
    for (const l of linhas) if (l.regra) n[l.regra] = (n[l.regra] || 0) + 1;
    return n;
  }, [linhas]);
  /** As linhas do mês que a regra do formulário pega (para a pessoa ver antes de gravar). */
  /** As linhas deste mês que a regra do formulário pega (a janela mostra as primeiras, para ver o efeito antes de gravar). */
  const linhasQueCasam = useMemo(() => (regra && regra.expressao.trim()
    ? linhas.filter(l => lt.regraCasa({ ...regra, id: '', criadaEm: '', por: '', conta: regra.conta || '0' }, { historico: l.historicoDoBanco, valor: l.valor }, banco.id))
    : []), [regra, linhas, banco.id]);
  const casamDaRegra = linhasQueCasam.length;
  const exemplosDaRegra = linhasQueCasam.slice(0, 5).map(l => ({ chave: l.chave, data: dataBR(l.data).slice(0, 5), historico: l.historicoDoBanco, valor: extrator.valorBR(Math.abs(l.valor)), entrada: l.valor > 0 }));

  function novaRegra(linha?: lt.LinhaDoRegistro) {
    // as regras são por banco (18/11/2026: "as regras são por banco", como no Mister): a nova já vem da conta bancária aberta
    const base = { ...regraVazia(), banco: banco.id };
    if (!linha) { setRegra(base); return; }
    setRegra({ ...base, ...lt.regraSugerida({ historico: linha.historicoDoBanco, valor: linha.valor }), conta: linha.conta || '' });
  }
  function editarRegra(id: string) {
    const r = cfg.config.regras.find(x => x.id === id);
    if (r) setRegra({ ...regraVazia(), ...r, id: r.id, historico: r.historico || '', codHistorico: r.codHistorico || '', descricao: r.descricao || '', banco: r.banco || '' });
  }
  function salvarRegra() {
    if (!regra || problemaDaRegra || !pronto) return;
    const { id, ...dadosDaRegra } = regra;
    const c = id ? lt.editarRegra(configAgora(), id, dadosDaRegra, quem, agora()) : lt.criarRegra(configAgora(), dadosDaRegra, agora(), quem);
    salvarConfig(c);
    setRegra(null);
    aviso({ tom: 'ok', titulo: id ? 'Regra alterada' : 'Regra criada', texto: casamDaRegra ? casamDaRegra + (casamDaRegra === 1 ? ' linha deste mês' : ' linhas deste mês') + ' com ela' : undefined });
  }
  function excluirRegra(id: string) {
    if (!pronto) return;
    salvarConfig(lt.excluirRegras(configAgora(), [id]));
    if (regra?.id === id) setRegra(null);
  }
  const esquecer = (chave: string) => { if (pronto) salvarConfig(lt.esquecerLembrada(configAgora(), chave)); };
  const lembradas = useMemo(() => Object.entries(cfg.config.lembradas).map(([chave, l]) => ({ chave, ...l, nome: nomeDaConta(l.conta), sentido: chave.startsWith('e:') ? 'Entrou' : 'Saiu' }))
    .sort((a, b) => b.em.localeCompare(a.em)), [cfg.config.lembradas, plano]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- o plano de contas em árvore (como no eContador): quem abre diz o que fazer com a conta escolhida
  const linhasDoPlano = useMemo(() => lt.linhasDoPlano(plano || []), [plano]);
  // guarda só a intenção (quais linhas, o banco ou a regra), não um fechamento com o mês do render em que o plano abriu
  // (17/12/2026): a escolha é resolvida no escolherNoPlano, com o estado de agora
  const [escolhendo, setEscolhendo] = useState<{ conta: string | null; quantas: number; para: { linhas: readonly string[] } | 'banco' | 'regra' } | null>(null);
  /** Para as linhas (uma ou as marcadas): a conta escolhida vai direto para elas. */
  const abrirPlano = (chaves: readonly string[]) => {
    const uma = chaves.length === 1 ? linhas.find(l => l.chave === chaves[0]) : null;
    setEscolhendo({ conta: uma?.conta || null, quantas: chaves.length, para: { linhas: [...chaves] } });
  };
  /**
   * A conta contábil do banco (25/11/2026: "Linka as contas do banco"): fica no Lançatudo e, quando a conta bancária está no
   * Cadastro, nele também. O Cadastro vale mais que a do Lançatudo, então sem isso a escolha daqui não mudava nada numa conta
   * que já tinha código lá; e o Extrator, o Creditor e as etapas do Contábil passam a ver o mesmo código.
   */
  const gravarContaDoBanco = (codigo: string) => {
    if (!pronto) return;
    salvarConfig(lt.definirContaDoBanco(configAgora(), banco.id, codigo));
    // o Cadastro de agora (17/12/2026), não o do render em que o plano abriu
    const cadastro = repoDoCadastro().cadastro(nome, empresa.codigo);
    const doCadastro = cadastro.bancos;
    if (doCadastro?.some(b => b.id === banco.id && (b.contaContabil || '') !== codigo)) {
      void cad.salvar({ ...cadastro, bancos: doCadastro.map(b => (b.id === banco.id ? { ...b, contaContabil: codigo } : b)) });
    }
  };
  const abrirPlanoDoBanco = () => setEscolhendo({ conta: contaDoBanco || null, quantas: 0, para: 'banco' });
  const abrirPlanoDaRegra = () => setEscolhendo({ conta: regra?.conta || null, quantas: 0, para: 'regra' });
  const escolherNoPlano = (codigo: string) => {
    const alvo = escolhendo;
    setEscolhendo(null);
    if (!alvo) return;
    if (alvo.para === 'banco') gravarContaDoBanco(codigo);
    else if (alvo.para === 'regra') setRegra(r => (r ? { ...r, conta: codigo } : r));
    else escolherConta(alvo.para.linhas, codigo);
  };

  /** O Gravar da janela da linha (a conta, o histórico e o histórico padrão de uma vez). */
  /**
   * O Gravar da janela da linha: a linha e, se pedido, a regra para os próximos meses (18/11/2026: "quando eu clicar em uma opção
   * de gravar uma regra quando não bater, para que não ocorra mais"), num salvamento só (as regras e o que foi aprendido estão no
   * mesmo documento).
   */
  function gravarLinha(l: lt.LinhaDoRegistro, r: lt.RascunhoDaLinha, regraNova?: lt.DadosDaRegra): boolean {
    if (!pronto) return false;
    const conta = r.conta.trim();
    const problema = (conta ? problemaDaContraPartida(conta) : null)
      || (r.partidas || []).map(x => (x.conta.trim() ? problemaDaContraPartida(x.conta.trim()) : null)).find(Boolean) || null;
    if (problema) { aviso({ tom: 'erro', titulo: 'Conta não aceita', texto: problema }); return false; }
    if (regraNova) {
      const p = lt.problemaDaRegra(regraNova);
      if (p) { aviso({ tom: 'erro', titulo: 'A regra não foi criada', texto: p }); return false; }
    }
    const mesAntes = mesAgora(), configAntes = configAgora();
    const x = lt.gravarLinha(mesAntes, configAntes, banco.id, l, r, agora(), quem);
    const config = regraNova ? lt.criarRegra(x.config, { ...regraNova, banco: banco.id }, agora(), quem) : x.config;
    if (x.mes !== mesAntes) salvarMes(x.mes);
    if (config !== configAntes) salvarConfig(config);
    if (regraNova) aviso({ tom: 'ok', titulo: 'Regra criada', texto: 'Nos próximos meses, "' + regraNova.expressao + '" vai para a conta ' + regraNova.conta + '.' });
    return true;
  }

  // ---- saída
  // o mês inteiro conciliado (17/12/2026, decisão do dono): sem o código contábil do banco, com linha sem conta ou com sugerida
  // pelo razão ainda não confirmada, nada sai (.xls, Importar no Alterdata, Baixar para o SCI, Enviar aos Lançamentos); a
  // Simples Conferência continua saindo. As sugeridas não vão mais "sem confirmar". Com o mês ainda chegando do banco, também não.
  const paraExportar = useMemo(() => lt.lancamentosParaImportar(linhas), [linhas]);
  const linhasParaExportar = useMemo(() => lt.linhasParaExportar(linhas), [linhas]);
  const semCodigoDoBanco = 'Falta o código contábil da conta ' + banco.nome + (banco.conta ? ' ' + banco.conta : '') + ': escolha no aviso em cima.';
  const faltam = [
    totais.pendentes ? totais.pendentes + ' sem conta' : '',
    totais.sugeridas ? totais.sugeridas + (totais.sugeridas === 1 ? ' sugerida pelo razão não confirmada' : ' sugeridas pelo razão não confirmadas') : '',
  ].filter(Boolean).join(' e ');
  const motivoSemExportar = !pronto ? 'Ainda carregando o mês…' : !contaDoBanco ? semCodigoDoBanco
    : faltam ? 'Só exporta com o mês inteiro conciliado: ' + (totais.pendentes + totais.sugeridas === 1 ? 'falta ' : 'faltam ') + faltam + '.'
    : !paraExportar.length ? 'Nenhuma linha conciliada para exportar.' : '';
  // a conferência sai sempre que o mês tem linhas (17/12/2026: ela traz o mês inteiro, com a Situação de cada linha, para revisar
  // enquanto ainda falta conciliar)
  const motivoSemConferir = !pronto ? 'Ainda carregando o mês…' : !linhas.length ? 'Nenhum lançamento neste mês.' : '';
  /** grava no mês de agora quem exportou, quando, quantos e para onde (no banco do momento em que a saída foi pedida) */
  const registrar = (destino: lt.ExportacaoFeita['destino'], quantidade: number) => {
    if (quantidade > 0) salvarMes(lt.registrarExportacao(mesAgora(), { em: new Date().toISOString(), por: quem, banco: banco.id, quantidade, destino }));
  };
  /**
   * O registro das saídas que terminam fora daqui (17/12/2026): a importação feita pelo robô do Alterdata, a planilha do SCI
   * baixada e o envio aos Lançamentos do SCI, cada uma com o seu destino.
   */
  const registrarSaida = (onde: 'alterdata' | 'sci' | 'lancamentos', quantidade: number) => registrar(onde, quantidade);

  function baixarArquivo() {
    if (motivoSemExportar) { aviso({ tom: 'erro', titulo: 'Nada para exportar', texto: motivoSemExportar }); return; }
    const arquivo = lt.nomeDoArquivoDoLancatudo(empresa.codigo, banco.nome, competencia);
    const n = paraExportar.length;
    const titulo = n + (n === 1 ? ' lançamento' : ' lançamentos');
    void pastaDeSaida.salvar(arquivo, creditor.planilhaDeImportacao(paraExportar), creditor.TIPO_XLS).then(salvo => {
      registrar('arquivo', n);
      avisarSalvo(salvo, titulo, arquivo);
    }).catch(naoSaiu);
  }
  /** nem a pasta nem o download deram certo (raro): o arquivo não saiu e nada é registrado */
  const naoSaiu = (err: unknown) => aviso({ tom: 'erro', titulo: 'O arquivo não saiu', texto: (err as Error)?.message || 'Tente de novo.' });
  /** o aviso de cada saída: onde gravou na pasta, o nome do arquivo baixado, ou por que baixou em vez de gravar */
  function avisarSalvo(salvo: Salvo, titulo: string, arquivo: string | null) {
    if (salvo.onde === 'pasta') aviso({ tom: 'ok', titulo, texto: 'Gravado em ' + salvo.caminho });
    else if (salvo.motivo) aviso({ tom: 'info', titulo: titulo + ' (baixado)', texto: salvo.motivo });
    else if (arquivo) aviso({ tom: 'ok', titulo, texto: arquivo });
  }
  function baixarConferencia() {
    if (motivoSemConferir) { aviso({ tom: 'erro', titulo: 'Nada para conferir', texto: motivoSemConferir }); return; }
    const n = lt.quantidadeNaConferencia(linhas);
    void pastaDeSaida.salvar(lt.nomeDoArquivoDoLancatudo(empresa.codigo, banco.nome, competencia, true), lt.planilhaDaConferencia(linhas, plano), lt.TIPO_XLSX).then(salvo => {
      registrar('conferencia', n);
      avisarSalvo(salvo, 'Simples Conferência', null);
    }).catch(naoSaiu);
  }
  /** as baixas das notas pagas no mês (17/12/2026, como o Mister): só com o mês todo conciliado, como a exportação */
  const notasDoBanco = mesNoBanco.mes.notas?.[banco.id] || {};
  const baixas = lt.quantasBaixas(linhas, notasDoBanco);
  function baixarBaixas() {
    if (motivoSemExportar) { aviso({ tom: 'erro', titulo: 'Ainda não', texto: motivoSemExportar }); return; }
    if (!baixas) { aviso({ tom: 'info', titulo: 'Nenhuma baixa', texto: 'Nenhuma linha deste mês tem nota fiscal associada.' }); return; }
    // também direto na pasta escolhida (17/12/2026), como o .xls e a conferência
    const arquivo = lt.nomeDoArquivoDoLancatudo(empresa.codigo, banco.nome, competencia).replace(/\.xls$/, '_baixas.xlsx');
    void pastaDeSaida.salvar(arquivo, lt.planilhaDasBaixas(linhas, notasDoBanco), lt.TIPO_XLSX)
      .then(salvo => avisarSalvo(salvo, baixas + (baixas === 1 ? ' baixa' : ' baixas'), arquivo)).catch(naoSaiu);
  }
  const planilhaParaOAlterdata = () => (motivoSemExportar ? null : { bytes: creditor.planilhaDeImportacao(paraExportar), linhas: paraExportar.length });
  // a conta no lote (17/12/2026): duas contas do mesmo banco (dois Sicoob) não dividem o andamento do Importar no Alterdata
  const lote = nomeDoLote('Lançatudo ' + banco.nome.slice(0, 20) + ' ' + (banco.conta || banco.id).slice(0, 16), paraExportar.map(l => l.data));
  const exportacoes = mesNoBanco.mes.exportacoes.filter(x => x.banco === banco.id);
  const ultima = exportacoes[0];
  const ultimaExportacao = ultima ? 'Exportado em ' + new Date(ultima.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + (ultima.por ? ' por ' + ultima.por : '')
    + ' · ' + ultima.quantidade + (ultima.quantidade === 1 ? ' lançamento' : ' lançamentos')
    + (DESTINO_DA_SAIDA[ultima.destino] || '') : '';
  const prontas = totais.conciliadas + totais.ignoradas + totais.noRazao;
  const revisar = totais.pendentes + totais.sugeridas;
  // a mesma conta do motivoSemExportar (17/12/2026): "pode baixar" só quando a exportação de fato libera
  const situacao = !totais.linhas ? { classe: 'nao-iniciada', texto: 'Sem linhas' }
    : revisar ? { classe: 'parada', texto: (revisar === 1 ? 'Falta 1' : 'Faltam ' + revisar) + ' para revisar antes de exportar' }
    : motivoSemExportar ? { classe: 'parada', texto: motivoSemExportar }
    : { classe: 'concluida', texto: 'Tudo com conta: pode baixar a planilha' };

  // trocar de banco começa limpo (17/12/2026): a seleção, o filtro, a busca, a regra, o plano e a linha aberta eram do outro banco
  useEffect(() => {
    setSelecionadas(new Set()); setFiltro('todas'); setBusca(''); setRegra(null); setEscolhendo(null); setAberta(null);
  }, [banco.id]);

  return {
    empresa, competencia, pronto, quem,
    comprovantes: comprovantes || [], guardarComprovantes,
    tirarComprovante: (id: string) => { if (pronto) salvarMes(lt.removerComprovante(mesAgora(), banco.id, id)); },
    ligarComprovante: (id: string, chave: string) => { if (pronto) salvarMes(lt.ligarComprovante(mesAgora(), banco.id, id, chave)); },
    /** a nota fiscal de cada linha do extrato, gravada no mês (17/12/2026) */
    notaDaLinha: (chave: string) => lt.notaDaLinha(mesNoBanco.mes, banco.id, chave),
    associarNota: (chave: string, nota: lt.NotaAssociada | null) => { if (pronto) salvarMes(lt.associarNota(mesAgora(), banco.id, chave, nota)); },
    linhasDasNotas: lt.linhasDasNotas(mesNoBanco.mes, banco.id),
    /** a linha do extrato de cada comprovante (o casamento do Registro) */
    linhaDoComprovante: (id: string) => linhas.find(l => l.comprovante?.id === id) || null,
    bancos, banco, contaDoBanco, contaDoBancoNoCadastro: !!contaDoCadastro, gravarContaDoBanco, abrirPlanoDoBanco, semPlano: cad.carregada && !plano, contasDoPlano, nomeDaConta,
    semExtrato: extratorChegou && !dados.extrato.length, razaoDoMes: dados.razaoDoMes.length > 0, mesesComExtrato, rotuloDoMes: rotuloDoMes(competencia),
    linhas, visiveis, totais, percentual: lt.percentualConciliado(totais),
    filtro, setFiltro, busca, setBusca, selecionadas, marcar, todasMarcadas, marcarVisiveis, marcarRevisar, limparSelecao: () => setSelecionadas(new Set()),
    linhaAberta, abrirLinha: setAberta, fecharLinha: () => setAberta(null), prontas, situacao, ultimaExportacao, confirmar,
    linhasDoPlano, escolhendo, abrirPlano, abrirPlanoDaRegra, escolherNoPlano, fecharPlano: () => setEscolhendo(null), gravarLinha,
    escolherConta, confirmarSugeridas, removerConta, voltarAoAutomatico, editarHistorico, ignorar,
    // as regras do banco aberto (e as que valem para todos), as da conta bancária primeiro
    contaDaAplicacao, definirAplicacao,
    /** a folga para a nota casar com um pagamento maior (os juros), em %, da empresa (17/12/2026) */
    folgaDaNota: cfg.config.folgaDaNota ?? 5,
    mudarFolgaDaNota: (pct: number) => { if (pronto && Number.isFinite(pct) && pct >= 0 && pct <= 50) salvarConfig({ ...configAgora(), folgaDaNota: pct }); },
    regras: cfg.config.regras.filter(r => !r.banco || r.banco === banco.id).sort((a, b) => Number(!a.banco) - Number(!b.banco)), linhasDaRegra,
    /** o nome do banco no plano sem o "C/ MOVIMENTO" (18/11/2026: "tira o C/ movimento"); sem plano, o do cadastro */
    nomeDoBanco: nomeCurtoDoBanco(nomeDaConta(contaDoBanco), banco.nome), regra, setRegra, problemaDaRegra, casamDaRegra, exemplosDaRegra, novaRegra, editarRegra, salvarRegra, excluirRegra,
    lembradas, esquecer,
    /** as linhas que iriam para o Alterdata (as conciliadas, com o mês inteiro conciliado): o Extratudo as manda para os Lançamentos do SCI */
    linhasParaEnviar: motivoSemExportar ? [] : linhasParaExportar,
    paraExportar: paraExportar.length, motivoSemExportar, motivoSemConferir, baixas, baixarBaixas, baixarArquivo, baixarConferencia, pastaDeSaida, planilhaParaOAlterdata, lote, exportacoes, registrarSaida,
    dataBR, valor: (c: number) => extrator.valorBR(Math.abs(c)),
    /** a classificação da conta no plano (1.1.1.03), como o Registro Contábil do Mister mostra */
    classificacao: (codigo: string | null) => (codigo ? linhasDoPlano.find(x => x.codigo === codigo)?.classificacao || '' : ''),
    /** o CPF/CNPJ que aparece no histórico do banco, com a máscara */
    documentoDaLinha: (l: lt.LinhaDoRegistro) => { const d = lt.documentoNoHistorico(l.historicoDoBanco); return d ? formatos.mascaraDocumento(d) : ''; },
    /** o cliente ou fornecedor da linha (18/11/2026, como o Mister mostra): o do comprovante; sem ele, o CPF/CNPJ do histórico */
    quemDaLinha: (l: lt.LinhaDoRegistro): { nome: string; documento: string } => {
      if (l.comprovante) return { nome: l.comprovante.favorecido, documento: l.comprovante.documento ? formatos.mascaraDocumento(l.comprovante.documento) : '' };
      const d = lt.documentoNoHistorico(l.historicoDoBanco);
      return { nome: '', documento: d ? formatos.mascaraDocumento(d) : '' };
    },
    mascaraDocumento: (d: string) => (d ? formatos.mascaraDocumento(d) : ''),
    erro: cfg.erro || mesNoBanco.erro,
  };
}
