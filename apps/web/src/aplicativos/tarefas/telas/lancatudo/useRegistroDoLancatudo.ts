// ViewModel do Lançatudo aberto numa empresa: as linhas do extrato do mês (o que o Extrator já leu) com a contrapartida,
// as regras da empresa e a saída para o Alterdata. As regras do negócio são do core (lancatudo); aqui só junta os dados
// (Extrator, Cadastro e o próprio Lançatudo no banco), guarda o que a pessoa faz e prepara o que a View mostra.
import { creditor, empresas, extrator, formatos, lancatudo as lt, sci, type tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nomeDoLote } from '../../../../comum/importarNoAlterdata';
import { usePastaDeSaida } from '../../../../comum/usePastaDeSaida';
import type { Salvo } from '../../../../comum/pastaDeSaida';
import { useOperador } from '../../casca/operador';
import { repoDoExtrator, useExtratorDaEmpresa } from '../../dados/extrator';
import { repoDoCadastro } from '../../dados/fonte';
import { useCadastro, useRepoLancatudo } from '../../dados/repo';
import { divisaoDaSelecao, linhaCasaComABusca, perguntaParaEsquecer, perguntaParaExcluirRegra, perguntaParaTirarComprovante, sugeridasDaSelecao, textoDaUltimaExportacao, textoDoIgnorar } from './registroDaTela';
import { chavesQueForamAoSci, datasDoLote, motivoParaNaoExportar, participantesDosLancamentos, saidaParaOSistema, textoDaPonta, textoDoQueFaltaNoCadastro, textoDoSaldoCerto, textoDoSaldoEntreMeses } from './saidaDoLancatudo';
import type { EmpresaDoLancatudo } from './useLancatudo';
import { useOutroLugarDoComprovante } from './useOutroLugarDoComprovante';
import { gravacaoDoResumo } from './fechamentoDaTela';

export type FiltroDasLinhas = 'todas' | 'revisar' | 'conciliadas' | 'fora';

export const ROTULO_SITUACAO: Record<lt.SituacaoDaLinha, string> = {
  conciliada: 'Conciliada', sugerida: 'Sugerida', pendente: 'Pendente', ignorada: 'Fora', 'no-razao': 'No razão',
};
export const ROTULO_ORIGEM: Record<lt.OrigemDaConta, string> = {
  pessoa: 'Escolhida na linha', regra: 'Pela regra', lembrada: 'Aprendida do favorecido', razao: 'Sugerida pelo razão (confirme)',
  lancada: 'Já está no razão do mês (o mesmo valor no mesmo dia)',
};
export const ROTULO_SENTIDO: Record<lt.SentidoDaRegra, string> = { entrada: 'Entrou no banco', saida: 'Saiu do banco', ambos: 'Entrou ou saiu' };
export const ROTULO_TIPO: Record<lt.TipoDaRegra, string> = { historico: 'Texto do histórico', favorecido: 'Favorecido (nome ou CPF/CNPJ)' };

/** A regra no formulário (id null = nova; daOferta = a chave da conta aprendida que a ofereceu, 18/12/2026). */
export interface RegraNoFormulario extends lt.DadosDaRegra { id: string | null; daOferta?: string }

const regraVazia = (): RegraNoFormulario => ({ id: null, tipo: 'historico', expressao: '', sentido: 'saida', conta: '', comHistoricoDoExtrato: true, historico: '', codHistorico: '', descricao: '', banco: '' });

/** O nome do banco sem o "C/ MOVIMENTO" (ou "CONTA MOVIMENTO") do fim. */
const nomeCurtoDoBanco = (doPlano: string, doCadastro: string) => (doPlano.replace(/\s*[-–]?\s*(C\/\s*|CONTA\s+)MOVIMENTO\s*$/i, '').trim() || doCadastro);

const dataBR = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const diaMes = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
/** O aviso do extrato que não cobre os comprovantes do mês ('' = nada a avisar). 279-S4, 17/12/2026. */
export const textoDaFaixa = (rotulo: string, f: lt.FaixaDoExtrato | null) => f?.fora
  ? 'O extrato de ' + rotulo.toLowerCase() + ' vai de ' + diaMes(f.de) + ' a ' + diaMes(f.ate) + ' e há ' + f.fora.quantos + (f.fora.quantos === 1 ? ' comprovante' : ' comprovantes') + ' de ' + diaMes(f.fora.de) + ' a ' + diaMes(f.fora.ate) + ' fora dele: importe o extrato do mês inteiro no Extrator.'
  : '';
/**
 * O resumo da linha paga em lote (17/12/2026: a folha, o pagamento a fornecedores): "6 comprovantes · soma confere"; o lote
 * ligado à mão e ainda incompleto diz quanto falta (ou passa). '' = a linha não é de lote.
 */
export function textoDoLote(l: Pick<lt.LinhaDoRegistro, 'lote' | 'valor'>): string {
  if (!l.lote?.length) return '';
  const falta = lt.faltaNoLote(l.lote, l.valor);
  const reais = (c: number) => 'R$ ' + extrator.valorBR(Math.abs(c));
  return l.lote.length + (l.lote.length === 1 ? ' comprovante · ' : ' comprovantes · ') + (!falta ? 'soma confere' : falta > 0 ? 'faltam ' + reais(falta) : 'passam ' + reais(falta));
}
const rotuloDoMes = (c: string) => MESES[Number(c.slice(5, 7)) - 1] + ' de ' + c.slice(0, 4);
/** o mês n meses antes ('aaaa-mm'); n negativo = depois */
const mesAntes = (c: string, n: number) => { const d = new Date(Number(c.slice(0, 4)), Number(c.slice(5, 7)) - 1 - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
/** a expressão da regra para comparar (sem diferença de maiúsculas e espaços) */
const mesmaExpressao = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toUpperCase() === b.trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * planoDeFora: o plano no lugar do plano do Cadastro (o Extratudo dentro do minimum: o plano do SCI da empresa, 25/11/2026), para
 * as contas serem as mesmas dos Lançamentos do SCI
 */
export function useRegistroDoLancatudo(empresa: EmpresaDoLancatudo, competencia: string, bancoEscolhido: string | null, razaoDoServidor: readonly tarefas.LancamentoDoRobo[] | null = null,
  planoDeFora: readonly empresas.cadastro.ContaDoPlano[] | null = null, planoSciDeFora: sci.PlanoSci | null = null, razaoResolvido = true) {
  const { operador } = useOperador();
  const quem = operador?.nome || '';
  const { aviso, modal } = useRetorno();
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
  // PC-2 (17/12/2026): no minimum (com o plano do SCI), o código do banco é o do plano do SCI, num campo à parte; o do Cadastro
  // é o do Alterdata (o Extrator, o Creditor e as etapas leem dele) e os dois modos brigavam pelo mesmo campo
  const noSci = !!planoDeFora?.length;
  const contaDoBancoEm = (c: lt.ConfigDoLancatudo, id: string, doCadastro: string | undefined) =>
    (noSci ? c.contasDosBancosSci?.[id] || '' : lt.contaDoBancoNaConfig(c, id, doCadastro));
  const contaDoBanco = contaDoBancoEm(cfg.config, banco.id, contaDoCadastro);
  const plano = useMemo(() => planoDeFora?.length ? planoDeFora : cad.plano?.contas.length ? cad.plano.contas : null, [planoDeFora, cad.plano]);
  const contasDoPlano = useMemo((): { codigo: string; nome: string }[] => (plano || []).filter(c => !c.sintetica).map(c => ({ codigo: c.codigo, nome: c.nome })), [plano]);
  const nomeDaConta = (codigo: string) => plano?.find(c => c.codigo === codigo)?.nome || '';
  // F1 (17/12/2026): o código do banco fora do plano ou sintético saía e o Alterdata recusava o mês inteiro
  const problemaDoBanco = contaDoBanco ? lt.problemaDaConta(contaDoBanco, plano) : null;
  // o CNPJ da própria empresa (17/12/2026): no histórico, nunca é o favorecido (a chave aprendida, a regra, o participante)
  const cnpjDaEmpresa = formatos.limparDocumento(cad.cadastro.cnpj || cad.cadastro.receita?.cnpj);
  // 309-S1 (17/12/2026): a razão social também sai do histórico (o Pix a terceiros com o nome da empresa no meio deixava de conciliar)
  const razaoDaEmpresa = cad.cadastro.razaoSocial?.atual || cad.cadastro.receita?.razaoSocial || nome;
  // F3 (17/12/2026): o plano do SCI da empresa (o do minimum; fora dele, o do Cadastro), para o participante ir no lado certo
  const planoSciDoCadastro = cad.cadastro.planoSci || '';
  const planoSci = useMemo(() => planoSciDeFora || (planoSciDoCadastro ? sci.planoDoSci(planoSciDoCadastro) : null), [planoSciDeFora, planoSciDoCadastro]);

  // o razão do Alterdata do servidor (19/11/2026: o Atualizar), quando já chegou, toma o lugar do razão do Extrator no mês
  const dados = useMemo(() => {
    const doExtrator = lt.dadosDoBanco(e, banco.id, primeiro, competencia);
    if (!razaoDoServidor || !contaDoBanco) return doExtrator;
    // a ponta do mês (17/12/2026) vem do Extrator: o razão do servidor não a muda
    const comServidor = lt.comRazaoDoServidor(doExtrator, lt.razaoDaContaDoServidor(razaoDoServidor, contaDoBanco, competencia));
    return doExtrator.ponta ? { ...comServidor, ponta: doExtrator.ponta } : comServidor;
  }, [e, banco.id, primeiro, competencia, razaoDoServidor, contaDoBanco]);
  const decisoes = mesNoBanco.mes.decisoes[banco.id];
  // os meses com extrato deste banco (a tela vazia oferece, quando o mês escolhido não tem; os 6 mais novos)
  const mesesComExtrato = useMemo(() => lt.mesesComExtrato(e, banco.id, primeiro).filter(m => m !== competencia).slice(0, 6)
    .map(m => ({ valor: m, rotulo: rotuloDoMes(m) })), [e, banco.id, primeiro, competencia]);
  // os comprovantes do banco no mês (18/11/2026): casam com as linhas e ajudam a achar a conta
  const comprovantes = mesNoBanco.mes.comprovantes?.[banco.id];
  // 18/12/2026: com o número da conta do Cadastro, o comprovante de outra conta do mesmo banco não casa
  const linhas = useMemo(() => lt.montarRegistro({ dados, banco: banco.id, contaDoBanco, config: cfg.config, decisoes: decisoes || {}, plano, comprovantes: comprovantes || [], contaDoExtrato: banco.conta, cnpjDaEmpresa, razaoDaEmpresa }),
    [dados, banco.id, banco.conta, contaDoBanco, cfg.config, decisoes, plano, comprovantes, cnpjDaEmpresa, razaoDaEmpresa]);
  // 279-S4 (17/12/2026): o extrato que cobre só parte do mês, com comprovantes fora da faixa (só avisa, não bloqueia)
  const faixa = useMemo(() => lt.faixaDoExtratoNoMes(dados.extrato, comprovantes, competencia), [dados.extrato, comprovantes, competencia]);
  const avisoDaFaixa = textoDaFaixa(rotuloDoMes(competencia), faixa);
  // 18/12/2026: o saldo ligado entre os meses, com os arquivos que a tela já tem (nenhuma leitura a mais); só avisa, na página
  // Extrato bancário, e não entra na situação nem na exportação. O mês que é só a ponta já tem o aviso dele
  const saldoEntreMeses = useMemo(() => lt.saldoEntreMeses(e, banco.id, primeiro, competencia), [e, banco.id, primeiro, competencia]);
  const saldoAberto = !dados.ponta && lt.saldoEntreMesesAberto(saldoEntreMeses, mesNoBanco.mes, banco.id);
  const saldoCerto = saldoEntreMeses && !saldoAberto && !dados.ponta ? lt.saldoCertoDoMes(mesNoBanco.mes, banco.id) : null;
  const totais = useMemo(() => lt.totaisDoRegistro(linhas), [linhas]);

  // NB-02 (17/12/2026): as parcelas pagas no mês, nos dois anteriores (a janela das notas) e no seguinte, em todas as contas. Os
  // outros meses só são lidos do banco quando alguém procura (a janela da linha, a seção Notas): o achar abre na primeira vez
  const versaoDoRepo = repo.versao();
  const parcelasPagas = useMemo((): lt.ParcelasPagas => {
    let feito: lt.ParcelasPagas | null = null;
    return {
      achar: (n, parcela) => {
        feito ??= lt.parcelasPagas([mesNoBanco.mes, ...[1, 2, -1].map(k => repo.mes(nome, mesAntes(competencia, k)).mes)]);
        return feito.achar(n, parcela);
      },
    };
  }, [mesNoBanco.mes, repo, nome, competencia, versaoDoRepo]); // eslint-disable-line react-hooks/exhaustive-deps
  // 18/12/2026: o comprovante sem linha que casa em outro mês ou banco da empresa (sem leitura a mais) e o levar/devolver
  const lugar = useOutroLugarDoComprovante({ repo, nome, competencia, codigo: empresa.codigo, e, cadastro: cad.carregada ? cad.cadastro : null, banco,
    mes: mesNoBanco.mes, comprovantes: comprovantes || [], linhas, pronto: extratorChegou && cad.carregada && cfg.carregada && mesNoBanco.carregado, quem, versaoDoRepo });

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
      // TELA-4 (18/12/2026): também o favorecido e o CPF/CNPJ do comprovante (e do lote) e o valor sem pontuação
      return linhaCasaComABusca(l, b);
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
  // o resumo do mês das contas para o painel da lista de empresas (17/12/2026): grava só quando os números mudam
  // PD-7 (17/12/2026): no minimum o resumo não é lido nem gravado (o painel é o do Infinitus, com o plano do Cadastro; com o plano
  // do SCI os números saíam outros e as duas telas regravavam uma por cima da outra)
  // 18/12/2026: a empresa do SCI aberta na tela normal (sem o plano do minimum) também não grava; o resumo seria o do plano do
  // Alterdata e a lista deixaria de mostrá-la como "no SCI" (decisão do dono)
  const semResumo = noSci || !!cad.cadastro.noSci;
  const resumosDoMes = empresa.codigo != null && !semResumo ? repo.resumos(competencia) : null;
  const guardadosDaEmpresa = empresa.codigo != null ? resumosDoMes?.porEmpresa.get(empresa.codigo) : undefined;
  // PD-4 (17/12/2026): os bancos que valem no mês; o resumo de um banco que saiu (o genérico, a conta trocada) é apagado
  const idsDosBancos = bancos.map(b => b.id).join('|');
  // 18/12/2026, o fechamento do mês: o resumo de TODOS os bancos da empresa (o que falta em cada um), com o que a tela já leu
  // (nenhuma leitura a mais); o banco aberto reaproveita as linhas montadas. O PD-5 (a Simples Conferência não é exportação)
  // está no core (resumoDoBancoNoMes). 18/12/2026: os outros bancos ficam guardados enquanto o que eles usam não muda (a cada
  // clique no banco aberto só muda a decisão dele; refazer o registro de todos os outros travava a tela da empresa grande)
  const resumosDosOutros = useRef(new Map<string, { usa: readonly unknown[]; resumo: lt.ResumoDoFechamento }>());
  const resumosDosBancos = useMemo((): Record<string, lt.ResumoDoFechamento> | null => {
    if (empresa.codigo == null || semResumo) return null;
    const r: Record<string, lt.ResumoDoFechamento> = {};
    const guardados = resumosDosOutros.current;
    for (const b of bancos) {
      const comp = mesNoBanco.mes.comprovantes?.[b.id] || [];
      const base = { comprovantes: comp, contaDoExtrato: b.conta, mes: mesNoBanco.mes, banco: b.id, nome: b.nome, em: '' };
      if (b.id === banco.id) {
        r[b.id] = lt.resumoDoBancoNoMes({ ...base, linhas, totais, faixa, ponta: !!dados.ponta, contaDoBanco, problemaDoBanco });
        continue;
      }
      const conta = lt.contaDoBancoNaConfig(cfg.config, b.id, cad.cadastro.bancos?.find(x => x.id === b.id)?.contaContabil);
      const decisoesDoBanco = mesNoBanco.mes.decisoes[b.id];
      const usa = [b.nome, b.conta, conta, decisoesDoBanco, comp, mesNoBanco.mes.exportacoes, cfg.config, e, primeiro, competencia, razaoDoServidor, plano, cnpjDaEmpresa, razaoDaEmpresa];
      const antes = guardados.get(b.id);
      if (antes && antes.usa.length === usa.length && antes.usa.every((v, i) => v === usa[i])) { r[b.id] = antes.resumo; continue; }
      const doExtrator = lt.dadosDoBanco(e, b.id, primeiro, competencia);
      // a ponta do mês vem do Extrator, como no `dados` do banco aberto
      const d = razaoDoServidor && conta
        ? { ...lt.comRazaoDoServidor(doExtrator, lt.razaoDaContaDoServidor(razaoDoServidor, conta, competencia)), ...(doExtrator.ponta ? { ponta: doExtrator.ponta } : {}) }
        : doExtrator;
      const ls = lt.montarRegistro({ dados: d, banco: b.id, contaDoBanco: conta, config: cfg.config, decisoes: decisoesDoBanco || {}, plano, comprovantes: comp, contaDoExtrato: b.conta, cnpjDaEmpresa, razaoDaEmpresa });
      r[b.id] = lt.resumoDoBancoNoMes({ ...base, linhas: ls, totais: lt.totaisDoRegistro(ls), faixa: lt.faixaDoExtratoNoMes(d.extrato, comp, competencia), ponta: !!d.ponta,
        contaDoBanco: conta, problemaDoBanco: conta ? lt.problemaDaConta(conta, plano) : null });
      guardados.set(b.id, { usa, resumo: r[b.id] });
    }
    return r;
  }, [empresa.codigo, semResumo, bancos, banco.id, mesNoBanco.mes, linhas, totais, faixa, dados.ponta, contaDoBanco, problemaDoBanco, cfg.config, cad.cadastro.bancos, e, primeiro, competencia, razaoDoServidor, plano, cnpjDaEmpresa, razaoDaEmpresa]);
  // PD-1 (17/12/2026): a assinatura da última gravação desta tela; duas telas com totais diferentes (outro plano, o razão do
  // servidor só numa delas) regravavam uma por cima da outra sem parar. Cada tela grava no máximo uma vez por assinatura
  const ultimaGravacao = useRef('');
  useEffect(() => {
    if (empresa.codigo == null || !resumosDoMes?.carregado || !resumosDosBancos) return;
    const valem = idsDosBancos.split('|');
    // 18/12/2026: espera o razão do servidor (razaoResolvido) para não gravar sem ele e logo depois com ele
    const g = gravacaoDoResumo({ pronto, resolvido: razaoResolvido, competencia, codigo: empresa.codigo, guardados: guardadosDaEmpresa, novos: resumosDosBancos, valem, ultima: ultimaGravacao.current });
    if (!g) return;
    ultimaGravacao.current = g.assinatura;
    const em = new Date().toISOString();
    repo.salvarResumos(competencia, empresa.codigo, Object.fromEntries(Object.entries(g.porBanco).map(([id, r]) => [id, { ...r, em }])), valem)
      .catch(() => { ultimaGravacao.current = ''; });
  }, [pronto, razaoResolvido, empresa.codigo, competencia, resumosDosBancos, guardadosDaEmpresa, resumosDoMes?.carregado, idsDosBancos, repo]);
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
  /** false só quando a pessoa cancela a retirada das regras */
  async function definirAplicacao(digitada: string): Promise<boolean> {
    const conta = digitada.replace(/\D/g, '');
    if (conta === contaDaAplicacao) return true;
    const p = conta ? problemaDaContraPartida(conta) : null;
    if (p) { aviso({ tom: 'erro', titulo: 'Conta não aceita', texto: p }); return true; }
    if (!conta && regrasDaAplicacao.length && !(await confirmarApagar('Tirar a aplicação automática?',
      'As duas regras (aplicação e resgate) de ' + banco.nome + ' saem, e essas linhas deixam de ir sozinhas para a conta ' + contaDaAplicacao + '.', 'Tirar'))) return false;
    let c = lt.excluirRegras(configAgora(), regrasDaAplicacao.map(r => r.id));
    if (conta) {
      const base = { tipo: 'historico' as const, banco: banco.id, conta, comHistoricoDoExtrato: false, codHistorico: '' };
      c = lt.criarRegra(c, { ...base, descricao: APLICACAO + ' (aplicação)', expressao: 'APLIC', sentido: 'saida', historico: 'Aplicação financeira' }, agora(), quem);
      c = lt.criarRegra(c, { ...base, descricao: APLICACAO + ' (resgate)', expressao: 'RESG', sentido: 'entrada', historico: 'Resgate de aplicação financeira' }, agora(), quem);
    }
    salvarConfig(c);
    aviso({ tom: 'ok', titulo: conta ? 'Aplicação automática' : 'Aplicação tirada', texto: conta ? 'Aplicações e resgates de ' + banco.nome + ' vão para a conta ' + conta + '.' : 'As duas regras da aplicação saíram.' });
    return true;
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
    const r = lt.escolherConta(mesAgora(), configAgora(), banco.id, alvo, conta, agora(), quem, cnpjDaEmpresa);
    salvarMes(r.mes);
    salvarConfig(r.config);
    setSelecionadas(new Set());
    return true;
  }

  /** Confirma as sugeridas (as marcadas, ou todas): cada uma com a conta que o razão sugeriu, e o nads aprende. */
  function confirmarSugeridas() {
    if (!pronto) return;
    const alvo = sugeridasDaSelecao(linhas, selecionadas);
    // TELA-3 (18/12/2026): com marcadas e nenhuma sugerida entre elas, diz em vez de sair calado
    if (!alvo.length) {
      if (selecionadas.size) aviso({ tom: 'info', titulo: 'Nada para confirmar', texto: 'Nenhuma das linhas marcadas é sugerida pelo razão.' });
      return;
    }
    let mes = mesAgora(), config = configAgora();
    for (const l of alvo) {
      const r = lt.escolherConta(mes, config, banco.id, [l], l.conta as string, agora(), quem, cnpjDaEmpresa);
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
    // TELA-6 (18/12/2026): tirar só as que ainda vão (a que está no razão não muda de situação) e voltar só as tiradas
    const d = divisaoDaSelecao(linhas, chaves);
    const validas = sim ? d.tirar : d.voltar;
    if (validas.length) mudarLinha(m => validas.reduce((x, k) => lt.ignorarLinha(x, banco.id, k, sim, agora(), quem), m));
    if (daSelecao) {
      setSelecionadas(new Set());
      if (pronto) aviso(validas.length ? { tom: 'ok', titulo: textoDoIgnorar(validas.length, sim) } : { tom: 'info', titulo: 'Nada mudou', texto: sim ? 'Nenhuma das marcadas vai na exportação.' : 'Nenhuma das marcadas estava fora da exportação.' });
    }
  };
  /** TELA-6 (18/12/2026): quantas das marcadas a barra tira e quantas devolve à exportação */
  const divisaoDasMarcadas = useMemo(() => divisaoDaSelecao(linhas, selecionadas), [linhas, selecionadas]);
  const sugeridasMarcadas = useMemo(() => (selecionadas.size ? sugeridasDaSelecao(linhas, selecionadas).length : 0), [linhas, selecionadas]);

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
    // com o favorecido do comprovante, como o Registro casa (17/12/2026, R8)
    ? linhas.filter(l => lt.regraCasa({ ...regra, id: '', criadaEm: '', por: '', conta: regra.conta || '0' }, { historico: lt.textoParaAsRegras(l.historicoDoBanco, l.comprovante), valor: l.valor }, banco.id))
    : []), [regra, linhas, banco.id]);
  const casamDaRegra = linhasQueCasam.length;
  const exemplosDaRegra = linhasQueCasam.slice(0, 5).map(l => ({ chave: l.chave, data: dataBR(l.data).slice(0, 5), historico: l.historicoDoBanco, valor: extrator.valorBR(Math.abs(l.valor)), entrada: l.valor > 0 }));

  function novaRegra(linha?: lt.LinhaDoRegistro) {
    // as regras são por banco (18/11/2026: "as regras são por banco", como no Mister): a nova já vem da conta bancária aberta
    const base = { ...regraVazia(), banco: banco.id };
    if (!linha) { setRegra(base); return; }
    // o texto com o CPF/CNPJ do comprovante, quando tem (17/12/2026, R8): a sugestão sai por favorecido
    setRegra({ ...base, ...lt.regraSugerida({ historico: linha.textoParaAprender || linha.historicoDoBanco, valor: linha.valor }, cnpjDaEmpresa, razaoDaEmpresa), conta: linha.conta || '' });
  }
  function editarRegra(id: string) {
    const r = cfg.config.regras.find(x => x.id === id);
    if (r) setRegra({ ...regraVazia(), ...r, id: r.id, historico: r.historico || '', codHistorico: r.codHistorico || '', descricao: r.descricao || '', banco: r.banco || '' });
  }
  function salvarRegra() {
    if (!regra || problemaDaRegra || !pronto) return;
    const { id, daOferta, ...dadosDaRegra } = regra;
    const c = id ? lt.editarRegra(configAgora(), id, dadosDaRegra, quem, agora()) : lt.criarRegra(configAgora(), dadosDaRegra, agora(), quem);
    salvarConfig(c);
    setRegra(null);
    // a regra que veio da oferta da conta aprendida tem o Desfazer (18/12/2026): a nova é a última da lista
    if (!id && daOferta) setDesfazivel({ tipo: 'regra', id: c.regras[c.regras.length - 1].id, rotulo: dadosDaRegra.expressao.trim() });
    aviso({ tom: 'ok', titulo: id ? 'Regra alterada' : 'Regra criada', texto: casamDaRegra ? casamDaRegra + (casamDaRegra === 1 ? ' linha deste mês' : ' linhas deste mês') + ' com ela' : undefined });
  }
  // ---- virar regra com um clique (18/12/2026): a conta aprendida que já se repetiu oferece a regra; só a janela da regra grava
  const ofertas = useMemo(() => lt.ofertasDeRegra(cfg.config, linhas, { banco: banco.id, cnpjDaEmpresa, razaoDaEmpresa }), [cfg.config, linhas, banco.id, cnpjDaEmpresa, razaoDaEmpresa]);
  const ofertaPorChave = useMemo(() => new Map(ofertas.map(o => [o.chave, o])), [ofertas]);
  // o Desfazer serve à regra criada pela oferta e ao "Não oferecer de novo" (18/12/2026: a dispensa gravava sem volta pela tela)
  const [desfazivel, setDesfazivel] = useState<{ tipo: 'regra'; id: string; rotulo: string } | { tipo: 'dispensa'; chave: string; rotulo: string } | null>(null);
  const esquecerDesfazer = useCallback(() => setDesfazivel(null), []);
  /** abre a janela da regra preenchida pela oferta (não grava nada: o "Criar regra" é a confirmação) */
  function oferecerRegra(chave: string) {
    const o = ofertaPorChave.get(chave);
    if (o) setRegra({ ...regraVazia(), ...o.dados, banco: banco.id, daOferta: chave });
  }
  /**
   * O Desfazer: a regra criada pela oferta sai (a conta aprendida continua, e as linhas voltam a sair por ela); a dispensa volta a
   * oferecer (só tira a marca daquele favorecido, sem regravar o resto da config de antes).
   */
  function desfazerRegra() {
    if (!desfazivel || !pronto) return;
    const c = configAgora();
    if (desfazivel.tipo === 'regra') {
      if (c.regras.some(r => r.id === desfazivel.id)) salvarConfig(lt.excluirRegras(c, [desfazivel.id]));
      aviso({ tom: 'ok', titulo: 'Regra desfeita', texto: 'As linhas voltam a sair pela conta aprendida.' });
    } else {
      const n = lt.voltarAOferecer(c, desfazivel.chave);
      if (n !== c) salvarConfig(n);
    }
    setDesfazivel(null);
  }
  /** o "Não oferecer de novo": vale para o favorecido em todos os bancos (o dono, 18/12/2026); a dica com o Desfazer fica nas Regras */
  function naoOferecer(chave: string) {
    if (!pronto) return;
    const c = configAgora();
    const n = lt.dispensarOferta(c, chave);
    if (n !== c) {
      salvarConfig(n);
      setDesfazivel({ tipo: 'dispensa', chave, rotulo: c.lembradas[chave]?.exemplo || chave.slice(2) });
    }
    setRegra(null);
  }
  /** a dispensada volta a oferecer pela aba Contas aprendidas (18/12/2026): antes, só trocando a conta ou esquecendo */
  function oferecerDeNovo(chave: string) {
    if (!pronto) return;
    const c = configAgora();
    const n = lt.voltarAOferecer(c, chave);
    if (n !== c) salvarConfig(n);
  }
  /** pergunta antes de apagar (TELA-7, 18/12/2026: um clique errado apagava na hora, sem volta); true = pode */
  const confirmarApagar = (titulo: string, texto: string, rotulo: string) => modal<boolean>({
    icone: 'alert', titulo, texto,
    botoes: [{ rotulo, valor: true, variante: 'btn-danger' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
  });
  async function excluirRegra(id: string) {
    if (!pronto) return;
    const r = configAgora().regras.find(x => x.id === id);
    if (!r) return;
    if (!(await confirmarApagar('Excluir a regra?', perguntaParaExcluirRegra(r, linhasDaRegra[id] || 0) + ' ' + DA_PARA_DESFAZER, 'Excluir'))) return;
    // a lixeira entra no mesmo Desfazer da limpeza (o dono, 18/12/2026)
    const feito = await gravarLimpeza(c => lt.apagarComLimpeza(c, [id], 'manual', 'excluiu "' + (r.descricao || r.expressao).trim() + '"', agora(), quem),
      'Outra pessoa já tinha tirado esta regra.');
    if (feito) setRegra(x => (x?.id === id ? null : x));
  }
  async function esquecer(chave: string) {
    if (!pronto) return;
    const l = configAgora().lembradas[chave];
    if (!l) return;
    if (!(await confirmarApagar('Esquecer a conta?', perguntaParaEsquecer(l.exemplo, l.conta), 'Esquecer'))) return;
    salvarConfig(lt.esquecerLembrada(configAgora(), chave));
  }
  const lembradas = useMemo(() => Object.entries(cfg.config.lembradas).map(([chave, l]) => ({ chave, ...l, nome: nomeDaConta(l.conta), sentido: chave.startsWith('e:') ? 'Entrou' : 'Saiu', oferta: ofertaPorChave.get(chave) ?? null }))
    .sort((a, b) => b.em.localeCompare(a.em)), [cfg.config.lembradas, plano, ofertaPorChave]); // eslint-disable-line react-hooks/exhaustive-deps
  // as regras do banco aberto (e as que valem para todos), as da conta bancária primeiro
  const regrasDoBanco = useMemo(() => cfg.config.regras.filter(r => !r.banco || r.banco === banco.id).sort((a, b) => Number(!a.banco) - Number(!b.banco)), [cfg.config.regras, banco.id]);
  // o código contábil de cada conta bancária da empresa (17/12/2026): a conferência das regras e o aviso do Cadastro
  const cadastroBancos = cad.cadastro.bancos;
  const contasDosBancos = useMemo(() => {
    const m: Record<string, string> = {};
    for (const b of bancos) m[b.id] = contaDoBancoEm(cfg.config, b.id, cadastroBancos?.find(x => x.id === b.id)?.contaContabil);
    return m;
  }, [bancos, cfg.config, cadastroBancos]); // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * A conferência das regras (17/12/2026): as regras do banco aberto contra elas mesmas, o plano, os códigos dos bancos, as
   * contas aprendidas e as linhas do mês. Só avisa; chamada pela tela das Regras (a conta pesa nas empresas com centenas de regras).
   */
  const conferirRegras = useCallback(() => lt.conferirRegras({ regras: regrasDoBanco, lembradas: cfg.config.lembradas }, {
    plano, contasDosBancos, banco: banco.id, contaDoBanco, cnpjDaEmpresa, razaoDaEmpresa,
    linhas: linhas.map(l => ({ historico: l.historicoDoBanco, valor: l.valor, comprovante: l.comprovante })),
  }), [regrasDoBanco, cfg.config.lembradas, plano, contasDosBancos, banco.id, contaDoBanco, cnpjDaEmpresa, razaoDaEmpresa, linhas]);

  // ---- limpar as regras pela conferência (18/12/2026): só pelo clique, com confirmação; o Desfazer vale 30 dias, a última primeiro
  const dadosDaLimpeza = useMemo((): lt.DadosDaLimpeza => ({
    plano, contasDosBancos, banco: banco.id, contaDoBanco, cnpjDaEmpresa, razaoDaEmpresa, bancos: bancos.map(b => b.id),
    linhas: linhas.map(l => ({ historico: l.historicoDoBanco, valor: l.valor, comprovante: l.comprovante })),
  }), [plano, contasDosBancos, banco.id, contaDoBanco, cnpjDaEmpresa, razaoDaEmpresa, bancos, linhas]);
  /** com as linhas do mês das outras contas bancárias (do Extrator já carregado; só quando a limpeza é calculada) */
  const comOutrosBancos = useCallback((): lt.DadosDaLimpeza => ({
    ...dadosDaLimpeza,
    linhasDosOutros: Object.fromEntries(bancos.filter(b => b.id !== banco.id)
      .map(b => [b.id, lt.dadosDoBanco(e, b.id, primeiro, competencia).extrato.map(l => ({ historico: l.historico, valor: l.valor }))])),
  }), [dadosDaLimpeza, bancos, banco.id, e, primeiro, competencia]);
  /** a conferência com a config de agora (na confirmação: outra pessoa pode ter mexido nas regras) */
  const avisosAgora = (c: lt.ConfigDoLancatudo) => lt.conferirRegras({ regras: c.regras.filter(r => !r.banco || r.banco === banco.id), lembradas: c.lembradas }, dadosDaLimpeza);
  /** o que dá para apagar em lote: as repetidas seguras e as de número que não pegaram linha do mês (a tela passa os avisos) */
  const limpaveis = useCallback((avisos: readonly lt.AvisoDaRegra[]) => {
    const d = comOutrosBancos();
    return { repetidas: lt.repetidasSeguras(cfg.config, avisos, d), semLinha: lt.semLinhaNoMes(cfg.config, avisos, d) };
  }, [cfg.config, comOutrosBancos]);
  /**
   * Grava a limpeza: lê as guardadas (1 leitura), faz a mudança na config de agora, grava as guardadas e depois a config.
   * null = nada mudou ou não gravou (o aviso já foi dado; `nada` é o texto quando a mudança não sai).
   */
  async function gravarLimpeza<R extends { config: lt.ConfigDoLancatudo; lote: lt.LimpezaDasRegras }>(fazer: (c: lt.ConfigDoLancatudo) => R | null,
    nada = 'As regras mudaram enquanto isso: confira a conferência de novo.'): Promise<R | null> {
    try {
      const anteriores = await repo.limpezas(nome);
      const r = fazer(configAgora());
      if (!r) { aviso({ tom: 'info', titulo: 'Nada mudou', texto: nada }); return null; }
      const lotes = lt.limpezasParaGravar(anteriores, r.lote, agora(), lt.documentoDasLimpezas);
      if (!lotes) { aviso({ tom: 'erro', titulo: 'Não deu para salvar', texto: 'As regras guardadas para desfazer passaram do tamanho; exclua menos de uma vez.' }); return null; }
      await repo.salvarLimpezas(nome, lotes);
      await repo.salvarConfig(nome, r.config);
      return r;
    } catch (err) { falhou(err); return null; }
  }
  const DA_PARA_DESFAZER = 'Dá para desfazer em até ' + lt.DIAS_PARA_DESFAZER + ' dias.';
  /** apaga em lote as repetidas seguras ou as de número sem linha no mês (refeitas com a config de agora) */
  async function apagarEmLote(tipo: 'repetidas' | 'nao-se-repete', quantas: number) {
    if (!pronto || !quantas) return;
    const repetidas = tipo === 'repetidas';
    const titulo = 'Excluir ' + (quantas === 1 ? 'a regra' : 'as ' + quantas + ' regras') + (repetidas ? (quantas === 1 ? ' repetida?' : ' repetidas?') : ' com número que não se repete?');
    const texto = (repetidas ? 'Outra regra já faz o mesmo lançamento (mesma conta e mesmo histórico). Nenhuma linha deste mês muda.'
      : 'Elas exigem um número que não volta nos outros meses e não pegaram nenhuma linha deste mês.') + ' ' + DA_PARA_DESFAZER;
    if (!(await confirmarApagar(titulo, texto, 'Excluir'))) return;
    const d = comOutrosBancos();
    const feito = await gravarLimpeza(c => {
      const avisos = avisosAgora(c);
      const ids = repetidas ? lt.repetidasSeguras(c, avisos, d) : lt.semLinhaNoMes(c, avisos, d);
      const n = ids.length;
      return lt.apagarComLimpeza(c, ids, tipo, 'excluiu ' + n + (repetidas ? (n === 1 ? ' repetida' : ' repetidas') : (n === 1 ? ' regra com número' : ' regras com número')), agora(), quem);
    });
    if (feito) aviso({ tom: 'ok', titulo: feito.lote.apagadas.length === 1 ? '1 regra excluída' : feito.lote.apagadas.length + ' regras excluídas', texto: 'Para voltar: Desfazer, nas Regras.' });
  }
  /** a mesma expressão em contas diferentes: a pessoa escolhe a conta certa no próprio modal */
  async function juntar(a: lt.AvisoDaRegra) {
    if (!pronto) return;
    const c0 = configAgora();
    const doAviso = c0.regras.filter(r => a.regras.includes(r.id));
    // só as contas em que juntar muda algo (18/12/2026: a da regra do banco contra uma geral não muda nada, porque a do banco
    // já vence nesta conta bancária, e dava um "mudaram enquanto isso" falso); conta sem leitura do banco
    const todas = [...new Set(doAviso.map(r => r.conta))];
    if (todas.length < 2) return;
    const contas = todas.filter(c => lt.juntarRegras(c0, a.regras, c, agora(), quem));
    if (!contas.length) { aviso({ tom: 'info', titulo: 'Nada a juntar', texto: 'A regra desta conta bancária já vence a geral aqui; a geral vale nos outros bancos.' }); return; }
    const temGeral = doAviso.some(r => !r.banco) && doAviso.some(r => r.banco);
    const conta = await modal<string>({
      icone: 'alert', titulo: 'Juntar "' + doAviso[0].expressao.trim() + '"',
      texto: 'Escolha a conta certa. As outras regras saem (ou passam para essa conta, quando valem num sentido ou tipo que ela não pega).'
        + (temGeral ? ' Escolhida a de uma conta bancária, a regra geral continua valendo nas outras contas bancárias.' : '') + ' ' + DA_PARA_DESFAZER,
      botoes: [
        ...contas.map(c => ({ rotulo: (c + ' ' + nomeDaConta(c)).trim().slice(0, 40), valor: c, variante: 'btn-primary' as const })),
        { rotulo: 'Cancelar', valor: '', variante: 'btn-outline' as const },
      ],
    });
    if (!conta) return;
    const feito = await gravarLimpeza(c => lt.juntarRegras(c, a.regras, conta, agora(), quem));
    if (!feito) return;
    const trocam = feito.mexidas.reduce((n, id) => n + (linhasDaRegra[id] || 0), 0);
    aviso({ tom: 'ok', titulo: 'Juntou na ' + conta, texto: (trocam ? (trocam === 1 ? '1 linha deste mês trocou' : trocam + ' linhas deste mês trocaram') + ' de conta. ' : '') + 'Para voltar: Desfazer, nas Regras.' });
  }
  /** desfaz a última limpeza (lê as guardadas: 1 leitura) */
  async function desfazerLimpeza() {
    if (!pronto) return;
    try {
      const achado = lt.loteParaDesfazer(await repo.limpezas(nome), agora());
      if (!achado) { aviso({ tom: 'info', titulo: 'Nada para desfazer', texto: 'A última limpeza passou de ' + lt.DIAS_PARA_DESFAZER + ' dias.' }); return; }
      const { lote, resto } = achado;
      const ok = await modal<boolean>({
        icone: 'alert', titulo: 'Desfazer?', texto: 'Desfazer: ' + lote.texto + ', em ' + dataBR(lote.em.slice(0, 10)).slice(0, 5) + (lote.por ? ' por ' + lote.por : '') + '. As regras voltam como estavam.',
        botoes: [{ rotulo: 'Desfazer', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
      });
      if (!ok) return;
      const d = lt.desfazerLimpeza(configAgora(), lote, resto[0] ? lt.resumoDoLote(resto[0]) : null);
      await repo.salvarLimpezas(nome, resto);
      await repo.salvarConfig(nome, d.config);
      aviso({ tom: 'ok', titulo: d.voltaram === 1 ? '1 regra de volta' : d.voltaram + ' regras de volta', texto: d.ficaram ? d.ficaram + (d.ficaram === 1 ? ' não voltou: foi mexida ou recriada depois.' : ' não voltaram: foram mexidas ou recriadas depois.') : undefined });
    } catch (err) { falhou(err); }
  }
  // o que falta no Cadastro (17/12/2026): as outras contas bancárias sem código (a aberta tem o aviso dela), o CNPJ e o plano (o
  // do Cadastro; no minimum o plano é o do SCI)
  const bancosSemCodigo = bancos.filter(b => b.id !== banco.id && !contasDosBancos[b.id]).map(b => b.nome + (b.conta ? ' ' + b.conta : ''));
  const faltaNoCadastro = {
    texto: cad.carregada ? textoDoQueFaltaNoCadastro({ bancosSemCodigo, semCnpj: !cnpjDaEmpresa, semPlano: false /* 16/12/2026: o dono mandou tirar o aviso do plano ("remove isso") */ }) : '',
    /** falta o código de outra conta bancária (o botão leva às Contas bancárias) */
    bancos: bancosSemCodigo.length > 0,
  };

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
  const gravarContaDoBanco = (digitado: string) => {
    if (!pronto) return;
    const codigo = digitado.replace(/\D/g, '');
    if (!codigo) return;
    // PC-4 (17/12/2026): o código ia para o Cadastro sem conferir (sintético, fora do plano, o de outro banco); o Extrator, o
    // Creditor e o Cheque especial leem de lá sem a trava daqui
    const problema = plano ? lt.problemaDaConta(codigo, plano) : null;
    if (problema) { aviso({ tom: 'erro', titulo: 'Código não aceito', texto: problema }); return; }
    // o Cadastro e a config de agora (17/12/2026), não os do render em que o plano abriu
    const cadastro = repoDoCadastro().cadastro(nome, empresa.codigo);
    const config = configAgora();
    const outros = [...new Set([...bancos.map(b => b.id), ...(cadastro.bancos || []).map(b => b.id)])].filter(id => id !== banco.id);
    const repetido = outros.find(id => contaDoBancoEm(config, id, cadastro.bancos?.find(b => b.id === id)?.contaContabil) === codigo);
    if (repetido) {
      const b = bancos.find(x => x.id === repetido) || cadastro.bancos?.find(x => x.id === repetido);
      const rotulo = b ? [b.nome, b.conta || ''].filter(Boolean).join(' ') || repetido : repetido;
      aviso({ tom: 'erro', titulo: 'Código já usado', texto: 'O código ' + codigo + ' já é o da conta ' + rotulo + ': cada conta bancária tem o seu.' });
      return;
    }
    // PC-2 (17/12/2026): no minimum, só no campo do SCI; o Cadastro (o do Alterdata) fica como está
    if (noSci) {
      salvarConfig({ ...config, contasDosBancosSci: { ...(config.contasDosBancosSci || {}), [banco.id]: codigo } });
      return;
    }
    salvarConfig(lt.definirContaDoBanco(config, banco.id, codigo));
    // pelo core do Cadastro (PC-4): a troca entra no histórico como "Editou conta", como no Cheque especial
    if (cadastro.bancos?.some(b => b.id === banco.id && (b.contaContabil || '') !== codigo)) {
      const r = empresas.cadastro.definirContasDoBanco(cadastro, banco.id, { contaContabil: codigo }, cadastro.bancos, quem || 'Infinitus', agora());
      if (r.erro) aviso({ tom: 'erro', titulo: 'Não salvei no Cadastro', texto: r.erro });
      else if (r.cadastro !== cadastro) void cad.salvar(r.cadastro);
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
    const x = lt.gravarLinha(mesAntes, configAntes, banco.id, l, r, agora(), quem, cnpjDaEmpresa);
    // a regra igual (o mesmo banco, tipo, sentido e expressão) não é criada de novo (17/12/2026, R5): com a mesma conta, nada; com
    // outra, a que existe passa para a conta nova
    const igual = regraNova ? x.config.regras.find(y => (y.banco || '') === banco.id && y.tipo === regraNova.tipo && y.sentido === regraNova.sentido && mesmaExpressao(y.expressao, regraNova.expressao)) : undefined;
    const config = !regraNova ? x.config
      : !igual ? lt.criarRegra(x.config, { ...regraNova, banco: banco.id }, agora(), quem)
      : igual.conta === regraNova.conta ? x.config
      : lt.editarRegra(x.config, igual.id, { ...igual, conta: regraNova.conta }, quem, agora());
    if (x.mes !== mesAntes) salvarMes(x.mes);
    if (config !== configAntes) salvarConfig(config);
    if (regraNova && (!igual || igual.conta !== regraNova.conta)) {
      aviso({ tom: 'ok', titulo: igual ? 'Regra alterada' : 'Regra criada', texto: 'Nos próximos meses, "' + regraNova.expressao + '" vai para a conta ' + regraNova.conta + '.' });
    }
    return true;
  }

  // ---- saída
  // o mês inteiro conciliado (17/12/2026, decisão do dono): sem o código contábil do banco (ou com ele fora do plano), com o mês
  // que é só a ponta do PDF de outro mês, com linha sem conta ou com sugerida pelo razão ainda não confirmada, nada sai (.xls,
  // Importar no Alterdata, Baixar para o SCI, Enviar aos Lançamentos); a Simples Conferência continua saindo. As sugeridas não
  // vão mais "sem confirmar". Com o mês ainda chegando do banco, também não.
  const linhasParaExportar = useMemo(() => lt.linhasParaExportar(linhas), [linhas]);
  const rotuloDaConta = banco.nome + (banco.conta ? ' ' + banco.conta : '');
  const motivoSemExportar = motivoParaNaoExportar({
    pronto, contaDoBanco, problemaDoBanco, rotuloDoBanco: rotuloDaConta, ponta: dados.ponta, rotuloDoMes: rotuloDoMes(competencia), noSci,
    pendentes: totais.pendentes, sugeridas: totais.sugeridas, paraExportar: linhasParaExportar.length,
  });
  // F2 (17/12/2026): cada sistema leva só as linhas que ainda não foram para ele (o .xls e o robô são o Alterdata; a planilha
  // do SCI e os Lançamentos, o SCI); com tudo já exportado, trava com o motivo
  const doAlterdata = useMemo(() => saidaParaOSistema(mesNoBanco.mes, banco.id, 'alterdata', linhasParaExportar, linhas), [mesNoBanco.mes, banco.id, linhasParaExportar, linhas]);
  const doSci = useMemo(() => saidaParaOSistema(mesNoBanco.mes, banco.id, 'sci', linhasParaExportar, linhas), [mesNoBanco.mes, banco.id, linhasParaExportar, linhas]);
  const motivoSemAlterdata = motivoSemExportar || doAlterdata.motivo;
  const motivoSemSci = motivoSemExportar || doSci.motivo;
  const paraExportar = useMemo(() => doAlterdata.novas.flatMap(lt.lancamentosDaLinha), [doAlterdata]);
  const paraOSci = useMemo(() => doSci.novas.flatMap(lt.lancamentosDaLinha), [doSci]);
  // a conferência sai sempre que o mês tem linhas (17/12/2026: ela traz o mês inteiro, com a Situação de cada linha, para revisar
  // enquanto ainda falta conciliar)
  const motivoSemConferir = !pronto ? 'Ainda carregando o mês…' : !linhas.length ? 'Nenhum lançamento neste mês.' : '';
  /**
   * grava no mês de agora quem exportou, quando, quantos, para onde (no banco do momento em que a saída foi pedida) e, desde
   * 17/12/2026, as chaves das linhas que saíram (sem elas = não dá para saber; a próxima leva tudo de novo)
   */
  const registrar = (destino: lt.ExportacaoFeita['destino'], quantidade: number, chaves?: readonly string[]) => {
    if (quantidade > 0) salvarMes(lt.registrarExportacao(mesAgora(), { em: new Date().toISOString(), por: quem, banco: banco.id, quantidade, destino, ...(chaves?.length ? { chaves: [...chaves] } : {}) }));
  };
  // as linhas da última planilha do SCI montada (17/12/2026): o hook devolve as posições dos lançamentos que foram para a aba
  // Importar e daqui sai quais linhas foram inteiras (antes, com um na Conferir, nada era registrado e tudo saía em dobro)
  const ultimaDoSci = useRef<readonly lt.LinhaDoRegistro[] | null>(null);
  /**
   * O registro das saídas que terminam fora daqui (17/12/2026): a importação feita pelo robô do Alterdata, a planilha do SCI
   * baixada e o envio aos Lançamentos do SCI, cada uma com o seu destino e as chaves das linhas que foram.
   */
  const registrarSaida = (onde: 'alterdata' | 'sci' | 'lancamentos', quantidade: number, chaves?: readonly string[], indicesDoSci?: readonly number[]): boolean => {
    // TELA-2 (18/12/2026): o robô que termina enquanto o mês ainda chega do banco não grava por cima de um mês vazio; false = o
    // botão do Alterdata guarda o pedido e registra quando o mês chegar
    if (!pronto) return false;
    if (onde === 'sci' && !chaves && indicesDoSci && ultimaDoSci.current) chaves = chavesQueForamAoSci(ultimaDoSci.current, indicesDoSci);
    registrar(onde, quantidade, chaves);
    return true;
  };

  function baixarArquivo() {
    if (motivoSemAlterdata) { aviso({ tom: 'erro', titulo: 'Nada para exportar', texto: motivoSemAlterdata }); return; }
    const arquivo = lt.nomeDoArquivoDoLancatudo(empresa.codigo, banco.nome, competencia);
    const n = paraExportar.length;
    const titulo = n + (n === 1 ? ' lançamento' : ' lançamentos');
    const chaves = doAlterdata.novas.map(l => l.chave);
    const jaForam = doAlterdata.aviso;
    void pastaDeSaida.salvar(arquivo, creditor.planilhaDeImportacao(paraExportar), creditor.TIPO_XLS).then(salvo => {
      registrar('arquivo', n, chaves);
      avisarSalvo(salvo, titulo, arquivo);
      if (jaForam) aviso({ tom: 'info', titulo: 'Só as linhas novas', texto: jaForam.charAt(0).toUpperCase() + jaForam.slice(1) + '.' });
    }).catch(naoSaiu);
  }
  /** nem a pasta nem o download deram certo (raro): o arquivo não saiu e nada é registrado */
  const naoSaiu = (err: unknown) => aviso({ tom: 'erro', titulo: 'O arquivo não saiu', texto: (err as Error)?.message || 'Tente de novo.' });
  /** o aviso de cada saída: onde gravou na pasta, o nome do arquivo baixado, ou por que baixou em vez de gravar */
  function avisarSalvo(salvo: Salvo, titulo: string, arquivo: string | null) {
    if (salvo.onde === 'pasta') aviso({ tom: 'ok', titulo, texto: 'Salvo em ' + salvo.caminho });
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
  // a planilha do robô do Alterdata: só as linhas novas, com as chaves (registradas quando o robô termina) e o aviso das que já foram
  const planilhaParaOAlterdata = () => (motivoSemAlterdata ? null
    : { bytes: creditor.planilhaDeImportacao(paraExportar), linhas: paraExportar.length, chaves: doAlterdata.novas.map(l => l.chave), aviso: doAlterdata.aviso });
  /** a planilha para o SCI (17/12/2026): só as linhas que ainda não foram ao SCI, com o CPF/CNPJ do favorecido de cada lançamento */
  const planilhaParaOSci = () => {
    if (motivoSemSci) return null;
    ultimaDoSci.current = doSci.novas;
    // grupos (17/12/2026, N6c): quantos lançamentos cada linha tem, na ordem do .xls; a linha vai inteira para a aba Importar ou
    // inteira para a Conferir (antes, com um na Conferir, o resto da linha ia e a próxima planilha levava a linha de novo)
    return { bytes: creditor.planilhaDeImportacao(paraOSci), linhas: paraOSci.length, participantes: participantesDosLancamentos(doSci.novas, cnpjDaEmpresa),
      grupos: doSci.novas.map(l => lt.lancamentosDaLinha(l).length) };
  };
  // a conta no lote (17/12/2026): duas contas do mesmo banco (dois Sicoob) não dividem o andamento do Importar no Alterdata
  // o período do lote sai de todas as linhas exportáveis, não só das novas (17/12/2026, revisão): o lote não muda quando a
  // exportação esvazia as novas, e o acompanhamento do robô (lembrado pelo lote) não se perde
  const lote = nomeDoLote('Lançatudo ' + banco.nome.slice(0, 20) + ' ' + (banco.conta || banco.id).slice(0, 16), datasDoLote(linhasParaExportar));
  const exportacoes = mesNoBanco.mes.exportacoes.filter(x => x.banco === banco.id);
  // TELA-8 (18/12/2026): a Simples Conferência não esconde a última saída de verdade (vai à parte, quando é a mais nova)
  const ultimaExportacao = textoDaUltimaExportacao(exportacoes);
  const prontas = totais.conciliadas + totais.ignoradas + totais.noRazao;
  const revisar = totais.pendentes + totais.sugeridas;
  // a saída principal da tela (17/12/2026): no minimum (com o plano de fora), o SCI; fora dele, o Alterdata
  const principal = planoDeFora ? doSci : doAlterdata;
  // a mesma conta do motivoSemExportar (17/12/2026): "pode baixar" só quando a exportação de fato libera; o código do banco
  // que não serve e a ponta do mês vêm antes do "faltam", porque nem conciliando tudo o mês sairia
  const situacao = !totais.linhas ? { classe: 'nao-iniciada', texto: 'Sem linhas' }
    : pronto && (problemaDoBanco || dados.ponta) ? { classe: 'parada', texto: motivoSemExportar }
    : revisar ? { classe: 'parada', texto: (revisar === 1 ? 'Falta 1' : 'Faltam ' + revisar) + ' para revisar antes de baixar' }
    : motivoSemExportar ? { classe: 'parada', texto: motivoSemExportar }
    : principal.motivo ? { classe: 'concluida', texto: principal.motivo }
    : { classe: 'concluida', texto: principal.aviso ? 'Tudo com conta: ' + principal.aviso : 'Tudo com conta: pode baixar a planilha' };

  // trocar de banco começa limpo (17/12/2026): a seleção, o filtro, a busca, a regra, o plano e a linha aberta eram do outro banco
  useEffect(() => {
    setSelecionadas(new Set()); setFiltro('todas'); setBusca(''); setRegra(null); setEscolhendo(null); setAberta(null);
  }, [banco.id]);
  // o Desfazer da regra da oferta é da conta bancária e da empresa abertas (18/12/2026)
  useEffect(() => { setDesfazivel(null); }, [banco.id, nome]);

  return {
    empresa, competencia, pronto, quem, /** dentro do minimum: a saída é para o SCI */ noSci,
    comprovantes: comprovantes || [], guardarComprovantes,
    /** o comprovante de outro mês ou banco (18/12/2026): onde casaria, levar, devolver e o Desfazer */
    lugar,
    // TELA-7 (18/12/2026): pergunta antes (o comprovante ligado perde o casamento e a ligação feita à mão)
    tirarComprovante: async (id: string) => {
      if (!pronto) return;
      const c = (comprovantes || []).find(x => x.id === id);
      const ligado = linhas.some(l => l.comprovante?.id === id || !!l.lote?.some(x => x.id === id));
      if (!(await confirmarApagar('Tirar o comprovante?', perguntaParaTirarComprovante(c?.nome || '', ligado), 'Tirar'))) return;
      salvarMes(lt.removerComprovante(mesAgora(), banco.id, id));
    },
    // com o valor da linha, o 2º comprovante na mesma linha fica junto quando a soma cabe (a folha em lote, 17/12/2026); os do
    // lote automático da linha ficam nela (ligar mais um não desmancha o lote)
    ligarComprovante: (id: string, chave: string) => {
      if (!pronto) return;
      const l = linhas.find(x => x.chave === chave);
      salvarMes(lt.ligarComprovante(mesAgora(), banco.id, id, chave, l?.valor, l?.lote?.map(c => c.id)));
    },
    /** tira o comprovante do lote da linha (17/12/2026): a linha fica recusada para ele e os outros do lote ficam nela */
    tirarDoLote: (id: string, chave: string) => {
      if (!pronto) return;
      const l = linhas.find(x => x.chave === chave);
      salvarMes(lt.recusarComprovante(mesAgora(), banco.id, id, chave, l?.lote?.map(c => c.id)));
    },
    /** a nota fiscal de cada linha do extrato, gravada no mês (17/12/2026) */
    notaDaLinha: (chave: string) => lt.notaDaLinha(mesNoBanco.mes, banco.id, chave),
    associarNota: (chave: string, nota: lt.NotaAssociada | null) => { if (pronto) salvarMes(lt.associarNota(mesAgora(), banco.id, chave, nota)); },
    linhasDasNotas: lt.linhasDasNotas(mesNoBanco.mes, banco.id),
    /** NB-02 (17/12/2026): onde cada parcela já foi paga, neste mês, nos dois anteriores e no seguinte, em todas as contas */
    parcelasPagas,
    /** a linha do extrato de cada comprovante (o casamento do Registro) */
    linhaDoComprovante: (id: string) => linhas.find(l => l.comprovante?.id === id || !!l.lote?.some(c => c.id === id)) || null, // 17/12/2026: e os do lote
    /** o que está errado no código contábil do banco pelo plano (17/12/2026, F1); null = nada */
    problemaDoBanco,
    /** o mês é só a ponta do PDF de outro mês (17/12/2026): o último dia que ele cobre e o aviso da faixa; '' = não */
    ponta: dados.ponta || '', avisoDaPonta: dados.ponta ? textoDaPonta(rotuloDoMes(competencia), dados.ponta) : '',
    /** o CNPJ da empresa aberta (só os números; '' = sem no Cadastro) */
    cnpjDaEmpresa, planoSci, avisoDaFaixa,
    /** a razão social (a do Cadastro; sem ela, o nome): tira o bloco do pagador da regra sugerida (30/12/2026) */
    razaoDaEmpresa,
    /**
     * o saldo entre os meses (18/12/2026): a dica ('' = nada), os dois arquivos (para o title), o mês de antes para o botão ('' =
     * o elo é dentro do mês), a linha do "Está certo" já marcado e o marcar/desfazer (uma gravação no mês)
     */
    avisoDoSaldo: saldoAberto ? textoDoSaldoEntreMeses(competencia, saldoEntreMeses) : '',
    arquivosDoSaldo: saldoEntreMeses ? saldoEntreMeses.arquivoAnterior + ' → ' + saldoEntreMeses.arquivoDoMes : '',
    mesDoSaldoAnterior: saldoEntreMeses && saldoEntreMeses.mesAnterior !== competencia ? saldoEntreMeses.mesAnterior : '',
    saldoCerto: saldoCerto ? textoDoSaldoCerto(saldoCerto) : '',
    marcarSaldoCerto: (certo: boolean) => {
      if (!pronto || !saldoEntreMeses) return;
      salvarMes(lt.marcarSaldoCerto(mesAgora(), banco.id, certo ? saldoEntreMeses : null, agora(), quem));
    },
    // no minimum o código é o do SCI, nunca o do Cadastro (PC-2)
    bancos, banco, contaDoBanco, contaDoBancoNoCadastro: !noSci && !!contaDoCadastro, gravarContaDoBanco, abrirPlanoDoBanco, semPlano: cad.carregada && !plano, contasDoPlano, nomeDaConta,
    semExtrato: extratorChegou && !dados.extrato.length, razaoDoMes: dados.razaoDoMes.length > 0, mesesComExtrato, rotuloDoMes: rotuloDoMes(competencia),
    linhas, visiveis, totais, percentual: lt.percentualConciliado(totais),
    filtro, setFiltro, busca, setBusca, selecionadas, marcar, todasMarcadas, marcarVisiveis, marcarRevisar, limparSelecao: () => setSelecionadas(new Set()),
    linhaAberta, abrirLinha: setAberta, fecharLinha: () => setAberta(null), prontas, situacao, ultimaExportacao, confirmar,
    linhasDoPlano, escolhendo, abrirPlano, abrirPlanoDaRegra, escolherNoPlano, fecharPlano: () => setEscolhendo(null), gravarLinha,
    escolherConta, confirmarSugeridas, removerConta, voltarAoAutomatico, editarHistorico, ignorar,
    /** TELA-3 e TELA-6 (18/12/2026): as sugeridas entre as marcadas e o que a barra tira ou devolve */
    sugeridasMarcadas, divisaoDasMarcadas,
    /** TELA-11 (18/12/2026): o código contábil de cada conta bancária da empresa ('' = falta) */
    contasDosBancos,
    // as regras do banco aberto (e as que valem para todos), as da conta bancária primeiro
    contaDaAplicacao, definirAplicacao,
    /** a folga para a nota casar com um pagamento maior (os juros), em %, da empresa (17/12/2026) */
    folgaDaNota: cfg.config.folgaDaNota ?? 5,
    mudarFolgaDaNota: (pct: number) => { if (pronto && Number.isFinite(pct) && pct >= 0 && pct <= 50) salvarConfig({ ...configAgora(), folgaDaNota: pct }); },
    regras: regrasDoBanco, linhasDaRegra, conferirRegras, faltaNoCadastro,
    /** limpar as regras pela conferência (18/12/2026): o que dá para apagar, as ações e a última limpeza (a dica do Desfazer) */
    limpaveis, apagarEmLote, juntar, desfazerLimpeza, ultimaLimpeza: cfg.config.ultimaLimpeza ?? null,
    /** o nome do banco no plano sem o "C/ MOVIMENTO" (18/11/2026: "tira o C/ movimento"); sem plano, o do cadastro */
    nomeDoBanco: nomeCurtoDoBanco(nomeDaConta(contaDoBanco), banco.nome), regra, setRegra, problemaDaRegra, casamDaRegra, exemplosDaRegra, novaRegra, editarRegra, salvarRegra, excluirRegra,
    lembradas, esquecer,
    /** virar regra com um clique (18/12/2026): as ofertas, abrir a janela, não oferecer de novo e o Desfazer da regra criada */
    ofertas, oferecerRegra, naoOferecer, oferecerDeNovo, desfazivel, desfazerRegra, esquecerDesfazer,
    /**
     * as linhas conciliadas (com o mês inteiro conciliado) que ainda não foram ao SCI (17/12/2026): o Extratudo as manda para os
     * Lançamentos do SCI
     */
    linhasParaEnviar: motivoSemSci ? [] : doSci.novas,
    /** quantos lançamentos o .xls leva (só os das linhas que ainda não foram ao Alterdata, 17/12/2026) */
    paraExportar: paraExportar.length, motivoSemExportar, motivoSemConferir, baixas, baixarBaixas, baixarArquivo, baixarConferencia, pastaDeSaida, planilhaParaOAlterdata, lote, exportacoes, registrarSaida,
    /** F2 (17/12/2026): o motivo de cada sistema (o geral ou "Tudo deste mês já foi…") e o aviso das linhas que já foram */
    motivoSemAlterdata, motivoSemSci, avisoDoAlterdata: doAlterdata.aviso, avisoDoSci: doSci.aviso, planilhaParaOSci,
    dataBR, valor: (c: number) => extrator.valorBR(Math.abs(c)),
    /** a classificação da conta no plano (1.1.1.03), como o Registro Contábil do Mister mostra */
    classificacao: (codigo: string | null) => (codigo ? linhasDoPlano.find(x => x.codigo === codigo)?.classificacao || '' : ''),
    /** o CPF/CNPJ que aparece no histórico do banco, com a máscara */
    documentoDaLinha: (l: lt.LinhaDoRegistro) => { const d = lt.documentoNoHistorico(l.historicoDoBanco, cnpjDaEmpresa); return d ? formatos.mascaraDocumento(d) : ''; },
    /** o cliente ou fornecedor da linha (18/11/2026, como o Mister mostra): o do comprovante; sem ele, o CPF/CNPJ do histórico */
    quemDaLinha: (l: lt.LinhaDoRegistro): { nome: string; documento: string } => {
      if (l.comprovante) return { nome: l.comprovante.favorecido, documento: l.comprovante.documento ? formatos.mascaraDocumento(l.comprovante.documento) : '' };
      const d = lt.documentoNoHistorico(l.historicoDoBanco, cnpjDaEmpresa);
      return { nome: '', documento: d ? formatos.mascaraDocumento(d) : '' };
    },
    mascaraDocumento: (d: string) => (d ? formatos.mascaraDocumento(d) : ''),
    erro: cfg.erro || mesNoBanco.erro,
  };
}
